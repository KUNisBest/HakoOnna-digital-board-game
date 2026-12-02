import assert from "node:assert/strict";
import test from "node:test";

import type { GameActionPayload } from "@hako/shared";

import { RuleError } from "../rules/noise.ts";
import { RoomManager } from "./room-manager.ts";

function p04First<T>(values: T[]): T[] {
  const ids = values as unknown as string[];
  if (!ids.includes("P04")) {
    return [...values];
  }
  const reordered = [
    "P04",
    ...ids.filter((cardId) => cardId !== "P04"),
  ];
  return reordered.map((cardId) => values[ids.indexOf(cardId)]!) as T[];
}

function createSetupRoom(
  shufflePowers: <T>(values: T[]) => T[] = (values) => [...values],
) {
  const rooms = new RoomManager({
    roomCodeFactory: () => "SETUP2",
    shuffleCards: (values) => [...values],
    shuffleRooms: (tileIds) => [...tileIds],
    shuffleStoryTiles: <T>(values: T[]) => [...values],
    shufflePowers,
    selectHakoOnna: (playerIds) => playerIds[2] ?? playerIds[0] ?? "",
    autoCompleteVisitorItemSetup: true,
    now: () => 1_800_000_000_000,
  });
  const host = rooms.createRoom(
    { displayName: "访客甲", visitorItemPoolMode: "standard" },
    "socket-a",
  );
  const second = rooms.joinRoom(
    { roomCode: "SETUP2", displayName: "访客乙" },
    "socket-b",
  );
  const hako = rooms.joinRoom(
    { roomCode: "SETUP2", displayName: "箱女" },
    "socket-c",
  );
  rooms.startGame("SETUP2", host.session.playerId);
  return { rooms, host, second, hako };
}

function ruleError(code: string) {
  return (error: unknown) =>
    error instanceof RuleError && error.code === code;
}

function act(
  rooms: RoomManager,
  hakoId: string,
  action: GameActionPayload,
) {
  return rooms.performAction("SETUP2", hakoId, action);
}

function completeToInitialPower(
  rooms: RoomManager,
  hakoId: string,
) {
  act(rooms, hakoId, {
    type: "setup.safeCombination",
    numbers: [2, 4, 6],
    actionId: "safe-0001",
  });
  act(rooms, hakoId, {
    type: "setup.weakness",
    weaknessTileId: "ST-WEAKNESS-03",
    actionId: "weakness-0001",
  });
  const bones = rooms.getSnapshot("SETUP2", hakoId);
  assert.equal(bones.setup?.status, "hako");
  assert.equal(bones.setup?.step, "BONES");
  const boneCandidate =
    bones.setup?.status === "hako"
      ? bones.setup.bonesCandidates[0]
      : null;
  assert.ok(boneCandidate);
  act(rooms, hakoId, {
    type: "setup.bones",
    shadowId: boneCandidate.shadowId,
    actionId: "bones-0001",
  });

  const preview = rooms.previewHakoStart(
    "SETUP2",
    hakoId,
    "red-bedroom",
  );
  const target = preview.shadows.find(
    (shadow) => shadow.tiles.length > 0,
  );
  const tile = target?.tiles[0];
  assert.ok(target);
  assert.ok(tile);
  act(rooms, hakoId, {
    type: "setup.hakoStart.choose",
    roomId: "red-bedroom",
    shadowId: target.shadowId,
    tileId: tile.id,
    actionId: "start-0001",
  });
  const initial = rooms.getSnapshot("SETUP2", hakoId);
  assert.equal(initial.setup?.status, "hako");
  assert.equal(initial.setup?.step, "INITIAL_POWER");
  return initial;
}

test("setup advances only in order and visitors receive a sanitized waiting view", () => {
  const { rooms, host, second, hako } = createSetupRoom();
  const hakoId = hako.session.playerId;
  const initial = rooms.getSnapshot("SETUP2", hakoId);
  assert.equal(initial.status, "setup");
  assert.equal(initial.game, null);
  assert.equal(initial.setup?.status, "hako");
  assert.equal(initial.setup?.step, "SAFE_COMBINATION");
  assert.ok(
    initial.board?.shadows.every(
      (shadow) => !shadow.occupied && !shadow.faceUp && !shadow.selectable,
    ),
  );

  for (const visitorId of [host.session.playerId, second.session.playerId]) {
    const visitor = rooms.getSnapshot("SETUP2", visitorId);
    assert.deepEqual(visitor.setup, {
      status: "waiting",
      message: "箱女正在秘密布置。",
    });
    assert.equal(visitor.game, null);
    assert.equal(visitor.you.canAct, false);
    assert.ok(
      visitor.board?.shadows.every(
        (shadow) => !shadow.occupied && !shadow.revealedTile,
      ),
    );
  }

  assert.throws(
    () =>
      rooms.performAction("SETUP2", host.session.playerId, {
        type: "noise.flip",
        cardPosition: 0,
        actionId: "early-noise",
      }),
    ruleError("NOT_HAKO_ONNA"),
  );
  assert.throws(
    () =>
      rooms.performAction("SETUP2", host.session.playerId, {
        type: "setup.safeCombination",
        numbers: [1, 2, 3],
        actionId: "visitor-safe",
      }),
    ruleError("NOT_HAKO_ONNA"),
  );
  assert.throws(
    () =>
      act(rooms, hakoId, {
        type: "setup.weakness",
        weaknessTileId: "ST-WEAKNESS-01",
        actionId: "early-weakness",
      }),
    ruleError("INVALID_SETUP_SUBPHASE"),
  );
  assert.throws(
    () =>
      act(rooms, hakoId, {
        type: "setup.safeCombination",
        numbers: [1, 1, 3],
        actionId: "duplicate-safe",
      }),
    ruleError("INVALID_SAFE_COMBINATION_SELECTION"),
  );
  assert.throws(
    () =>
      act(rooms, hakoId, {
        type: "setup.safeCombination",
        numbers: [1, 2],
        actionId: "short-safe",
      } as never),
    ruleError("INVALID_SAFE_COMBINATION_SELECTION"),
  );

  const safeAction: GameActionPayload = {
    type: "setup.safeCombination",
    numbers: [2, 4, 6],
    actionId: "safe-valid-001",
  };
  const safe = act(rooms, hakoId, safeAction);
  assert.equal(safe.duplicate, false);
  assert.equal(safe.snapshot.setup?.status, "hako");
  assert.equal(safe.snapshot.setup?.step, "WEAKNESS");
  const duplicate = act(rooms, hakoId, safeAction);
  assert.equal(duplicate.duplicate, true);
  assert.equal(duplicate.snapshot.revision, safe.snapshot.revision);
  assert.throws(
    () =>
      act(rooms, hakoId, {
        type: "setup.weakness",
        weaknessTileId: "ST-WEAKNESS-01",
        actionId: safeAction.actionId,
      }),
    ruleError("ACTION_ID_CONFLICT"),
  );

  const beforeInvalid = JSON.stringify(
    rooms.getSnapshot("SETUP2", hakoId),
  );
  assert.throws(
    () =>
      act(rooms, hakoId, {
        type: "setup.weakness",
        weaknessTileId: "ST-ITEM-08",
        actionId: "invalid-weakness",
      } as never),
    ruleError("INVALID_WEAKNESS_TILE"),
  );
  assert.equal(
    JSON.stringify(rooms.getSnapshot("SETUP2", hakoId)),
    beforeInvalid,
  );
});

test("Bones, GRUDGE start and initial Power complete without public secrets", () => {
  const { rooms, host, second, hako } = createSetupRoom();
  const hakoId = hako.session.playerId;
  const initial = completeToInitialPower(rooms, hakoId);
  assert.equal(initial.setup?.status, "hako");
  assert.equal(initial.setup?.step, "INITIAL_POWER");
  assert.deepEqual(
    initial.setup?.status === "hako"
      ? initial.setup.initialPowerCandidates.map((card) => card.id)
      : [],
    ["P01", "P02", "P03"],
  );
  assert.deepEqual(
    initial.setup?.status === "hako"
      ? initial.setup.initialPowerDisabledCardIds
      : [],
    ["P04"],
  );

  for (const visitorId of [host.session.playerId, second.session.playerId]) {
    const visitor = rooms.getSnapshot("SETUP2", visitorId);
    assert.deepEqual(visitor.setup, {
      status: "waiting",
      message: "箱女正在秘密布置。",
    });
    assert.equal(JSON.stringify(visitor).includes("P01"), false);
    assert.equal(JSON.stringify(visitor).includes("P02"), false);
  }

  const initialAction: GameActionPayload = {
    type: "setup.initialPower",
    cardId: "P02",
    actionId: "initial-power-001",
  };
  const completed = act(rooms, hakoId, initialAction);
  assert.equal(completed.snapshot.status, "playing");
  assert.equal(completed.snapshot.setup, null);
  assert.ok(completed.snapshot.game);
  const revision = completed.snapshot.revision;
  const duplicate = act(rooms, hakoId, initialAction);
  assert.equal(duplicate.duplicate, true);
  assert.equal(duplicate.snapshot.revision, revision);

  for (const visitorId of [host.session.playerId, second.session.playerId]) {
    const visitor = rooms.getSnapshot("SETUP2", visitorId);
    const serialized = JSON.stringify(visitor);
    assert.equal(serialized.includes("safeCombination"), false);
    assert.equal(serialized.includes("weaknessTileId"), false);
    assert.equal(serialized.includes("bonesShadowId"), false);
    assert.equal(serialized.includes("hakoShadowId"), false);
    assert.equal(serialized.includes("pendingInitialPower"), false);
    assert.equal(serialized.includes("P02"), false);
    assert.equal(visitor.hakoOnnaState, null);
  }
});

test("initial setup shows P04 disabled and rejects it without changing phase", () => {
  const { rooms, hako } = createSetupRoom(p04First);
  const hakoId = hako.session.playerId;
  const initial = completeToInitialPower(rooms, hakoId);
  assert.deepEqual(
    initial.setup?.status === "hako"
      ? initial.setup.initialPowerCandidates.map((card) => card.id)
      : [],
    ["P04", "P01", "P02"],
  );
  const before = JSON.stringify(initial);
  assert.throws(
    () =>
      act(rooms, hakoId, {
        type: "setup.initialPower",
        cardId: "P04",
        actionId: "p04-initial",
      }),
    ruleError("P04_CANNOT_BE_STARTING_POWER"),
  );
  assert.equal(
    JSON.stringify(rooms.getSnapshot("SETUP2", hakoId)),
    before,
  );
});

test("reconnecting restores the exact private setup step", () => {
  const { rooms, hako } = createSetupRoom();
  const hakoId = hako.session.playerId;
  act(rooms, hakoId, {
    type: "setup.safeCombination",
    numbers: [1, 3, 5],
    actionId: "reconnect-safe-001",
  });
  act(rooms, hakoId, {
    type: "setup.weakness",
    weaknessTileId: "ST-WEAKNESS-02",
    actionId: "reconnect-weakness-001",
  });

  const resumed = rooms.reconnect(
    {
      roomCode: "SETUP2",
      playerId: hakoId,
      reconnectToken: hako.session.reconnectToken,
    },
    "socket-hako-new",
  );
  assert.equal(resumed.snapshot.status, "setup");
  assert.equal(resumed.snapshot.setup?.status, "hako");
  assert.equal(resumed.snapshot.setup?.step, "BONES");
  const candidates =
    resumed.snapshot.setup?.status === "hako"
      ? resumed.snapshot.setup.bonesCandidates
      : [];
  assert.ok(candidates.length > 0);
  assert.equal(
    candidates.some((candidate) => candidate.shadowId === "study-shadow-1"),
    false,
  );
});
