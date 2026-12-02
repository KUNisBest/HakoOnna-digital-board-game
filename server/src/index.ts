import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { createGameServer } from "./app.ts";

const port = Number.parseInt(process.env.PORT ?? "3000", 10);
const host = process.env.HOST ?? "0.0.0.0";
const projectRoot = fileURLToPath(new URL("../..", import.meta.url));
const configuredDatabasePath = process.env.HAKO_DATABASE_PATH?.trim();
const databasePath = configuredDatabasePath
  ? resolve(configuredDatabasePath)
  : resolve(projectRoot, "data", "hako-onna.sqlite");
const { app } = createGameServer({ logger: true, databasePath });

try {
  await app.listen({ port, host });
} catch (error) {
  app.log.error(error);
  await app.close();
  process.exitCode = 1;
}

async function shutdown(): Promise<void> {
  await app.close();
  process.exit(0);
}

process.once("SIGINT", () => {
  void shutdown();
});
process.once("SIGTERM", () => {
  void shutdown();
});
