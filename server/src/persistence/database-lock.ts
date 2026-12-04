import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, resolve } from "node:path";
import { randomUUID } from "node:crypto";

export class DatabaseLockError extends Error {
  readonly code = "DATABASE_IN_USE";
  readonly lockPath: string;

  constructor(lockPath: string, message: string) {
    super(message);
    this.name = "DatabaseLockError";
    this.lockPath = lockPath;
  }
}

export interface DatabaseLock {
  readonly path: string;
  release(): void;
}

export function acquireDatabaseLock(
  databasePath: string,
  owner: "server" | "restore",
): DatabaseLock {
  const resolvedDatabasePath = resolve(databasePath);
  const lockPath = `${resolvedDatabasePath}.server.lock`;
  mkdirSync(dirname(lockPath), { recursive: true });
  const token = randomUUID();
  const payload = JSON.stringify({
    token,
    owner,
    pid: process.pid,
    databasePath: resolvedDatabasePath,
    startedAt: new Date().toISOString(),
  });

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      writeFileSync(lockPath, payload, {
        encoding: "utf8",
        flag: "wx",
      });
      return lockHandle(lockPath, token);
    } catch (error) {
      if (!isAlreadyExists(error)) {
        throw new DatabaseLockError(
          lockPath,
          `无法创建数据库单实例锁：${lockPath}`,
        );
      }
      const lock = readLock(lockPath);
      if (lock && !isProcessRunning(lock.pid)) {
        rmSync(lockPath, { force: true });
        continue;
      }
      throw new DatabaseLockError(
        lockPath,
        `数据库正由进程 ${String(lock?.pid ?? "未知")} 使用；请先停止服务，再执行恢复。锁文件：${lockPath}`,
      );
    }
  }
  throw new DatabaseLockError(lockPath, "无法获取数据库单实例锁。");
}

function lockHandle(path: string, token: string): DatabaseLock {
  let released = false;
  return {
    path,
    release() {
      if (released) {
        return;
      }
      released = true;
      const current = readLock(path);
      if (current?.token === token && existsSync(path)) {
        rmSync(path, { force: true });
      }
    },
  };
}

function readLock(
  lockPath: string,
): { token: string; pid: number } | null {
  try {
    const parsed = JSON.parse(readFileSync(lockPath, "utf8")) as {
      token?: unknown;
      pid?: unknown;
    };
    return typeof parsed.token === "string" &&
      typeof parsed.pid === "number" &&
      Number.isSafeInteger(parsed.pid) &&
      parsed.pid > 0
      ? { token: parsed.token, pid: parsed.pid }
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
