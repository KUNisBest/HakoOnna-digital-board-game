import { createHash } from "node:crypto";

import type { PlayerRole, RoomStatus } from "@hako/shared";
import { eq, inArray } from "drizzle-orm";

import type { RoomRecord } from "../rooms/room-record.ts";
import type { HakoDatabase } from "./database.ts";
import {
  eventLog,
  players,
  processedActions,
  rooms,
} from "./schema.ts";
import {
  ROOM_STATE_FORMAT_VERSION,
  type PersistedRoomState,
} from "./state-format.ts";

export interface RoomRepository {
  loadRooms(): RoomRecord[];
  saveRoom(room: RoomRecord): void;
  hasRoom(roomCode: string): boolean;
  deleteRoom(roomCode: string): void;
  close(): void;
}

export class RoomPersistenceError extends Error {
  readonly code = "ROOM_PERSISTENCE_FAILED";

  constructor(message = "对局状态无法可靠保存，本次动作未提交。") {
    super(message);
    this.name = "RoomPersistenceError";
  }
}

interface ChecksumPayload {
  room: {
    code: string;
    hostPlayerId: string;
    status: RoomStatus;
    revision: number;
    stateVersion: number;
    createdAt: number;
    updatedAt: number;
  };
  state: PersistedRoomState;
  players: Array<{
    playerId: string;
    displayName: string;
    reconnectToken: string;
    role: PlayerRole;
    joinedAt: number;
    seatOrder: number;
  }>;
  eventLog: string[];
  processedActions: Array<{ actionId: string; signature: string }>;
}

export class SqliteRoomRepository implements RoomRepository {
  readonly #database: HakoDatabase;
  #closed = false;

  constructor(database: HakoDatabase) {
    this.#database = database;
  }

  loadRooms(): RoomRecord[] {
    this.#assertOpen();
    const roomRows = this.#database.orm.select().from(rooms).all();
    if (roomRows.length === 0) {
      return [];
    }

    const roomCodes = roomRows.map((row) => row.code);
    const playerRows = this.#database.orm
      .select()
      .from(players)
      .where(inArray(players.roomCode, roomCodes))
      .all();
    const logRows = this.#database.orm
      .select()
      .from(eventLog)
      .where(inArray(eventLog.roomCode, roomCodes))
      .all();
    const actionRows = this.#database.orm
      .select()
      .from(processedActions)
      .where(inArray(processedActions.roomCode, roomCodes))
      .all();

    const playersByRoom = groupByRoom(playerRows);
    const logsByRoom = groupByRoom(logRows);
    const actionsByRoom = groupByRoom(actionRows);

    return roomRows.map((row) => {
      if (row.stateVersion !== ROOM_STATE_FORMAT_VERSION) {
        throw new RoomPersistenceError(
          `房间 ${row.code} 的状态版本 ${String(row.stateVersion)} 不受当前服务端支持。`,
        );
      }
      const roomPlayers = playersByRoom.get(row.code) ?? [];
      const roomLog = logsByRoom.get(row.code) ?? [];
      const roomActions = actionsByRoom.get(row.code) ?? [];
      if (roomPlayers.length === 0) {
        throw corrupt(row.code, "房间没有玩家记录");
      }
      if (!roomPlayers.some((player) => player.playerId === row.hostPlayerId)) {
        throw corrupt(row.code, "房主席位不存在");
      }

      const parsed = parseState(row.stateJson, row.code);
      const checksum = checksumFor({
        room: {
          code: row.code,
          hostPlayerId: row.hostPlayerId,
          status: row.status,
          revision: row.revision,
          stateVersion: row.stateVersion,
          createdAt: row.createdAt,
          updatedAt: row.updatedAt,
        },
        state: parsed,
        players: roomPlayers
          .sort((left, right) => left.seatOrder - right.seatOrder)
          .map((player) => ({
            playerId: player.playerId,
            displayName: player.displayName,
            reconnectToken: player.reconnectToken,
            role: player.role,
            joinedAt: player.joinedAt,
            seatOrder: player.seatOrder,
          })),
        eventLog: roomLog
          .sort((left, right) => left.sequence - right.sequence)
          .map((entry) => entry.message),
        processedActions: roomActions
          .map((action) => ({
            actionId: action.actionId,
            signature: action.signature,
          }))
          .sort((left, right) =>
            left.actionId.localeCompare(right.actionId),
          ),
      });
      if (checksum !== row.stateChecksum) {
        throw corrupt(row.code, "状态校验和不匹配");
      }

      return {
        code: row.code,
        hostPlayerId: row.hostPlayerId,
        status: row.status,
        revision: row.revision,
        visitorItemPoolMode: parsed.visitorItemPoolMode,
        players: roomPlayers
          .sort((left, right) => left.seatOrder - right.seatOrder)
          .map((player) => ({
            id: player.playerId,
            displayName: player.displayName,
            reconnectToken: player.reconnectToken,
            role: player.role,
            connected: false,
            socketId: null,
            joinedAt: player.joinedAt,
          })),
        game: parsed.game,
        board: parsed.board,
        story: parsed.story,
        powers: parsed.powers,
        processedActions: Object.fromEntries(
          roomActions.map((action) => [
            action.actionId,
            action.signature,
          ]),
        ),
        eventLog: roomLog
          .sort((left, right) => left.sequence - right.sequence)
          .map((entry) => entry.message),
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      } as RoomRecord;
    });
  }

  saveRoom(room: RoomRecord): void {
    this.#assertOpen();
    try {
      const state: PersistedRoomState = {
        visitorItemPoolMode: room.visitorItemPoolMode,
        game: room.game,
        board: room.board,
        story: room.story,
        powers: room.powers,
      };
      const stateJson = stableJson(state);
      const playerRows = room.players.map((player, seatOrder) => ({
        roomCode: room.code,
        playerId: player.id,
        displayName: player.displayName,
        reconnectToken: player.reconnectToken,
        role: player.role,
        joinedAt: player.joinedAt,
        seatOrder,
      }));
      const processedActionRows = Object.entries(room.processedActions)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([actionId, signature]) => ({
          roomCode: room.code,
          actionId,
          signature,
        }));
      const checksum = checksumFor({
        room: {
          code: room.code,
          hostPlayerId: room.hostPlayerId,
          status: room.status,
          revision: room.revision,
          stateVersion: ROOM_STATE_FORMAT_VERSION,
          createdAt: room.createdAt,
          updatedAt: room.updatedAt,
        },
        state,
        players: playerRows.map((row) => ({
          playerId: row.playerId,
          displayName: row.displayName,
          reconnectToken: row.reconnectToken,
          role: row.role,
          joinedAt: row.joinedAt,
          seatOrder: row.seatOrder,
        })),
        eventLog: [...room.eventLog],
        processedActions: processedActionRows.map((row) => ({
          actionId: row.actionId,
          signature: row.signature,
        })),
      });

      this.#database.sqlite.transaction(() => {
        this.#database.orm
          .insert(rooms)
          .values({
            code: room.code,
            hostPlayerId: room.hostPlayerId,
            status: room.status,
            revision: room.revision,
            stateVersion: ROOM_STATE_FORMAT_VERSION,
            stateJson,
            stateChecksum: checksum,
            createdAt: room.createdAt,
            updatedAt: room.updatedAt,
          })
          .onConflictDoUpdate({
            target: rooms.code,
            set: {
              hostPlayerId: room.hostPlayerId,
              status: room.status,
              revision: room.revision,
              stateVersion: ROOM_STATE_FORMAT_VERSION,
              stateJson,
              stateChecksum: checksum,
              updatedAt: room.updatedAt,
            },
          })
          .run();

        this.#database.orm
          .delete(players)
          .where(eq(players.roomCode, room.code))
          .run();
        if (playerRows.length > 0) {
          this.#database.orm.insert(players).values(playerRows).run();
        }

        this.#database.orm
          .delete(eventLog)
          .where(eq(eventLog.roomCode, room.code))
          .run();
        if (room.eventLog.length > 0) {
          this.#database.orm
            .insert(eventLog)
            .values(
              room.eventLog.map((message, sequence) => ({
                roomCode: room.code,
                sequence,
                message,
              })),
            )
            .run();
        }

        this.#database.orm
          .delete(processedActions)
          .where(eq(processedActions.roomCode, room.code))
          .run();
        if (processedActionRows.length > 0) {
          this.#database.orm
            .insert(processedActions)
            .values(processedActionRows)
            .run();
        }
      })();
    } catch (error) {
      if (error instanceof RoomPersistenceError) {
        throw error;
      }
      throw new RoomPersistenceError();
    }
  }

  hasRoom(roomCode: string): boolean {
    this.#assertOpen();
    return Boolean(
      this.#database.orm
        .select({ code: rooms.code })
        .from(rooms)
        .where(eq(rooms.code, roomCode))
        .get(),
    );
  }

  deleteRoom(roomCode: string): void {
    this.#assertOpen();
    try {
      this.#database.sqlite.transaction(() => {
        this.#database.orm
          .delete(rooms)
          .where(eq(rooms.code, roomCode))
          .run();
        const orphanedPlayers = this.#database.sqlite
          .prepare(
            "SELECT 1 FROM players WHERE room_code = ? LIMIT 1",
          )
          .get(roomCode);
        const orphanedEvents = this.#database.sqlite
          .prepare(
            "SELECT 1 FROM event_log WHERE room_code = ? LIMIT 1",
          )
          .get(roomCode);
        const orphanedActions = this.#database.sqlite
          .prepare(
            "SELECT 1 FROM processed_actions WHERE room_code = ? LIMIT 1",
          )
          .get(roomCode);
        if (orphanedPlayers || orphanedEvents || orphanedActions) {
          throw new Error("room deletion left orphaned rows");
        }
      })();
    } catch (error) {
      if (error instanceof RoomPersistenceError) {
        throw error;
      }
      throw new RoomPersistenceError(
        "房间及其关联数据无法原子清理，本次清理未提交。",
      );
    }
  }

  close(): void {
    if (!this.#closed) {
      this.#closed = true;
      this.#database.close();
    }
  }

  #assertOpen(): void {
    if (this.#closed) {
      throw new RoomPersistenceError("数据库连接已经关闭。");
    }
  }
}

function groupByRoom<T extends { roomCode: string }>(
  rows: T[],
): Map<string, T[]> {
  const grouped = new Map<string, T[]>();
  for (const row of rows) {
    const entries = grouped.get(row.roomCode) ?? [];
    entries.push(row);
    grouped.set(row.roomCode, entries);
  }
  return grouped;
}

function parseState(
  stateJson: string,
  roomCode: string,
): PersistedRoomState {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stateJson);
  } catch {
    throw corrupt(roomCode, "状态 JSON 无法解析");
  }
  if (!isRecord(parsed)) {
    throw corrupt(roomCode, "状态 JSON 根节点无效");
  }
  for (const key of [
    "visitorItemPoolMode",
    "game",
    "board",
    "story",
    "powers",
  ] as const) {
    if (!(key in parsed)) {
      throw corrupt(roomCode, `状态 JSON 缺少 ${key}`);
    }
  }
  if (
    parsed.visitorItemPoolMode !== "standard" &&
    parsed.visitorItemPoolMode !== "house-unused-pool"
  ) {
    throw corrupt(roomCode, "Visitor Item card 未选牌模式无效");
  }
  if (
    parsed.game !== null &&
    (!isRecord(parsed.game) || !("endReason" in parsed.game))
  ) {
    throw corrupt(roomCode, "game 缺少 endReason");
  }
  if (
    parsed.story !== null &&
    (!isRecord(parsed.story) ||
      !("visitorSurrender" in parsed.story) ||
      !Array.isArray(parsed.story.permanentRemovals) ||
      !("pendingReplacement" in parsed.story) ||
      !("lastPublicEnemyReveal" in parsed.story))
  ) {
    throw corrupt(
      roomCode,
      "story 缺少 visitorSurrender、permanentRemovals、pendingReplacement 或 lastPublicEnemyReveal",
    );
  }
  if (
    parsed.story !== null &&
    isRecord(parsed.story) &&
    parsed.story.pendingReplacement !== null
  ) {
    assertPendingReplacement(parsed.story.pendingReplacement, roomCode);
  }
  if (
    parsed.story !== null &&
    isRecord(parsed.story) &&
    parsed.story.lastPublicEnemyReveal !== null
  ) {
    assertPublicEnemyReveal(
      parsed.story.lastPublicEnemyReveal,
      roomCode,
    );
  }
  assertP08AndP10State(
    parsed.game,
    parsed.story,
    parsed.powers,
    roomCode,
  );
  return {
    visitorItemPoolMode: parsed.visitorItemPoolMode,
    game: parsed.game,
    board: parsed.board,
    story: parsed.story,
    powers: parsed.powers,
  };
}

function assertP08AndP10State(
  game: unknown,
  story: unknown,
  powers: unknown,
  roomCode: string,
): void {
  if (story !== null && isRecord(story)) {
    const binding = story.p08Binding;
    if (binding !== null) {
      if (
        !isRecord(binding) ||
        typeof binding.recipientPlayerId !== "string" ||
        binding.maryTileId !== "ST-ITEM-05" ||
        binding.cardLocation !== "recipient" ||
        binding.status !== "active" ||
        binding.faceUp !== true ||
        !["held", "stolen"].includes(String(binding.maryLinkStatus)) ||
        typeof binding.assignedVisitorTurnId !== "string" ||
        typeof binding.resolvedByActionId !== "string"
      ) {
        throw corrupt(roomCode, "p08Binding 新状态结构无效");
      }
      if (
        isRecord(game) &&
        Array.isArray(game.visitorOrder) &&
        !game.visitorOrder.includes(binding.recipientPlayerId)
      ) {
        throw corrupt(
          roomCode,
          "p08Binding 仍绑定已死亡或已转 Hakobito 的接收者",
        );
      }
      if (isRecord(powers)) {
        const p08Copies = [
          ...(Array.isArray(powers.hand) ? powers.hand : []),
          ...(isRecord(powers.setPowers)
            ? Object.values(powers.setPowers)
            : []),
          ...(Array.isArray(powers.outOfPlay)
            ? powers.outOfPlay.flatMap((record) =>
                isRecord(record) ? [record.cardId] : [],
              )
            : []),
        ].filter((cardId) => cardId === "P08").length;
        if (p08Copies > 0) {
          throw corrupt(
            roomCode,
            "p08Binding 与箱女 P08 牌区同时存在，物理卡牌出现重复",
          );
        }
      }
    }

    const interrupt = story.lastP08Interrupt;
    if (interrupt !== null) {
      if (
        !isRecord(interrupt) ||
        typeof interrupt.actionId !== "string" ||
        !isRecord(interrupt.result) ||
        interrupt.result.kind !== "P08_MY_DEAR_MARY" ||
        interrupt.result.status !== "resolved" ||
        !["bound", "nothing-happened"].includes(
          String(interrupt.result.outcome),
        ) ||
        !["recipient", "hand"].includes(
          String(interrupt.result.cardLocation),
        ) ||
        interrupt.result.originalActionCancelled !== false ||
        !["resumed", "paused-for-required-noise"].includes(
          String(interrupt.result.originalActionState),
        )
      ) {
        throw corrupt(roomCode, "lastP08Interrupt 公开历史结构无效");
      }
    }
  }

  if (powers !== null) {
    if (!isRecord(powers) || !isRecord(powers.p10State)) {
      throw corrupt(roomCode, "powers.p10State 缺失");
    }
    const p10 = powers.p10State;
    if (
      p10.cardId !== "P10" ||
      typeof p10.usedThisGame !== "boolean" ||
      !["inactive", "active", "complete"].includes(String(p10.status)) ||
      p10.targetRoomId !== "living-room" ||
      typeof p10.completedAtActivation !== "boolean" ||
      (p10.triggeredByPlayerId !== null &&
        typeof p10.triggeredByPlayerId !== "string") ||
      (p10.triggerTurnId !== null &&
        typeof p10.triggerTurnId !== "string") ||
      (p10.completedByPlayerId !== null &&
        typeof p10.completedByPlayerId !== "string")
    ) {
      throw corrupt(roomCode, "p10State 结构无效");
    }
    if (p10.status === "inactive") {
      if (
        p10.usedThisGame !== false ||
        p10.triggeredByPlayerId !== null ||
        p10.triggerTurnId !== null ||
        p10.completedByPlayerId !== null ||
        p10.completedAtActivation !== false
      ) {
        throw corrupt(roomCode, "P10 inactive 状态字段不一致");
      }
    } else if (p10.status === "active") {
      if (
        p10.usedThisGame !== true ||
        typeof p10.triggeredByPlayerId !== "string" ||
        typeof p10.triggerTurnId !== "string" ||
        p10.completedByPlayerId !== null ||
        p10.completedAtActivation !== false
      ) {
        throw corrupt(roomCode, "P10 active 状态字段不一致");
      }
    } else if (
      p10.usedThisGame !== true ||
      typeof p10.triggeredByPlayerId !== "string" ||
      typeof p10.triggerTurnId !== "string" ||
      typeof p10.completedByPlayerId !== "string"
    ) {
      throw corrupt(roomCode, "P10 complete 状态字段不完整");
    }
  }
}

function checksumFor(payload: ChecksumPayload): string {
  return createHash("sha256")
    .update(stableJson(payload))
    .digest("hex");
}

function stableJson(value: unknown): string {
  return JSON.stringify(sortForChecksum(value));
}

function sortForChecksum(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortForChecksum);
  }
  if (!isRecord(value)) {
    return value;
  }
  return Object.fromEntries(
    Object.keys(value)
      .sort()
      .map((key) => [key, sortForChecksum(value[key])]),
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function corrupt(roomCode: string, reason: string): RoomPersistenceError {
  return new RoomPersistenceError(
    `房间 ${roomCode} 的持久化状态损坏：${reason}。已停止恢复。`,
  );
}

function assertPendingReplacement(
  value: unknown,
  roomCode: string,
): void {
  if (!isRecord(value)) {
    throw corrupt(roomCode, "pendingReplacement 结构无效");
  }
  const stacks = value.stacks;
  const entries = value.entries;
  if (
    typeof value.pendingReplacementId !== "string" ||
    typeof value.playerId !== "string" ||
    !["visitor-peek", "p06-forced-peek", "ventriloquist-doll"].includes(
      String(value.source),
    ) ||
    typeof value.sourceActionId !== "string" ||
    typeof value.roomId !== "string" ||
    typeof value.shadowId !== "string" ||
    !Array.isArray(value.originalTileIds) ||
    !Array.isArray(stacks) ||
    stacks.length === 0 ||
    !Array.isArray(entries) ||
    !Number.isInteger(value.currentIndex) ||
    value.status !== "pending"
  ) {
    throw corrupt(roomCode, "pendingReplacement 缺少必填字段");
  }
  if (
    stacks.some(
      (stack) =>
        !isRecord(stack) ||
        typeof stack.shadowId !== "string" ||
        !Array.isArray(stack.originalTileIds) ||
        stack.originalTileIds.some(
          (tileId) => typeof tileId !== "string",
        ),
    ) ||
    entries.some(
      (entry) => {
        if (
          !isRecord(entry) ||
          typeof entry.shadowId !== "string" ||
          typeof entry.removedTileId !== "string" ||
          !entry.removedTileId.startsWith("ST-") ||
          !Number.isInteger(entry.originalIndex) ||
          !["pending", "resolved"].includes(String(entry.status)) ||
          (entry.choice !== null && !isRecord(entry.choice))
        ) {
          return true;
        }
        if (
          (entry.status === "resolved") !== (entry.choice !== null)
        ) {
          return true;
        }
        if (entry.choice === null) {
          return false;
        }
        if (entry.choice.kind === "empty") {
          return (
            typeof entry.choice.emptyTileId !== "string" ||
            !entry.choice.emptyTileId.startsWith("ST-EMPTY-")
          );
        }
        if (entry.choice.kind === "own-tile") {
          return (
            typeof entry.choice.tileId !== "string" ||
            !entry.choice.tileId.startsWith("ST-")
          );
        }
        return entry.choice.kind !== "none";
      },
    )
  ) {
    throw corrupt(roomCode, "pendingReplacement 的栈或逐项选择无效");
  }
}

function assertPublicEnemyReveal(
  value: unknown,
  roomCode: string,
): void {
  if (
    !isRecord(value) ||
    value.kind !== "same-room-item-death" ||
    typeof value.sourcePlayerId !== "string" ||
    typeof value.sourcePlayerName !== "string" ||
    (value.sourceCardId !== null &&
      typeof value.sourceCardId !== "string") ||
    (value.sourceItemId !== null &&
      typeof value.sourceItemId !== "string") ||
    !isRecord(value.tile) ||
    value.tile.id !== "ST-HAKO-01" ||
    value.tile.category !== "hako-onna" ||
    typeof value.tile.displayName !== "string" ||
    typeof value.tile.portable !== "boolean" ||
    typeof value.roomId !== "string" ||
    typeof value.roomName !== "string" ||
    typeof value.shadowId !== "string" ||
    (value.shadowLabel !== null &&
      typeof value.shadowLabel !== "string") ||
    typeof value.actionId !== "string" ||
    typeof value.message !== "string"
  ) {
    throw corrupt(roomCode, "lastPublicEnemyReveal 结构无效");
  }
}
