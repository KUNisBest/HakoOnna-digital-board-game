import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { openHakoDatabase } from "./database.ts";

const projectRoot = fileURLToPath(new URL("../../../", import.meta.url));
const configuredDatabasePath = process.env.HAKO_DATABASE_PATH?.trim();
const databasePath = configuredDatabasePath
  ? resolve(configuredDatabasePath)
  : resolve(projectRoot, "data", "hako-onna.sqlite");
const database = openHakoDatabase(databasePath);
database.close();
console.log(`SQLite migrations are up to date: ${databasePath}`);
