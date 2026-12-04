import type { RoomRecord } from "./room-record.ts";

export interface RoomRetentionPolicy {
  lobbyRetentionHours: number;
  activeRoomRetentionDays: number;
  finishedRoomRetentionDays: number;
  cleanupIntervalMinutes: number;
}

export const DEFAULT_ROOM_RETENTION_POLICY: RoomRetentionPolicy = {
  lobbyRetentionHours: 24,
  activeRoomRetentionDays: 30,
  finishedRoomRetentionDays: 7,
  cleanupIntervalMinutes: 60,
};

export type RoomCleanupReason =
  | "lobby-inactive"
  | "active-inactive"
  | "finished-retention-expired";

export type RoomRetentionStatus = "lobby" | "setup" | "playing" | "finished";

export interface RoomRetentionCandidate {
  roomCode: string;
  roomStatus: RoomRetentionStatus;
  lastActivityAt: string;
  expiresAt: string;
  reason: RoomCleanupReason;
}

export class RoomRetentionConfigError extends Error {
  readonly code = "INVALID_ROOM_RETENTION_CONFIG";
  readonly variable: string;

  constructor(variable: string, message: string) {
    super(`环境变量 ${variable} ${message}`);
    this.name = "RoomRetentionConfigError";
    this.variable = variable;
  }
}

export function loadRoomRetentionPolicy(
  env: NodeJS.ProcessEnv = process.env,
): RoomRetentionPolicy {
  return {
    lobbyRetentionHours: readPositiveInteger(
      env,
      "HAKO_LOBBY_RETENTION_HOURS",
      DEFAULT_ROOM_RETENTION_POLICY.lobbyRetentionHours,
      { max: 8_760 },
    ),
    activeRoomRetentionDays: readPositiveInteger(
      env,
      "HAKO_ACTIVE_ROOM_RETENTION_DAYS",
      DEFAULT_ROOM_RETENTION_POLICY.activeRoomRetentionDays,
      { max: 3_650 },
    ),
    finishedRoomRetentionDays: readPositiveInteger(
      env,
      "HAKO_FINISHED_ROOM_RETENTION_DAYS",
      DEFAULT_ROOM_RETENTION_POLICY.finishedRoomRetentionDays,
      { max: 3_650 },
    ),
    cleanupIntervalMinutes: readPositiveInteger(
      env,
      "HAKO_ROOM_CLEANUP_INTERVAL_MINUTES",
      DEFAULT_ROOM_RETENTION_POLICY.cleanupIntervalMinutes,
      { max: 10_080 },
    ),
  };
}

export function roomHasOnlinePlayer(room: RoomRecord): boolean {
  return room.players.some(
    (player) => player.connected && player.socketId !== null,
  );
}

export function classifyRoomForCleanup(
  room: RoomRecord,
  policy: RoomRetentionPolicy,
  now: number,
): RoomRetentionCandidate | null {
  if (roomHasOnlinePlayer(room)) {
    return null;
  }

  const finished =
    room.game?.phase === "GAME_OVER" && room.game.endReason !== null;
  const roomStatus: RoomRetentionStatus = finished
    ? "finished"
    : room.status;
  const retentionMs = retentionMsForStatus(roomStatus, policy);
  const expiresAt = room.updatedAt + retentionMs;
  if (now <= expiresAt) {
    return null;
  }

  return {
    roomCode: room.code,
    roomStatus,
    lastActivityAt: new Date(room.updatedAt).toISOString(),
    expiresAt: new Date(expiresAt).toISOString(),
    reason:
      roomStatus === "lobby"
        ? "lobby-inactive"
        : roomStatus === "finished"
          ? "finished-retention-expired"
          : "active-inactive",
  };
}

function retentionMsForStatus(
  status: RoomRetentionStatus,
  policy: RoomRetentionPolicy,
): number {
  if (status === "lobby") {
    return policy.lobbyRetentionHours * 60 * 60 * 1_000;
  }
  if (status === "finished") {
    return policy.finishedRoomRetentionDays * 24 * 60 * 60 * 1_000;
  }
  return policy.activeRoomRetentionDays * 24 * 60 * 60 * 1_000;
}

function readPositiveInteger(
  env: NodeJS.ProcessEnv,
  variable: string,
  defaultValue: number,
  options: { max: number },
): number {
  const raw = env[variable];
  if (raw === undefined || raw.trim() === "") {
    return defaultValue;
  }
  if (!/^[1-9]\d*$/.test(raw.trim())) {
    throw new RoomRetentionConfigError(
      variable,
      "必须是大于 0 的十进制整数。",
    );
  }
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value > options.max) {
    throw new RoomRetentionConfigError(
      variable,
      `必须在 1 到 ${String(options.max)} 之间。`,
    );
  }
  return value;
}
