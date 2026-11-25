import { randomBytes, randomUUID } from "node:crypto";

import {
  RuleError,
  createNoiseGame,
  endHakoOnnaTurn,
  endVisitorTurn,
  flipNoiseCard,
  passWithNoiseCard,
  publicNoiseView,
  type EndTurnCommand,
  type GameEvent,
  type NoiseActionCommand,
  type NoiseGameState,
  type PublicNoiseView,
  type ShuffleCards,
} from "../rules/noise.ts";
import type {
  CreateRoomPayload,
  GameActionPayload,
  JoinRoomPayload,
  ReconnectPayload,
} from "../protocol.ts";

export type RoomStatus = "lobby" | "playing";
export type PlayerRole = "unassigned" | "hako-onna" | "visitor";

export interface ClientSession {
  roomCode: string;
  playerId: string;
  reconnectToken: string;
}

export interface PlayerSnapshot {
  playerId: string;
  displayName: string;
  role: PlayerRole;
  connected: boolean;
  isHost: boolean;
}

export interface RoomSnapshot {
  roomCode: string;
  status: RoomStatus;
  revision: number;
  players: PlayerSnapshot[];
  you: {
    playerId: string;
    displayName: string;
    role: PlayerRole;
    isHost: boolean;
    canAct: boolean;
  };
  canStart: boolean;
  game: PublicNoiseView | null;
  log: string[];
}

interface PlayerRecord {
  id: string;
  displayName: string;
  reconnectToken: string;
  role: PlayerRole;
  connected: boolean;
  socketId: string | null;
  joinedAt: number;
}

interface RoomRecord {
  code: string;
  hostPlayerId: string;
  status: RoomStatus;
  players: PlayerRecord[];
  game: NoiseGameState | null;
  eventLog: string[];
  createdAt: number;
  updatedAt: number;
}

export interface SessionResponse {
  session: ClientSession;
  snapshot: RoomSnapshot;
}

export interface ReconnectResponse extends SessionResponse {
  replacedSocketId: string | null;
}

export interface ActionResult {
  snapshot: RoomSnapshot;
  duplicate: boolean;
}

export interface RoomDescription {
  roomCode: string;
  status: RoomStatus;
  playerCount: number;
}

export interface ConnectedPlayer {
  playerId: string;
  socketId: string;
}

type RoomCodeFactory = () => string;
type HakoSelector = (playerIds: string[]) => string;

export interface RoomManagerOptions {
  roomCodeFactory?: RoomCodeFactory;
  shuffleCards?: ShuffleCards;
  selectHakoOnna?: HakoSelector;
  now?: () => number;
}

export class RoomError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "RoomError";
    this.code = code;
  }
}

export class RoomManager {
  readonly #rooms = new Map<string, RoomRecord>();
  readonly #roomCodeFactory: RoomCodeFactory;
  readonly #shuffleCards: ShuffleCards | undefined;
  readonly #selectHakoOnna: HakoSelector;
  readonly #now: () => number;

  constructor(options: RoomManagerOptions = {}) {
    this.#roomCodeFactory = options.roomCodeFactory ?? generateRoomCode;
    this.#shuffleCards = options.shuffleCards;
    this.#selectHakoOnna =
      options.selectHakoOnna ?? ((playerIds) => randomItem(playerIds));
    this.#now = options.now ?? Date.now;
  }

  createRoom(
    payload: CreateRoomPayload,
    socketId: string,
  ): SessionResponse {
    const room = this.#createUniqueRoom();
    const player = this.#createPlayer(payload.displayName, socketId);
    room.hostPlayerId = player.id;
    room.players.push(player);
    this.#touch(room);
    this.#rooms.set(room.code, room);

    return {
      session: sessionFor(room, player),
      snapshot: this.#snapshotFor(room, player.id),
    };
  }

  joinRoom(payload: JoinRoomPayload, socketId: string): SessionResponse {
    const room = this.#requireRoom(payload.roomCode);
    if (room.status !== "lobby") {
      throw new RoomError("GAME_ALREADY_STARTED", "游戏已经开始，不能再加入。");
    }
    if (room.players.length >= 5) {
      throw new RoomError("ROOM_FULL", "房间最多容纳 5 名玩家。");
    }
    const duplicateName = room.players.some(
      (player) =>
        player.displayName.toLocaleLowerCase() ===
        payload.displayName.toLocaleLowerCase(),
    );
    if (duplicateName) {
      throw new RoomError("DISPLAY_NAME_TAKEN", "房间内已有同名玩家。");
    }

    const player = this.#createPlayer(payload.displayName, socketId);
    room.players.push(player);
    this.#appendLog(room, `${player.displayName} 加入了房间。`);
    this.#touch(room);

    return {
      session: sessionFor(room, player),
      snapshot: this.#snapshotFor(room, player.id),
    };
  }

  reconnect(
    payload: ReconnectPayload,
    socketId: string,
  ): ReconnectResponse {
    const room = this.#requireRoom(payload.roomCode);
    const player = this.#requirePlayer(room, payload.playerId);
    if (player.reconnectToken !== payload.reconnectToken) {
      throw new RoomError("INVALID_RECONNECT_TOKEN", "重连凭据无效。");
    }

    const previousSocketId = player.socketId;
    player.socketId = socketId;
    player.connected = true;
    this.#appendLog(room, `${player.displayName} 已重新连接。`);
    this.#touch(room);

    return {
      session: sessionFor(room, player),
      snapshot: this.#snapshotFor(room, player.id),
      replacedSocketId:
        previousSocketId && previousSocketId !== socketId
          ? previousSocketId
          : null,
    };
  }

  startGame(roomCode: string, playerId: string): RoomSnapshot {
    const room = this.#requireRoom(roomCode);
    this.#requirePlayer(room, playerId);
    if (room.hostPlayerId !== playerId) {
      throw new RoomError("HOST_ONLY", "只有房主可以开始游戏。");
    }
    if (room.status !== "lobby") {
      throw new RoomError("GAME_ALREADY_STARTED", "游戏已经开始。");
    }
    if (room.players.length < 3 || room.players.length > 5) {
      throw new RoomError(
        "INVALID_PLAYER_COUNT",
        "第 4 版需要 3 至 5 名玩家（1 名箱女和 2 至 4 名访客）。",
      );
    }
    if (room.players.some((player) => !player.connected)) {
      throw new RoomError(
        "PLAYER_DISCONNECTED",
        "所有玩家重新连接后才能开始游戏。",
      );
    }

    const playerIds = room.players.map((player) => player.id);
    const hakoOnnaId = this.#selectHakoOnna([...playerIds]);
    if (!playerIds.includes(hakoOnnaId)) {
      throw new RoomError("INVALID_HAKO_SELECTION", "箱女角色分配无效。");
    }

    for (const player of room.players) {
      player.role =
        player.id === hakoOnnaId ? "hako-onna" : "visitor";
    }
    const visitorOrder = playerIds.filter((id) => id !== hakoOnnaId);
    room.game = createNoiseGame({
      hakoOnnaId,
      visitorOrder,
      ...(this.#shuffleCards
        ? { shuffleCards: this.#shuffleCards }
        : {}),
    });
    room.status = "playing";
    this.#appendLog(room, "游戏开始，杂音牌已按 3×2 面朝下排列。");
    this.#touch(room);
    return this.#snapshotFor(room, playerId);
  }

  performAction(
    roomCode: string,
    playerId: string,
    action: GameActionPayload,
  ): ActionResult {
    const room = this.#requireRoom(roomCode);
    this.#requirePlayer(room, playerId);
    if (room.status !== "playing" || !room.game) {
      throw new RoomError("GAME_NOT_STARTED", "游戏尚未开始。");
    }

    let result;
    switch (action.type) {
      case "noise.flip": {
        const command: NoiseActionCommand = {
          playerId,
          cardPosition: action.cardPosition,
          actionId: action.actionId,
        };
        result = flipNoiseCard(room.game, command);
        break;
      }
      case "noise.pass": {
        const command: NoiseActionCommand = {
          playerId,
          cardPosition: action.cardPosition,
          actionId: action.actionId,
        };
        result = passWithNoiseCard(room.game, command);
        break;
      }
      case "turn.endVisitor": {
        const command: EndTurnCommand = {
          playerId,
          actionId: action.actionId,
        };
        result = endVisitorTurn(room.game, command);
        break;
      }
      case "turn.endHakoOnna": {
        const command: EndTurnCommand = {
          playerId,
          actionId: action.actionId,
        };
        result = endHakoOnnaTurn(
          room.game,
          command,
          this.#shuffleCards
            ? { shuffleCards: this.#shuffleCards }
            : {},
        );
        break;
      }
    }

    room.game = result.state;
    if (!result.duplicate) {
      this.#appendGameEvents(room, playerId, result.events);
      this.#touch(room);
    }

    return {
      snapshot: this.#snapshotFor(room, playerId),
      duplicate: result.duplicate,
    };
  }

  getSnapshot(roomCode: string, playerId: string): RoomSnapshot {
    const room = this.#requireRoom(roomCode);
    this.#requirePlayer(room, playerId);
    return this.#snapshotFor(room, playerId);
  }

  describeRoom(roomCode: string): RoomDescription {
    const room = this.#requireRoom(roomCode);
    return {
      roomCode: room.code,
      status: room.status,
      playerCount: room.players.length,
    };
  }

  markDisconnected(socketId: string): string | null {
    for (const room of this.#rooms.values()) {
      const player = room.players.find(
        (candidate) => candidate.socketId === socketId,
      );
      if (!player) {
        continue;
      }
      player.connected = false;
      player.socketId = null;
      this.#appendLog(room, `${player.displayName} 暂时离线。`);
      this.#touch(room);
      return room.code;
    }
    return null;
  }

  getConnectedPlayers(roomCode: string): ConnectedPlayer[] {
    const room = this.#requireRoom(roomCode);
    return room.players.flatMap((player) =>
      player.connected && player.socketId
        ? [{ playerId: player.id, socketId: player.socketId }]
        : [],
    );
  }

  #createUniqueRoom(): RoomRecord {
    for (let attempt = 0; attempt < 32; attempt += 1) {
      const code = this.#roomCodeFactory().trim().toUpperCase();
      if (!/^[A-Z2-9]{6}$/.test(code)) {
        throw new RoomError(
          "INVALID_ROOM_CODE",
          "房间码生成器返回了无效房间码。",
        );
      }
      if (!this.#rooms.has(code)) {
        const timestamp = this.#now();
        return {
          code,
          hostPlayerId: "",
          status: "lobby",
          players: [],
          game: null,
          eventLog: [],
          createdAt: timestamp,
          updatedAt: timestamp,
        };
      }
    }
    throw new RoomError("ROOM_CODE_EXHAUSTED", "暂时无法生成唯一房间码。");
  }

  #createPlayer(displayName: string, socketId: string): PlayerRecord {
    return {
      id: randomUUID(),
      displayName,
      reconnectToken: randomBytes(32).toString("base64url"),
      role: "unassigned",
      connected: true,
      socketId,
      joinedAt: this.#now(),
    };
  }

  #requireRoom(roomCode: string): RoomRecord {
    const normalized = roomCode.trim().toUpperCase();
    const room = this.#rooms.get(normalized);
    if (!room) {
      throw new RoomError("ROOM_NOT_FOUND", "没有找到这个房间。");
    }
    return room;
  }

  #requirePlayer(room: RoomRecord, playerId: string): PlayerRecord {
    const player = room.players.find(
      (candidate) => candidate.id === playerId,
    );
    if (!player) {
      throw new RoomError("PLAYER_NOT_FOUND", "玩家不在该房间中。");
    }
    return player;
  }

  #snapshotFor(room: RoomRecord, viewerId: string): RoomSnapshot {
    const viewer = this.#requirePlayer(room, viewerId);
    const game = room.game ? publicNoiseView(room.game) : null;
    const canAct = game?.actorId === viewerId;
    if (game && !canAct) {
      game.allowedActions = [];
    }

    return {
      roomCode: room.code,
      status: room.status,
      revision: room.game?.revision ?? 0,
      players: room.players.map((player) => ({
        playerId: player.id,
        displayName: player.displayName,
        role: player.role,
        connected: player.connected,
        isHost: player.id === room.hostPlayerId,
      })),
      you: {
        playerId: viewer.id,
        displayName: viewer.displayName,
        role: viewer.role,
        isHost: viewer.id === room.hostPlayerId,
        canAct,
      },
      canStart:
        room.status === "lobby" &&
        viewer.id === room.hostPlayerId &&
        room.players.length >= 3 &&
        room.players.length <= 5 &&
        room.players.every((player) => player.connected),
      game,
      log: [...room.eventLog],
    };
  }

  #appendGameEvents(
    room: RoomRecord,
    actorId: string,
    events: GameEvent[],
  ): void {
    const actor = this.#requirePlayer(room, actorId);
    for (const event of events) {
      switch (event.type) {
        case "noise.card.revealed":
          this.#appendLog(
            room,
            `${actor.displayName} 翻开了第 ${Number(event.position) + 1} 张杂音卡，公开数值为 ${String(event.value)}。`,
          );
          break;
        case "noise.card.taken":
          this.#appendLog(
            room,
            `${actor.displayName} 取走了一张面朝下的杂音卡并跳过回合。`,
          );
          break;
        case "noise.made":
          this.#appendLog(room, "公开总和达到 11：访客发出了声音。");
          break;
        case "noise.time-overdue-pending":
          this.#appendLog(
            room,
            "只剩最后一张面朝下的杂音卡，Time Overdue 已待处理。",
          );
          break;
        case "noise.time-overdue":
          this.#appendLog(room, "Time Overdue 已触发，箱女开始行动。");
          break;
        case "noise.reset":
          this.#appendLog(room, "箱女回合结束，六张杂音卡重新洗混。");
          break;
        case "turn.started": {
          const next = room.players.find(
            (player) => player.id === event.actorId,
          );
          if (next) {
            this.#appendLog(
              room,
              `轮到 ${next.displayName}（${String(event.phase)}）。`,
            );
          }
          break;
        }
        default:
          break;
      }
    }
  }

  #appendLog(room: RoomRecord, message: string): void {
    room.eventLog.push(message);
    if (room.eventLog.length > 80) {
      room.eventLog.splice(0, room.eventLog.length - 80);
    }
  }

  #touch(room: RoomRecord): void {
    room.updatedAt = this.#now();
  }
}

function sessionFor(room: RoomRecord, player: PlayerRecord): ClientSession {
  return {
    roomCode: room.code,
    playerId: player.id,
    reconnectToken: player.reconnectToken,
  };
}

function generateRoomCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return [...randomBytes(6)]
    .map((byte) => alphabet[byte % alphabet.length] ?? "A")
    .join("");
}

function randomItem<T>(items: T[]): T {
  const item = items[Math.floor(Math.random() * items.length)];
  if (item === undefined) {
    throw new RoomError("EMPTY_SELECTION", "无法从空列表中分配角色。");
  }
  return item;
}

export function isRuleError(error: unknown): error is RuleError {
  return error instanceof RuleError;
}
