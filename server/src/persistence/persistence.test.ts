import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import Database from "better-sqlite3";
import { io, type Socket } from "socket.io-client";

import type {
  ActionResult,
  GameActionPayload,
  ReconnectResponse,
  RoomSnapshot,
  SessionResponse,
} from "@hako/shared";

import { createGameServer, type GameServer } from "../app.ts";
import type { BoardState } from "../game/board.ts";
import {
  createPowerState,
  type PowerState,
} from "../game/powers.ts";
import {
  createStoryState,
  recordPermanentStoryTileRemovals,
  storyTileSnapshot,
  type StoryState,
} from "../game/story.ts";
import {
  RoomError,
  RoomManager,
  type RoomManagerOptions,
} from "../rooms/room-manager.ts";
import { RuleError } from "../rules/noise.ts";
import { openHakoDatabase } from "./database.ts";
import {
  SqliteRoomRepository,
  type RoomRepository,
} from "./room-repository.ts";

interface Ack<T> {
  ok: boolean;
  data?: T;
  error?: { code: string; message: string };
}

interface PersistentContext {
  database: ReturnType<typeof openHakoDatabase>;
  repository: RoomRepository;
  rooms: RoomManager;
}

function createTempDatabasePath(): {
  directory: string;
  path: string;
} {
  const directory = mkdtempSync(join(tmpdir(), "hako-persistence-"));
  return { directory, path: join(directory, "hako.sqlite") };
}

function deterministicOptions(
  overrides: Omit<RoomManagerOptions, "repository"> = {},
): Omit<RoomManagerOptions, "repository"> {
  return {
    roomCodeFactory: () => "PERS26",
    shuffleCards: (values) => [...values],
    shuffleRooms: (tileIds) => [...tileIds],
    shuffleStoryTiles: <T>(values: T[]) => [...values],
    shufflePowers: <T>(values: T[]) => [...values],
    selectHakoOnna: (playerIds) => playerIds[2] ?? playerIds[0] ?? "",
    autoCompleteVisitorItemSetup: true,
    now: () => 1_800_000_000_000,
    ...overrides,
  };
}

function openPersistentManager(
  databasePath: string,
  overrides: Omit<RoomManagerOptions, "repository"> = {},
): PersistentContext {
  const database = openHakoDatabase(databasePath);
  try {
    const repository = new SqliteRoomRepository(database);
    const rooms = new RoomManager({
      ...deterministicOptions(overrides),
      repository,
    });
    return { database, repository, rooms };
  } catch (error) {
    database.close();
    throw error;
  }
}

function createThreePlayers(rooms: RoomManager): {
  host: SessionResponse;
  second: SessionResponse;
  hako: SessionResponse;
} {
  const host = rooms.createRoom(
    { displayName: "访客甲", visitorItemPoolMode: "standard" },
    "socket-a",
  );
  const second = rooms.joinRoom(
    { roomCode: "PERS26", displayName: "访客乙" },
    "socket-b",
  );
  const hako = rooms.joinRoom(
    { roomCode: "PERS26", displayName: "箱女" },
    "socket-c",
  );
  return { host, second, hako };
}

function detachStoryTile(story: StoryState, tileId: string): void {
  for (const tileIds of Object.values(story.slots)) {
    const index = tileIds.indexOf(tileId);
    if (index >= 0) {
      tileIds.splice(index, 1);
    }
  }
  for (const tileIds of Object.values(story.carried)) {
    const index = tileIds.indexOf(tileId);
    if (index >= 0) {
      tileIds.splice(index, 1);
    }
  }
  story.locationTiles = story.locationTiles.filter(
    (entry) => entry.tileId !== tileId,
  );
  if (
    story.hakoStolenItem?.kind === "story-tile" &&
    story.hakoStolenItem.tileId === tileId
  ) {
    story.hakoStolenItem = null;
  }
  if (tileId === "ST-ITEM-03") {
    story.safeShadowId = null;
  }
  if (tileId === "ST-ITEM-01") {
    story.bonesShadowId = null;
  }
}

function placeHakoInRoom(
  board: BoardState,
  story: StoryState,
  roomId: string,
  shadowIndex = 0,
): string {
  detachStoryTile(story, "ST-HAKO-01");
  const slots = board.shadowSlots.filter(
    (slot) => slot.roomId === roomId,
  );
  const slot = slots[shadowIndex];
  assert.ok(slot);
  story.slots[slot.shadowId] = [
    ...(story.slots[slot.shadowId] ?? []),
    "ST-HAKO-01",
  ];
  story.hakoShadowId = slot.shadowId;
  board.hakoRoomId = roomId;
  return slot.shadowId;
}

function continueWithoutInterruptIfOpen(
  rooms: RoomManager,
  roomCode: string,
  hakoPlayerId: string,
  actionId: string,
): void {
  const snapshot = rooms.getSnapshot(roomCode, hakoPlayerId);
  if (snapshot.game?.phase !== "P06_INTERRUPT_WINDOW") {
    return;
  }
  rooms.performAction(roomCode, hakoPlayerId, {
    type: "power.p06.decline",
    actionId,
  });
}

function connectSocket(uri: string): Promise<Socket> {
  const socket = io(uri, {
    transports: ["websocket"],
    forceNew: true,
    reconnection: false,
  });
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("Socket.IO connection timed out")),
      3_000,
    );
    socket.once("connect", () => {
      clearTimeout(timer);
      resolve(socket);
    });
    socket.once("connect_error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
}

function emitAck<T>(
  socket: Socket,
  event: string,
  payload: unknown,
): Promise<Ack<T>> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`${event} acknowledgement timed out`)),
      3_000,
    );
    socket.emit(event, payload, (ack: Ack<T>) => {
      clearTimeout(timer);
      resolve(ack);
    });
  });
}

async function startGameServer(
  options: Parameters<typeof createGameServer>[0],
): Promise<{ server: GameServer; uri: string }> {
  const server = createGameServer({ ...options, serveClient: false });
  await server.app.listen({ host: "127.0.0.1", port: 0 });
  const address = server.app.server.address();
  assert.ok(address && typeof address !== "string");
  return {
    server,
    uri: `http://127.0.0.1:${address.port}`,
  };
}

async function closeServer(
  server: GameServer,
  sockets: Socket[],
): Promise<void> {
  for (const socket of sockets) {
    socket.disconnect();
  }
  await server.app.close();
}

test("rooms, players, reconnect tokens, and SQLite pragmas survive restart", () => {
  const temporary = createTempDatabasePath();
  let first: PersistentContext | null = null;
  let second: PersistentContext | null = null;
  try {
    first = openPersistentManager(temporary.path);
    const players = createThreePlayers(first.rooms);
    assert.equal(
      first.database.sqlite.pragma("journal_mode", { simple: true }),
      "wal",
    );
    assert.equal(
      first.database.sqlite.pragma("foreign_keys", { simple: true }),
      1,
    );
    assert.equal(
      first.database.sqlite.pragma("busy_timeout", { simple: true }),
      5_000,
    );
    first.rooms.close();
    first = null;

    second = openPersistentManager(temporary.path);
    const offline = second.rooms.getSnapshot(
      "PERS26",
      players.host.session.playerId,
    );
    assert.ok(
      offline.players.every((player) => player.connected === false),
    );
    assert.throws(
      () =>
        second?.rooms.reconnect(
          {
            ...players.host.session,
            reconnectToken: "x".repeat(32),
          },
          "bad-token",
        ),
      (error) =>
        error instanceof RoomError &&
        error.code === "INVALID_RECONNECT_TOKEN",
    );
    assert.throws(
      () =>
        second?.rooms.reconnect(
          {
            ...players.host.session,
            reconnectToken: players.host.session.reconnectToken.slice(0, 12),
          },
          "truncated-token",
        ),
      (error) =>
        error instanceof RoomError &&
        error.code === "INVALID_RECONNECT_TOKEN",
    );

    const resumed = second.rooms.reconnect(
      players.host.session,
      "socket-restored",
    );
    assert.equal(
      resumed.snapshot.you.playerId,
      players.host.session.playerId,
    );
    assert.equal(resumed.snapshot.you.displayName, "访客甲");

    second.rooms.close();
    second = null;

    second = openPersistentManager(temporary.path, {
      roomCodeFactory: () => "PERS26",
    });
    assert.throws(
      () =>
        second?.rooms.createRoom(
          { displayName: "撞码玩家" },
          "collision-socket",
        ),
      (error) =>
        error instanceof RoomError &&
        error.code === "ROOM_CODE_EXHAUSTED",
    );
  } finally {
    first?.rooms.close();
    second?.rooms.close();
    rmSync(temporary.directory, { recursive: true, force: true });
  }
});

test("setup resumes at the same Hako-only step with private candidates after restart", () => {
  const temporary = createTempDatabasePath();
  let first: PersistentContext | null = null;
  let second: PersistentContext | null = null;
  try {
    first = openPersistentManager(temporary.path);
    const players = createThreePlayers(first.rooms);
    first.rooms.startGame("PERS26", players.host.session.playerId);
    const hakoId = players.hako.session.playerId;

    first.rooms.performAction("PERS26", hakoId, {
      type: "setup.safeCombination",
      numbers: [2, 4, 6],
      actionId: "persist-setup-safe",
    });
    first.rooms.performAction("PERS26", hakoId, {
      type: "setup.weakness",
      weaknessTileId: "ST-WEAKNESS-03",
      actionId: "persist-setup-weakness",
    });
    const before = first.rooms.getSnapshot("PERS26", hakoId);
    assert.equal(before.status, "setup");
    assert.equal(before.setup?.status, "hako");
    assert.equal(before.setup?.step, "BONES");
    const candidates =
      before.setup?.status === "hako"
        ? before.setup.bonesCandidates.map((candidate) => candidate.shadowId)
        : [];
    assert.ok(candidates.length > 0);

    first.rooms.close();
    first = null;
    second = openPersistentManager(temporary.path);
    second.rooms.reconnect(players.hako.session, "setup-hako-restored");
    second.rooms.reconnect(players.host.session, "setup-host-restored");
    const resumedHako = second.rooms.getSnapshot("PERS26", hakoId);
    const resumedVisitor = second.rooms.getSnapshot(
      "PERS26",
      players.host.session.playerId,
    );
    assert.equal(resumedHako.setup?.status, "hako");
    assert.equal(resumedHako.setup?.step, "BONES");
    assert.deepEqual(
      resumedHako.setup?.status === "hako"
        ? resumedHako.setup.bonesCandidates.map(
            (candidate) => candidate.shadowId,
          )
        : [],
      candidates,
    );
    assert.deepEqual(resumedVisitor.setup, {
      status: "waiting",
      message: "箱女正在秘密布置。",
    });
    assert.equal(resumedVisitor.game, null);
    const visitorJson = JSON.stringify(resumedVisitor);
    assert.equal(visitorJson.includes(players.host.session.reconnectToken), false);
    assert.equal(visitorJson.includes("safeCombination"), false);
    assert.equal(visitorJson.includes("bonesShadowId"), false);

    const chosen = second.rooms.performAction("PERS26", hakoId, {
      type: "setup.bones",
      shadowId: candidates[0] ?? "",
      actionId: "persist-setup-bones",
    });
    assert.equal(chosen.duplicate, false);
    assert.equal(chosen.snapshot.setup?.status, "hako");
    assert.equal(chosen.snapshot.setup?.step, "HAKO_START");
  } finally {
    first?.rooms.close();
    second?.rooms.close();
    rmSync(temporary.directory, { recursive: true, force: true });
  }
});

test("active turn, noise, secret area, private items, private peek, and logs survive restart", () => {
  const temporary = createTempDatabasePath();
  let first: PersistentContext | null = null;
  let second: PersistentContext | null = null;
  try {
    first = openPersistentManager(temporary.path, {
      autoCompleteHakoStartSetup: true,
      gameStateFixture: ({ story, visitorIds }) => {
        const visitorId = visitorIds[0];
        assert.ok(visitorId);
        story.carried[visitorId] = ["ST-ITEM-07"];
        story.visitorItemCards[visitorId] = ["V01"];
        const shadowId = Object.entries(story.slots).find(
          ([, tiles]) => tiles.length > 0,
        )?.[0];
        assert.ok(shadowId);
        story.lastPeek[visitorId] = {
          shadowId,
          tiles: [storyTileSnapshot("ST-DIARY-01")],
          results: [
            {
              tileId: "ST-DIARY-01",
              category: "diary",
              effect: "diary-revealed",
              publiclyRevealed: true,
              replacedByEmptyTileId: null,
              replacement: null,
            },
          ],
          enemyTileIds: [],
          enemyPlayerIds: [],
          diaryTileIds: ["ST-DIARY-01"],
          safeTileIds: [],
          secretExitTileIds: [],
          bonesTileIds: [],
          portableTileIds: [],
          visitorsWinRoute: null,
          visitorDied: false,
          primaryOutcome: "diary",
          outcome: "diary",
          canTake: false,
          canLeave: false,
          message: "持久化私有调查结果",
        };
      },
    });
    const players = createThreePlayers(first.rooms);
    first.rooms.startGame("PERS26", players.host.session.playerId);
    const hostId = players.host.session.playerId;
    const flipped = first.rooms.performAction("PERS26", hostId, {
      type: "noise.flip",
      cardPosition: 0,
      actionId: "persist-noise-flip",
    });
    assert.equal(flipped.duplicate, false);
    const before = first.rooms.getSnapshot("PERS26", hostId);
    assert.equal(before.game?.noise.cards[0]?.status, "revealed");
    assert.deepEqual(
      before.yourTiles.map((tile) => tile.id),
      ["ST-ITEM-07"],
    );
    assert.deepEqual(
      before.yourVisitorItemCards.map((card) => card.id),
      ["V01"],
    );
    const privateBefore = first.repository.loadRooms()[0];
    assert.ok(privateBefore?.story?.hakoShadowId);
    const persistedLog = privateBefore.eventLog;
    const privateHakoShadow = privateBefore.story?.hakoShadowId;
    const privateLocation = privateBefore.story?.locationTiles;
    const privateWeakness = privateBefore.story?.weaknessTileId;

    first.rooms.close();
    first = null;
    second = openPersistentManager(temporary.path);
    const restoredRecord = second.repository.loadRooms()[0];
    assert.equal(restoredRecord?.story?.hakoShadowId, privateHakoShadow);
    assert.deepEqual(
      restoredRecord?.story?.locationTiles,
      privateLocation,
    );
    assert.equal(restoredRecord?.story?.weaknessTileId, privateWeakness);
    assert.deepEqual(restoredRecord?.eventLog, persistedLog);

    const restored = second.rooms.getSnapshot("PERS26", hostId);
    assert.equal(restored.game?.revision, before.game?.revision);
    assert.equal(
      restored.game?.currentVisitorId,
      before.game?.currentVisitorId,
    );
    assert.deepEqual(
      restored.game?.noise.cards.map((card) => ({
        status: card.status,
        value: card.value,
      })),
      before.game?.noise.cards.map((card) => ({
        status: card.status,
        value: card.value,
      })),
    );
    assert.deepEqual(restored.yourTiles, before.yourTiles);
    assert.deepEqual(
      restored.yourVisitorItemCards,
      before.yourVisitorItemCards,
    );
    assert.deepEqual(restored.lastPeek, before.lastPeek);
    assert.deepEqual(restored.log, before.log);

    const thirdId = players.second.session.playerId;
    const thirdView = second.rooms.getSnapshot("PERS26", thirdId);
    assert.equal(thirdView.hakoOnnaState, null);
    assert.equal(thirdView.hakoStolenItem, null);
    assert.equal(thirdView.powerTable?.filledSetPowerSlots, 0);
    assert.ok(
      thirdView.board?.shadows.every(
        (shadow) =>
          !("tileId" in shadow) &&
          (shadow.revealedTile === null ||
            shadow.revealedTile !== undefined),
      ),
    );
    const thirdJson = JSON.stringify(thirdView);
    assert.equal(thirdJson.includes(players.host.session.reconnectToken), false);
    assert.equal(thirdJson.includes("safeCombination"), false);
    assert.equal(thirdJson.includes("weaknessTileId"), false);
    assert.equal(thirdJson.includes("hakoShadowId"), false);
    assert.equal(thirdJson.includes("ST-ITEM-07"), false);
    assert.equal(thirdJson.includes("V01"), true);
    assert.deepEqual(
      thirdView.yourVisitorItemCards.map((card) => card.id),
      ["V03"],
    );
    assert.equal(
      thirdView.visitorItemTable.some(
        (entry) =>
          entry.playerId === players.host.session.playerId &&
          entry.card.id === "V01",
      ),
      true,
    );
    assert.equal(thirdJson.includes("unusedVisitorItemCardIds"), false);
  } finally {
    first?.rooms.close();
    second?.rooms.close();
    rmSync(temporary.directory, { recursive: true, force: true });
  }
});

test("Hako private location and Diary archive survive reconnect and SQLite restart", () => {
  const temporary = createTempDatabasePath();
  let first: PersistentContext | null = null;
  let second: PersistentContext | null = null;
  let fixturePowers: PowerState | null = null;
  try {
    first = openPersistentManager(temporary.path, {
      autoCompleteHakoStartSetup: true,
      powerStateFactory: () => {
        const powers = createPowerState({
          shuffle: (values) => [...values],
          initialHand: ["P01", "P02", "P10"],
        });
        powers.drawPile = powers.drawPile.filter(
          (cardId) => cardId !== "P03" && cardId !== "P04",
        );
        powers.setPowers.left = "P03";
        fixturePowers = powers;
        return powers;
      },
      gameStateFixture: ({ board, story, visitorIds }) => {
        assert.ok(fixturePowers);
        const studySlot = board.shadowSlots.find(
          (slot) => slot.roomId === "study",
        );
        assert.ok(studySlot);
        detachStoryTile(story, "ST-HAKO-01");
        story.slots[studySlot.shadowId] = [
          ...(story.slots[studySlot.shadowId] ?? []),
          "ST-HAKO-01",
        ];
        story.hakoShadowId = studySlot.shadowId;
        board.hakoRoomId = "study";
        story.diaryTiles = ["ST-DIARY-01", "ST-DIARY-02"];
        fixturePowers.outOfPlay = [
          {
            cardId: "P04",
            originalSlot: "left",
            sourcePlayerId: visitorIds[0] ?? "visitor",
            actionId: "phase-three-persistence-out-of-play",
            turnId: "phase-three-persistence-turn",
            gameRound: 1,
          },
        ];
        fixturePowers.p10State.usedThisGame = true;
        fixturePowers.p10State.status = "complete";
        fixturePowers.p10State.triggeredByPlayerId =
          visitorIds[0] ?? "visitor";
        fixturePowers.p10State.triggerTurnId =
          "phase-three-persistence-trigger";
        fixturePowers.p10State.completedByPlayerId =
          visitorIds[1] ?? visitorIds[0] ?? "visitor";
      },
    });
    const players = createThreePlayers(first.rooms);
    first.rooms.startGame("PERS26", players.host.session.playerId);
    const before = first.rooms.getSnapshot(
      "PERS26",
      players.hako.session.playerId,
    ).hakoPrivateInfo;
    assert.ok(before);
    assert.equal(before.currentRoomName, "Study");
    assert.equal(before.diaryArchive.unlockedCount, 2);
    const entryByPower = Object.fromEntries(
      before.diaryArchive.entries.map((entry) => [entry.power.id, entry]),
    );
    assert.equal(entryByPower.P01?.powerState, "hand");
    assert.equal(entryByPower.P02?.activationBlockedByUnlockedCount, true);
    assert.equal(entryByPower.P03?.powerState, "left-slot");
    assert.equal(entryByPower.P04?.powerState, "out-of-play");
    assert.equal(entryByPower.P10?.powerState, "used");

    first.rooms.close();
    first = null;
    second = openPersistentManager(temporary.path);
    const resumedHako = second.rooms.reconnect(
      players.hako.session,
      "phase-three-persistence-hako",
    ).snapshot;
    assert.deepEqual(resumedHako.hakoPrivateInfo, before);

    for (const visitor of [players.host, players.second]) {
      const resumedVisitor: RoomSnapshot = second.rooms.reconnect(
        visitor.session,
        `phase-three-persistence-${visitor.session.playerId}`,
      ).snapshot;
      assert.equal(resumedVisitor.hakoPrivateInfo, null);
      const json = JSON.stringify(resumedVisitor);
      assert.equal(
        json.includes(
          `"currentShadowId":"${before.currentShadowId}"`,
        ),
        false,
      );
      assert.equal(json.includes("hakoShadowId"), false);
      assert.equal(json.includes("currentShadowLabel"), false);
      assert.equal(json.includes("currentShadowPosition"), false);
      assert.equal(json.includes("diaryArchive"), false);
      assert.equal(json.includes("hakoTile"), false);
      assert.equal(json.includes('"slot":"left"'), false);
    }
  } finally {
    first?.rooms.close();
    second?.rooms.close();
    rmSync(temporary.directory, { recursive: true, force: true });
  }
});

test("processed action signatures survive restart with duplicate and conflict semantics", () => {
  const temporary = createTempDatabasePath();
  let first: PersistentContext | null = null;
  let second: PersistentContext | null = null;
  try {
    first = openPersistentManager(temporary.path, {
      autoCompleteHakoStartSetup: true,
    });
    const players = createThreePlayers(first.rooms);
    first.rooms.startGame("PERS26", players.host.session.playerId);
    const hostId = players.host.session.playerId;
    const action = {
      type: "noise.flip" as const,
      cardPosition: 0,
      actionId: "persisted-action-id",
    };
    const original = first.rooms.performAction("PERS26", hostId, action);
    assert.equal(original.duplicate, false);
    first.rooms.close();
    first = null;

    second = openPersistentManager(temporary.path);
    second.rooms.reconnect(players.host.session, "idempotent-restored");
    const duplicate = second.rooms.performAction(
      "PERS26",
      hostId,
      action,
    );
    assert.equal(duplicate.duplicate, true);
    assert.equal(
      duplicate.snapshot.revision,
      original.snapshot.revision,
    );
    assert.equal(
      duplicate.snapshot.game?.noise.cards.filter(
        (card) => card.status === "revealed",
      ).length,
      1,
    );
    assert.throws(
      () =>
        second?.rooms.performAction("PERS26", hostId, {
          type: "noise.pass",
          cardPosition: 1,
          actionId: "persisted-action-id",
        }),
      (error) =>
        error instanceof RuleError && error.code === "ACTION_ID_CONFLICT",
    );
    const actionRows = second.database.sqlite
      .prepare(
        "SELECT action_id, signature FROM processed_actions WHERE room_code = ?",
      )
      .all("PERS26") as Array<{
      action_id: string;
      signature: string;
    }>;
    assert.equal(actionRows.length, 1);
    assert.equal(actionRows[0]?.action_id, "persisted-action-id");
    assert.match(actionRows[0]?.signature ?? "", /^noise\.flip:/);
  } finally {
    first?.rooms.close();
    second?.rooms.close();
    rmSync(temporary.directory, { recursive: true, force: true });
  }
});

test("an auto-skipped interrupt window survives SQLite restart as a declared action", () => {
  const temporary = createTempDatabasePath();
  let first: PersistentContext | null = null;
  let second: PersistentContext | null = null;
  try {
    let boardState: BoardState | null = null;
    let storyState: StoryState | null = null;
    first = openPersistentManager(temporary.path, {
      autoCompleteHakoStartSetup: true,
      storyStateFactory: (board) => {
        const story = createStoryState(board, {
          shuffle: (values) => [...values],
        });
        const hall = board.shadowSlots.find(
          (slot) => slot.roomId === "1f-hall",
        );
        assert.ok(hall);
        detachStoryTile(story, "ST-DIARY-06");
        story.slots[hall.shadowId] = ["ST-DIARY-06"];
        boardState = board;
        storyState = story;
        return story;
      },
      powerStateFactory: () =>
        createPowerState({
          shuffle: (values) => [...values],
        }),
    });
    const players = createThreePlayers(first.rooms);
    first.rooms.startGame("PERS26", players.host.session.playerId);
    assert.ok(boardState !== null && storyState !== null);
    const hall = (boardState as BoardState).shadowSlots.find(
      (slot) => slot.roomId === "1f-hall",
    );
    assert.ok(hall);
    const hostId = players.host.session.playerId;
    first.rooms.performAction("PERS26", hostId, {
      type: "noise.flip",
      cardPosition: 0,
      actionId: "persist-auto-noise",
    });
    const declaration: GameActionPayload = {
      type: "visitor.action.declare",
      action: { type: "peek", shadowId: hall.shadowId },
      actionId: "persist-auto-declare",
    };
    const declared = first.rooms.performAction(
      "PERS26",
      hostId,
      declaration,
    );
    assert.equal(
      declared.snapshot.game?.phase,
      "VISITOR_ACTION_DECLARED",
    );
    assert.equal(declared.snapshot.visitorAction?.status, "declared");
    assert.equal(
      declared.snapshot.log.some((line) =>
        line.includes("没有适用于当前行动的中断 Power"),
      ),
      true,
    );
    const revision = declared.snapshot.revision;
    first.rooms.close();
    first = null;

    second = openPersistentManager(temporary.path);
    const restored = second.rooms.reconnect(
      players.host.session,
      "persist-auto-host",
    ).snapshot;
    const hako = second.rooms.reconnect(
      players.hako.session,
      "persist-auto-hako",
    ).snapshot;
    assert.equal(restored.game?.phase, "VISITOR_ACTION_DECLARED");
    assert.deepEqual(restored.game?.allowedActions, [
      "visitor.action.resolve",
    ]);
    assert.equal(restored.visitorAction?.status, "declared");
    assert.equal(restored.forcedPeek, null);
    assert.equal(restored.revision, revision);
    assert.equal(hako.game?.phase, "VISITOR_ACTION_DECLARED");
    const restoredRecord = second.repository.loadRooms()[0];
    assert.equal(
      restoredRecord?.story?.visitorActionIntent?.status,
      "declared",
    );
    assert.equal(restoredRecord?.story?.p06ForcedPeek, null);

    const duplicate = second.rooms.performAction(
      "PERS26",
      hostId,
      declaration,
    );
    assert.equal(duplicate.duplicate, true);
    assert.equal(duplicate.snapshot.revision, revision);
    const visitorJson = JSON.stringify(restored);
    assert.equal(visitorJson.includes('"hand"'), false);
    assert.equal(visitorJson.includes('"setPowers"'), false);
    assert.equal(visitorJson.includes('"P06"'), false);
    assert.equal(visitorJson.includes("hakoShadowId"), false);
    assert.equal(visitorJson.includes("hakoRoomId"), false);
  } finally {
    first?.rooms.close();
    second?.rooms.close();
    rmSync(temporary.directory, { recursive: true, force: true });
  }
});

class ToggleFailureRepository implements RoomRepository {
  failSaves = false;
  readonly #delegate: SqliteRoomRepository;

  constructor(delegate: SqliteRoomRepository) {
    this.#delegate = delegate;
  }

  loadRooms() {
    return this.#delegate.loadRooms();
  }

  saveRoom(room: Parameters<RoomRepository["saveRoom"]>[0]): void {
    if (this.failSaves) {
      throw new Error("simulated disk failure");
    }
    this.#delegate.saveRoom(room);
  }

  hasRoom(roomCode: string): boolean {
    return this.#delegate.hasRoom(roomCode);
  }

  deleteRoom(roomCode: string): void {
    this.#delegate.deleteRoom(roomCode);
  }

  close(): void {
    this.#delegate.close();
  }
}

test("repository write failure rolls memory back and does not emit a success or snapshot", async () => {
  const temporary = createTempDatabasePath();
  const database = openHakoDatabase(temporary.path);
  const repository = new ToggleFailureRepository(
    new SqliteRoomRepository(database),
  );
  const { server, uri } = await startGameServer({
    ...deterministicOptions({
      autoCompleteHakoStartSetup: true,
    }),
    repository,
  });
  const sockets: Socket[] = [];
  try {
    const host = await connectSocket(uri);
    const second = await connectSocket(uri);
    const hako = await connectSocket(uri);
    sockets.push(host, second, hako);
    const hostCreated = await emitAck<SessionResponse>(
      host,
      "room.create",
      { displayName: "失败测试甲" },
    );
    const secondJoined = await emitAck<SessionResponse>(
      second,
      "room.join",
      { roomCode: "PERS26", displayName: "失败测试乙" },
    );
    const hakoJoined = await emitAck<SessionResponse>(
      hako,
      "room.join",
      { roomCode: "PERS26", displayName: "失败测试箱女" },
    );
    assert.ok(hostCreated.data);
    assert.ok(secondJoined.data);
    assert.ok(hakoJoined.data);
    const started = await emitAck<RoomSnapshot>(host, "game.start", {});
    assert.ok(started.data);

    let snapshotsAfterFailure = 0;
    host.on("room.snapshot", () => {
      snapshotsAfterFailure += 1;
    });
    repository.failSaves = true;
    const failed = await emitAck<ActionResult>(host, "game.action", {
      type: "noise.flip",
      cardPosition: 0,
      actionId: "failed-disk-write",
    });
    assert.equal(failed.ok, false);
    assert.equal(failed.error?.code, "ROOM_PERSISTENCE_FAILED");
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.equal(snapshotsAfterFailure, 0);

    repository.failSaves = false;
    const rolledBack = server.rooms.getSnapshot(
      "PERS26",
      hostCreated.data.session.playerId,
    );
    assert.equal(rolledBack.revision, started.data.revision);
    assert.ok(
      rolledBack.game?.noise.cards.every(
        (card) => card.status === "face-down",
      ),
    );
    assert.equal(
      server.rooms.performAction(
        "PERS26",
        hostCreated.data.session.playerId,
        {
          type: "noise.flip",
          cardPosition: 0,
          actionId: "failed-disk-write",
        },
      ).duplicate,
      false,
    );
  } finally {
    await closeServer(server, sockets);
    rmSync(temporary.directory, { recursive: true, force: true });
  }
});

test("unsupported state version fails loudly without creating or replacing rooms", () => {
  const temporary = createTempDatabasePath();
  let context: PersistentContext | null = null;
  try {
    context = openPersistentManager(temporary.path);
    const players = createThreePlayers(context.rooms);
    context.rooms.close();
    context = null;

    const raw = new Database(temporary.path);
    raw
      .prepare("UPDATE rooms SET state_version = 999 WHERE code = ?")
      .run("PERS26");
    raw.close();

    assert.throws(
      () => openHakoDatabase(temporary.path),
      /不支持的对局状态版本 999/,
    );
    const verify = new Database(temporary.path, { readonly: true });
    const row = verify
      .prepare("SELECT state_version FROM rooms WHERE code = ?")
      .get("PERS26") as { state_version: number };
    const count = verify
      .prepare("SELECT COUNT(*) AS count FROM rooms")
      .get() as { count: number };
    assert.equal(row.state_version, 999);
    assert.equal(count.count, 1);
    verify.close();
    assert.equal(players.host.session.roomCode, "PERS26");
  } finally {
    context?.rooms.close();
    rmSync(temporary.directory, { recursive: true, force: true });
  }
});

test("dangerous-item elimination and its empty Shadow survive SQLite restart", () => {
  const temporary = createTempDatabasePath();
  let first: PersistentContext | null = null;
  let reopened: PersistentContext | null = null;
  try {
    let boardState: BoardState | null = null;
    let storyState: StoryState | null = null;
    first = openPersistentManager(temporary.path, {
      autoCompleteHakoStartSetup: true,
      storyStateFactory: (board) => {
        const story = createStoryState(board, {
          shuffle: (values) => [...values],
        });
        boardState = board;
        storyState = story;
        return story;
      },
    });
    const players = {
      ...createThreePlayers(first.rooms),
      fourth: first.rooms.joinRoom(
        { roomCode: "PERS26", displayName: "访客丙" },
        "socket-d",
      ),
    };
    first.rooms.startGame("PERS26", players.host.session.playerId);
    assert.ok(boardState);
    assert.ok(storyState);
    const board = boardState as BoardState;
    const story = storyState as StoryState;
    const hall = board.shadowSlots.find(
      (slot) => slot.roomId === "1f-hall",
    );
    assert.ok(hall);
    for (const slot of board.shadowSlots) {
      story.slots[slot.shadowId] = (
        story.slots[slot.shadowId] ?? []
      ).filter((tileId) => tileId !== "ST-HAKO-01");
    }
    story.slots[hall.shadowId] = ["ST-HAKO-01"];
    story.hakoShadowId = hall.shadowId;
    board.hakoRoomId = "1f-hall";

    const hostId = players.host.session.playerId;
    const secondId = players.second.session.playerId;
    const hakoId = players.hako.session.playerId;
    first.rooms.performAction("PERS26", hostId, {
      type: "noise.flip",
      cardPosition: 0,
      actionId: "persist-danger-kill-noise",
    });
    first.rooms.performAction("PERS26", hostId, {
      type: "visitor.action.declare",
      action: { type: "peek", shadowId: hall.shadowId },
      actionId: "persist-danger-kill-declare",
    });
    continueWithoutInterruptIfOpen(
      first.rooms,
      "PERS26",
      hakoId,
      "persist-danger-kill-decline",
    );
    first.rooms.performAction("PERS26", hostId, {
      type: "visitor.action.resolve",
      actionId: "persist-danger-kill-resolve",
    });

    const hakoDestination = board.shadowSlots.find(
      (slot) => slot.roomId !== "1f-hall",
    );
    assert.ok(hakoDestination);
    story.slots[hall.shadowId] = (
      story.slots[hall.shadowId] ?? []
    ).filter((tileId) => tileId !== "ST-HAKO-01");
    story.slots[hakoDestination.shadowId] = [
      ...(story.slots[hakoDestination.shadowId] ?? []),
      "ST-HAKO-01",
    ];
    story.hakoShadowId = hakoDestination.shadowId;
    board.hakoRoomId = hakoDestination.roomId;
    story.carried[secondId] = ["ST-ITEM-08"];
    first.rooms.performAction("PERS26", secondId, {
      type: "noise.flip",
      cardPosition: 1,
      actionId: "persist-danger-attack-noise",
    });
    first.rooms.performAction("PERS26", secondId, {
      type: "visitor.action.declare",
      action: {
        type: "useItem",
        itemId: "ST-ITEM-08",
        shadowId: hall.shadowId,
      },
      actionId: "persist-danger-attack-declare",
    });
    continueWithoutInterruptIfOpen(
      first.rooms,
      "PERS26",
      hakoId,
      "persist-danger-attack-decline",
    );
    const resolved = first.rooms.performAction("PERS26", secondId, {
      type: "visitor.action.resolve",
      actionId: "persist-danger-attack-resolve",
    });
    assert.equal(
      resolved.snapshot.lastDangerousItemUse?.outcome,
      "hakobito-removed",
    );
    assert.equal(
      story.hakobitoByPlayer[hostId]?.status,
      "eliminated",
    );
    assert.deepEqual(story.slots[hall.shadowId], []);
    const revisionBeforeRestart = resolved.snapshot.revision;
    first.rooms.close();
    first = null;

    reopened = openPersistentManager(temporary.path);
    const reconnected = reopened.rooms.reconnect(
      {
        roomCode: "PERS26",
        playerId: hostId,
        reconnectToken: players.host.session.reconnectToken,
      },
      "socket-danger-restart",
    ).snapshot;
    assert.equal(reconnected.revision, revisionBeforeRestart);
    assert.equal(reconnected.you.role, "hakobito");
    assert.equal(reconnected.you.canAct, false);
    assert.equal(reconnected.hakobitoState?.status, "eliminated");
    assert.deepEqual(reconnected.hakobitoState?.allowedActions, []);
    assert.equal(
      reconnected.hakobitoState?.eliminatedByItemId,
      "ST-ITEM-08",
    );
    assert.equal(
      reconnected.hakobitoState?.eliminatedByActionId,
      "persist-danger-attack-resolve",
    );
    assert.equal(
      reconnected.board?.shadows.find(
        (shadow) => shadow.shadowId === hall.shadowId,
      )?.occupied,
      false,
    );
    const thirdPartyView = reopened.rooms.getSnapshot(
      "PERS26",
      players.fourth.session.playerId,
    );
    assert.equal(
      JSON.stringify(thirdPartyView).includes("ST-HAKOBITO-01"),
      false,
    );
  } finally {
    first?.rooms.close();
    reopened?.rooms.close();
    rmSync(temporary.directory, { recursive: true, force: true });
  }
});

test("a dangerous-item SQLite write failure rolls back the whole resolution", () => {
  const temporary = createTempDatabasePath();
  let first: PersistentContext | null = null;
  let reopened: PersistentContext | null = null;
  let failingRepository: ToggleFailureRepository | null = null;
  try {
    let storyState: StoryState | null = null;
    const database = openHakoDatabase(temporary.path);
    failingRepository = new ToggleFailureRepository(
      new SqliteRoomRepository(database),
    );
    const rooms = new RoomManager({
      ...deterministicOptions({
        autoCompleteHakoStartSetup: true,
        storyStateFactory: (board) => {
          const story = createStoryState(board, {
            shuffle: (values) => [...values],
          });
          storyState = story;
          return story;
        },
      }),
      repository: failingRepository,
    });
    first = {
      database,
      repository: failingRepository,
      rooms,
    };
    const players = createThreePlayers(first.rooms);
    first.rooms.startGame("PERS26", players.host.session.playerId);
    assert.ok(storyState);
    const story = storyState as StoryState;
    const hostId = players.host.session.playerId;
    const hakoId = players.hako.session.playerId;
    const target = first.rooms
      .getSnapshot("PERS26", hostId)
      .board?.shadows.find(
        (shadow) =>
          shadow.roomId === "1f-hall" && shadow.shadowId,
      );
    assert.ok(target);
    for (const slots of Object.values(story.slots)) {
      const index = slots.indexOf("ST-HAKO-01");
      if (index >= 0) {
        slots.splice(index, 1);
      }
    }
    story.slots[target.shadowId] = [
      "ST-DIARY-04",
      "ST-ITEM-05",
    ];
    story.carried[hostId] = ["ST-ITEM-10"];
    first.rooms.performAction("PERS26", hostId, {
      type: "noise.flip",
      cardPosition: 0,
      actionId: "persist-fail-danger-noise",
    });
    first.rooms.performAction("PERS26", hostId, {
      type: "visitor.action.declare",
      action: {
        type: "useItem",
        itemId: "ST-ITEM-10",
        shadowId: target.shadowId,
      },
      actionId: "persist-fail-danger-declare",
    });
    continueWithoutInterruptIfOpen(
      first.rooms,
      "PERS26",
      hakoId,
      "persist-fail-danger-decline",
    );
    const beforeFailure = first.rooms.getSnapshot("PERS26", hostId);
    failingRepository.failSaves = true;
    assert.throws(
      () =>
        first?.rooms.performAction("PERS26", hostId, {
          type: "visitor.action.resolve",
          actionId: "persist-fail-danger-resolve",
        }),
      (error: unknown) =>
        error instanceof RoomError &&
        error.code === "ROOM_PERSISTENCE_FAILED",
    );
    failingRepository.failSaves = false;
    const rolledBack = first.rooms.getSnapshot("PERS26", hostId);
    assert.equal(rolledBack.revision, beforeFailure.revision);
    assert.equal(
      rolledBack.game?.phase,
      "VISITOR_ACTION_DECLARED",
    );
    assert.deepEqual(rolledBack.yourItems.map((tile) => tile.id), [
      "ST-ITEM-10",
    ]);
    assert.equal(
      rolledBack.board?.shadows.find(
        (shadow) => shadow.shadowId === target.shadowId,
      )?.occupied,
      true,
    );
    first.rooms.close();
    first = null;

    reopened = openPersistentManager(temporary.path);
    const reconnected = reopened.rooms.reconnect(
      {
        roomCode: "PERS26",
        playerId: hostId,
        reconnectToken: players.host.session.reconnectToken,
      },
      "socket-danger-fail-restart",
    ).snapshot;
    assert.equal(reconnected.game?.phase, "VISITOR_ACTION_DECLARED");
    assert.deepEqual(reconnected.yourItems.map((tile) => tile.id), [
      "ST-ITEM-10",
    ]);
    assert.deepEqual(
      reconnected.board?.shadows.find(
        (shadow) => shadow.shadowId === target.shadowId,
      )?.occupied,
      true,
    );
  } finally {
    first?.rooms.close();
    reopened?.rooms.close();
    rmSync(temporary.directory, { recursive: true, force: true });
  }
});

test("corrupt persisted room JSON is rejected and remains untouched", () => {
  const temporary = createTempDatabasePath();
  let context: PersistentContext | null = null;
  try {
    context = openPersistentManager(temporary.path);
    createThreePlayers(context.rooms);
    context.rooms.close();
    context = null;

    const raw = new Database(temporary.path);
    raw
      .prepare("UPDATE rooms SET state_json = ? WHERE code = ?")
      .run("{broken-json", "PERS26");
    raw.close();

    const reopened = openHakoDatabase(temporary.path);
    assert.throws(
      () =>
        new RoomManager({
          ...deterministicOptions(),
          repository: new SqliteRoomRepository(reopened),
        }),
      /状态 JSON 无法解析/,
    );
    reopened.close();
    const verify = new Database(temporary.path, { readonly: true });
    const row = verify
      .prepare("SELECT state_json FROM rooms WHERE code = ?")
      .get("PERS26") as { state_json: string };
    assert.equal(row.state_json, "{broken-json");
    verify.close();
  } finally {
    context?.rooms.close();
    rmSync(temporary.directory, { recursive: true, force: true });
  }
});

test("real Socket.IO flow reconnects after a database-backed service restart and continues", async () => {
  const temporary = createTempDatabasePath();
  let firstServer: GameServer | null = null;
  let secondServer: GameServer | null = null;
  const firstSockets: Socket[] = [];
  const secondSockets: Socket[] = [];
  try {
    const first = await startGameServer({
      databasePath: temporary.path,
      ...deterministicOptions({
        autoCompleteHakoStartSetup: true,
        allowLegacyUnannouncedVisitorActions: false,
      }),
    });
    firstServer = first.server;
    const host = await connectSocket(first.uri);
    const second = await connectSocket(first.uri);
    const hako = await connectSocket(first.uri);
    firstSockets.push(host, second, hako);

    const hostCreated = await emitAck<SessionResponse>(
      host,
      "room.create",
      { displayName: "Socket 访客甲" },
    );
    const secondJoined = await emitAck<SessionResponse>(
      second,
      "room.join",
      { roomCode: "PERS26", displayName: "Socket 访客乙" },
    );
    const hakoJoined = await emitAck<SessionResponse>(
      hako,
      "room.join",
      { roomCode: "PERS26", displayName: "Socket 箱女" },
    );
    assert.ok(hostCreated.data);
    assert.ok(secondJoined.data);
    assert.ok(hakoJoined.data);
    const started = await emitAck<RoomSnapshot>(host, "game.start", {});
    assert.ok(started.data);
    const flipAction = {
      type: "noise.flip" as const,
      cardPosition: 0,
      actionId: "socket-restart-flip",
    };
    const firstFlip = await emitAck<ActionResult>(
      host,
      "game.action",
      flipAction,
    );
    assert.equal(firstFlip.ok, true);
    assert.ok(firstFlip.data);
    const destination =
      firstFlip.data.snapshot.board?.availableMoves[0];
    assert.ok(destination);

    await closeServer(firstServer, firstSockets);
    firstServer = null;

    const secondRun = await startGameServer({
      databasePath: temporary.path,
    });
    secondServer = secondRun.server;
    const restoredHost = await connectSocket(secondRun.uri);
    const restoredSecond = await connectSocket(secondRun.uri);
    const restoredHako = await connectSocket(secondRun.uri);
    secondSockets.push(restoredHost, restoredSecond, restoredHako);

    const hostResumed = await emitAck<ReconnectResponse>(
      restoredHost,
      "room.reconnect",
      hostCreated.data.session,
    );
    const secondResumed = await emitAck<ReconnectResponse>(
      restoredSecond,
      "room.reconnect",
      secondJoined.data.session,
    );
    const hakoResumed = await emitAck<ReconnectResponse>(
      restoredHako,
      "room.reconnect",
      hakoJoined.data.session,
    );
    assert.equal(hostResumed.ok, true);
    assert.equal(secondResumed.ok, true);
    assert.equal(hakoResumed.ok, true);
    assert.ok(hostResumed.data);
    assert.equal(
      hostResumed.data.snapshot.revision,
      firstFlip.data.snapshot.revision,
    );
    assert.equal(
      hostResumed.data.snapshot.game?.noise.cards[0]?.status,
      "revealed",
    );
    assert.equal(
      JSON.stringify(hostResumed.data.snapshot).includes(
        hostCreated.data.session.reconnectToken,
      ),
      false,
    );

    const duplicate = await emitAck<ActionResult>(
      restoredHost,
      "game.action",
      flipAction,
    );
    assert.equal(duplicate.ok, true);
    assert.equal(duplicate.data?.duplicate, true);

    const declared = await emitAck<ActionResult>(
      restoredHost,
      "game.action",
      {
        type: "visitor.action.declare",
        action: { type: "move", roomId: destination },
        actionId: "socket-restart-move-declare",
      },
    );
    assert.equal(declared.ok, true);
    const beforeDecline = declared.data?.snapshot.game?.phase;
    if (beforeDecline === "P06_INTERRUPT_WINDOW") {
      const declined = await emitAck<ActionResult>(
        restoredHako,
        "game.action",
        {
          type: "power.p06.decline",
          actionId: "socket-restart-p06-decline",
        },
      );
      assert.equal(declined.ok, true);
    }
    const resolved = await emitAck<ActionResult>(
      restoredHost,
      "game.action",
      {
        type: "visitor.action.resolve",
        actionId: "socket-restart-move-resolve",
      },
    );
    assert.equal(resolved.ok, true);
    assert.equal(
      resolved.data?.snapshot.board?.currentRoomId,
      destination,
    );
  } finally {
    if (firstServer) {
      await closeServer(firstServer, firstSockets);
    }
    if (secondServer) {
      await closeServer(secondServer, secondSockets);
    }
    rmSync(temporary.directory, { recursive: true, force: true });
  }
});

test("pending surrender votes survive SQLite restart and the final reason persists", () => {
  const temporary = createTempDatabasePath();
  let first: PersistentContext | null = null;
  let second: PersistentContext | null = null;
  let third: PersistentContext | null = null;
  try {
    first = openPersistentManager(temporary.path, {
      autoCompleteHakoStartSetup: true,
    });
    const players = createThreePlayers(first.rooms);
    first.rooms.startGame("PERS26", players.host.session.playerId);
    const started = first.rooms.performAction(
      "PERS26",
      players.host.session.playerId,
      {
        type: "visitor.surrender.start",
        actionId: "persist-surrender-start",
      },
    );
    const requestId = started.snapshot.visitorSurrender?.requestId;
    assert.ok(requestId);
    assert.equal(
      started.snapshot.visitorSurrender?.requiredPlayers.length,
      2,
    );
    first.rooms.close();
    first = null;

    second = openPersistentManager(temporary.path);
    second.rooms.reconnect(players.host.session, "persist-surrender-host");
    second.rooms.reconnect(
      players.second.session,
      "persist-surrender-second",
    );
    const restored = second.rooms.getSnapshot(
      "PERS26",
      players.second.session.playerId,
    );
    assert.equal(restored.visitorSurrender?.requestId, requestId);
    assert.deepEqual(
      restored.visitorSurrender?.requiredPlayers
        .filter((player) => player.approved)
        .map((player) => player.playerId),
      [players.host.session.playerId],
    );
    const finished = second.rooms.performAction(
      "PERS26",
      players.second.session.playerId,
      {
        type: "visitor.surrender.approve",
        requestId,
        actionId: "persist-surrender-approve",
      },
    );
    assert.equal(finished.snapshot.game?.phase, "GAME_OVER");
    assert.equal(
      finished.snapshot.game?.endReason,
      "visitors-surrendered",
    );
    second.rooms.close();
    second = null;

    third = openPersistentManager(temporary.path);
    third.rooms.reconnect(
      players.host.session,
      "persist-surrender-final-host",
    );
    const final = third.rooms.getSnapshot(
      "PERS26",
      players.host.session.playerId,
    );
    assert.equal(final.game?.winner, "hako-onna");
    assert.equal(final.game?.endReason, "visitors-surrendered");
    assert.equal(final.visitorSurrender, null);
    assert.equal(final.game?.allowedActions.length, 0);
  } finally {
    first?.rooms.close();
    second?.rooms.close();
    third?.rooms.close();
    rmSync(temporary.directory, { recursive: true, force: true });
  }
});

test("a pending portable decision survives SQLite restart at the same step", () => {
  const temporary = createTempDatabasePath();
  let first: PersistentContext | null = null;
  let second: PersistentContext | null = null;
  try {
    const options = {
      allowLegacyUnannouncedVisitorActions: true,
      autoCompleteHakoStartSetup: true,
      storyStateFactory: (board: BoardState) => {
        const story = createStoryState(board, {
          shuffle: (values) => [...values],
        });
        const shadowId = board.shadowSlots.find(
          (slot) => slot.roomId === "1f-hall",
        )?.shadowId;
        assert.ok(shadowId);
        for (const tileId of [
          "ST-ITEM-05",
          "ST-COMBINATION-01",
        ]) {
          detachStoryTile(story, tileId);
        }
        story.slots[shadowId] = [
          "ST-ITEM-05",
          "ST-COMBINATION-01",
        ];
        return story;
      },
    };
    first = openPersistentManager(temporary.path, options);
    const players = createThreePlayers(first.rooms);
    first.rooms.startGame("PERS26", players.host.session.playerId);
    const currentVisitorId =
      first.rooms.getSnapshot(
        "PERS26",
        players.host.session.playerId,
      ).game?.currentVisitorId;
    assert.ok(currentVisitorId);
    first.rooms.performAction("PERS26", currentVisitorId, {
      type: "noise.flip",
      cardPosition: 0,
      actionId: "persist-pending-portable-noise",
    });
    const shadowId = first.rooms
      .getSnapshot("PERS26", currentVisitorId)
      .board?.shadows.find(
        (shadow) => shadow.shadowId === "1f-hall-shadow-1",
      )?.shadowId;
    assert.ok(shadowId);
    const peeked = first.rooms.performAction(
      "PERS26",
      currentVisitorId,
      {
        type: "shadow.peek",
        shadowId,
        actionId: "persist-pending-portable-peek",
      },
    );
    assert.deepEqual(peeked.snapshot.pendingPeek?.portableTileIds, [
      "ST-ITEM-05",
      "ST-COMBINATION-01",
    ]);
    first.rooms.close();
    first = null;

    second = openPersistentManager(temporary.path, options);
    const reconnected = second.rooms.reconnect(
      {
        roomCode: "PERS26",
        playerId: currentVisitorId,
        reconnectToken:
          currentVisitorId === players.host.session.playerId
            ? players.host.session.reconnectToken
            : players.second.session.reconnectToken,
      },
      "persist-pending-portable-reconnected",
    );
    assert.deepEqual(
      reconnected.snapshot.pendingPeek?.portableTileIds,
      ["ST-ITEM-05", "ST-COMBINATION-01"],
    );
    const resolved = second.rooms.performAction(
      "PERS26",
      currentVisitorId,
      {
        type: "shadow.take",
        actionId: "persist-pending-portable-take",
      },
    );
    assert.equal(resolved.snapshot.pendingPeek, null);
    assert.deepEqual(
      resolved.snapshot.yourTiles.map((tile) => tile.id),
      ["ST-ITEM-05", "ST-COMBINATION-01"],
    );
  } finally {
    first?.rooms.close();
    second?.rooms.close();
    rmSync(temporary.directory, { recursive: true, force: true });
  }
});

test("a pending replacement survives SQLite restart with its resolved choices", () => {
  const temporary = createTempDatabasePath();
  let first: PersistentContext | null = null;
  let second: PersistentContext | null = null;
  try {
    const options = {
      allowLegacyUnannouncedVisitorActions: true,
      autoCompleteHakoStartSetup: true,
      storyStateFactory: (board: BoardState) => {
        const story = createStoryState(board, {
          shuffle: (values) => [...values],
        });
        const shadowId = board.shadowSlots.find(
          (slot) => slot.roomId === "1f-hall",
        )?.shadowId;
        assert.ok(shadowId);
        for (const tileId of [
          "ST-DIARY-01",
          "ST-DIARY-02",
        ]) {
          detachStoryTile(story, tileId);
        }
        story.slots[shadowId] = ["ST-DIARY-01", "ST-DIARY-02"];
        return story;
      },
    };
    first = openPersistentManager(temporary.path, options);
    const players = createThreePlayers(first.rooms);
    first.rooms.startGame("PERS26", players.host.session.playerId);
    const currentVisitorId =
      first.rooms.getSnapshot(
        "PERS26",
        players.host.session.playerId,
      ).game?.currentVisitorId;
    assert.ok(currentVisitorId);
    first.rooms.performAction("PERS26", currentVisitorId, {
      type: "noise.flip",
      cardPosition: 0,
      actionId: "persist-replacement-noise",
    });
    const peeked = first.rooms.performAction(
      "PERS26",
      currentVisitorId,
      {
        type: "shadow.peek",
        shadowId: "1f-hall-shadow-1",
        actionId: "persist-replacement-peek",
      },
    ).snapshot;
    const pendingId =
      peeked.pendingReplacement?.pendingReplacementId ?? "";
    assert.ok(pendingId);
    assert.equal(peeked.pendingReplacement?.totalSteps, 2);
    const firstChoice = first.rooms.performAction(
      "PERS26",
      currentVisitorId,
      {
        type: "peek.replacement.choose",
        pendingReplacementId: pendingId,
        choice: { kind: "none" },
        actionId: "persist-replacement-none",
      },
    ).snapshot;
    assert.equal(firstChoice.pendingReplacement?.currentStep, 2);
    assert.equal(firstChoice.pendingReplacement?.totalSteps, 2);
    first.rooms.close();
    first = null;

    second = openPersistentManager(temporary.path, options);
    const token =
      currentVisitorId === players.host.session.playerId
        ? players.host.session.reconnectToken
        : players.second.session.reconnectToken;
    const reconnected = second.rooms.reconnect(
      {
        roomCode: "PERS26",
        playerId: currentVisitorId,
        reconnectToken: token,
      },
      "persist-replacement-reconnected",
    );
    assert.equal(
      reconnected.snapshot.pendingReplacement?.pendingReplacementId,
      pendingId,
    );
    assert.equal(
      reconnected.snapshot.pendingReplacement?.currentStep,
      2,
    );
    assert.equal(
      second.rooms
        .getSnapshot("PERS26", currentVisitorId)
        .lastPeek?.results.find(
          (entry) => entry.tileId === "ST-DIARY-01",
        )?.replacement?.replacementKind,
      "none",
    );
    const completed = second.rooms.performAction(
      "PERS26",
      currentVisitorId,
      {
        type: "peek.replacement.choose",
        pendingReplacementId: pendingId,
        choice: { kind: "empty" },
        actionId: "persist-replacement-empty",
      },
    ).snapshot;
    assert.equal(completed.pendingReplacement, null);
    assert.equal(completed.lastPeek?.results.at(-1)?.replacement?.replacementKind, "empty");
  } finally {
    first?.rooms.close();
    second?.rooms.close();
    rmSync(temporary.directory, { recursive: true, force: true });
  }
});

test("automatic inevitable end reason survives SQLite restart", () => {
  const temporary = createTempDatabasePath();
  let first: PersistentContext | null = null;
  let second: PersistentContext | null = null;
  try {
    first = openPersistentManager(temporary.path, {
      autoCompleteHakoStartSetup: true,
      gameStateFixture: ({ story }) => {
        story.weaknessTileId = "ST-WEAKNESS-03";
        const bonesShadowId = story.bonesShadowId;
        const removed = [
          "ST-ITEM-02",
          "ST-ITEM-04",
          "ST-ITEM-10",
          "ST-ITEM-05",
          "ST-ITEM-01",
        ];
        for (const tileId of removed) {
          detachStoryTile(story, tileId);
        }
        recordPermanentStoryTileRemovals(
          story,
          removed.map(() => ({
            reason: "dangerous-target" as const,
            playerId: null,
            actionId: "persist-inevitable-fixture",
            turnId: null,
            gameRound: 1,
          })),
          removed,
        );
        // 设置步骤已由测试夹具完成；Bones 的永久移出审计不反向重开设置。
        story.bonesShadowId = bonesShadowId;
      },
    });
    const players = createThreePlayers(first.rooms);
    first.rooms.startGame("PERS26", players.host.session.playerId);
    const ended = first.rooms.performAction(
      "PERS26",
      players.host.session.playerId,
      {
        type: "noise.flip",
        cardPosition: 0,
        actionId: "persist-inevitable-action",
      },
    );
    assert.equal(
      ended.snapshot.game?.endReason,
      "visitors-no-longer-can-win",
    );
    first.rooms.close();
    first = null;

    second = openPersistentManager(temporary.path);
    second.rooms.reconnect(
      players.host.session,
      "persist-inevitable-restored",
    );
    const restored = second.rooms.getSnapshot(
      "PERS26",
      players.host.session.playerId,
    );
    assert.equal(restored.game?.phase, "GAME_OVER");
    assert.equal(
      restored.game?.endReason,
      "visitors-no-longer-can-win",
    );
    assert.equal(restored.visitorSurrender, null);
  } finally {
    first?.rooms.close();
    second?.rooms.close();
    rmSync(temporary.directory, { recursive: true, force: true });
  }
});

test("same-room public Hako reveal survives reconnect and SQLite restart", () => {
  const temporary = createTempDatabasePath();
  let first: PersistentContext | null = null;
  let second: PersistentContext | null = null;
  try {
    let boardState: BoardState | null = null;
    let storyState: StoryState | null = null;
    let powerState: PowerState | null = null;
    first = openPersistentManager(temporary.path, {
      autoCompleteHakoStartSetup: true,
      storyStateFactory: (board) => {
        const story = createStoryState(board, {
          shuffle: (values) => [...values],
        });
        boardState = board;
        storyState = story;
        return story;
      },
      powerStateFactory: () => {
        powerState = createPowerState({
          shuffle: (values) => [...values],
        });
        return powerState;
      },
    });
    const players = createThreePlayers(first.rooms);
    first.rooms.startGame("PERS26", players.host.session.playerId);
    const board = boardState as unknown as BoardState;
    const story = storyState as unknown as StoryState;
    const powers = powerState as unknown as PowerState;
    const currentVisitorId =
      first.rooms.getSnapshot(
        "PERS26",
        players.host.session.playerId,
      ).game?.currentVisitorId;
    assert.ok(currentVisitorId);
    const roomId = board.positions[currentVisitorId];
    assert.ok(roomId);
    const hakoShadowId = placeHakoInRoom(board, story, roomId);
    story.visitorItemCards[currentVisitorId] = ["V01"];
    powers.setPowers.left = "P01";

    first.rooms.performAction("PERS26", currentVisitorId, {
      type: "noise.flip",
      cardPosition: 0,
      actionId: "persist-reveal-noise",
    });
    const died = first.rooms.performAction(
      "PERS26",
      currentVisitorId,
      {
        type: "visitor.action.declare",
        action: {
          type: "useVisitorItem",
          cardId: "V01",
          request: {
            kind: "smartphone-set-power",
            slot: "left",
          },
        },
        actionId: "persist-public-reveal",
      },
    ).snapshot;
    assert.equal(died.lastPublicEnemyReveal?.actionId, "persist-public-reveal");
    assert.equal(died.lastPublicEnemyReveal?.shadowId, hakoShadowId);
    first.rooms.close();
    first = null;

    second = openPersistentManager(temporary.path);
    second.rooms.reconnect(
      players.host.session,
      "persist-public-reveal-host",
    );
    second.rooms.reconnect(
      players.second.session,
      "persist-public-reveal-second",
    );
    second.rooms.reconnect(
      players.hako.session,
      "persist-public-reveal-hako",
    );
    const restored = second.rooms.getSnapshot(
      "PERS26",
      players.second.session.playerId,
    );
    assert.equal(
      restored.lastPublicEnemyReveal?.actionId,
      "persist-public-reveal",
    );
    assert.equal(restored.lastPublicEnemyReveal?.tile.id, "ST-HAKO-01");
    assert.equal(restored.lastPublicEnemyReveal?.roomId, roomId);
    assert.equal(
      restored.log.some((line) => line.includes("箱女公开 ST-HAKO-01")),
      true,
    );
    const duplicate = second.rooms.performAction(
      "PERS26",
      currentVisitorId,
      {
        type: "visitor.action.declare",
        action: {
          type: "useVisitorItem",
          cardId: "V01",
          request: {
            kind: "smartphone-set-power",
            slot: "left",
          },
        },
        actionId: "persist-public-reveal",
      },
    );
    assert.equal(duplicate.duplicate, true);
    assert.equal(
      duplicate.snapshot.log.filter((line) =>
        line.includes("箱女公开 ST-HAKO-01"),
      ).length,
      restored.log.filter((line) =>
        line.includes("箱女公开 ST-HAKO-01"),
      ).length,
    );
  } finally {
    first?.rooms.close();
    second?.rooms.close();
    rmSync(temporary.directory, { recursive: true, force: true });
  }
});

test("V13 same-room Diary death survives reconnect and SQLite restart", () => {
  const temporary = createTempDatabasePath();
  let first: PersistentContext | null = null;
  let second: PersistentContext | null = null;
  try {
    let boardState: BoardState | null = null;
    let storyState: StoryState | null = null;
    first = openPersistentManager(temporary.path, {
      autoCompleteHakoStartSetup: true,
      storyStateFactory: (board) => {
        const story = createStoryState(board, {
          shuffle: (values) => [...values],
        });
        boardState = board;
        storyState = story;
        return story;
      },
      powerStateFactory: () =>
        createPowerState({
          shuffle: (values) => [...values],
        }),
    });
    const players = createThreePlayers(first.rooms);
    first.rooms.startGame("PERS26", players.host.session.playerId);
    const board = boardState as unknown as BoardState;
    const story = storyState as unknown as StoryState;
    const currentVisitorId =
      first.rooms.getSnapshot(
        "PERS26",
        players.host.session.playerId,
      ).game?.currentVisitorId;
    assert.ok(currentVisitorId);
    board.positions[currentVisitorId] = "living-room";
    const hakoShadowId = placeHakoInRoom(
      board,
      story,
      "living-room",
      0,
    );
    const target = board.shadowSlots.filter(
      (slot) => slot.roomId === "living-room",
    )[1]?.shadowId;
    assert.ok(target);
    detachStoryTile(story, "ST-DIARY-06");
    story.slots[target] = ["ST-DIARY-06"];
    story.visitorItemCards[currentVisitorId] = ["V13"];
    story.unusedVisitorItemCardIds = ["V01"];

    first.rooms.performAction("PERS26", currentVisitorId, {
      type: "noise.flip",
      cardPosition: 0,
      actionId: "persist-v13-noise",
    });
    first.rooms.performAction("PERS26", currentVisitorId, {
      type: "visitor.action.declare",
      action: {
        type: "peek",
        shadowId: target,
        useInfraredGoggles: true,
      },
      actionId: "persist-v13-declare",
    });
    continueWithoutInterruptIfOpen(
      first.rooms,
      "PERS26",
      players.hako.session.playerId,
      "persist-v13-decline",
    );
    const died = first.rooms.performAction(
      "PERS26",
      currentVisitorId,
      {
        type: "visitor.action.resolve",
        actionId: "persist-v13-resolve",
      },
    ).snapshot;
    assert.equal(died.lastPublicEnemyReveal?.actionId, "persist-v13-resolve");
    assert.equal(died.lastPublicEnemyReveal?.shadowId, hakoShadowId);
    assert.equal(died.pendingInfraredReward, null);
    assert.equal(died.you.role, "hakobito");
    assert.equal(story.infraredGoggles.status, "faceup");
    first.rooms.close();
    first = null;

    second = openPersistentManager(temporary.path);
    second.rooms.reconnect(
      players.host.session,
      "persist-v13-host",
    );
    second.rooms.reconnect(
      players.second.session,
      "persist-v13-second",
    );
    second.rooms.reconnect(
      players.hako.session,
      "persist-v13-hako",
    );
    const restored = second.rooms.getSnapshot(
      "PERS26",
      players.second.session.playerId,
    );
    assert.equal(
      restored.lastPublicEnemyReveal?.actionId,
      "persist-v13-resolve",
    );
    assert.equal(restored.pendingInfraredReward, null);
    assert.equal(restored.log.some((line) => line.includes("Diary Page 6")), true);
    assert.equal(
      restored.log.some((line) => line.includes("V13 不结算")),
      true,
    );
  } finally {
    first?.rooms.close();
    second?.rooms.close();
    rmSync(temporary.directory, { recursive: true, force: true });
  }
});

test("P10 activation-time completion survives reconnect and SQLite restart", () => {
  const temporary = createTempDatabasePath();
  let first: PersistentContext | null = null;
  let second: PersistentContext | null = null;
  try {
    let boardState: BoardState | null = null;
    let storyState: StoryState | null = null;
    first = openPersistentManager(temporary.path, {
      autoCompleteHakoStartSetup: true,
      powerStateFactory: () => {
        const powers = createPowerState({
          shuffle: (values) => [...values],
          initialHand: ["P10"],
        });
        powers.hand = [];
        powers.setPowers = { left: "P10", right: null };
        return powers;
      },
      storyStateFactory: (board) => {
        boardState = board;
        const story = createStoryState(board, {
          shuffle: (values) => [...values],
        });
        storyState = story;
        return story;
      },
    });
    const players = createThreePlayers(first.rooms);
    first.rooms.startGame("PERS26", players.host.session.playerId);
    assert.ok(boardState !== null && storyState !== null);
    const board = boardState as BoardState;
    const story = storyState as StoryState;
    const hostId = players.host.session.playerId;
    const secondId = players.second.session.playerId;
    board.positions[hostId] = "living-room";
    board.positions[secondId] = "living-room";

    first.rooms.performAction("PERS26", hostId, {
      type: "noise.flip",
      cardPosition: 0,
      actionId: "p10-persist-main",
    });
    const targetRoomId = first.rooms.getSnapshot("PERS26", hostId).board
      ?.availableMoves[0];
    assert.ok(targetRoomId);
    first.rooms.performAction("PERS26", hostId, {
      type: "visitor.action.declare",
      action: { type: "move", roomId: targetRoomId },
      actionId: "p10-persist-declare",
    });
    const snapshot = first.rooms.performAction(
      "PERS26",
      players.hako.session.playerId,
      {
        type: "power.p10.interrupt",
        actionId: "p10-persist-use",
      },
    ).snapshot;
    assert.equal(snapshot.p10State?.status, "complete");
    assert.equal(snapshot.p10State?.completedAtActivation, true);
    assert.equal(snapshot.p10State?.completedByPlayerId, hostId);
    first.rooms.close();
    first = null;

    second = openPersistentManager(temporary.path);
    const reconnected = second.rooms.reconnect(
      {
        roomCode: "PERS26",
        playerId: hostId,
        reconnectToken: players.host.session.reconnectToken,
      },
      "p10-persist-reconnected",
    ).snapshot;
    assert.equal(reconnected.p10State?.status, "complete");
    assert.equal(reconnected.p10State?.completedAtActivation, true);
    assert.equal(reconnected.p10State?.completedByPlayerId, hostId);
    assert.equal(reconnected.game?.phase, "VISITOR_MAIN_ACTION");
    const duplicate = second.rooms.performAction("PERS26", players.hako.session.playerId, {
      type: "power.p10.interrupt",
      actionId: "p10-persist-use",
    });
    assert.equal(duplicate.duplicate, true);
  } finally {
    first?.rooms.close();
    second?.rooms.close();
    rmSync(temporary.directory, { recursive: true, force: true });
  }
});

test("P08 recipient death and returned-card state survive SQLite restart", () => {
  const temporary = createTempDatabasePath();
  let first: PersistentContext | null = null;
  let second: PersistentContext | null = null;
  try {
    let boardState: BoardState | null = null;
    let storyState: StoryState | null = null;
    first = openPersistentManager(temporary.path, {
      autoCompleteHakoStartSetup: true,
      powerStateFactory: () => {
        const powers = createPowerState({
          shuffle: (values) => [...values],
          initialHand: ["P08"],
        });
        powers.hand = [];
        powers.setPowers = { left: "P08", right: null };
        return powers;
      },
      storyStateFactory: (board) => {
        boardState = board;
        const story = createStoryState(board, {
          shuffle: (values) => [...values],
        });
        storyState = story;
        return story;
      },
    });
    const players = createThreePlayers(first.rooms);
    first.rooms.startGame("PERS26", players.host.session.playerId);
    assert.ok(boardState !== null && storyState !== null);
    const board = boardState as BoardState;
    const story = storyState as StoryState;
    const hostId = players.host.session.playerId;
    detachStoryTile(story, "ST-ITEM-05");
    story.carried[hostId] = ["ST-ITEM-05"];

    first.rooms.performAction("PERS26", hostId, {
      type: "noise.flip",
      cardPosition: 0,
      actionId: "p08-persist-main",
    });
    const targetRoomId = first.rooms.getSnapshot("PERS26", hostId).board
      ?.availableMoves[0];
    assert.ok(targetRoomId);
    first.rooms.performAction("PERS26", hostId, {
      type: "visitor.action.declare",
      action: { type: "move", roomId: targetRoomId },
      actionId: "p08-persist-declare",
    });
    first.rooms.performAction("PERS26", players.hako.session.playerId, {
      type: "power.p08.interrupt",
      actionId: "p08-persist-bind",
    });
    first.rooms.performAction("PERS26", hostId, {
      type: "noise.flip",
      cardPosition: 1,
      actionId: "p08-persist-second-noise",
    });

    const currentRoomId = board.positions[hostId];
    assert.ok(currentRoomId);
    const shadow = board.shadowSlots.find(
      (slot) => slot.roomId === currentRoomId,
    );
    assert.ok(shadow);
    detachStoryTile(story, "ST-HAKO-01");
    story.slots[shadow.shadowId] = ["ST-HAKO-01"];
    story.hakoShadowId = shadow.shadowId;
    board.hakoRoomId = currentRoomId;

    first.rooms.performAction("PERS26", hostId, {
      type: "visitor.action.declare",
      action: { type: "peek", shadowId: shadow.shadowId },
      actionId: "p08-persist-peek",
    });
    continueWithoutInterruptIfOpen(
      first.rooms,
      "PERS26",
      players.hako.session.playerId,
      "p08-persist-decline",
    );
    const death = first.rooms.performAction("PERS26", hostId, {
      type: "visitor.action.resolve",
      actionId: "p08-persist-death",
    }).snapshot;
    assert.equal(death.p08Binding, null);
    assert.ok(death.lastP08Interrupt);
    first.rooms.close();
    first = null;

    second = openPersistentManager(temporary.path);
    const restoredRoom = second.repository
      .loadRooms()
      .find((room) => room.code === "PERS26");
    assert.ok(restoredRoom?.powers);
    assert.equal(
      restoredRoom.powers.hand.filter((cardId) => cardId === "P08").length,
      1,
    );
    assert.equal(restoredRoom.story?.p08Binding, null);
    const hako = second.rooms.reconnect(
      {
        roomCode: "PERS26",
        playerId: players.hako.session.playerId,
        reconnectToken: players.hako.session.reconnectToken,
      },
      "p08-persist-reconnected-hako",
    ).snapshot;
    assert.equal(hako.p08Binding, null);
    const formerRecipient = second.rooms.reconnect(
      {
        roomCode: "PERS26",
        playerId: hostId,
        reconnectToken: players.host.session.reconnectToken,
      },
      "p08-persist-reconnected-host",
    ).snapshot;
    assert.ok(formerRecipient.lastP08Interrupt);
    assert.equal(
      formerRecipient.lastP08Interrupt?.recipientPlayerId,
      hostId,
    );
  } finally {
    first?.rooms.close();
    second?.rooms.close();
    rmSync(temporary.directory, { recursive: true, force: true });
  }
});

test("state version 8 is rejected and its database file is preserved", () => {
  const temporary = createTempDatabasePath();
  let first: PersistentContext | null = null;
  try {
    first = openPersistentManager(temporary.path, {
      autoCompleteHakoStartSetup: true,
    });
    createThreePlayers(first.rooms);
    first.rooms.close();
    first = null;

    const raw = new Database(temporary.path);
    raw
      .prepare("UPDATE rooms SET state_version = 8 WHERE code = ?")
      .run("PERS26");
    raw.close();

    assert.throws(
      () => openPersistentManager(temporary.path),
      /状态版本 8 不受当前服务端支持/,
    );
    const verify = new Database(temporary.path, { readonly: true });
    const row = verify
      .prepare("SELECT state_version FROM rooms WHERE code = ?")
      .get("PERS26") as { state_version: number };
    assert.equal(row.state_version, 8);
    verify.close();
  } finally {
    first?.rooms.close();
    rmSync(temporary.directory, { recursive: true, force: true });
  }
});
