import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
} from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { randomUUID } from "node:crypto";

import {
  verifySqliteBackup,
  type BackupVerification,
} from "./backup.ts";

export interface RestoreResult {
  databasePath: string;
  backupPath: string;
  rollbackDirectory: string | null;
  verification: BackupVerification;
}

export function restoreDatabaseFromBackup(options: {
  backupPath: string;
  databasePath: string;
  now?: Date;
}): RestoreResult {
  const backupPath = resolve(options.backupPath);
  const databasePath = resolve(options.databasePath);
  if (backupPath === databasePath) {
    throw new Error("恢复源与目标数据库必须是不同文件。");
  }
  if (!existsSync(backupPath) || !statSync(backupPath).isFile()) {
    throw new Error(`备份文件不存在：${backupPath}`);
  }

  // 必须在停止服务并取得数据库单实例锁后调用。
  const sourceVerification = verifySqliteBackup(backupPath);
  mkdirSync(dirname(databasePath), { recursive: true });
  const restoreId = randomUUID();
  const stagedPath = join(
    dirname(databasePath),
    `.${restoreId}.restore-stage.sqlite`,
  );
  const timestamp = (options.now ?? new Date())
    .toISOString()
    .replaceAll("-", "")
    .replaceAll(":", "")
    .replace(".", "");
  const rollbackDirectory = join(
    dirname(databasePath),
    `${basename(databasePath)}.pre-restore-${timestamp}-${restoreId.slice(0, 8)}`,
  );
  const movedOriginals: Array<{ from: string; to: string }> = [];
  let stagedInstalled = false;

  try {
    copyFileSync(backupPath, stagedPath);
    verifySqliteBackup(stagedPath);

    const originals = [
      databasePath,
      `${databasePath}-wal`,
      `${databasePath}-shm`,
    ].filter((path) => existsSync(path));
    if (originals.length > 0) {
      mkdirSync(rollbackDirectory, { recursive: true });
    }
    for (const original of originals) {
      const destination = join(rollbackDirectory, basename(original));
      renameSync(original, destination);
      movedOriginals.push({ from: original, to: destination });
    }

    renameSync(stagedPath, databasePath);
    stagedInstalled = true;
    const verification = verifySqliteBackup(databasePath);
    if (
      verification.roomCount !== sourceVerification.roomCount ||
      verification.playerCount !== sourceVerification.playerCount ||
      verification.eventCount !== sourceVerification.eventCount ||
      verification.processedActionCount !==
        sourceVerification.processedActionCount
    ) {
      throw new Error("恢复后的记录数量与已校验备份不一致。");
    }

    return {
      databasePath,
      backupPath,
      rollbackDirectory:
        movedOriginals.length > 0 ? rollbackDirectory : null,
      verification,
    };
  } catch (error) {
    for (const stagedFile of [
      stagedPath,
      `${stagedPath}-wal`,
      `${stagedPath}-shm`,
    ]) {
      if (existsSync(stagedFile)) {
        rmSync(stagedFile, { force: true });
      }
    }
    if (stagedInstalled) {
      for (const installedFile of [
        databasePath,
        `${databasePath}-wal`,
        `${databasePath}-shm`,
      ]) {
        if (existsSync(installedFile)) {
          rmSync(installedFile, { force: true });
        }
      }
    }
    for (const moved of movedOriginals.reverse()) {
      if (existsSync(moved.to)) {
        renameSync(moved.to, moved.from);
      }
    }
    if (
      existsSync(rollbackDirectory) &&
      !hasDirectoryEntries(rollbackDirectory)
    ) {
      rmSync(rollbackDirectory, { recursive: false, force: true });
    }
    throw error;
  }
}

function hasDirectoryEntries(directory: string): boolean {
  return readdirSync(directory).length > 0;
}
