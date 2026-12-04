import type { RoomManager } from "./room-manager.ts";
import {
  type RoomRetentionCandidate,
  type RoomRetentionPolicy,
} from "./room-retention.ts";

export interface RoomCleanupLogger {
  info(fields: Record<string, unknown>, message: string): void;
  error(fields: Record<string, unknown>, message: string): void;
}

export interface RoomCleanupResult {
  cleaned: RoomRetentionCandidate[];
  failedRoomCodes: string[];
}

export class RoomCleanupScheduler {
  readonly #rooms: RoomManager;
  readonly #policy: RoomRetentionPolicy;
  readonly #logger: RoomCleanupLogger;
  readonly #now: () => number;
  #timer: NodeJS.Timeout | null = null;
  #closed = false;

  constructor(options: {
    rooms: RoomManager;
    policy: RoomRetentionPolicy;
    logger: RoomCleanupLogger;
    now?: () => number;
  }) {
    this.#rooms = options.rooms;
    this.#policy = options.policy;
    this.#logger = options.logger;
    this.#now = options.now ?? Date.now;
  }

  start(): RoomCleanupResult {
    if (this.#closed) {
      throw new Error("Room cleanup scheduler is closed.");
    }
    const initial = this.runNow();
    if (!this.#timer) {
      this.#timer = setInterval(
        () => {
          this.runNow();
        },
        this.#policy.cleanupIntervalMinutes * 60 * 1_000,
      );
      this.#timer.unref();
    }
    return initial;
  }

  runNow(): RoomCleanupResult {
    const cleaned: RoomRetentionCandidate[] = [];
    const failedRoomCodes: string[] = [];
    const candidates = this.#rooms.previewExpiredRooms(
      this.#policy,
      this.#now(),
    );

    for (const candidate of candidates) {
      try {
        const hasOnlinePlayers =
          this.#rooms.hasOnlinePlayersForMaintenance(
            candidate.roomCode,
          );
        if (hasOnlinePlayers === null || hasOnlinePlayers) {
          continue;
        }
        // RoomManager 在删除前会再次按当前在线状态和最新 updatedAt 重新判定。
        const removed = this.#rooms.cleanupRoomIfExpired(
          candidate.roomCode,
          this.#policy,
          this.#now(),
        );
        if (!removed) {
          continue;
        }
        cleaned.push(removed);
        this.#logger.info(
          {
            roomCode: removed.roomCode,
            status: removed.roomStatus,
            lastActivityAt: removed.lastActivityAt,
            reason: removed.reason,
          },
          "已清理超过保留期的房间",
        );
      } catch (error) {
        failedRoomCodes.push(candidate.roomCode);
        this.#logger.error(
          {
            roomCode: candidate.roomCode,
            errorCode:
              error instanceof Error &&
              "code" in error &&
              typeof error.code === "string"
                ? error.code
                : "ROOM_CLEANUP_FAILED",
          },
          "房间清理失败，运行时记录已保留",
        );
      }
    }

    return { cleaned, failedRoomCodes };
  }

  close(): void {
    this.#closed = true;
    if (this.#timer) {
      clearInterval(this.#timer);
      this.#timer = null;
    }
  }
}
