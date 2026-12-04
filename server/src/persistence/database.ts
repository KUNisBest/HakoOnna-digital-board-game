import {
  existsSync,
  mkdirSync,
  rmSync,
  statSync,
} from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";

import * as schema from "./schema.ts";
import { ROOM_STATE_FORMAT_VERSION } from "./state-format.ts";

const MIGRATIONS_FOLDER = fileURLToPath(
  new URL("../../migrations", import.meta.url),
);

export interface HakoDatabase {
  readonly path: string;
  readonly sqlite: Database.Database;
  readonly orm: ReturnType<typeof drizzle<typeof schema>>;
  close(): void;
}

export interface OpenDatabaseOptions {
  busyTimeoutMs?: number;
  migrationsFolder?: string;
}

export class DatabaseCompatibilityError extends Error {
  readonly code = "DATABASE_COMPATIBILITY_ERROR";
  readonly databasePath: string;

  constructor(databasePath: string, message: string) {
    super(message);
    this.name = "DatabaseCompatibilityError";
    this.databasePath = databasePath;
  }
}

/**
 * 打开单进程 SQLite 数据库并应用 Drizzle 迁移。
 *
 * 旧版本或非本项目的既有数据库会在写入前被拒绝，文件保持原样。
 */
export function openHakoDatabase(
  databasePath: string,
  options: OpenDatabaseOptions = {},
): HakoDatabase {
  const resolvedPath =
    databasePath === ":memory:" ? databasePath : resolve(databasePath);
  if (resolvedPath !== ":memory:") {
    mkdirSync(dirname(resolvedPath), { recursive: true });
  }

  const sqlite = new Database(resolvedPath);
  try {
    sqlite.pragma("journal_mode = WAL");
    sqlite.pragma("foreign_keys = ON");
    sqlite.pragma(`busy_timeout = ${String(options.busyTimeoutMs ?? 5_000)}`);
    sqlite.pragma("synchronous = FULL");

    assertCompatibleDatabase(sqlite, resolvedPath);
    if (hasTable(sqlite, "rooms")) {
      assertSupportedStateVersions(sqlite, resolvedPath);
    }
    const orm = drizzle(sqlite, { schema });
    migrate(orm, {
      migrationsFolder: options.migrationsFolder ?? MIGRATIONS_FOLDER,
    });
    assertSupportedStateVersions(sqlite, resolvedPath);

    return {
      path: resolvedPath,
      sqlite,
      orm,
      close: () => {
        if (sqlite.open) {
          sqlite.close();
        }
      },
    };
  } catch (error) {
    if (sqlite.open) {
      sqlite.close();
    }
    throw error;
  }
}

/**
 * 只读检查并读取现有数据库。
 *
 * 用于 dry-run、在线备份源与离线检查；不会创建数据库、应用迁移或改写结构。
 */
export function openHakoDatabaseReadonly(
  databasePath: string,
): HakoDatabase {
  const resolvedPath = resolve(databasePath);
  if (!existsSync(resolvedPath)) {
    throw new DatabaseCompatibilityError(
      resolvedPath,
      "数据库文件不存在。只读操作不会创建空数据库。",
    );
  }
  const sqlite = new Database(resolvedPath, {
    readonly: true,
    fileMustExist: true,
  });
  sqlite.pragma("busy_timeout = 5000");
  const initialSidecars = sqliteSidecarState(resolvedPath);
  try {
    assertCompatibleDatabase(sqlite, resolvedPath);
    if (hasTable(sqlite, "rooms")) {
      assertSupportedStateVersions(sqlite, resolvedPath);
    }
    return {
      path: resolvedPath,
      sqlite,
      orm: drizzle(sqlite, { schema }),
      close: () => {
        if (sqlite.open) {
          sqlite.close();
        }
        removeTransientSidecars(resolvedPath, initialSidecars);
      },
    };
  } catch (error) {
    if (sqlite.open) {
      sqlite.close();
    }
    removeTransientSidecars(resolvedPath, initialSidecars);
    throw error;
  }
}

export function removeTransientSidecars(
  sqlitePath: string,
  initialState: ReturnType<typeof sqliteSidecarState>,
): void {
  const walPath = `${sqlitePath}-wal`;
  if (existsSync(walPath) && statSync(walPath).size > 0) {
    return;
  }
  for (const suffix of ["-wal", "-shm"] as const) {
    const path = `${sqlitePath}${suffix}`;
    if (initialState[path] || !existsSync(path)) {
      continue;
    }
    try {
      rmSync(path, { force: true });
    } catch {
      // 只在 WAL 为空时清理本次只读操作新建的伴生文件。
    }
  }
}

export function sqliteSidecarState(
  sqlitePath: string,
): Record<string, boolean> {
  return Object.fromEntries(
    ["-wal", "-shm"].map((suffix) => [
      `${sqlitePath}${suffix}`,
      existsSync(`${sqlitePath}${suffix}`),
    ]),
  );
}

function assertCompatibleDatabase(
  sqlite: Database.Database,
  databasePath: string,
): void {
  const tables = sqlite
    .prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
    )
    .all()
    .map((row) => {
      const name = (row as { name?: unknown }).name;
      return typeof name === "string" ? name : "";
    })
    .filter(Boolean);

  if (tables.length === 0) {
    return;
  }

  const hasMigrations = tables.includes("__drizzle_migrations");
  const hasRooms = tables.includes("rooms");
  if (!hasMigrations || !hasRooms) {
    throw new DatabaseCompatibilityError(
      databasePath,
      "数据库包含无法识别的结构。已停止启动，原文件未被覆盖。",
    );
  }
}

function hasTable(sqlite: Database.Database, tableName: string): boolean {
  return Boolean(
    sqlite
      .prepare(
        "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?",
      )
      .get(tableName),
  );
}

function assertSupportedStateVersions(
  sqlite: Database.Database,
  databasePath: string,
): void {
  const rows = sqlite
    .prepare("SELECT DISTINCT state_version FROM rooms")
    .all();
  for (const row of rows) {
    const version = Number(
      (row as { state_version?: unknown }).state_version,
    );
    if (
      !Number.isInteger(version) ||
      version < 1 ||
      version > ROOM_STATE_FORMAT_VERSION
    ) {
      throw new DatabaseCompatibilityError(
        databasePath,
        `数据库包含不支持的对局状态版本 ${String(version)}。已停止启动，原文件未被覆盖。`,
      );
    }
  }
}
