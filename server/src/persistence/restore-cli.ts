import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { acquireDatabaseLock } from "./database-lock.ts";
import { restoreDatabaseFromBackup } from "./restore.ts";

const projectRoot = fileURLToPath(new URL("../../../", import.meta.url));

try {
  const parsed = parseArguments(process.argv.slice(2));
  if (parsed.help) {
    printHelp();
  } else {
    const configuredDatabasePath =
      parsed.database ?? process.env.HAKO_DATABASE_PATH?.trim();
    const databasePath = configuredDatabasePath
      ? resolve(configuredDatabasePath)
      : resolve(projectRoot, "data", "hako-onna.sqlite");
    const lock = acquireDatabaseLock(databasePath, "restore");
    try {
      const result = restoreDatabaseFromBackup({
        backupPath: parsed.backup,
        databasePath,
      });
      console.log(
        JSON.stringify(
          {
            ok: true,
            ...result,
            nextStep:
              "重新启动服务；确认恢复结果无误后再人工清理 rollbackDirectory。",
          },
          null,
          2,
        ),
      );
    } finally {
      lock.release();
    }
  }
} catch (error) {
  console.error(
    `SQLite 停服恢复失败：${
      error instanceof Error ? error.message : "未知错误"
    }`,
  );
  process.exitCode = 1;
}

function parseArguments(args: string[]): {
  backup: string;
  database?: string;
  help: boolean;
} {
  let backup: string | undefined;
  let database: string | undefined;
  let help = false;
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === "--help" || argument === "-h") {
      help = true;
      continue;
    }
    if (argument === "--backup") {
      backup = requiredValue(args, index, "--backup");
      index += 1;
      continue;
    }
    if (argument === "--database") {
      database = requiredValue(args, index, "--database");
      index += 1;
      continue;
    }
    throw new Error(`无法识别的参数：${String(argument)}`);
  }
  if (!help && !backup) {
    throw new Error("缺少必填参数 --backup <已校验备份文件>。");
  }
  return {
    backup: backup ?? "",
    ...(database ? { database } : {}),
    help,
  };
}

function requiredValue(
  args: string[],
  index: number,
  argument: string,
): string {
  const value = args[index + 1]?.trim();
  if (!value) {
    throw new Error(`${argument} 需要一个明确路径。`);
  }
  return value;
}

function printHelp(): void {
  console.log(
    [
      "用法：npm run db:restore --workspace server -- --backup <备份文件> [--database <目标数据库>]",
      "",
      "服务必须停止。命令会持有数据库单实例锁，先把当前数据库及 WAL/SHM",
      "移入 *.pre-restore-* 保留目录，再安装并再次校验备份。",
    ].join("\n"),
  );
}
