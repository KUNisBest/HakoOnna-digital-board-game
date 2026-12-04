import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { openHakoDatabaseReadonly } from "../persistence/database.ts";
import { SqliteRoomRepository } from "../persistence/room-repository.ts";
import { RoomManager } from "./room-manager.ts";
import { loadRoomRetentionPolicy } from "./room-retention.ts";

const projectRoot = fileURLToPath(new URL("../../../", import.meta.url));
const configuredDatabasePath = process.env.HAKO_DATABASE_PATH?.trim();
const databasePath = configuredDatabasePath
  ? resolve(configuredDatabasePath)
  : resolve(projectRoot, "data", "hako-onna.sqlite");

try {
  const policy = loadRoomRetentionPolicy(process.env);
  const database = openHakoDatabaseReadonly(databasePath);
  const repository = new SqliteRoomRepository(database);
  const rooms = new RoomManager({ repository });
  const now = Date.now();
  const candidates = rooms.previewExpiredRooms(policy, now);
  console.log(
    `DRY RUN：当前会清理 ${String(candidates.length)} 个房间；数据库未改写。`,
  );
  for (const candidate of candidates) {
    console.log(
      [
        candidate.roomCode,
        candidate.roomStatus,
        `lastActivityAt=${candidate.lastActivityAt}`,
        `expiresAt=${candidate.expiresAt}`,
        `reason=${candidate.reason}`,
      ].join(" | "),
    );
  }
  rooms.close();
} catch (error) {
  console.error(
    `房间清理 dry-run 失败：${
      error instanceof Error ? error.message : "未知错误"
    }`,
  );
  process.exitCode = 1;
}
