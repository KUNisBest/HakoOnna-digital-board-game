import { randomBytes, randomUUID } from "node:crypto";

import type {
  ActionResult,
  ClientSession,
  CreateRoomPayload,
  DangerousItemUseResultView,
  FireExtinguisherResponseView,
  FireExtinguisherResultView,
  GameActionPayload,
  HakoMovePreview,
  HakoSetupView,
  HakoStartPreview,
  HakoTurnView,
  HakobitoMovePreview,
  HakobitoTurnView,
  JoinRoomPayload,
  P04RoomPreview,
  PeekResultView,
  PlayerRole,
  PowerInterruptResultView,
  PublicBoardView,
  ReconnectPayload,
  ReconnectResponse,
  RoomDescription,
  RoomSnapshot,
  RoomStatus,
  SafeAttemptView,
  SessionResponse,
  SetupSubPhase,
  SetupView,
  StoryTileSnapshot,
} from "@hako/shared";

import {
  HAKO_START_ROOM_IDS,
  availableMoves,
  boardLinks,
  connectedRoomIds,
  createBoard,
  moveVisitor,
  placeVisitors,
  publicBoardRooms,
  publicBoardTiles,
  roomName,
  roomIdsForFloor,
  type BoardState,
} from "../game/board.ts";
import {
  activatePowerCard,
  advancePowerSubPhase,
  beginHakoPowerTurn,
  blockedVisitorLinkIds,
  chooseInitialPower,
  clearP04PreviewRoom,
  completeP04Resolution,
  createPowerState,
  finishPowerTurn,
  hakoMoveRules,
  hakoPowerTurnView,
  powerCardSnapshot,
  publicPowerTableView,
  publicScreamView,
  setP04PreviewRoom,
  screamPower,
  setPowerCard,
  syncHakoMoveCompletion,
  takeBackPowerCard,
  unlockedPowerIdsFromDiary,
  type PowerState,
} from "../game/powers.ts";
import { resolveP05PowerInterrupt } from "../game/power-interrupts.ts";
import {
  applyDangerousItemUse,
  applyP04Rearrange,
  attemptSafe,
  bonesCandidateSlots,
  carriedItems,
  carriedTiles,
  chooseSafeCombination,
  chooseWeakness,
  clearHakobitoPreview,
  clearHakoPreview,
  createHakobitoFromDeath,
  createHakobitoMovePreview,
  createHakoStartPreview,
  createPendingStorySetupState,
  createP04RoomPreview,
  createHakoMovePreview,
  currentFireExtinguisherResponder,
  dangerousItemTargets,
  declineFireExtinguisher,
  discardCarriedTiles,
  hakoTurnView,
  hakobitoTurnView,
  isAllHakobitoReady,
  lastDangerousItemUse,
  lastPeekView,
  moveHakoOnna,
  moveHakobito,
  openFireExtinguisherResponse,
  peekShadow,
  planDangerousItemUse,
  pendingPeekView,
  placeBones,
  placeHakoStart,
  publicShadows,
  resetPeekState,
  resetHakoMoveState,
  resolvePendingPeek,
  recordFireExtinguisherResult,
  safeAttemptView,
  setHakoPreviewRoom,
  setHakobitoPreviewRoom,
  finishHakobitoTurn,
  shadowSlotsForRoom,
  useFireExtinguisher,
  weaknessTileOptions,
  type StoryState,
} from "../game/story.ts";
import {
  RuleError,
  cancelHakoTurnWithFireExtinguisher,
  createNoiseGame,
  eliminateVisitor,
  endHakoOnnaTurn,
  endVisitorTurn,
  enterHakoTurnAfterFireExtinguisher,
  flipNoiseCard,
  passWithNoiseCard,
  publicNoiseView,
  visitorsWin,
  type EndTurnCommand,
  type GameEvent,
  type NoiseActionCommand,
  type NoiseGameState,
  type ShuffleCards,
} from "../rules/noise.ts";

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
  revision: number;
  players: PlayerRecord[];
  game: NoiseGameState | null;
  board: BoardState | null;
  story: StoryState | null;
  powers: PowerState | null;
  processedActions: Record<string, string>;
  eventLog: string[];
  createdAt: number;
  updatedAt: number;
}

export interface ConnectedPlayer {
  playerId: string;
  socketId: string;
}

type RoomCodeFactory = () => string;
type HakoSelector = (playerIds: string[]) => string;
const FIRE_EXTINGUISHER_TILE_ID = "ST-ITEM-06";

export interface RoomManagerOptions {
  roomCodeFactory?: RoomCodeFactory;
  shuffleCards?: ShuffleCards;
  selectHakoOnna?: HakoSelector;
  shuffleRooms?: (tileIds: string[]) => string[];
  shuffleStoryTiles?: <T>(values: T[]) => T[];
  shufflePowers?: <T>(values: T[]) => T[];
  /** 仅测试可跳过人工起点设置；生产默认 false。 */
  autoCompleteHakoStartSetup?: boolean;
  /** 测试可注入确定性的故事状态；生产环境始终使用 createStoryState。 */
  storyStateFactory?: (board: BoardState) => StoryState;
  /** 测试可注入确定性的 Power 手牌与牌堆。 */
  powerStateFactory?: () => PowerState;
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
  readonly #shuffleRooms: ((tileIds: string[]) => string[]) | undefined;
  readonly #shuffleStoryTiles: (<T>(values: T[]) => T[]) | undefined;
  readonly #storyStateFactory: ((board: BoardState) => StoryState) | undefined;
  readonly #shufflePowers: (<T>(values: T[]) => T[]) | undefined;
  readonly #powerStateFactory: (() => PowerState) | undefined;
  readonly #autoCompleteHakoStartSetup: boolean;
  readonly #now: () => number;

  constructor(options: RoomManagerOptions = {}) {
    this.#roomCodeFactory = options.roomCodeFactory ?? generateRoomCode;
    this.#shuffleCards = options.shuffleCards;
    this.#selectHakoOnna =
      options.selectHakoOnna ?? ((playerIds) => randomItem(playerIds));
    this.#shuffleRooms = options.shuffleRooms;
    this.#shuffleStoryTiles = options.shuffleStoryTiles;
    this.#storyStateFactory = options.storyStateFactory;
    this.#shufflePowers = options.shufflePowers;
    this.#powerStateFactory = options.powerStateFactory;
    this.#autoCompleteHakoStartSetup =
      options.autoCompleteHakoStartSetup ?? false;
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
    const board = createBoard({
      ...(this.#shuffleRooms ? { shuffle: this.#shuffleRooms } : {}),
    });
    placeVisitors(board, visitorOrder);
    room.game = createNoiseGame({
      hakoOnnaId,
      visitorOrder,
      ...(this.#shuffleCards
        ? { shuffleCards: this.#shuffleCards }
        : {}),
    });
    room.board = board;
    room.story = this.#storyStateFactory
      ? this.#storyStateFactory(board)
      : createPendingStorySetupState(board);
    room.powers = this.#powerStateFactory
      ? this.#powerStateFactory()
      : createPowerState(
          {
            deferInitialSelection: true,
            ...(this.#shufflePowers
              ? { shuffle: this.#shufflePowers }
              : {}),
          },
        );
    room.revision = 0;
    room.processedActions = {};
    if (this.#autoCompleteHakoStartSetup) {
      this.#completeSetupForTests(room);
    }
    room.status = determineSetupPhase(room.story, room.powers)
      ? "setup"
      : "playing";
    this.#appendLog(
      room,
      this.#autoCompleteHakoStartSetup
        ? "游戏开始，杂音牌已按 3×2 面朝下排列。"
        : "游戏开始：所有访客闭眼，箱女正在秘密布置。",
    );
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

    // 房间层统一检查 actionId，防止不同子系统之间复用同一标识。
    const signature = actionSignature(action, playerId);
    const processedSignature = room.processedActions[action.actionId];
    if (processedSignature) {
      if (processedSignature !== signature) {
        throw new RuleError(
          "ACTION_ID_CONFLICT",
          "同一个 actionId 不能用于不同动作。",
        );
      }
      return {
        snapshot: this.#snapshotFor(room, playerId),
        duplicate: true,
      };
    }

    if (room.status === "setup") {
      if (
        !room.game ||
        !room.board ||
        !room.story ||
        !room.powers
      ) {
        throw new RoomError("GAME_NOT_STARTED", "游戏尚未开始。");
      }
      return this.#performSetupAction(
        room,
        playerId,
        action,
        signature,
      );
    }

    if (isSetupAction(action.type)) {
      throw new RuleError(
        "SETUP_ALREADY_COMPLETED",
        "箱女已经完成开局秘密设置。",
      );
    }

    if (
      room.status !== "playing" ||
      !room.game ||
      !room.board ||
      !room.story ||
      !room.powers
    ) {
      throw new RoomError("GAME_NOT_STARTED", "游戏尚未开始。");
    }

    if (room.game.phase === "GAME_OVER") {
      throw new RuleError("GAME_OVER", "游戏已经结束，不能继续改变状态。");
    }

    if (
      room.story.pendingPeek &&
      action.type !== "shadow.take" &&
      action.type !== "shadow.leave"
    ) {
      throw new RuleError(
        "PEEK_DECISION_PENDING",
        "请先处理当前暗格的查看结果。",
      );
    }

    if (
      room.story.pendingSafe &&
      action.type !== "safe.attempt" &&
      action.type !== "turn.endVisitor"
    ) {
      throw new RuleError(
        "SAFE_DECISION_PENDING",
        "请先完成 Safe 组合尝试或结束本回合。",
      );
    }

    if (action.type === "item.useDangerous") {
      if (room.game.phase !== "VISITOR_MAIN_ACTION") {
        throw new RuleError(
          "INVALID_PHASE",
          "只有访客主动作阶段可以使用危险物品。",
        );
      }
      if (currentVisitorId(room.game) !== playerId) {
        throw new RuleError(
          "NOT_CURRENT_VISITOR",
          "只有当前访客可以使用危险物品。",
        );
      }
      if (room.board.mainActionUsed) {
        throw new RuleError(
          "MAIN_ACTION_ALREADY_USED",
          "本回合的主动作已经使用。",
        );
      }

      const nextBoard = structuredClone(room.board);
      const nextStory = structuredClone(room.story);
      const plan = planDangerousItemUse(
        nextBoard,
        nextStory,
        playerId,
        action.itemId,
        action.shadowId,
      );
      const result = applyDangerousItemUse(nextStory, plan);
      nextBoard.mainActionUsed = true;
      let nextGame = room.game;
      let deathDiscarded: StoryTileSnapshot[] = [];

      if (result.outcome === "hako-defeated") {
        nextGame = visitorsWin(nextGame);
      } else if (result.outcome === "wrong-weakness") {
        const death = this.#turnVisitorIntoHakobitoState(
          nextGame,
          nextBoard,
          nextStory,
          playerId,
          action.shadowId,
        );
        nextGame = death.game;
        deathDiscarded = death.discarded;
        this.#requirePlayer(room, playerId).role = "hakobito";
        nextBoard.mainActionUsed = false;
      }

      Object.assign(room.board, nextBoard);
      Object.assign(room.story, nextStory);
      room.game = nextGame;
      if (nextGame.phase !== "VISITOR_MAIN_ACTION") {
        resetPeekState(room.story);
        resetHakoMoveState(room.story);
      }
      room.revision += 1;
      room.processedActions[action.actionId] = signature;
      const actorName = this.#requirePlayer(room, playerId).displayName;
      const targetNumber =
        action.shadowId.split("-shadow-")[1] ?? action.shadowId;
      this.#appendLog(
        room,
        `${actorName} 对 ${roomName(plan.targetRoomId)} 的 Shadow ${targetNumber} 使用了 ${plan.itemName}。`,
      );
      this.#appendLog(room, result.message);
      if (result.outcome === "not-hako") {
        this.#appendLog(
          room,
          `${plan.targetTileNames.join("、")} 与 ${plan.itemName} 已移出游戏，目标 Shadow 不补 Empty。`,
        );
      }
      if (result.outcome === "wrong-weakness") {
        if (deathDiscarded.length > 0) {
          this.#appendLog(
            room,
            `${actorName} 公开并移出剩余携带物：${deathDiscarded
              .map((tile) => tile.displayName)
              .join("、")}。`,
          );
        }
        this.#appendLog(
          room,
          `${actorName} 因错误使用弱点物品死亡，成为 Hakobito。`,
        );
      }
      this.#touch(room);
      return {
        snapshot: this.#snapshotFor(room, playerId),
        duplicate: false,
      };
    }

    if (
      action.type === "fireExtinguisher.use" ||
      action.type === "fireExtinguisher.decline"
    ) {
      if (room.game.phase !== "FIRE_EXTINGUISHER_RESPONSE") {
        throw new RuleError(
          "INVALID_PHASE",
          "当前没有等待处理的 Fire Extinguisher 声音响应。",
        );
      }
      const responderId = currentFireExtinguisherResponder(room.story);
      if (responderId !== playerId) {
        throw new RuleError(
          "NOT_CURRENT_FIRE_EXTINGUISHER_RESPONDER",
          "当前不是你响应 Fire Extinguisher 的时机。",
        );
      }

      const nextStory = structuredClone(room.story);
      if (action.type === "fireExtinguisher.use") {
        useFireExtinguisher(nextStory, playerId);
        room.game = cancelHakoTurnWithFireExtinguisher(
          room.game,
          this.#shuffleCards
            ? { shuffleCards: this.#shuffleCards }
            : {},
        );
        const nextVisitorId = currentVisitorId(room.game);
        recordFireExtinguisherResult(nextStory, nextVisitorId);
        Object.assign(room.story, nextStory);
        room.board.mainActionUsed = false;
        resetPeekState(room.story);
        resetHakoMoveState(room.story);
        this.#appendLog(
          room,
          "Fire Extinguisher 已移出游戏：箱女回合被取消，杂音系统重置，由发出声音的访客重新开始。",
        );
      } else {
        const allDeclined = declineFireExtinguisher(nextStory, playerId);
        Object.assign(room.story, nextStory);
        if (allDeclined) {
          room.board.mainActionUsed = false;
          resetPeekState(room.story);
          const phaseAfterInterrupt = this.#resolveP05AfterResponse(
            room,
            action.actionId,
          );
          if (phaseAfterInterrupt === "GAME_OVER") {
            this.#appendLog(room, "所有访客均已死亡，箱女获胜。");
          } else {
            room.game = enterHakoTurnAfterFireExtinguisher(room.game);
            this.#beginHakoTurn(room);
            this.#appendLog(
              room,
              "声音响应已放弃，箱女开始正常回合。",
            );
          }
        } else {
          this.#appendLog(
            room,
            "声音响应继续等待下一位合法持有者。",
          );
        }
      }
      room.revision += 1;
      room.processedActions[action.actionId] = signature;
      this.#touch(room);
      return {
        snapshot: this.#snapshotFor(room, playerId),
        duplicate: false,
      };
    }

    if (action.type === "visitor.move") {
      if (room.game.phase !== "VISITOR_MAIN_ACTION") {
        throw new RuleError(
          "INVALID_PHASE",
          "只有访客主动作阶段可以移动。",
        );
      }
      if (currentVisitorId(room.game) !== playerId) {
        throw new RuleError(
          "NOT_CURRENT_VISITOR",
          "只有当前访客可以移动。",
        );
      }
      // 移动只改变地图位置，不复制或改写杂音状态机。
      moveVisitor(
        room.board,
        playerId,
        action.roomId,
        blockedVisitorLinkIds(room.powers),
      );
      room.revision += 1;
      room.processedActions[action.actionId] = signature;
      this.#appendLog(
        room,
        `${this.#requirePlayer(room, playerId).displayName} 移动到了 ${roomName(action.roomId)}。`,
      );
      this.#touch(room);
      return {
        snapshot: this.#snapshotFor(room, playerId),
        duplicate: false,
      };
    }

    if (action.type === "hako.scream") {
      const { game, board, story, powers } = this.#requireStoryGame(room);
      this.#requireHakoPowerActor(game, playerId);
      if (!board.hakoRoomId) {
        throw new RuleError(
          "HAKO_START_NOT_READY",
          "箱女的秘密起始位置尚未设置。",
        );
      }
      const resolved = screamPower(
        powers,
        board.hakoRoomId,
        story.diaryTiles,
      );
      room.powers = resolved.state;
      room.revision += 1;
      room.processedActions[action.actionId] = signature;
      this.#appendLog(
        room,
        `箱女发出了 Scream，并公开指出自己在 ${resolved.result.roomName}。`,
      );
      this.#touch(room);
      return {
        snapshot: this.#snapshotFor(room, playerId),
        duplicate: false,
      };
    }

    if (action.type === "power.set") {
      const { game, powers } = this.#requireStoryGame(room);
      this.#requireHakoPowerActor(game, playerId);
      room.powers = setPowerCard(powers, action.cardId, action.slot);
      room.revision += 1;
      room.processedActions[action.actionId] = signature;
      this.#appendLog(room, "箱女设置了一张 Power。");
      this.#touch(room);
      return {
        snapshot: this.#snapshotFor(room, playerId),
        duplicate: false,
      };
    }

    if (action.type === "power.takeBack") {
      const { game, powers } = this.#requireStoryGame(room);
      this.#requireHakoPowerActor(game, playerId);
      room.powers = takeBackPowerCard(powers, action.cardId);
      room.revision += 1;
      room.processedActions[action.actionId] = signature;
      this.#appendLog(room, "箱女收回了一张已设置的 Power。");
      this.#touch(room);
      return {
        snapshot: this.#snapshotFor(room, playerId),
        duplicate: false,
      };
    }

    if (action.type === "power.activate") {
      const { game, board, story, powers } = this.#requireStoryGame(room);
      this.#requireHakoPowerActor(game, playerId);
      const unlockedCount = unlockedPowerIdsFromDiary(
        story.diaryTiles,
      ).length;
      const resolved = activatePowerCard(
        powers,
        board,
        action.cardId,
        action.doorLinkId,
        unlockedCount,
      );
      room.powers = resolved.state;
      room.revision += 1;
      room.processedActions[action.actionId] = signature;
      if (action.cardId === "P03") {
        const barrier = resolved.state.doorBarrier;
        if (barrier) {
          this.#appendLog(
            room,
            `Locked Door：Door Barrier 已放置在 ${roomName(barrier.fromRoomId)} ↔ ${roomName(barrier.toRoomId)}。`,
          );
        }
      } else {
        this.#appendLog(room, "箱女激活了一张已设置的 Power。");
      }
      this.#touch(room);
      return {
        snapshot: this.#snapshotFor(room, playerId),
        duplicate: false,
      };
    }

    if (action.type === "power.p04.resolve") {
      const { game, board, story, powers } = this.#requireStoryGame(room);
      this.#requireHakoPowerActor(game, playerId);
      if (
        !powers.currentTurn ||
        powers.currentTurn.currentSubPhase !== "POWER_ACTIVATE" ||
        powers.pendingP04?.stage !== "PENDING_P04_REARRANGE" ||
        powers.pendingP04.roomId !== action.roomId
      ) {
        throw new RuleError(
          "P04_PREVIEW_REQUIRED",
          "必须先由服务器完成所选房间的私有预览，才能提交 Moving Things。",
        );
      }

      const nextBoard = structuredClone(board);
      const nextStory = structuredClone(story);
      const nextPowers = structuredClone(powers);
      applyP04Rearrange(nextBoard, nextStory, {
        roomId: action.roomId,
        moves: action.moves,
        flipFaceDown: action.flipFaceDown,
      });
      const resolvedPowers = completeP04Resolution(nextPowers);

      Object.assign(room.board, nextBoard);
      Object.assign(room.story, nextStory);
      room.powers = resolvedPowers;
      room.revision += 1;
      room.processedActions[action.actionId] = signature;
      this.#appendLog(room, "箱女使用了 Moving Things。");
      this.#touch(room);
      return {
        snapshot: this.#snapshotFor(room, playerId),
        duplicate: false,
      };
    }

    if (action.type === "hako.advanceSubPhase") {
      const { game, story, powers } = this.#requireStoryGame(room);
      this.#requireHakoPowerActor(game, playerId);
      const turn = powers.currentTurn;
      if (!turn) {
        throw new RuleError(
          "POWER_TURN_NOT_ACTIVE",
          "当前没有箱女 Power 回合。",
        );
      }
      if (turn.currentSubPhase === "MOVE") {
        story.hakoMoveFinished = true;
      }
      room.powers = advancePowerSubPhase(
        powers,
        isAllHakobitoReady(story),
      );
      room.revision += 1;
      room.processedActions[action.actionId] = signature;
      this.#appendLog(room, "箱女推进了回合子阶段。");
      this.#touch(room);
      return {
        snapshot: this.#snapshotFor(room, playerId),
        duplicate: false,
      };
    }

    if (action.type === "hako.move") {
      if (room.game.phase !== "HAKO_TURN") {
        throw new RuleError(
          "INVALID_PHASE",
          "只有箱女回合可以执行秘密移动。",
        );
      }
      if (room.game.hakoOnnaId !== playerId) {
        throw new RuleError(
          "NOT_HAKO_ONNA",
          "只有箱女本人可以执行秘密移动。",
        );
      }
      if (
        !room.powers?.currentTurn ||
        room.powers.currentTurn.currentSubPhase !== "MOVE"
      ) {
        throw new RuleError(
          "INVALID_HAKO_SUB_PHASE",
          "只有 MOVE 子阶段可以执行秘密移动。",
        );
      }
      const rules = hakoMoveRules(room.powers);
      const legalRoomIds = this.#hakoLegalRoomIds(
        room.board,
        room.powers,
      );
      moveHakoOnna(room.board, room.story, {
        roomId: action.roomId,
        shadowId: action.shadowId,
        flipFaceDown: action.flipFaceDown,
      }, {
        legalRoomIds,
        moveLimit: rules.moveLimit,
      });
      room.revision += 1;
      room.processedActions[action.actionId] = signature;
      this.#appendLog(room, "箱女完成了秘密移动。");
      this.#touch(room);
      return {
        snapshot: this.#snapshotFor(room, playerId),
        duplicate: false,
      };
    }

    if (action.type === "hakobito.move") {
      if (room.game.phase !== "HAKO_TURN") {
        throw new RuleError(
          "INVALID_PHASE",
          "Hakobito 只能在箱女回合移动。",
        );
      }
      if (this.#requirePlayer(room, playerId).role !== "hakobito") {
        throw new RuleError(
          "NOT_HAKOBITO",
          "只有对应死亡玩家本人可以移动该 Hakobito。",
        );
      }
      if (
        !room.powers?.currentTurn ||
        room.powers.currentTurn.currentSubPhase !== "MOVE"
      ) {
        throw new RuleError(
          "INVALID_HAKO_SUB_PHASE",
          "Hakobito 只能在 MOVE 子阶段行动。",
        );
      }
      moveHakobito(room.board, room.story, playerId, {
        roomId: action.roomId,
        shadowId: action.shadowId,
        flipFaceDown: action.flipFaceDown,
      });
      room.powers = syncHakoMoveCompletion(
        room.powers,
        isAllHakobitoReady(room.story),
      );
      room.revision += 1;
      room.processedActions[action.actionId] = signature;
      this.#appendLog(room, "一名 Hakobito 完成了秘密移动。");
      this.#touch(room);
      return {
        snapshot: this.#snapshotFor(room, playerId),
        duplicate: false,
      };
    }

    if (action.type === "hakobito.finish") {
      if (room.game.phase !== "HAKO_TURN") {
        throw new RuleError(
          "INVALID_PHASE",
          "Hakobito 只能在箱女回合完成行动。",
        );
      }
      if (this.#requirePlayer(room, playerId).role !== "hakobito") {
        throw new RuleError(
          "NOT_HAKOBITO",
          "只有对应死亡玩家本人可以结束 Hakobito 行动。",
        );
      }
      if (
        !room.powers?.currentTurn ||
        room.powers.currentTurn.currentSubPhase !== "MOVE"
      ) {
        throw new RuleError(
          "INVALID_HAKO_SUB_PHASE",
          "Hakobito 只能在 MOVE 子阶段完成行动。",
        );
      }
      finishHakobitoTurn(room.story, playerId);
      room.powers = syncHakoMoveCompletion(
        room.powers,
        isAllHakobitoReady(room.story),
      );
      room.revision += 1;
      room.processedActions[action.actionId] = signature;
      this.#appendLog(room, "一名 Hakobito 本轮不移动。");
      this.#touch(room);
      return {
        snapshot: this.#snapshotFor(room, playerId),
        duplicate: false,
      };
    }

    if (action.type === "safe.attempt") {
      if (room.game.phase !== "VISITOR_MAIN_ACTION") {
        throw new RuleError(
          "INVALID_PHASE",
          "只有访客主动作阶段查看 Safe 后才能尝试组合。",
        );
      }
      if (currentVisitorId(room.game) !== playerId) {
        throw new RuleError(
          "NOT_CURRENT_VISITOR",
          "只有当前访客可以尝试 Safe 组合。",
        );
      }
      const pending = safeAttemptView(room.story, playerId);
      if (!pending) {
        throw new RuleError(
          "NO_PENDING_SAFE",
          "只有在查看 Safe 后才可以尝试组合。",
        );
      }
      const currentRoomId = room.board.positions[playerId];
      const shadow = room.board.shadowSlots.find(
        (candidate) => candidate.shadowId === pending.shadowId,
      );
      if (
        !shadow ||
        !currentRoomId ||
        shadow.roomId !== currentRoomId ||
        action.shadowId !== pending.shadowId
      ) {
        throw new RuleError(
          "SAFE_NOT_IN_ROOM",
          "只能尝试自己当前房间中刚查看的 Safe。",
        );
      }
      const resolution = attemptSafe(
        room.story,
        playerId,
        action.shadowId,
        action.numbers,
      );
      room.revision += 1;
      room.processedActions[action.actionId] = signature;
      this.#appendLog(
        room,
        resolution.correct
          ? `${this.#requirePlayer(room, playerId).displayName} 打开了安全箱并取得 Key Ring。`
          : `${this.#requirePlayer(room, playerId).displayName} 的密码尝试失败，本回合结束。`,
      );
      this.#touch(room);
      return {
        snapshot: this.#snapshotFor(room, playerId),
        duplicate: false,
      };
    }

    if (action.type === "shadow.peek") {
      if (room.game.phase !== "VISITOR_MAIN_ACTION") {
        throw new RuleError(
          "INVALID_PHASE",
          "只有访客主动作阶段可以查看暗格。",
        );
      }
      if (currentVisitorId(room.game) !== playerId) {
        throw new RuleError(
          "NOT_CURRENT_VISITOR",
          "只有当前访客可以查看暗格。",
        );
      }
      if (room.board.mainActionUsed) {
        throw new RuleError(
          "MAIN_ACTION_ALREADY_USED",
          "本回合的主动作已经使用。",
        );
      }
      const currentRoomId = room.board.positions[playerId];
      const shadow = room.board.shadowSlots.find(
        (candidate) => candidate.shadowId === action.shadowId,
      );
      if (!shadow || shadow.roomId !== currentRoomId) {
        throw new RuleError(
          "SHADOW_NOT_IN_ROOM",
          "只能查看自己当前房间里的暗格。",
        );
      }
      // Peek 结果只保存在调查者个人状态中，公开日志不包含板块内容。
      const result = peekShadow(
        room.story,
        action.shadowId,
        playerId,
      );
      room.board.mainActionUsed = true;
      room.revision += 1;
      room.processedActions[action.actionId] = signature;
      this.#appendLog(
        room,
        `${this.#requirePlayer(room, playerId).displayName} 查看了${roomName(shadow.roomId)}的一个暗格。`,
      );
      if (result.outcome === "hazard") {
        this.#turnVisitorIntoHakobito(
          room,
          playerId,
          action.shadowId,
        );
      } else if (result.outcome === "visitors-win") {
        room.game = visitorsWin(room.game);
        this.#appendLog(
          room,
          `${this.#requirePlayer(room, playerId).displayName} 触发了访客胜利条件，访客阵营获胜。`,
        );
      }
      this.#touch(room);
      return {
        snapshot: this.#snapshotFor(room, playerId),
        duplicate: false,
      };
    }

    if (
      action.type === "shadow.take" ||
      action.type === "shadow.leave"
    ) {
      if (room.game.phase !== "VISITOR_MAIN_ACTION") {
        throw new RuleError(
          "INVALID_PHASE",
          "当前阶段不能处理暗格结果。",
        );
      }
      if (currentVisitorId(room.game) !== playerId) {
        throw new RuleError(
          "NOT_CURRENT_VISITOR",
          "只有当前访客可以处理暗格结果。",
        );
      }
      // 可携带板块在玩家做出明确选择前不能结束回合。
      resolvePendingPeek(
        room.story,
        playerId,
        action.type === "shadow.take",
      );
      room.revision += 1;
      room.processedActions[action.actionId] = signature;
      this.#appendLog(
        room,
        action.type === "shadow.take"
          ? `${this.#requirePlayer(room, playerId).displayName} 拿走了一个调查板块。`
          : `${this.#requirePlayer(room, playerId).displayName} 将一个调查板块留在原处。`,
      );
      this.#touch(room);
      return {
        snapshot: this.#snapshotFor(room, playerId),
        duplicate: false,
      };
    }

    if (
      action.type === "turn.endHakoOnna" &&
      !isAllHakobitoReady(room.story)
    ) {
      throw new RuleError(
        "HAKOBITO_ACTION_PENDING",
        "仍有 Hakobito 未完成本回合行动。",
      );
    }

    if (
      action.type === "turn.endHakoOnna" &&
      room.powers?.currentTurn?.currentSubPhase !== "HAKO_TURN_END"
    ) {
      throw new RuleError(
        "INVALID_HAKO_SUB_PHASE",
        "必须依次完成 Scream、Set Power、Activate Power 和 Move 后才能结束箱女回合。",
      );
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
      default:
        throw new RuleError(
          "SETUP_ACTION_PENDING",
          "箱女尚未完成当前秘密设置步骤。",
        );
    }

    const previousPhase = room.game.phase;
    room.game = result.state;
    if (!result.duplicate) {
      if (room.game.phase === "FIRE_EXTINGUISHER_RESPONSE") {
        room.story.powerInterrupt = null;
        this.#openFireExtinguisherResponse(room, action.actionId);
      }
      if (
        room.game.phase === "HAKO_TURN" &&
        previousPhase !== "HAKO_TURN"
      ) {
        this.#beginHakoTurn(room);
      } else if (room.game.phase !== "HAKO_TURN") {
        if (
          previousPhase === "HAKO_TURN" &&
          room.powers?.currentTurn
        ) {
          room.powers = finishPowerTurn(room.powers);
        }
        resetHakoMoveState(room.story);
      }
      if (result.state.phase !== "VISITOR_MAIN_ACTION") {
        room.board.mainActionUsed = false;
        resetPeekState(room.story);
      } else if (previousPhase !== "VISITOR_MAIN_ACTION") {
        room.board.mainActionUsed = false;
      }
      room.revision += 1;
      room.processedActions[action.actionId] = signature;
      this.#appendGameEvents(room, playerId, result.events);
      this.#touch(room);
    }

    return {
      snapshot: this.#snapshotFor(room, playerId),
      duplicate: result.duplicate,
    };
  }

  #performSetupAction(
    room: RoomRecord,
    playerId: string,
    action: GameActionPayload,
    signature: string,
  ): ActionResult {
    if (!room.game || !room.board || !room.story || !room.powers) {
      throw new RoomError("GAME_NOT_STARTED", "游戏尚未开始。");
    }
    if (room.game.hakoOnnaId !== playerId) {
      throw new RuleError(
        "NOT_HAKO_ONNA",
        "只有箱女本人可以完成秘密布置。",
      );
    }
    const currentPhase = determineSetupPhase(room.story, room.powers);
    if (!currentPhase) {
      throw new RuleError(
        "SETUP_ALREADY_COMPLETED",
        "箱女已经完成开局秘密设置。",
      );
    }

    const nextBoard = structuredClone(room.board);
    const nextStory = structuredClone(room.story);
    const nextPowers = structuredClone(room.powers);

    switch (action.type) {
      case "setup.safeCombination":
        requireSetupPhase(currentPhase, "SAFE_COMBINATION");
        chooseSafeCombination(nextStory, action.numbers);
        break;
      case "setup.weakness":
        requireSetupPhase(currentPhase, "WEAKNESS");
        if (this.#shuffleStoryTiles) {
          chooseWeakness(
            nextStory,
            nextBoard,
            action.weaknessTileId,
            this.#shuffleStoryTiles,
          );
        } else {
          chooseWeakness(
            nextStory,
            nextBoard,
            action.weaknessTileId,
          );
        }
        break;
      case "setup.bones":
        requireSetupPhase(currentPhase, "BONES");
        placeBones(nextStory, nextBoard, action.shadowId);
        break;
      case "setup.hakoStart.choose":
        requireSetupPhase(currentPhase, "HAKO_START");
        placeHakoStart(
          nextBoard,
          nextStory,
          action.roomId,
          action.shadowId,
          action.tileId,
        );
        break;
      case "setup.initialPower":
        requireSetupPhase(currentPhase, "INITIAL_POWER");
        Object.assign(
          nextPowers,
          this.#shufflePowers
            ? chooseInitialPower(
                nextPowers,
                action.cardId,
                this.#shufflePowers,
              )
            : chooseInitialPower(nextPowers, action.cardId),
        );
        break;
      default:
        throw new RuleError(
          "SETUP_ACTION_PENDING",
          "箱女尚未完成当前秘密设置步骤。",
        );
    }

    const nextPhase = determineSetupPhase(nextStory, nextPowers);
    Object.assign(room.board, nextBoard);
    Object.assign(room.story, nextStory);
    room.powers = nextPowers;
    room.status = nextPhase ? "setup" : "playing";
    room.revision += 1;
    room.processedActions[action.actionId] = signature;
    if (!nextPhase) {
      this.#appendLog(
        room,
        "箱女已完成秘密布置，游戏开始。",
      );
    }
    this.#touch(room);
    return {
      snapshot: this.#snapshotFor(room, playerId),
      duplicate: false,
    };
  }

  previewHakoStart(
    roomCode: string,
    playerId: string,
    roomId: string,
  ): HakoStartPreview {
    const room = this.#requireRoom(roomCode);
    this.#requirePlayer(room, playerId);
    if (
      room.status !== "setup" ||
      !room.game ||
      !room.board ||
      !room.story
    ) {
      throw new RuleError(
        "HAKO_START_NOT_PENDING",
        "当前没有等待处理的箱女起始位置设置。",
      );
    }
    if (room.game.hakoOnnaId !== playerId) {
      throw new RuleError(
        "NOT_HAKO_ONNA",
        "只有箱女本人可以查看起始房间的板块。",
      );
    }
    if (
      !room.powers ||
      determineSetupPhase(room.story, room.powers) !== "HAKO_START"
    ) {
      throw new RuleError(
        "INVALID_SETUP_SUBPHASE",
        "当前不是箱女起始位置设置步骤。",
      );
    }
    return createHakoStartPreview(room.board, room.story, roomId);
  }

  previewHakoMove(
    roomCode: string,
    playerId: string,
    roomId: string,
  ): HakoMovePreview {
    const room = this.#requireRoom(roomCode);
    this.#requirePlayer(room, playerId);
    const { game, board, story, powers } = this.#requireStoryGame(room);
    if (game.phase !== "HAKO_TURN") {
      throw new RuleError(
        "INVALID_PHASE",
        "只有箱女回合可以预览移动目标。",
      );
    }
    if (game.hakoOnnaId !== playerId) {
      throw new RuleError(
        "NOT_HAKO_ONNA",
        "只有箱女本人可以查看目标房间的 Shadow。",
      );
    }
    if (
      !powers.currentTurn ||
      powers.currentTurn.currentSubPhase !== "MOVE"
    ) {
      throw new RuleError(
        "INVALID_HAKO_SUB_PHASE",
        "只有 MOVE 子阶段可以预览移动目标。",
      );
    }
    const rules = hakoMoveRules(powers);
    if (
      story.hakoMoveFinished ||
      story.hakoMovesUsed >= rules.moveLimit
    ) {
      throw new RuleError(
        "HAKO_MOVE_ALREADY_USED",
        "本次箱女回合的移动次数已经用完。",
      );
    }
    const preview = createHakoMovePreview(
      board,
      story,
      roomId,
      this.#hakoLegalRoomIds(board, powers),
    );
    setHakoPreviewRoom(story, roomId);
    this.#touch(room);
    return preview;
  }

  cancelHakoMovePreview(roomCode: string, playerId: string): null {
    const room = this.#requireRoom(roomCode);
    this.#requirePlayer(room, playerId);
    const { game, story, powers } = this.#requireStoryGame(room);
    if (game.phase !== "HAKO_TURN" || game.hakoOnnaId !== playerId) {
      throw new RuleError(
        "NOT_HAKO_ONNA",
        "只有箱女本人可以在箱女回合取消移动预览。",
      );
    }
    if (
      !powers.currentTurn ||
      powers.currentTurn.currentSubPhase !== "MOVE"
    ) {
      throw new RuleError(
        "INVALID_HAKO_SUB_PHASE",
        "只有 MOVE 子阶段可以取消移动预览。",
      );
    }
    clearHakoPreview(story);
    this.#touch(room);
    return null;
  }

  previewP04Room(
    roomCode: string,
    playerId: string,
    roomId: string,
  ): P04RoomPreview {
    const room = this.#requireRoom(roomCode);
    this.#requirePlayer(room, playerId);
    const { game, board, story, powers } = this.#requireStoryGame(room);
    this.#requireHakoPowerActor(game, playerId);
    if (
      !powers.currentTurn ||
      powers.currentTurn.currentSubPhase !== "POWER_ACTIVATE" ||
      !powers.pendingP04
    ) {
      throw new RuleError(
        "P04_NOT_PENDING",
        "当前没有等待查看房间的 Moving Things 效果。",
      );
    }
    const preview = createP04RoomPreview(board, story, roomId);
    room.powers = setP04PreviewRoom(powers, roomId);
    this.#touch(room);
    return preview;
  }

  cancelP04Preview(roomCode: string, playerId: string): null {
    const room = this.#requireRoom(roomCode);
    this.#requirePlayer(room, playerId);
    const { game, powers } = this.#requireStoryGame(room);
    this.#requireHakoPowerActor(game, playerId);
    if (
      !powers.currentTurn ||
      powers.currentTurn.currentSubPhase !== "POWER_ACTIVATE" ||
      powers.pendingP04?.stage !== "PENDING_P04_REARRANGE"
    ) {
      throw new RuleError(
        "P04_NOT_PENDING",
        "当前没有可取消的 Moving Things 房间预览。",
      );
    }
    room.powers = clearP04PreviewRoom(powers);
    this.#touch(room);
    return null;
  }

  previewHakobitoMove(
    roomCode: string,
    playerId: string,
    roomId: string,
  ): HakobitoMovePreview {
    const room = this.#requireRoom(roomCode);
    this.#requirePlayer(room, playerId);
    const { game, board, story, powers } = this.#requireStoryGame(room);
    if (game.phase !== "HAKO_TURN") {
      throw new RuleError(
        "INVALID_PHASE",
        "Hakobito 只能在箱女回合预览移动目标。",
      );
    }
    if (this.#requirePlayer(room, playerId).role !== "hakobito") {
      throw new RuleError(
        "NOT_HAKOBITO",
        "只有对应死亡玩家本人可以查看 Hakobito 的预览。",
      );
    }
    if (
      !powers.currentTurn ||
      powers.currentTurn.currentSubPhase !== "MOVE"
    ) {
      throw new RuleError(
        "INVALID_HAKO_SUB_PHASE",
        "Hakobito 只能在 MOVE 子阶段预览移动目标。",
      );
    }
    const record = story.hakobitoByPlayer[playerId];
    if (!record) {
      throw new RuleError(
        "NOT_HAKOBITO",
        "该玩家没有可控制的 Hakobito。",
      );
    }
    if (record.moveUsed || record.ready) {
      throw new RuleError(
        "HAKOBITO_ACTION_COMPLETE",
        "本次箱女回合的 Hakobito 行动已经完成。",
      );
    }
    const preview = createHakobitoMovePreview(
      board,
      story,
      playerId,
      roomId,
    );
    setHakobitoPreviewRoom(story, playerId, roomId);
    this.#touch(room);
    return preview;
  }

  cancelHakobitoMovePreview(roomCode: string, playerId: string): null {
    const room = this.#requireRoom(roomCode);
    this.#requirePlayer(room, playerId);
    const { game, story, powers } = this.#requireStoryGame(room);
    if (
      game.phase !== "HAKO_TURN" ||
      this.#requirePlayer(room, playerId).role !== "hakobito"
    ) {
      throw new RuleError(
        "NOT_HAKOBITO",
        "只有对应死亡玩家本人可以取消 Hakobito 预览。",
      );
    }
    if (
      !powers.currentTurn ||
      powers.currentTurn.currentSubPhase !== "MOVE"
    ) {
      throw new RuleError(
        "INVALID_HAKO_SUB_PHASE",
        "Hakobito 只能在 MOVE 子阶段取消预览。",
      );
    }
    clearHakobitoPreview(story, playerId);
    this.#touch(room);
    return null;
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

  #openFireExtinguisherResponse(
    room: RoomRecord,
    resolvedByActionId: string,
  ): void {
    if (
      !room.game ||
      !room.story ||
      room.game.phase !== "FIRE_EXTINGUISHER_RESPONSE"
    ) {
      return;
    }
    const orderedVisitors = [
      ...room.game.visitorOrder.slice(room.game.currentVisitorIndex),
      ...room.game.visitorOrder.slice(0, room.game.currentVisitorIndex),
    ];
    const responderIds = orderedVisitors.filter((candidateId) => {
      const player = room.players.find(
        (candidate) => candidate.id === candidateId,
      );
      return (
        player?.role === "visitor" &&
        (room.story?.carried[candidateId] ?? []).includes(
          FIRE_EXTINGUISHER_TILE_ID,
        )
      );
    });
    const pending = openFireExtinguisherResponse(
      room.story,
      responderIds,
    );
    if (pending) {
      this.#appendLog(
        room,
        "访客发出了声音，等待 Fire Extinguisher 响应。",
      );
      return;
    }

    const phaseAfterInterrupt = this.#resolveP05AfterResponse(
      room,
      resolvedByActionId,
    );
    if (phaseAfterInterrupt === "GAME_OVER") {
      this.#appendLog(room, "所有访客均已死亡，箱女获胜。");
      return;
    }
    room.game = enterHakoTurnAfterFireExtinguisher(room.game);
    this.#beginHakoTurn(room);
    this.#appendLog(
      room,
      "没有可用的 Fire Extinguisher，箱女开始正常回合。",
    );
  }

  #resolveP05AfterResponse(
    room: RoomRecord,
    resolvedByActionId: string,
  ): NoiseGameState["phase"] {
    if (!room.game || !room.board || !room.story || !room.powers) {
      throw new RoomError("GAME_NOT_STARTED", "游戏尚未开始。");
    }
    const resolution = resolveP05PowerInterrupt({
      game: room.game,
      board: room.board,
      story: room.story,
      powers: room.powers,
      resolvedByActionId,
    });
    if (!resolution) {
      return room.game.phase;
    }

    Object.assign(room.board, resolution.board);
    Object.assign(room.story, resolution.story);
    room.game = resolution.game;
    room.board.mainActionUsed = false;
    resetPeekState(room.story);
    resetHakoMoveState(room.story);

    for (const victim of resolution.result.victims) {
      this.#requirePlayer(room, victim.playerId).role = "hakobito";
      const player = this.#requirePlayer(room, victim.playerId);
      if (victim.discardedTiles.length > 0) {
        this.#appendLog(
          room,
          `${player.displayName} 公开并移出全部物品：${victim.discardedTiles
            .map((tile) => tile.displayName)
            .join("、")}。`,
        );
      }
      this.#appendLog(
        room,
        `${player.displayName} 因 I'm Behind You 死亡，成为 Hakobito。`,
      );
    }
    for (const enemy of resolution.result.revealedEnemies) {
      this.#appendLog(
        room,
        `I'm Behind You 向访客揭示：${enemy.tile.displayName}（${enemy.roomName}），随后翻回背面。`,
      );
    }
    this.#appendLog(room, resolution.result.message);
    return room.game.phase;
  }

  #beginHakoTurn(room: RoomRecord): void {
    if (!room.story || !room.powers || !room.board) {
      throw new RoomError("GAME_NOT_STARTED", "游戏尚未开始。");
    }
    if (room.powers.currentTurn) {
      return;
    }
    const begun = beginHakoPowerTurn(room.powers);
    room.powers = begun.state;
    resetHakoMoveState(room.story);
    room.board.mainActionUsed = false;
    if (begun.removedBarrier) {
      this.#appendLog(
        room,
        `下一次箱女回合开始，${roomName(begun.removedBarrier.fromRoomId)} ↔ ${roomName(begun.removedBarrier.toRoomId)} 的 Door Barrier 已移除。`,
      );
    }
  }

  /**
   * 仅供既有测试夹具使用。生产房间始终逐步等待箱女提交 actionId。
   */
  #completeSetupForTests(room: RoomRecord): void {
    if (!room.board || !room.story || !room.powers) {
      throw new RoomError("GAME_NOT_STARTED", "游戏尚未开始。");
    }
    if (room.story.safeCombination.length === 0) {
      chooseSafeCombination(room.story, [1, 2, 3]);
    }
    if (!room.story.weaknessTileId) {
      if (this.#shuffleStoryTiles) {
        chooseWeakness(
          room.story,
          room.board,
          "ST-WEAKNESS-01",
          this.#shuffleStoryTiles,
        );
      } else {
        chooseWeakness(
          room.story,
          room.board,
          "ST-WEAKNESS-01",
        );
      }
    }
    if (!room.story.bonesShadowId) {
      const candidates = bonesCandidateSlots(room.board, room.story);
      const target =
        candidates.find(
          (slot) => (room.story?.slots[slot.shadowId]?.length ?? 0) === 0,
        ) ?? candidates[0];
      if (!target) {
        throw new RoomError(
          "BONES_SELECTION_MISSING",
          "无法为测试夹具找到合法的 Bones 目标。",
        );
      }
      placeBones(room.story, room.board, target.shadowId);
    }
    if (!room.story.hakoShadowId) {
      for (const roomId of HAKO_START_ROOM_IDS) {
        for (const shadow of room.board.shadowSlots.filter(
          (slot) => slot.roomId === roomId,
        )) {
          const tileId = room.story.slots[shadow.shadowId]?.find(
            (candidate) => !candidate.startsWith("ST-EMPTY-"),
          );
          if (tileId) {
            placeHakoStart(
              room.board,
              room.story,
              roomId,
              shadow.shadowId,
              tileId,
            );
            break;
          }
        }
        if (room.story.hakoShadowId) {
          break;
        }
      }
    }
    if (!room.story.hakoShadowId) {
      throw new RoomError(
        "HAKO_START_SELECTION_MISSING",
        "无法为测试夹具找到合法的箱女起始板块。",
      );
    }
    if (room.powers.pendingInitialPower) {
      const cardId = room.powers.pendingInitialPower.find(
        (candidate) => candidate !== "P04",
      );
      if (!cardId) {
        throw new RoomError(
          "INITIAL_POWER_SELECTION_MISSING",
          "初始 Power 候选没有合法选择。",
        );
      }
      const selected = this.#shufflePowers
        ? chooseInitialPower(
            room.powers,
            cardId,
            this.#shufflePowers,
          )
        : chooseInitialPower(room.powers, cardId);
      room.powers = selected;
    }
  }

  #requireHakoPowerActor(
    game: NoiseGameState,
    playerId: string,
  ): void {
    if (game.phase !== "HAKO_TURN") {
      throw new RuleError(
        "INVALID_PHASE",
        "只有箱女回合可以操作 Power。",
      );
    }
    if (game.hakoOnnaId !== playerId) {
      throw new RuleError(
        "NOT_HAKO_ONNA",
        "只有箱女本人可以操作 Scream 和 Power。",
      );
    }
  }

  #hakoLegalRoomIds(
    board: BoardState,
    powers: PowerState,
  ): string[] {
    if (!board.hakoRoomId) {
      throw new RuleError(
        "HAKO_START_NOT_READY",
        "箱女的秘密起始位置尚未设置。",
      );
    }
    const rules = hakoMoveRules(powers);
    return rules.canMoveToAnyRoomOnFloor
      ? roomIdsForFloor(board, board.hakoRoomId)
      : connectedRoomIds(board, board.hakoRoomId);
  }

  #turnVisitorIntoHakobito(
    room: RoomRecord,
    playerId: string,
    deathShadowId: string,
  ): void {
    if (!room.game || !room.board || !room.story) {
      throw new RoomError("GAME_NOT_STARTED", "游戏尚未开始。");
    }
    const player = this.#requirePlayer(room, playerId);
    const death = this.#turnVisitorIntoHakobitoState(
      room.game,
      room.board,
      room.story,
      playerId,
      deathShadowId,
    );
    room.game = death.game;
    const discarded = death.discarded;
    player.role = "hakobito";
    if (discarded.length > 0) {
      this.#appendLog(
        room,
        `${player.displayName} 公开并移出全部物品：${discarded
          .map((tile) => tile.displayName)
          .join("、")}。`,
      );
    }
    delete room.board.positions[playerId];
    room.board.mainActionUsed = false;
    this.#appendLog(
      room,
      `${player.displayName} 发现了箱女并死亡，成为 Hakobito。`,
    );
    if (room.game.phase === "GAME_OVER") {
      this.#appendLog(room, "所有访客均已死亡，箱女获胜。");
    }
  }

  /**
   * 在给定状态上完成同一套死亡转换。调用方可以传入副本，
   * 从而保证危险物品失败时不会留下半结算结果。
   */
  #turnVisitorIntoHakobitoState(
    game: NoiseGameState,
    board: BoardState,
    story: StoryState,
    playerId: string,
    deathShadowId: string,
  ): {
    game: NoiseGameState;
    discarded: StoryTileSnapshot[];
  } {
    const discarded = discardCarriedTiles(story, playerId);
    story.pendingSafe = null;
    createHakobitoFromDeath(board, story, playerId, deathShadowId);
    delete board.positions[playerId];
    board.mainActionUsed = false;
    return {
      game: eliminateVisitor(game, playerId),
      discarded,
    };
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
          revision: 0,
          players: [],
          game: null,
          board: null,
          story: null,
          powers: null,
          processedActions: {},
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

  #requireStoryGame(room: RoomRecord): {
    game: NoiseGameState;
    board: BoardState;
    story: StoryState;
    powers: PowerState;
  } {
    if (
      room.status !== "playing" ||
      !room.game ||
      !room.board ||
      !room.story ||
      !room.powers
    ) {
      throw new RoomError("GAME_NOT_STARTED", "游戏尚未开始。");
    }
    return {
      game: room.game,
      board: room.board,
      story: room.story,
      powers: room.powers,
    };
  }

  #snapshotFor(room: RoomRecord, viewerId: string): RoomSnapshot {
    const viewer = this.#requirePlayer(room, viewerId);
    const isSetup = room.status === "setup";
    const setupPhase =
      isSetup && room.story && room.powers
        ? determineSetupPhase(room.story, room.powers)
        : null;
    const game =
      !isSetup && room.game ? publicNoiseView(room.game) : null;
    const viewerHakobitoState =
      room.board && room.story && room.game?.phase === "HAKO_TURN"
        ? hakobitoTurnView(
            room.board,
            room.story,
            viewerId,
            room.powers?.currentTurn?.currentSubPhase === "MOVE",
          )
        : null;
    const fireResponderId =
      room.story && room.game?.phase === "FIRE_EXTINGUISHER_RESPONSE"
        ? currentFireExtinguisherResponder(room.story)
        : null;
    const canAct = isSetup
      ? viewer.role === "hako-onna" && setupPhase !== null
      : game?.phase !== "GAME_OVER" &&
        (game?.actorId === viewerId ||
          fireResponderId === viewerId ||
          (viewerHakobitoState?.allowedActions.length ?? 0) > 0);
    let board: PublicBoardView | null = null;
    let pendingPeek: PeekResultView | null = null;
    let lastPeek: PeekResultView | null = null;
    let yourTiles: StoryTileSnapshot[] = [];
    let yourItems: StoryTileSnapshot[] = [];
    let safeAttempt: SafeAttemptView | null = null;
    let dangerousTargets: RoomSnapshot["dangerousItemTargets"] = [];
    let lastDangerousResult: DangerousItemUseResultView | null = null;
    let fireExtinguisherResponse: FireExtinguisherResponseView | null =
      null;
    let lastFireExtinguisherResult: FireExtinguisherResultView | null =
      room.story?.fireExtinguisherResult ?? null;
    const lastPowerInterruptResult: PowerInterruptResultView | null =
      room.story?.powerInterrupt?.status === "resolved"
        ? room.story.powerInterrupt.result
        : null;
    let hakoState: HakoTurnView | null = null;
    let hakobitoState: HakobitoTurnView | null = null;
    let powerTable = !isSetup && room.powers
      ? publicPowerTableView(room.powers)
      : null;
    let lastScream = !isSetup && room.powers
      ? publicScreamView(room.powers)
      : null;
    let setup: SetupView | null = null;
    // 同一份房间状态按查看者重新裁剪，隐藏内容和动作权限不共享。
    if (room.board && room.game && room.story) {
      const pending = room.story.pendingPeek !== null;
      const pendingSafe = room.story.pendingSafe !== null;
      const moves =
        !isSetup &&
        canAct &&
        room.game.phase === "VISITOR_MAIN_ACTION" &&
        !pending &&
        !pendingSafe &&
        !room.board.mainActionUsed
          ? availableMoves(
              room.board,
              viewerId,
              room.powers ? blockedVisitorLinkIds(room.powers) : [],
            )
          : [];
      const canPeek =
        !isSetup &&
        canAct &&
        room.game.phase === "VISITOR_MAIN_ACTION" &&
        !pending &&
        !pendingSafe &&
        !room.board.mainActionUsed;
      if (game && canAct && room.game.phase === "VISITOR_MAIN_ACTION") {
        if (pending) {
          game.allowedActions = ["shadow.take", "shadow.leave"];
        } else if (pendingSafe) {
          game.allowedActions = ["safe.attempt", "turn.endVisitor"];
        } else if (!room.board.mainActionUsed) {
          game.allowedActions = [
            ...(moves.length > 0 ? ["visitor.move"] : []),
            ...(shadowSlotsForRoom(
              room.board,
              room.board.positions[viewerId] ?? "",
            ).some(
              (slot) =>
                (room.story?.slots[slot.shadowId]?.length ?? 0) > 0,
            )
              ? ["shadow.peek"]
              : []),
          ];
        } else {
          game.allowedActions = ["turn.endVisitor"];
        }
      } else if (
        game &&
        canAct &&
        room.game.phase === "HAKO_TURN" &&
        room.game.hakoOnnaId === viewerId
      ) {
        const powers = room.powers!;
        const rules = hakoMoveRules(powers);
        const base = hakoTurnView(room.board, room.story, {
          legalRoomIds: this.#hakoLegalRoomIds(room.board, powers),
          moveLimit: rules.moveLimit,
        });
        const power = hakoPowerTurnView(
          powers,
          room.board,
          room.story.diaryTiles,
          base.allHakobitoReady,
        );
        const contextActions: string[] = [];
        if (power.pendingP04) {
          contextActions.push("power.p04.preview");
          if (power.pendingP04.stage === "PENDING_P04_REARRANGE") {
            contextActions.push("power.p04.resolve");
          }
        } else {
          switch (power.currentSubPhase) {
            case "SCREAM":
              contextActions.push("hako.scream", "hako.advanceSubPhase");
              break;
            case "POWER_SET":
              contextActions.push(
                "power.set",
                "power.takeBack",
                "hako.advanceSubPhase",
              );
              break;
            case "POWER_ACTIVATE":
              contextActions.push("power.activate", "hako.advanceSubPhase");
              break;
            case "MOVE":
              if (!base.hakoMoveFinished) {
                if (base.canMove) {
                  contextActions.push("hako.move.preview", "hako.move");
                }
                contextActions.push("hako.advanceSubPhase");
              }
              break;
            case "HAKO_TURN_END":
              if (base.allHakobitoReady) {
                contextActions.push("turn.endHakoOnna");
              }
              break;
          }
        }
        hakoState = {
          ...base,
          power,
          p04Preview:
            powers.pendingP04?.stage === "PENDING_P04_REARRANGE" &&
            powers.pendingP04.roomId
              ? createP04RoomPreview(
                  room.board,
                  room.story,
                  powers.pendingP04.roomId,
                )
              : null,
          allowedActions: contextActions,
        };
        game.allowedActions = [...hakoState.allowedActions];
      } else if (
        game &&
        canAct &&
        room.game.phase === "HAKO_TURN" &&
        viewerHakobitoState
      ) {
        hakobitoState = viewerHakobitoState;
        game.allowedActions = [...hakobitoState.allowedActions];
      }
      if (
        room.game.phase === "HAKO_TURN" &&
        viewer.role === "hakobito"
      ) {
        hakobitoState = viewerHakobitoState;
      }
      board = {
        tiles: publicBoardTiles(room.board.tiles),
        rooms: publicBoardRooms(),
        links: boardLinks(room.board),
        occupants: Object.entries(room.board.positions).flatMap(
          ([playerId, roomId]) => {
            const player = room.players.find(
              (candidate) => candidate.id === playerId,
            );
            return player?.role === "visitor"
              ? [
                  {
                    playerId,
                    displayName: player.displayName,
                    roomId,
                  },
                ]
              : [];
          },
        ),
        availableMoves: moves,
        shadows: publicShadows(
          room.board,
          room.story,
          viewerId,
          canPeek,
        ),
        currentRoomId: room.board.positions[viewerId] ?? null,
        mainActionUsed: room.board.mainActionUsed,
      };
      pendingPeek = pendingPeekView(room.story, viewerId);
      lastPeek = lastPeekView(room.story, viewerId);
      yourTiles = carriedTiles(room.story, viewerId);
      yourItems = carriedItems(room.story, viewerId);
      safeAttempt = safeAttemptView(room.story, viewerId);
      lastDangerousResult = lastDangerousItemUse(room.story, viewerId);
      if (
        canAct &&
        room.game.phase === "VISITOR_MAIN_ACTION" &&
        !pending &&
        !pendingSafe &&
        !room.board.mainActionUsed
      ) {
        dangerousTargets = dangerousItemTargets(
          room.board,
          room.story,
          viewerId,
        );
      }
    }
    if (isSetup && room.board) {
      // 设置期间访客保持闭眼；只公开房间、标记和 Shadow 位置名称。
      board = publicSetupBoard(room.board);
    }
    if (game && !canAct) {
      game.allowedActions = [];
    }
    if (room.game?.phase === "FIRE_EXTINGUISHER_RESPONSE") {
      const canRespond = fireResponderId === viewerId;
      fireExtinguisherResponse = {
        status: "waiting",
        canRespond,
        availableActions: canRespond
          ? [
              "fireExtinguisher.use",
              "fireExtinguisher.decline",
            ]
          : [],
      };
    }
    if (
      isSetup &&
      setupPhase &&
      room.board &&
      room.story &&
      room.powers
    ) {
      setup =
        viewer.role === "hako-onna"
          ? hakoSetupView(
              setupPhase,
              room.board,
              room.story,
              room.powers,
            )
          : {
              status: "waiting",
              message: "箱女正在秘密布置。",
            };
    }

    return {
      roomCode: room.code,
      status: room.status,
      revision: room.revision,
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
      board,
      setup,
      hakoStartSetup:
        isSetup &&
        setupPhase === "HAKO_START" &&
        viewer.role === "hako-onna"
        ? {
            phase: "SETUP_HAKO_START",
            candidateRoomIds: [...HAKO_START_ROOM_IDS],
            canChoose: true,
          }
        : null,
      pendingPeek,
      lastPeek,
      yourTiles,
      yourItems,
      safeAttempt,
      dangerousItemTargets: dangerousTargets,
      lastDangerousItemUse: lastDangerousResult,
      fireExtinguisherResponse,
      lastFireExtinguisherResult,
      lastPowerInterruptResult,
      hakoOnnaState: hakoState,
      hakobitoState,
      powerTable,
      lastScream,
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
        case "fire-extinguisher.response-waiting":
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

function determineSetupPhase(
  story: StoryState,
  powers: PowerState,
): SetupSubPhase | null {
  if (story.safeCombination.length !== 3) {
    return "SAFE_COMBINATION";
  }
  if (!story.weaknessTileId) {
    return "WEAKNESS";
  }
  if (!story.bonesShadowId) {
    return "BONES";
  }
  if (!story.hakoShadowId) {
    return "HAKO_START";
  }
  if (powers.pendingInitialPower) {
    return "INITIAL_POWER";
  }
  return null;
}

function requireSetupPhase(
  current: SetupSubPhase,
  expected: SetupSubPhase,
): void {
  if (current !== expected) {
    throw new RuleError(
      "INVALID_SETUP_SUBPHASE",
      `当前设置步骤为 ${current}，不能执行 ${expected}。`,
    );
  }
}

function hakoSetupView(
  step: SetupSubPhase,
  board: BoardState,
  story: StoryState,
  powers: PowerState,
): HakoSetupView {
  const stepNumbers: Record<SetupSubPhase, number> = {
    SAFE_COMBINATION: 1,
    WEAKNESS: 2,
    BONES: 3,
    HAKO_START: 4,
    INITIAL_POWER: 5,
  };
  return {
    status: "hako",
    step,
    stepNumber: stepNumbers[step],
    totalSteps: 5,
    safeCombinationOptions: [1, 2, 3, 4, 5, 6],
    weaknessOptions: weaknessTileOptions(),
    bonesCandidates: bonesCandidateSlots(board, story).map((slot) => ({
      shadowId: slot.shadowId,
      roomId: slot.roomId,
      roomName: roomName(slot.roomId),
      label: slot.label,
    })),
    initialPowerCandidates: (powers.pendingInitialPower ?? []).map(
      (cardId) => powerCardSnapshot(cardId, story.diaryTiles),
    ),
    initialPowerDisabledCardIds: ["P04"],
  };
}

function publicSetupBoard(board: BoardState): PublicBoardView {
  return {
    tiles: publicBoardTiles(board.tiles),
    rooms: publicBoardRooms(),
    links: boardLinks(board),
    occupants: [],
    shadows: board.shadowSlots.map((slot) => ({
      shadowId: slot.shadowId,
      roomId: slot.roomId,
      mapTileId: slot.tileId,
      label: slot.label,
      labelVerification: slot.labelVerification,
      x: slot.x,
      y: slot.y,
      occupied: false,
      faceUp: false,
      revealedTile: null,
      selectable: false,
    })),
    availableMoves: [],
    currentRoomId: null,
    mainActionUsed: false,
  };
}

function isSetupAction(actionType: GameActionPayload["type"]): boolean {
  return (
    actionType === "setup.safeCombination" ||
    actionType === "setup.weakness" ||
    actionType === "setup.bones" ||
    actionType === "setup.hakoStart.choose" ||
    actionType === "setup.initialPower"
  );
}

function sessionFor(room: RoomRecord, player: PlayerRecord): ClientSession {
  return {
    roomCode: room.code,
    playerId: player.id,
    reconnectToken: player.reconnectToken,
  };
}

function currentVisitorId(game: NoiseGameState): string {
  const visitorId = game.visitorOrder[game.currentVisitorIndex];
  if (!visitorId) {
    throw new RuleError("INVALID_VISITOR_ORDER", "无法确定当前访客。");
  }
  return visitorId;
}

function actionSignature(
  action: GameActionPayload,
  playerId: string,
): string {
  switch (action.type) {
    case "setup.safeCombination":
      return `${action.type}:${playerId}:${[...action.numbers].sort().join(",")}`;
    case "setup.weakness":
      return `${action.type}:${playerId}:${action.weaknessTileId}`;
    case "setup.bones":
      return `${action.type}:${playerId}:${action.shadowId}`;
    case "setup.hakoStart.choose":
      return `${action.type}:${playerId}:${action.roomId}:${action.shadowId}:${action.tileId}`;
    case "setup.initialPower":
      return `${action.type}:${playerId}:${action.cardId}`;
    case "noise.flip":
    case "noise.pass":
      return `${action.type}:${playerId}:${action.cardPosition}`;
    case "visitor.move":
      return `${action.type}:${playerId}:${action.roomId}`;
    case "shadow.peek":
      return `${action.type}:${playerId}:${action.shadowId}`;
    case "safe.attempt":
      return `${action.type}:${playerId}:${action.shadowId}:${action.numbers.join(",")}`;
    case "item.useDangerous":
      return `${action.type}:${playerId}:${action.itemId}:${action.shadowId}`;
    case "fireExtinguisher.use":
    case "fireExtinguisher.decline":
      return `${action.type}:${playerId}`;
    case "hako.scream":
    case "hako.advanceSubPhase":
      return `${action.type}:${playerId}`;
    case "power.set":
      return `${action.type}:${playerId}:${action.cardId}:${action.slot}`;
    case "power.takeBack":
      return `${action.type}:${playerId}:${action.cardId}`;
    case "power.activate":
      return `${action.type}:${playerId}:${action.cardId}:${action.doorLinkId ?? ""}`;
    case "power.p04.resolve":
      return `${action.type}:${playerId}:${action.roomId}:${action.moves
        .map(
          (move) =>
            `${move.sourceShadowId}>${move.tileId}>${move.targetShadowId}`,
        )
        .join(",")}:${[...action.flipFaceDown].sort().join(",")}`;
    case "hako.move":
      return `${action.type}:${playerId}:${action.roomId}:${action.shadowId}:${[...action.flipFaceDown].sort().join(",")}`;
    case "hakobito.move":
      return `${action.type}:${playerId}:${action.roomId}:${action.shadowId}:${[...action.flipFaceDown].sort().join(",")}`;
    case "hakobito.finish":
      return `${action.type}:${playerId}`;
    case "shadow.take":
    case "shadow.leave":
    case "turn.endVisitor":
    case "turn.endHakoOnna":
      return `${action.type}:${playerId}`;
  }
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
