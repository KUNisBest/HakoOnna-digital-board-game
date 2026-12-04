import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { createGameServer } from "./app.ts";
import { acquireDatabaseLock } from "./persistence/database-lock.ts";
import { loadRoomRetentionPolicy } from "./rooms/room-retention.ts";

const port = Number.parseInt(process.env.PORT ?? "3000", 10);
const host = process.env.HOST ?? "0.0.0.0";
const projectRoot = fileURLToPath(new URL("../..", import.meta.url));
const configuredDatabasePath = process.env.HAKO_DATABASE_PATH?.trim();
const databasePath = configuredDatabasePath
  ? resolve(configuredDatabasePath)
  : resolve(projectRoot, "data", "hako-onna.sqlite");
let databaseLock: ReturnType<typeof acquireDatabaseLock> | null = null;
let app: ReturnType<typeof createGameServer>["app"] | null = null;
let shuttingDown = false;

try {
  const roomRetentionPolicy = loadRoomRetentionPolicy(process.env);
  databaseLock = acquireDatabaseLock(databasePath, "server");
  ({ app } = createGameServer({
    logger: true,
    databasePath,
    roomRetentionPolicy,
  }));
} catch (error) {
  console.error(
    error instanceof Error ? error.message : "服务器启动失败。",
  );
  databaseLock?.release();
  process.exitCode = 1;
}

if (app) {
  try {
    await app.listen({ port, host });
  } catch (error) {
    app.log.error(error);
    await app.close();
    databaseLock?.release();
    process.exitCode = 1;
  }
}

async function shutdown(): Promise<void> {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;
  try {
    await app?.close();
  } finally {
    databaseLock?.release();
    process.exit(0);
  }
}

process.once("SIGINT", () => {
  void shutdown();
});
process.once("SIGTERM", () => {
  void shutdown();
});

process.once("exit", () => {
  databaseLock?.release();
});
