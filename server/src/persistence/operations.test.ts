import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

import Database from "better-sqlite3";

import { createGameServer } from "../app.ts";
import { RoomCleanupScheduler } from "../rooms/room-cleanup-scheduler.ts";
import {
  RoomManager,
  type RoomManagerOptions,
} from "../rooms/room-manager.ts";
import {
  DEFAULT_ROOM_RETENTION_POLICY,
  loadRoomRetentionPolicy,
  type RoomRetentionPolicy,
} from "../rooms/room-retention.ts";
import {
  applyBackupRetention,
  defaultBackupFileName,
  SqliteBackupService,
  verifySqliteBackup,
} from "./backup.ts";
import { acquireDatabaseLock } from "./database-lock.ts";
import { openHakoDatabase, openHakoDatabaseReadonly } from "./database.ts";
import { restoreDatabaseFromBackup } from "./restore.ts";
import { SqliteRoomRepository } from "./room-repository.ts";

const BASE_TIME = Date.UTC(2026, 0, 1, 0, 0, 0);
const HOUR = 60 * 60 * 1_000;
const DAY = 24 * HOUR;

function temporaryWorkspace(): { directory: string; database: string } {
  const directory = mkdtempSync(join(tmpdir(), "hako-operations-"));
  return { directory, database: join(directory, "hako.sqlite") };
}

function managerOptions(
  now: () => number,
  overrides: Omit<RoomManagerOptions, "repository"> = {},
): Omit<RoomManagerOptions, "repository"> {
  return {
    roomCodeFactory: () => "MAIN22",
    shuffleCards: (values) => [...values],
    shuffleRooms: (tileIds) => [...tileIds],
    shuffleStoryTiles: <T>(values: T[]) => [...values],
    shufflePowers: <T>(values: T[]) => [...values],
    selectHakoOnna: (playerIds) => playerIds[2] ?? playerIds[0] ?? "",
    autoCompleteVisitorItemSetup: true,
    autoCompleteHakoStartSetup: true,
    now,
    ...overrides,
  };
}

function openContext(
  databasePath: string,
  now: () => number,
  overrides: Omit<RoomManagerOptions, "repository"> = {},
): {
  database: ReturnType<typeof openHakoDatabase>;
  repository: SqliteRoomRepository;
  rooms: RoomManager;
} {
  const database = openHakoDatabase(databasePath);
  const repository = new SqliteRoomRepository(database);
  const rooms = new RoomManager({
    ...managerOptions(now, overrides),
    repository,
  });
  return { database, repository, rooms };
}

function createThreePlayers(rooms: RoomManager): {
  hostId: string;
} {
  const host = rooms.createRoom(
    { displayName: "运维访客甲", visitorItemPoolMode: "standard" },
    "ops-socket-a",
  );
  rooms.joinRoom(
    { roomCode: "MAIN22", displayName: "运维访客乙" },
    "ops-socket-b",
  );
  rooms.joinRoom(
    { roomCode: "MAIN22", displayName: "运维箱女" },
    "ops-socket-c",
  );
  return {
    hostId: host.session.playerId,
  };
}

test("room retention configuration is strict and defaults are explicit", () => {
  assert.deepEqual(loadRoomRetentionPolicy({}), DEFAULT_ROOM_RETENTION_POLICY);
  assert.deepEqual(
    loadRoomRetentionPolicy({
      HAKO_LOBBY_RETENTION_HOURS: "12",
      HAKO_ACTIVE_ROOM_RETENTION_DAYS: "45",
      HAKO_FINISHED_ROOM_RETENTION_DAYS: "3",
      HAKO_ROOM_CLEANUP_INTERVAL_MINUTES: "15",
    }),
    {
      lobbyRetentionHours: 12,
      activeRoomRetentionDays: 45,
      finishedRoomRetentionDays: 3,
      cleanupIntervalMinutes: 15,
    },
  );

  for (const [variable, value] of [
    ["HAKO_LOBBY_RETENTION_HOURS", "0"],
    ["HAKO_ACTIVE_ROOM_RETENTION_DAYS", "-1"],
    ["HAKO_FINISHED_ROOM_RETENTION_DAYS", "1.5"],
    ["HAKO_ROOM_CLEANUP_INTERVAL_MINUTES", "1e2"],
    ["HAKO_ROOM_CLEANUP_INTERVAL_MINUTES", "abc"],
  ] as const) {
    assert.throws(
      () => loadRoomRetentionPolicy({ [variable]: value }),
      (error) =>
        error instanceof Error &&
        error.message.includes(variable) &&
        error.message.includes("大于 0 的十进制整数"),
    );
  }
});

test("production startup fails clearly before touching files when retention config is invalid", () => {
  const temporary = temporaryWorkspace();
  try {
    const serverRoot = fileURLToPath(new URL("../../", import.meta.url));
    const result = spawnSync(process.execPath, ["src/index.ts"], {
      cwd: serverRoot,
      encoding: "utf8",
      timeout: 10_000,
      env: {
        ...process.env,
        HAKO_DATABASE_PATH: temporary.database,
        HAKO_LOBBY_RETENTION_HOURS: "0",
        PORT: "0",
      },
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /HAKO_LOBBY_RETENTION_HOURS/);
    assert.match(result.stderr, /大于 0 的十进制整数/);
    assert.equal(existsSync(temporary.database), false);
    assert.equal(existsSync(`${temporary.database}.server.lock`), false);
  } finally {
    rmSync(temporary.directory, { recursive: true, force: true });
  }
});

test("retention activity comes from the persisted authoritative room timestamp", () => {
  const temporary = temporaryWorkspace();
  let context: ReturnType<typeof openContext> | null = null;
  try {
    let now = BASE_TIME;
    context = openContext(temporary.database, () => now);
    context.rooms.createRoom(
      { displayName: "活动时间房主" },
      "activity-socket",
    );
    now = BASE_TIME + 2 * HOUR;
    context.rooms.markDisconnected("activity-socket");
    context.rooms.close();
    context = null;

    context = openContext(temporary.database, () => now);
    const room = context.repository.loadRooms()[0];
    assert.ok(room);
    assert.equal(room.createdAt, BASE_TIME);
    assert.equal(room.updatedAt, BASE_TIME + 2 * HOUR);
  } finally {
    context?.rooms.close();
    rmSync(temporary.directory, { recursive: true, force: true });
  }
});

test("online rooms are never removed and lobby cleanup uses authoritative activity", () => {
  const temporary = temporaryWorkspace();
  let context: ReturnType<typeof openContext> | null = null;
  try {
    let now = BASE_TIME;
    context = openContext(temporary.database, () => now);
    const host = context.rooms.createRoom(
      { displayName: "大厅房主" },
      "lobby-socket",
    );
    const policy: RoomRetentionPolicy = {
      ...DEFAULT_ROOM_RETENTION_POLICY,
      lobbyRetentionHours: 24,
    };

    now += 25 * HOUR;
    assert.deepEqual(
      context.rooms.previewExpiredRooms(policy, now),
      [],
    );

    now = BASE_TIME;
    context.rooms.markDisconnected("lobby-socket");
    now = BASE_TIME + 25 * HOUR;
    const preview = context.rooms.previewExpiredRooms(policy, now);
    assert.equal(preview.length, 1);
    assert.equal(preview[0]?.roomStatus, "lobby");
    assert.equal(preview[0]?.reason, "lobby-inactive");
    assert.equal(
      context.repository.loadRooms()[0]?.code,
      host.session.roomCode,
    );

    const removed = context.rooms.cleanupRoomIfExpired(
      "MAIN22",
      policy,
      now,
    );
    assert.equal(removed?.reason, "lobby-inactive");
    assert.equal(context.repository.loadRooms().length, 0);
  } finally {
    context?.rooms.close();
    rmSync(temporary.directory, { recursive: true, force: true });
  }
});

test("played rooms use 30-day retention while finished rooms use 7-day retention", () => {
  const temporary = temporaryWorkspace();
  let context: ReturnType<typeof openContext> | null = null;
  try {
    let now = BASE_TIME;
    context = openContext(temporary.database, () => now);
    const players = createThreePlayers(context.rooms);
    const started = context.rooms.startGame("MAIN22", players.hostId);
    assert.equal(started.status, "playing");

    const beforeCleanup = context.repository.loadRooms()[0];
    assert.ok(beforeCleanup);
    beforeCleanup.updatedAt = BASE_TIME;
    context.repository.saveRoom(beforeCleanup);
    context.rooms.close();
    context = null;

    now = BASE_TIME + 8 * DAY;
    context = openContext(temporary.database, () => now);
    const activePreview = context.rooms.previewExpiredRooms(
      DEFAULT_ROOM_RETENTION_POLICY,
      now,
    );
    assert.equal(activePreview.length, 0);

    const finished = context.repository.loadRooms()[0];
    assert.ok(finished?.game);
    finished.game.phase = "GAME_OVER";
    finished.game.winner = "visitors";
    finished.game.endReason = "visitors-escaped";
    finished.updatedAt = BASE_TIME;
    context.repository.saveRoom(finished);
    context.rooms.close();
    context = null;

    context = openContext(temporary.database, () => now);
    const finishedPreview = context.rooms.previewExpiredRooms(
      DEFAULT_ROOM_RETENTION_POLICY,
      now,
    );
    assert.equal(finishedPreview.length, 1);
    assert.equal(finishedPreview[0]?.roomStatus, "finished");
    assert.equal(
      finishedPreview[0]?.reason,
      "finished-retention-expired",
    );
    assert.equal(context.repository.loadRooms().length, 1);
  } finally {
    context?.rooms.close();
    rmSync(temporary.directory, { recursive: true, force: true });
  }
});

test("cleanup removes room, players, events, processed actions, and leaves no orphans", () => {
  const temporary = temporaryWorkspace();
  let context: ReturnType<typeof openContext> | null = null;
  try {
    let now = BASE_TIME;
    context = openContext(temporary.database, () => now);
    const host = createThreePlayers(context.rooms);
    context.rooms.startGame("MAIN22", host.hostId);
    const snapshot = context.rooms.getSnapshot("MAIN22", host.hostId);
    const currentVisitorId = snapshot.game?.currentVisitorId;
    assert.ok(currentVisitorId);
    context.rooms.performAction("MAIN22", currentVisitorId, {
      type: "noise.flip",
      actionId: "maintenance-noise-flip",
      cardPosition: 0,
    });

    const record = context.repository.loadRooms()[0];
    assert.ok(record?.game);
    record.game.phase = "GAME_OVER";
    record.game.winner = "hako-onna";
    record.game.endReason = "all-visitors-dead";
    record.updatedAt = BASE_TIME;
    context.repository.saveRoom(record);
    context.rooms.close();
    context = null;
    context = openContext(temporary.database, () => now);
    assert.ok(
      tableCount(context.database.sqlite, "processed_actions") > 0,
    );
    assert.ok(tableCount(context.database.sqlite, "event_log") > 0);

    now = BASE_TIME + 8 * DAY;
    const removed = context.rooms.cleanupRoomIfExpired(
      "MAIN22",
      DEFAULT_ROOM_RETENTION_POLICY,
      now,
    );
    assert.equal(removed?.roomStatus, "finished");
    for (const table of [
      "rooms",
      "players",
      "event_log",
      "processed_actions",
    ]) {
      assert.equal(tableCount(context.database.sqlite, table), 0);
    }
    assert.deepEqual(
      context.database.sqlite.prepare("PRAGMA foreign_key_check").all(),
      [],
    );
  } finally {
    context?.rooms.close();
    rmSync(temporary.directory, { recursive: true, force: true });
  }
});

test("cleanup logging exposes only room code, status, activity, and reason", () => {
  const temporary = temporaryWorkspace();
  let context: ReturnType<typeof openContext> | null = null;
  try {
    let now = BASE_TIME;
    context = openContext(temporary.database, () => now);
    createThreePlayers(context.rooms);
    context.rooms.startGame(
      "MAIN22",
      context.repository.loadRooms()[0]?.hostPlayerId ?? "",
    );
    const record = context.repository.loadRooms()[0];
    assert.ok(record?.game);
    record.game.phase = "GAME_OVER";
    record.game.winner = "hako-onna";
    record.game.endReason = "visitors-surrendered";
    record.updatedAt = BASE_TIME;
    record.players.forEach((player) => {
      player.connected = false;
      player.socketId = null;
    });
    const reconnectToken = record.players[0]?.reconnectToken;
    assert.ok(reconnectToken);
    context.repository.saveRoom(record);
    context.rooms.close();
    context = null;

    now = BASE_TIME + 8 * DAY;
    context = openContext(temporary.database, () => now);
    const entries: Array<Record<string, unknown>> = [];
    const scheduler = new RoomCleanupScheduler({
      rooms: context.rooms,
      policy: DEFAULT_ROOM_RETENTION_POLICY,
      now: () => now,
      logger: {
        info: (fields) => entries.push(fields),
        error: (fields) => entries.push(fields),
      },
    });
    const result = scheduler.start();
    scheduler.close();
    assert.equal(result.cleaned.length, 1);
    assert.deepEqual(Object.keys(entries[0] ?? {}).sort(), [
      "lastActivityAt",
      "reason",
      "roomCode",
      "status",
    ]);
    assert.equal(JSON.stringify(entries).includes(reconnectToken), false);
  } finally {
    context?.rooms.close();
    rmSync(temporary.directory, { recursive: true, force: true });
  }
});

test("production startup cleanup removes only expired rooms and survives restart", async () => {
  const temporary = temporaryWorkspace();
  let context: ReturnType<typeof openContext> | null = null;
  let server: ReturnType<typeof createGameServer> | null = null;
  try {
    let now = BASE_TIME;
    context = openContext(temporary.database, () => now);
    context.rooms.createRoom(
      { displayName: "超时大厅" },
      "startup-cleanup-socket",
    );
    context.rooms.markDisconnected("startup-cleanup-socket");
    context.rooms.close();
    context = null;

    now = BASE_TIME + 25 * HOUR;
    server = createGameServer({
      serveClient: false,
      databasePath: temporary.database,
      now: () => now,
      roomRetentionPolicy: DEFAULT_ROOM_RETENTION_POLICY,
    });
    assert.throws(
      () => server?.rooms.describeRoom("MAIN22"),
      /没有找到这个房间/,
    );
    const verify = new Database(temporary.database, {
      readonly: true,
    });
    assert.equal(tableCount(verify, "rooms"), 0);
    verify.close();
    await server.app.close();
    server = null;

    server = createGameServer({
      serveClient: false,
      databasePath: temporary.database,
      now: () => now,
      roomRetentionPolicy: DEFAULT_ROOM_RETENTION_POLICY,
    });
    await server.app.listen({ host: "127.0.0.1", port: 0 });
    const response = await server.app.inject({
      method: "GET",
      url: "/health",
    });
    assert.equal(response.statusCode, 200);
  } finally {
    if (server) {
      await server.app.close();
    }
    context?.rooms.close();
    rmSync(temporary.directory, { recursive: true, force: true });
  }
});

test("online backup accepts concurrent room writes, validates, and rejects a second task", async () => {
  const temporary = temporaryWorkspace();
  let context: ReturnType<typeof openContext> | null = null;
  try {
    const now = () => BASE_TIME;
    context = openContext(temporary.database, now);
    context.rooms.createRoom(
      { displayName: "备份房主" },
      "backup-socket",
    );
    const readonly = openHakoDatabaseReadonly(temporary.database);
    const backupDirectory = join(temporary.directory, "backups");
    const output = join(
      backupDirectory,
      defaultBackupFileName(new Date(BASE_TIME)),
    );
    try {
      const service = new SqliteBackupService(readonly);
      const backupPromise = service.createBackup(output, {
        backupDirectory,
      });
      context.rooms.joinRoom(
        { roomCode: "MAIN22", displayName: "备份期间加入" },
        "backup-socket-b",
      );
      await assert.rejects(
        () =>
          service.createBackup(
            join(backupDirectory, "second.sqlite"),
            { backupDirectory },
          ),
        (error) =>
          error instanceof Error &&
          "code" in error &&
          error.code === "BACKUP_IN_PROGRESS",
      );
      const result = await backupPromise;
      assert.ok(result.bytes > 0);
      assert.match(result.sha256, /^[a-f0-9]{64}$/);
      const verification = verifySqliteBackup(result.path);
      assert.equal(verification.roomCount, 1);
      assert.ok(verification.playerCount >= 1);
      assert.equal(verification.stateVersions[0], 9);
      assert.equal(existsSync(`${result.path}-wal`), false);
      assert.equal(existsSync(`${result.path}-shm`), false);
      assert.equal(
        context.repository.loadRooms()[0]?.players.length,
        2,
      );
    } finally {
      readonly.close();
    }
  } finally {
    context?.rooms.close();
    rmSync(temporary.directory, { recursive: true, force: true });
  }
});

test("backup retention removes only expired or excess managed backup names", () => {
  const temporary = temporaryWorkspace();
  try {
    const directory = join(temporary.directory, "retention");
    mkdirSync(directory, { recursive: true });
    const fileNames = [
      "hako-onna-20260101T000000-000Z.sqlite",
      "hako-onna-20260130T000000-000Z.sqlite",
      "hako-onna-20260131T000000-000Z.sqlite",
      "manual.sqlite",
    ];
    for (const name of fileNames) {
      writeFileSync(join(directory, name), "", {
        flag: "w",
      });
    }
    const removed = applyBackupRetention(
      directory,
      { retentionDays: 10, maxCount: 1 },
      Date.UTC(2026, 1, 1),
    );
    assert.equal(removed.length, 2);
    assert.equal(
      existsSync(directory) &&
        readFileSync(join(directory, "manual.sqlite")).length === 0,
      true,
    );
    assert.equal(
      existsSync(
        join(directory, "hako-onna-20260131T000000-000Z.sqlite"),
      ),
      true,
    );
  } finally {
    rmSync(temporary.directory, { recursive: true, force: true });
  }
});

test("backup verification rejects room metadata that no longer matches its checksum", async () => {
  const temporary = temporaryWorkspace();
  let context: ReturnType<typeof openContext> | null = null;
  try {
    context = openContext(temporary.database, () => BASE_TIME);
    context.rooms.createRoom(
      { displayName: "篡改检查房主" },
      "tamper-socket",
    );
    const readonly = openHakoDatabaseReadonly(temporary.database);
    const backupDirectory = join(temporary.directory, "backups");
    const output = join(
      backupDirectory,
      defaultBackupFileName(new Date(BASE_TIME)),
    );
    try {
      await new SqliteBackupService(readonly).createBackup(output, {
        backupDirectory,
      });
    } finally {
      readonly.close();
    }
    const tampered = new Database(output);
    tampered
      .prepare("UPDATE rooms SET updated_at = updated_at + 1")
      .run();
    tampered.close();
    assert.throws(
      () => verifySqliteBackup(output),
      /状态校验和不匹配/,
    );
  } finally {
    context?.rooms.close();
    rmSync(temporary.directory, { recursive: true, force: true });
  }
});

test("offline restore verifies backup, preserves the previous database, and restores data", async () => {
  const temporary = temporaryWorkspace();
  let context: ReturnType<typeof openContext> | null = null;
  let restoredContext: ReturnType<typeof openContext> | null = null;
  try {
    const backupDirectory = join(temporary.directory, "backups");
    context = openContext(temporary.database, () => BASE_TIME);
    context.rooms.createRoom(
      { displayName: "恢复前房主" },
      "restore-socket",
    );
    const readonly = openHakoDatabaseReadonly(temporary.database);
    const output = join(
      backupDirectory,
      defaultBackupFileName(new Date(BASE_TIME)),
    );
    let backupPath = "";
    try {
      const result = new SqliteBackupService(readonly);
      const backupPromise = result.createBackup(output, {
        backupDirectory,
      });
      backupPath = output;
      // 先完成基线备份，再模拟备份之后继续写库。
      assert.equal((await backupPromise).path, output);
      context.rooms.joinRoom(
        { roomCode: "MAIN22", displayName: "备份后加入" },
        "restore-socket-b",
      );
    } finally {
      readonly.close();
    }
    context.rooms.close();
    context = null;

    const lock = acquireDatabaseLock(temporary.database, "restore");
    try {
      const result = restoreDatabaseFromBackup({
        backupPath,
        databasePath: temporary.database,
      });
      assert.ok(result.rollbackDirectory);
      assert.equal(existsSync(`${temporary.database}-wal`), false);
      assert.equal(existsSync(`${temporary.database}-shm`), false);
      assert.equal(
        verifySqliteBackup(
          join(
            result.rollbackDirectory ?? "",
            basename(temporary.database),
          ),
        ).roomCount,
        1,
      );
    } finally {
      lock.release();
    }

    restoredContext = openContext(temporary.database, () => BASE_TIME);
    const restoredRoom = restoredContext.repository.loadRooms()[0];
    assert.equal(restoredRoom?.players.length, 1);
    assert.equal(restoredRoom?.players[0]?.displayName, "恢复前房主");
  } finally {
    context?.rooms.close();
    restoredContext?.rooms.close();
    rmSync(temporary.directory, { recursive: true, force: true });
  }
});

test("database server lock rejects restore while an owner process is alive", () => {
  const temporary = temporaryWorkspace();
  try {
    const lock = acquireDatabaseLock(temporary.database, "server");
    try {
      assert.throws(
        () => acquireDatabaseLock(temporary.database, "restore"),
        (error) =>
          error instanceof Error &&
          "code" in error &&
          error.code === "DATABASE_IN_USE",
      );
    } finally {
      lock.release();
    }
  } finally {
    rmSync(temporary.directory, { recursive: true, force: true });
  }
});

test("database lock records the owner process identity", () => {
  const temporary = temporaryWorkspace();
  try {
    const lock = acquireDatabaseLock(temporary.database, "server");
    try {
      const payload = JSON.parse(
        readFileSync(`${temporary.database}.server.lock`, "utf8"),
      ) as {
        pid?: unknown;
        processIdentity?: {
          pid?: unknown;
          bootId?: unknown;
          startTicks?: unknown;
        };
      };
      assert.equal(payload.pid, process.pid);
      assert.equal(payload.processIdentity?.pid, process.pid);
      if (process.platform === "linux") {
        assert.equal(
          typeof payload.processIdentity?.bootId,
          "string",
        );
        assert.equal(
          typeof payload.processIdentity?.startTicks,
          "string",
        );
      }
    } finally {
      lock.release();
    }
  } finally {
    rmSync(temporary.directory, { recursive: true, force: true });
  }
});

test(
  "database lock recovers when a container reused its previous PID",
  { skip: process.platform !== "linux" },
  () => {
    const temporary = temporaryWorkspace();
    const lockPath = `${temporary.database}.server.lock`;
    try {
      writeFileSync(
        lockPath,
        JSON.stringify({
          token: "stale-container-lock",
          owner: "server",
          pid: process.pid,
          processIdentity: {
            pid: process.pid,
            bootId: "different-boot",
            startTicks: "0",
          },
          databasePath: temporary.database,
          startedAt: new Date().toISOString(),
        }),
      );
      const lock = acquireDatabaseLock(temporary.database, "restore");
      lock.release();
      assert.equal(existsSync(lockPath), false);
    } finally {
      rmSync(temporary.directory, { recursive: true, force: true });
    }
  },
);

function tableCount(
  sqlite: Database.Database,
  tableName: string,
): number {
  const row = sqlite
    .prepare(`SELECT COUNT(*) AS count FROM "${tableName}"`)
    .get() as { count: number };
  return row.count;
}

