import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  readSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { createHash, randomUUID } from "node:crypto";

import Database from "better-sqlite3";

import {
  openHakoDatabaseReadonly,
  type HakoDatabase,
} from "./database.ts";
import { SqliteRoomRepository } from "./room-repository.ts";
import { ROOM_STATE_FORMAT_VERSION } from "./state-format.ts";

const BACKUP_FILE_PATTERN =
  /^hako-onna-(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})-(\d{3})Z\.sqlite$/;

export interface BackupRetentionPolicy {
  retentionDays: number;
  maxCount: number;
}

export const DEFAULT_BACKUP_RETENTION_POLICY: BackupRetentionPolicy = {
  retentionDays: 30,
  maxCount: 30,
};

export interface SqliteBackupResult {
  path: string;
  bytes: number;
  sha256: string;
  totalPages: number;
  createdAt: string;
}

export interface BackupVerification {
  roomCount: number;
  playerCount: number;
  eventCount: number;
  processedActionCount: number;
  stateVersions: number[];
}

export class BackupInProgressError extends Error {
  readonly code = "BACKUP_IN_PROGRESS";

  constructor() {
    super("已有 SQLite 备份任务正在执行，请等待完成后再重试。");
    this.name = "BackupInProgressError";
  }
}

export class BackupLockError extends Error {
  readonly code = "BACKUP_LOCKED";

  constructor(message: string) {
    super(message);
    this.name = "BackupLockError";
  }
}

export class BackupValidationError extends Error {
  readonly code = "BACKUP_INVALID";

  constructor(message: string) {
    super(message);
    this.name = "BackupValidationError";
  }
}

export function loadBackupRetentionPolicy(
  env: NodeJS.ProcessEnv = process.env,
): BackupRetentionPolicy {
  return {
    retentionDays: readPositiveInteger(
      env.HAKO_BACKUP_RETENTION_DAYS,
      "HAKO_BACKUP_RETENTION_DAYS",
      DEFAULT_BACKUP_RETENTION_POLICY.retentionDays,
      3_650,
    ),
    maxCount: readPositiveInteger(
      env.HAKO_BACKUP_MAX_COUNT,
      "HAKO_BACKUP_MAX_COUNT",
      DEFAULT_BACKUP_RETENTION_POLICY.maxCount,
      10_000,
    ),
  };
}

export class SqliteBackupService {
  readonly #database: HakoDatabase;
  #active = false;

  constructor(database: HakoDatabase) {
    this.#database = database;
  }

  async createBackup(
    outputPath: string,
    options: { backupDirectory?: string } = {},
  ): Promise<SqliteBackupResult> {
    if (this.#active) {
      throw new BackupInProgressError();
    }
    this.#active = true;
    try {
      return await createVerifiedSqliteBackup(
        this.#database,
        outputPath,
        options,
      );
    } finally {
      this.#active = false;
    }
  }
}

export async function createVerifiedSqliteBackup(
  database: HakoDatabase,
  outputPath: string,
  options: { backupDirectory?: string } = {},
): Promise<SqliteBackupResult> {
  const targetPath = resolve(outputPath);
  if (existsSync(targetPath)) {
    throw new BackupValidationError(
      `备份目标已存在，为避免覆盖历史数据已停止：${targetPath}`,
    );
  }

  const outputDirectory = dirname(targetPath);
  mkdirSync(outputDirectory, { recursive: true });
  const lockDirectory = resolve(options.backupDirectory ?? outputDirectory);
  mkdirSync(lockDirectory, { recursive: true });
  const releaseLock = acquireBackupLock(lockDirectory);
  const temporaryPath = join(
    outputDirectory,
    `.${randomUUID()}.backup-tmp.sqlite`,
  );

  try {
    const metadata = await database.sqlite.backup(temporaryPath, {
      // better-sqlite3 在每步之间让出事件循环；限制单步页数，避免长时间占用主线程。
      progress: () => 128,
    });
    verifySqliteBackup(temporaryPath);
    renameSync(temporaryPath, targetPath);
    verifySqliteBackup(targetPath);
    return {
      path: targetPath,
      bytes: statSync(targetPath).size,
      sha256: sha256File(targetPath),
      totalPages: metadata.totalPages,
      createdAt: fileTimestamp(targetPath)?.toISOString() ?? new Date().toISOString(),
    };
  } catch (error) {
    for (const path of [
      targetPath,
      temporaryPath,
      `${targetPath}-wal`,
      `${targetPath}-shm`,
      `${temporaryPath}-wal`,
      `${temporaryPath}-shm`,
    ]) {
      if (existsSync(path)) {
        rmSync(path, { force: true });
      }
    }
    throw error;
  } finally {
    releaseLock();
  }
}

export function verifySqliteBackup(
  backupPath: string,
): BackupVerification {
  const resolvedPath = resolve(backupPath);
  if (!existsSync(resolvedPath) || !statSync(resolvedPath).isFile()) {
    throw new BackupValidationError(`备份文件不存在：${resolvedPath}`);
  }

  let database: HakoDatabase | null = null;
  try {
    database = openHakoDatabaseReadonly(resolvedPath);
    const sqlite = database.sqlite;
    const integrityRows = sqlite
      .prepare("PRAGMA integrity_check")
      .all() as Array<Record<string, unknown>>;
    const integrityValues = integrityRows.flatMap((row) =>
      Object.values(row).filter(
        (value): value is string => typeof value === "string",
      ),
    );
    if (
      integrityValues.length !== 1 ||
      integrityValues[0]?.toLowerCase() !== "ok"
    ) {
      throw new BackupValidationError("备份文件未通过 SQLite 完整性检查。");
    }

    const foreignKeyErrors = sqlite
      .prepare("PRAGMA foreign_key_check")
      .all();
    if (foreignKeyErrors.length > 0) {
      throw new BackupValidationError("备份文件包含外键孤儿记录。");
    }

    for (const table of [
      "__drizzle_migrations",
      "rooms",
      "players",
      "event_log",
      "processed_actions",
    ]) {
      if (!tableExists(sqlite, table)) {
        throw new BackupValidationError(
          `备份文件缺少必需表 ${table}。`,
        );
      }
    }
    const roomColumns = sqlite
      .prepare("PRAGMA table_info(rooms)")
      .all() as Array<{ name?: unknown }>;
    if (
      !roomColumns.some((column) => column.name === "updated_at") ||
      !roomColumns.some((column) => column.name === "state_version")
    ) {
      throw new BackupValidationError(
        "备份文件缺少 rooms.updated_at 或 rooms.state_version。",
      );
    }

    const stateVersions = (
      sqlite
        .prepare(
          "SELECT DISTINCT state_version AS version FROM rooms ORDER BY state_version",
        )
        .all() as Array<{ version?: unknown }>
    ).map((row) => Number(row.version));
    if (
      stateVersions.some(
        (version) =>
          !Number.isInteger(version) ||
          version < 1 ||
          version > ROOM_STATE_FORMAT_VERSION,
      )
    ) {
      throw new BackupValidationError(
        "备份包含当前服务端不支持的持久化状态版本。",
      );
    }
    new SqliteRoomRepository(database).loadRooms();

    return {
      roomCount: tableCount(sqlite, "rooms"),
      playerCount: tableCount(sqlite, "players"),
      eventCount: tableCount(sqlite, "event_log"),
      processedActionCount: tableCount(sqlite, "processed_actions"),
      stateVersions,
    };
  } catch (error) {
    if (error instanceof BackupValidationError) {
      throw error;
    }
    throw new BackupValidationError(
      `备份文件无法作为 SQLite 数据库打开或校验：${
        error instanceof Error ? error.message : "未知错误"
      }`,
    );
  } finally {
    database?.close();
  }
}

export function defaultBackupFileName(now: Date = new Date()): string {
  const timestamp = now
    .toISOString()
    .replaceAll("-", "")
    .replaceAll(":", "")
    .replace(".", "");
  return `hako-onna-${timestamp}.sqlite`;
}

export function applyBackupRetention(
  backupDirectory: string,
  policy: BackupRetentionPolicy,
  now: number = Date.now(),
): string[] {
  const directory = resolve(backupDirectory);
  if (!existsSync(directory)) {
    return [];
  }
  const candidates = Array.from(new Set(readdirSync(directory)))
    .flatMap((name) => {
      const timestamp = timestampFromBackupName(name);
      const path = join(directory, name);
      return timestamp === null || !statSync(path).isFile()
        ? []
        : [{ name, path, timestamp }];
    })
    .sort((left, right) => right.timestamp - left.timestamp);

  const retentionMs = policy.retentionDays * 24 * 60 * 60 * 1_000;
  const removed: string[] = [];
  for (const [index, candidate] of candidates.entries()) {
    if (
      now - candidate.timestamp > retentionMs ||
      index >= policy.maxCount
    ) {
      rmSync(candidate.path, { force: true });
      removed.push(candidate.path);
    }
  }
  return removed;
}

function acquireBackupLock(directory: string): () => void {
  const lockPath = join(directory, ".backup.lock");
  const token = randomUUID();
  const payload = JSON.stringify({
    token,
    pid: process.pid,
    startedAt: new Date().toISOString(),
  });

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      writeFileSync(lockPath, payload, {
        encoding: "utf8",
        flag: "wx",
      });
      return () => {
        try {
          const current = JSON.parse(
            readFileSync(lockPath, "utf8"),
          ) as { token?: unknown };
          if (current.token === token) {
            rmSync(lockPath, { force: true });
          }
        } catch {
          // 锁文件已被外部移除或替换时，不删除其他任务的锁。
        }
      };
    } catch (error) {
      if (!isAlreadyExists(error)) {
        throw new BackupLockError(
          `无法创建 SQLite 备份锁：${lockPath}`,
        );
      }
      const ownerPid = readLockPid(lockPath);
      if (ownerPid !== null && !isProcessRunning(ownerPid)) {
        rmSync(lockPath, { force: true });
        continue;
      }
      throw new BackupLockError(
        "已有 SQLite 备份任务持锁；若确认没有备份进程运行，请人工移除过期 .backup.lock 后重试。",
      );
    }
  }
  throw new BackupLockError("无法获取 SQLite 备份锁。");
}

function readLockPid(lockPath: string): number | null {
  try {
    const parsed = JSON.parse(readFileSync(lockPath, "utf8")) as {
      pid?: unknown;
    };
    return typeof parsed.pid === "number" &&
      Number.isSafeInteger(parsed.pid) &&
      parsed.pid > 0
      ? parsed.pid
      : null;
  } catch {
    return null;
  }
}

function isProcessRunning(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return !(
      error instanceof Error &&
      "code" in error &&
      error.code === "ESRCH"
    );
  }
}

function isAlreadyExists(error: unknown): boolean {
  return (
    error instanceof Error &&
    "code" in error &&
    error.code === "EEXIST"
  );
}

function tableExists(
  sqlite: Database.Database,
  tableName: string,
): boolean {
  return Boolean(
    sqlite
      .prepare(
        "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?",
      )
      .get(tableName),
  );
}

function tableCount(
  sqlite: Database.Database,
  tableName: string,
): number {
  const row = sqlite
    .prepare(`SELECT COUNT(*) AS count FROM "${tableName}"`)
    .get() as { count?: unknown };
  return Number(row.count);
}

function fileTimestamp(path: string): Date | null {
  const timestamp = timestampFromBackupName(
    path.split(/[\\/]/).at(-1) ?? "",
  );
  return timestamp === null ? null : new Date(timestamp);
}

function timestampFromBackupName(name: string): number | null {
  const match = BACKUP_FILE_PATTERN.exec(name);
  if (!match) {
    return null;
  }
  const [, year, month, day, hour, minute, second, millisecond] =
    match;
  if (
    year === undefined ||
    month === undefined ||
    day === undefined ||
    hour === undefined ||
    minute === undefined ||
    second === undefined ||
    millisecond === undefined
  ) {
    return null;
  }
  return Date.UTC(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute),
    Number(second),
    Number(millisecond),
  );
}

function sha256File(path: string): string {
  const hash = createHash("sha256");
  const buffer = Buffer.allocUnsafe(1024 * 1024);
  const descriptor = openSync(path, "r");
  try {
    let bytesRead = 0;
    do {
      bytesRead = readSync(descriptor, buffer, 0, buffer.length, null);
      if (bytesRead > 0) {
        hash.update(buffer.subarray(0, bytesRead));
      }
    } while (bytesRead > 0);
  } finally {
    closeSync(descriptor);
  }
  return hash.digest("hex");
}

function readPositiveInteger(
  raw: string | undefined,
  variable: string,
  defaultValue: number,
  max: number,
): number {
  if (raw === undefined || raw.trim() === "") {
    return defaultValue;
  }
  if (!/^[1-9]\d*$/.test(raw.trim())) {
    throw new Error(`${variable} 必须是大于 0 的十进制整数。`);
  }
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value > max) {
    throw new Error(
      `${variable} 必须在 1 到 ${String(max)} 之间。`,
    );
  }
  return value;
}
