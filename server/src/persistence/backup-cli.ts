import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { openHakoDatabaseReadonly } from "./database.ts";
import {
  applyBackupRetention,
  defaultBackupFileName,
  loadBackupRetentionPolicy,
  SqliteBackupService,
} from "./backup.ts";

const projectRoot = fileURLToPath(new URL("../../../", import.meta.url));
const configuredDatabasePath = process.env.HAKO_DATABASE_PATH?.trim();
const databasePath = configuredDatabasePath
  ? resolve(configuredDatabasePath)
  : resolve(projectRoot, "data", "hako-onna.sqlite");
const configuredBackupDirectory = process.env.HAKO_BACKUP_DIR?.trim();
const backupDirectory = configuredBackupDirectory
  ? resolve(configuredBackupDirectory)
  : resolve(projectRoot, "data", "backups");

try {
  const parsed = parseArguments(process.argv.slice(2));
  if (parsed.help) {
    printHelp();
  } else {
    if (!existsSync(databasePath)) {
      throw new Error(`数据库文件不存在：${databasePath}`);
    }
    const outputPath = resolve(
      parsed.output ?? join(backupDirectory, defaultBackupFileName()),
    );
    const retention = loadBackupRetentionPolicy(process.env);
    const database = openHakoDatabaseReadonly(databasePath);
    try {
      const service = new SqliteBackupService(database);
      const result = await service.createBackup(outputPath, {
        backupDirectory: parsed.output
          ? dirname(outputPath)
          : backupDirectory,
      });
      const removed = applyBackupRetention(
        dirname(outputPath),
        retention,
      );
      console.log(
        JSON.stringify(
          {
            ok: true,
            databasePath,
            backup: result,
            retained: {
              retentionDays: retention.retentionDays,
              maxCount: retention.maxCount,
            },
            removedOldBackups: removed,
          },
          null,
          2,
        ),
      );
    } finally {
      database.close();
    }
  }
} catch (error) {
  console.error(
    `SQLite 在线备份失败：${
      error instanceof Error ? error.message : "未知错误"
    }`,
  );
  process.exitCode = 1;
}

function parseArguments(args: string[]): {
  output?: string;
  help: boolean;
} {
  let output: string | undefined;
  let help = false;
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === "--help" || argument === "-h") {
      help = true;
      continue;
    }
    if (argument === "--output") {
      const value = args[index + 1]?.trim();
      if (!value) {
        throw new Error("--output 需要一个明确的文件路径。");
      }
      output = value;
      index += 1;
      continue;
    }
    throw new Error(`无法识别的参数：${String(argument)}`);
  }
  return { ...(output ? { output } : {}), help };
}

function printHelp(): void {
  console.log(
    [
      "用法：npm run db:backup --workspace server -- [--output <备份文件>]",
      "",
      "默认备份到 data/backups/hako-onna-<UTC时间>.sqlite。",
      "HAKO_DATABASE_PATH 指定源数据库；HAKO_BACKUP_DIR 指定默认备份目录。",
      "HAKO_BACKUP_RETENTION_DAYS 与 HAKO_BACKUP_MAX_COUNT 控制自动备份保留。",
    ].join("\n"),
  );
}
