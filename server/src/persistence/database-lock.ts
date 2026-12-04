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

interface ProcessIdentity {
  pid: number;
  bootId: string | null;
  startTicks: string | null;
}

export function acquireDatabaseLock(
  databasePath: string,
  owner: "server" | "restore",
): DatabaseLock {
  const resolvedDatabasePath = resolve(databasePath);
  const lockPath = `${resolvedDatabasePath}.server.lock`;
  mkdirSync(dirname(lockPath), { recursive: true });
  const token = randomUUID();
  const processIdentity = currentProcessIdentity(process.pid);
  const payload = JSON.stringify({
    token,
    owner,
    pid: process.pid,
    processIdentity,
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
      if (lock && !isLockOwnerRunning(lock)) {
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
): { token: string; pid: number; processIdentity: ProcessIdentity | null } | null {
  try {
    const parsed = JSON.parse(readFileSync(lockPath, "utf8")) as {
      token?: unknown;
      pid?: unknown;
      processIdentity?: unknown;
    };
    if (
      typeof parsed.token !== "string" ||
      typeof parsed.pid !== "number" ||
      !Number.isSafeInteger(parsed.pid) ||
      parsed.pid <= 0
    ) {
      return null;
    }
    return {
      token: parsed.token,
      pid: parsed.pid,
      processIdentity: readProcessIdentity(parsed.processIdentity),
    };
  } catch {
    return null;
  }
}

function readProcessIdentity(value: unknown): ProcessIdentity | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }
  const candidate = value as {
    pid?: unknown;
    bootId?: unknown;
    startTicks?: unknown;
  };
  if (
    typeof candidate.pid !== "number" ||
    !Number.isSafeInteger(candidate.pid) ||
    candidate.pid <= 0 ||
    (candidate.bootId !== null && typeof candidate.bootId !== "string") ||
    (candidate.startTicks !== null &&
      typeof candidate.startTicks !== "string")
  ) {
    return null;
  }
  return {
    pid: candidate.pid,
    bootId: candidate.bootId,
    startTicks: candidate.startTicks,
  };
}

function currentProcessIdentity(pid: number): ProcessIdentity {
  return {
    pid,
    bootId: readLinuxBootId(),
    startTicks: readLinuxProcessStartTicks(pid),
  };
}

function isLockOwnerRunning(lock: {
  pid: number;
  processIdentity: ProcessIdentity | null;
}): boolean {
  const identity = lock.processIdentity;
  if (!identity || identity.pid !== lock.pid) {
    return isProcessRunning(lock.pid);
  }

  if (identity.bootId !== null) {
    const currentBootId = readLinuxBootId();
    if (currentBootId !== null && currentBootId !== identity.bootId) {
      return false;
    }
  }

  if (identity.startTicks !== null) {
    const currentStartTicks = readLinuxProcessStartTicks(lock.pid);
    if (currentStartTicks === null || currentStartTicks !== identity.startTicks) {
      return false;
    }
  }

  return isProcessRunning(lock.pid);
}

function readLinuxBootId(): string | null {
  try {
    return readFileSync("/proc/sys/kernel/random/boot_id", "utf8").trim();
  } catch {
    return null;
  }
}

function readLinuxProcessStartTicks(pid: number): string | null {
  try {
    const stat = readFileSync(`/proc/${String(pid)}/stat`, "utf8");
    const commandEnd = stat.lastIndexOf(")");
    if (commandEnd < 0) {
      return null;
    }
    const fields = stat.slice(commandEnd + 2).trim().split(/\s+/);
    return fields[19] ?? null;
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
