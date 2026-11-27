import assert from "node:assert/strict";
import test from "node:test";

import { createBoard } from "./board.ts";
import {
  attemptSafe,
  carriedItems,
  carriedTiles,
  createHakoMovePreview,
  createHakoStartPreview,
  createHakobitoFromDeath,
  createHakobitoMovePreview,
  createStoryState,
  discardCarriedTiles,
  lastPeekView,
  moveHakoOnna,
  moveHakobito,
  peekShadow,
  placeHakoStart,
  publicShadows,
  resolvePendingPeek,
  safeAttemptView,
  setHakoPreviewRoom,
  setHakobitoPreviewRoom,
  STORY_TILE_IDS,
} from "./story.ts";

function setup() {
  const board = createBoard({
    shuffle: (tileIds) => [...tileIds],
  });
  board.positions.v1 = "1f-hall";
  const story = createStoryState(board, {
    shuffle: (values) => [...values],
  });
  const startSlot = board.shadowSlots.find(
    (slot) =>
      slot.roomId === "red-bedroom" &&
      (story.slots[slot.shadowId]?.length ?? 0) > 0,
  );
  assert.ok(startSlot);
  const startTileId = story.slots[startSlot.shadowId]?.[0];
  assert.ok(startTileId);
  placeHakoStart(
    board,
    story,
    "red-bedroom",
    startSlot.shadowId,
    startTileId,
  );
  const hallShadow = board.shadowSlots.find(
    (slot) => slot.roomId === "1f-hall",
  );
  assert.ok(hallShadow);
  return { board, story, hallShadow };
}

test("story setup fills 24 of 25 shadows and keeps one empty", () => {
  const { board, story } = setup();

  assert.equal(board.shadowSlots.length, 25);
  assert.equal(
    Object.values(story.slots).filter((tiles) => tiles.length > 0).length,
    24,
  );
  assert.ok(story.safeShadowId);
  assert.ok(story.safeShadowId.includes("study-shadow"));
  assert.ok(story.bonesShadowId !== story.safeShadowId);
  assert.ok(story.hakoShadowId);
  assert.ok(
    story.hakoShadowId.startsWith("red-bedroom-shadow") ||
      story.hakoShadowId.startsWith("kids-bedroom-shadow"),
  );
});

test("Shadow names are public, bound by ID, and unconfirmed names stay null", () => {
  const { board, story } = setup();
  const shadows = publicShadows(board, story, "v1", false);
  const byId = new Map(
    shadows.map((shadow) => [shadow.shadowId, shadow]),
  );

  assert.equal(
    byId.get("living-room-shadow-1")?.label,
    "UNDER THE 3-SEAT SOFA",
  );
  assert.equal(
    byId.get("living-room-shadow-2")?.label,
    "INSIDE THE LARGE VASE",
  );
  assert.equal(
    byId.get("living-room-shadow-3")?.label,
    "INSIDE THE GRAMOPHONE",
  );
  assert.equal(
    byId.get("kitchen-shadow-2")?.label,
    "IN THE SINK",
  );
  assert.equal(
    byId.get("kids-bedroom-shadow-1")?.label,
    "IN THE SINK",
  );
  assert.equal(byId.get("study-shadow-1")?.label, null);
  assert.equal(
    byId.get("study-shadow-1")?.labelVerification,
    "pending",
  );
});

test("Hako start preview is read-only and choosing swaps one tile into LOCATION", () => {
  const board = createBoard({
    shuffle: (tileIds) => [...tileIds],
  });
  const story = createStoryState(board, {
    shuffle: (values) => [...values],
  });
  const before = JSON.stringify({ slots: story.slots, faceUp: story.faceUp });
  const preview = createHakoStartPreview(
    board,
    story,
    "kids-bedroom",
  );

  assert.equal(preview.shadows.length, 4);
  assert.equal(
    JSON.stringify({ slots: story.slots, faceUp: story.faceUp }),
    before,
  );
  const target = preview.shadows.find(
    (shadow) => shadow.tiles.length > 0,
  );
  const tile = target?.tiles[0];
  assert.ok(target);
  assert.ok(tile);

  placeHakoStart(
    board,
    story,
    "kids-bedroom",
    target.shadowId,
    tile.id,
  );

  assert.equal(board.hakoRoomId, "kids-bedroom");
  assert.equal(story.hakoShadowId, target.shadowId);
  assert.deepEqual(story.locationTiles, [
    { tileId: tile.id, faceUp: false },
  ]);
  assert.deepEqual(story.slots[target.shadowId], ["ST-HAKO-01"]);
});

test("invalid Hako start choices do not mutate either state", () => {
  const board = createBoard({
    shuffle: (tileIds) => [...tileIds],
  });
  const story = createStoryState(board, {
    shuffle: (values) => [...values],
  });
  const shadow = board.shadowSlots.find(
    (candidate) =>
      candidate.roomId === "red-bedroom" &&
      (story.slots[candidate.shadowId]?.length ?? 0) > 0,
  );
  assert.ok(shadow);
  const tileId = story.slots[shadow.shadowId]?.[0];
  assert.ok(tileId);
  const before = JSON.stringify({ board, story });

  assert.throws(() =>
    placeHakoStart(board, story, "living-room", shadow.shadowId, tileId),
  );
  assert.throws(() =>
    placeHakoStart(
      board,
      story,
      "red-bedroom",
      "living-room-shadow-1",
      tileId,
    ),
  );
  assert.throws(() =>
    placeHakoStart(
      board,
      story,
      "red-bedroom",
      shadow.shadowId,
      "ST-DIARY-10",
    ),
  );
  assert.equal(JSON.stringify({ board, story }), before);
});

test("runtime registry covers all 58 stable IDs without changing the initial deck", () => {
  const numbered = (prefix: string, count: number) =>
    Array.from(
      { length: count },
      (_, index) => `${prefix}-${String(index + 1).padStart(2, "0")}`,
    );
  const expectedIds = [
    ...numbered("ST-EMPTY", 24),
    ...numbered("ST-DIARY", 10),
    ...numbered("ST-COMBINATION", 6),
    ...numbered("ST-HAKOBITO", 4),
    ...numbered("ST-ITEM", 10),
    ...numbered("ST-WEAKNESS", 3),
    "ST-HAKO-01",
  ];

  assert.equal(STORY_TILE_IDS.length, 58);
  assert.equal(new Set(STORY_TILE_IDS).size, 58);
  assert.deepEqual(new Set(STORY_TILE_IDS), new Set(expectedIds));

  const { story } = setup();
  const initialTileIds = Object.values(story.slots).flat();
  assert.equal(initialTileIds.length, 24);
  assert.equal(
    initialTileIds.filter((tileId) => tileId === "ST-ITEM-03").length,
    1,
  );
  assert.equal(
    initialTileIds.filter((tileId) => tileId === "ST-ITEM-01").length,
    1,
  );
  assert.equal(
    initialTileIds.some((tileId) => tileId.startsWith("ST-HAKOBITO-")),
    false,
  );
  assert.equal(
    initialTileIds.some((tileId) => tileId.startsWith("ST-EMPTY-")),
    false,
  );
});

test("Hako preview reveals target-room Shadows without changing board state", () => {
  const { board, story } = setup();
  const hakoSlot = board.shadowSlots.find((slot) =>
    story.slots[slot.shadowId]?.includes("ST-HAKO-01"),
  );
  assert.ok(hakoSlot);
  const before = JSON.stringify({ slots: story.slots, faceUp: story.faceUp });

  const preview = createHakoMovePreview(board, story, hakoSlot.roomId);
  assert.equal(preview.currentRoomId, board.hakoRoomId);
  assert.equal(preview.currentShadowId, story.hakoShadowId);
  assert.ok(preview.legalRoomIds.includes(hakoSlot.roomId));
  assert.ok(
    preview.shadows.some((shadow) =>
      shadow.tiles.some((tile) => tile.id === "ST-HAKO-01"),
    ),
  );
  assert.equal(
    JSON.stringify({ slots: story.slots, faceUp: story.faceUp }),
    before,
  );
  assert.equal(story.hakoPreviewRoomId, null);
});

test("Hako moves within the same room and moves replaced tiles to LOCATION", () => {
  const { board, story } = setup();
  const hakoSlot = board.shadowSlots.find((slot) =>
    story.slots[slot.shadowId]?.includes("ST-HAKO-01"),
  );
  assert.ok(hakoSlot);
  const targetSlot = board.shadowSlots.find(
    (slot) =>
      slot.roomId === hakoSlot.roomId && slot.shadowId !== hakoSlot.shadowId,
  );
  assert.ok(targetSlot);
  story.slots[targetSlot.shadowId] = ["ST-DIARY-05"];
  story.faceUp[targetSlot.shadowId] = true;
  const oldLocation = story.locationTiles.map((tile) => tile.tileId);
  const preview = createHakoMovePreview(board, story, hakoSlot.roomId);
  setHakoPreviewRoom(story, preview.roomId);

  moveHakoOnna(board, story, {
    roomId: hakoSlot.roomId,
    shadowId: targetSlot.shadowId,
    flipFaceDown: ["ST-DIARY-05"],
  });

  assert.equal(story.hakoShadowId, targetSlot.shadowId);
  assert.equal(board.hakoRoomId, targetSlot.roomId);
  assert.deepEqual(story.slots[targetSlot.shadowId], ["ST-HAKO-01"]);
  assert.deepEqual(
    story.slots[hakoSlot.shadowId],
    oldLocation,
    "离开后的原 Shadow 应放回旧 LOCATION 板块",
  );
  assert.deepEqual(
    story.locationTiles.map((tile) => tile.tileId),
    ["ST-DIARY-05"],
  );
  assert.equal(story.locationTiles[0]?.faceUp, false);
  assert.equal(story.hakoPreviewRoomId, null);
  assert.equal(story.hakoMoveUsed, true);
});

test("invalid Hako flip target fails before any movement is written", () => {
  const { board, story } = setup();
  const hakoSlot = board.shadowSlots.find((slot) =>
    story.slots[slot.shadowId]?.includes("ST-HAKO-01"),
  );
  assert.ok(hakoSlot);
  const targetSlot = board.shadowSlots.find(
    (slot) =>
      slot.roomId === hakoSlot.roomId && slot.shadowId !== hakoSlot.shadowId,
  );
  assert.ok(targetSlot);
  story.slots[targetSlot.shadowId] = ["ST-DIARY-05"];
  story.faceUp[targetSlot.shadowId] = false;
  setHakoPreviewRoom(story, hakoSlot.roomId);
  const before = JSON.stringify({
    slots: story.slots,
    faceUp: story.faceUp,
    locationTiles: story.locationTiles,
    hakoShadowId: story.hakoShadowId,
    hakoRoomId: board.hakoRoomId,
  });

  assert.throws(
    () =>
      moveHakoOnna(board, story, {
        roomId: hakoSlot.roomId,
        shadowId: targetSlot.shadowId,
        flipFaceDown: ["ST-DIARY-05"],
      }),
    (error: unknown) =>
      error instanceof Error &&
      "code" in error &&
      error.code === "INVALID_HAKO_FLIP_TARGET",
  );
  assert.equal(
    JSON.stringify({
      slots: story.slots,
      faceUp: story.faceUp,
      locationTiles: story.locationTiles,
      hakoShadowId: story.hakoShadowId,
      hakoRoomId: board.hakoRoomId,
    }),
    before,
  );
});

test("Hako movement into an empty Shadow does not fill LOCATION", () => {
  const { board, story } = setup();
  const hakoSlot = board.shadowSlots.find((slot) =>
    story.slots[slot.shadowId]?.includes("ST-HAKO-01"),
  );
  assert.ok(hakoSlot);
  const targetSlot = board.shadowSlots.find(
    (slot) =>
      slot.roomId === hakoSlot.roomId && slot.shadowId !== hakoSlot.shadowId,
  );
  assert.ok(targetSlot);
  story.slots[targetSlot.shadowId] = [];
  story.faceUp[targetSlot.shadowId] = false;
  setHakoPreviewRoom(story, hakoSlot.roomId);

  moveHakoOnna(board, story, {
    roomId: hakoSlot.roomId,
    shadowId: targetSlot.shadowId,
    flipFaceDown: [],
  });

  assert.deepEqual(story.locationTiles, []);
  assert.deepEqual(story.slots[targetSlot.shadowId], ["ST-HAKO-01"]);
});

test("Hako movement preserves ghost stacks while moving ordinary tiles to LOCATION", () => {
  const { board, story } = setup();
  const hakoSlot = board.shadowSlots.find((slot) =>
    story.slots[slot.shadowId]?.includes("ST-HAKO-01"),
  );
  assert.ok(hakoSlot);
  const targetSlot = board.shadowSlots.find(
    (slot) =>
      slot.roomId === hakoSlot.roomId && slot.shadowId !== hakoSlot.shadowId,
  );
  assert.ok(targetSlot);
  story.slots[targetSlot.shadowId] = ["ST-HAKOBITO-02", "ST-DIARY-06"];
  setHakoPreviewRoom(story, hakoSlot.roomId);

  moveHakoOnna(board, story, {
    roomId: hakoSlot.roomId,
    shadowId: targetSlot.shadowId,
    flipFaceDown: [],
  });

  assert.deepEqual(story.slots[targetSlot.shadowId], [
    "ST-HAKOBITO-02",
    "ST-HAKO-01",
  ]);
  assert.deepEqual(
    story.locationTiles.map((tile) => tile.tileId),
    ["ST-DIARY-06"],
  );
});

test("moving Safe to LOCATION clears safeShadowId and returning it restores it", () => {
  const { board, story } = setup();
  const hakoSlot = board.shadowSlots.find((slot) =>
    story.slots[slot.shadowId]?.includes("ST-HAKO-01"),
  );
  const safeSlot = board.shadowSlots.find(
    (slot) => slot.shadowId === story.safeShadowId,
  );
  assert.ok(hakoSlot);
  assert.ok(safeSlot);
  story.safeOpened = true;
  story.carried.v1 = ["ST-ITEM-04"];
  setHakoPreviewRoom(story, "study");

  moveHakoOnna(board, story, {
    roomId: "study",
    shadowId: safeSlot.shadowId,
    flipFaceDown: [],
  });
  assert.equal(story.safeShadowId, null);
  assert.equal(
    story.locationTiles.some((tile) => tile.tileId === "ST-ITEM-03"),
    true,
  );
  story.pendingSafe = { playerId: "v1", shadowId: safeSlot.shadowId };
  assert.throws(
    () => attemptSafe(story, "v1", safeSlot.shadowId, [1, 2, 3]),
    (error: unknown) =>
      error instanceof Error &&
      "code" in error &&
      error.code === "SAFE_NOT_IN_SHADOW",
  );
  story.pendingSafe = null;
  assert.equal(story.safeOpened, true);
  assert.deepEqual(story.carried.v1, ["ST-ITEM-04"]);

  story.hakoMoveUsed = false;
  story.hakoMovesUsed = 0;
  story.hakoMoveFinished = false;
  const nextTarget = board.shadowSlots.find(
    (slot) =>
      slot.roomId === hakoSlot.roomId && slot.shadowId !== hakoSlot.shadowId,
  );
  assert.ok(nextTarget);
  setHakoPreviewRoom(story, hakoSlot.roomId);
  moveHakoOnna(board, story, {
    roomId: hakoSlot.roomId,
    shadowId: nextTarget.shadowId,
    flipFaceDown: [],
  });
  assert.equal(story.safeShadowId, safeSlot.shadowId);
  assert.deepEqual(
    story.slots[safeSlot.shadowId],
    ["ST-ITEM-03"],
  );
});

test("Hako can use the fixed 1F Hall to 2F Hall stairs", () => {
  const { board, story } = setup();
  const originalHakoSlot = board.shadowSlots.find((slot) =>
    story.slots[slot.shadowId]?.includes("ST-HAKO-01"),
  );
  const hallSlot = board.shadowSlots.find((slot) => slot.roomId === "1f-hall");
  const targetSlot = board.shadowSlots.find((slot) => slot.roomId === "2f-hall");
  assert.ok(originalHakoSlot);
  assert.ok(hallSlot);
  assert.ok(targetSlot);
  story.slots[originalHakoSlot.shadowId] = story.slots[
    originalHakoSlot.shadowId
  ]?.filter((tileId) => tileId !== "ST-HAKO-01") ?? [];
  story.slots[hallSlot.shadowId] = ["ST-HAKO-01"];
  story.hakoShadowId = hallSlot.shadowId;
  board.hakoRoomId = "1f-hall";
  setHakoPreviewRoom(story, "2f-hall");

  moveHakoOnna(board, story, {
    roomId: "2f-hall",
    shadowId: targetSlot.shadowId,
    flipFaceDown: [],
  });
  assert.equal(board.hakoRoomId, "2f-hall");
  assert.equal(story.hakoShadowId, targetSlot.shadowId);
});

test("Hako can move through a door-connected target room", () => {
  const { board, story } = setup();
  const door = board.links.find((link) => link.kind === "door");
  assert.ok(door);
  const originalHakoSlot = board.shadowSlots.find((slot) =>
    story.slots[slot.shadowId]?.includes("ST-HAKO-01"),
  );
  const currentSlot = board.shadowSlots.find(
    (slot) => slot.roomId === door.fromRoomId,
  );
  const targetSlot = board.shadowSlots.find(
    (slot) => slot.roomId === door.toRoomId,
  );
  assert.ok(originalHakoSlot);
  assert.ok(currentSlot);
  assert.ok(targetSlot);
  story.slots[originalHakoSlot.shadowId] =
    story.slots[originalHakoSlot.shadowId]?.filter(
      (tileId) => tileId !== "ST-HAKO-01",
    ) ?? [];
  story.slots[currentSlot.shadowId] = ["ST-HAKO-01"];
  story.hakoShadowId = currentSlot.shadowId;
  board.hakoRoomId = door.fromRoomId;
  setHakoPreviewRoom(story, door.toRoomId);

  moveHakoOnna(board, story, {
    roomId: door.toRoomId,
    shadowId: targetSlot.shadowId,
    flipFaceDown: [],
  });
  assert.equal(board.hakoRoomId, door.toRoomId);
  assert.equal(story.hakoShadowId, targetSlot.shadowId);
});

test("each dead visitor receives one stable unique Hakobito slot at the death Shadow", () => {
  const { board, story } = setup();
  const hakoSlot = board.shadowSlots.find((slot) =>
    story.slots[slot.shadowId]?.includes("ST-HAKO-01"),
  );
  assert.ok(hakoSlot);
  const first = createHakobitoFromDeath(
    board,
    story,
    "v1",
    hakoSlot.shadowId,
  );
  const duplicate = createHakobitoFromDeath(
    board,
    story,
    "v1",
    hakoSlot.shadowId,
  );
  const second = createHakobitoFromDeath(
    board,
    story,
    "v2",
    hakoSlot.shadowId,
  );

  assert.equal(first, duplicate);
  assert.equal(first.tileId, "ST-HAKOBITO-01");
  assert.equal(second.tileId, "ST-HAKOBITO-02");
  assert.equal(first.roomId, hakoSlot.roomId);
  assert.equal(first.shadowId, hakoSlot.shadowId);
  assert.deepEqual(story.slots[hakoSlot.shadowId], [
    "ST-HAKO-01",
    "ST-HAKOBITO-01",
    "ST-HAKOBITO-02",
  ]);
  assert.equal(
    Object.values(story.slots)
      .flat()
      .filter((tileId) => tileId === "ST-HAKOBITO-01").length,
    1,
  );
});

test("moving one Hakobito from a Hako stack removes only its own tile", () => {
  const { board, story } = setup();
  const hakoSlot = board.shadowSlots.find((slot) =>
    story.slots[slot.shadowId]?.includes("ST-HAKO-01"),
  );
  assert.ok(hakoSlot);
  const first = createHakobitoFromDeath(
    board,
    story,
    "v1",
    hakoSlot.shadowId,
  );
  const second = createHakobitoFromDeath(
    board,
    story,
    "v2",
    hakoSlot.shadowId,
  );
  const targetSlot = board.shadowSlots.find(
    (slot) =>
      slot.roomId === hakoSlot.roomId && slot.shadowId !== hakoSlot.shadowId,
  );
  assert.ok(targetSlot);
  const targetOriginal = [
    ...(story.slots[targetSlot.shadowId] ?? []),
  ];

  setHakobitoPreviewRoom(story, "v2", hakoSlot.roomId);
  moveHakobito(board, story, "v2", {
    roomId: hakoSlot.roomId,
    shadowId: targetSlot.shadowId,
    flipFaceDown: [],
  });
  assert.deepEqual(story.slots[hakoSlot.shadowId], [
    "ST-HAKO-01",
    first.tileId,
  ]);
  assert.deepEqual(story.slots[targetSlot.shadowId], [second.tileId]);

  setHakobitoPreviewRoom(story, "v1", hakoSlot.roomId);
  moveHakobito(board, story, "v1", {
    roomId: hakoSlot.roomId,
    shadowId: targetSlot.shadowId,
    flipFaceDown: [],
  });
  assert.deepEqual(story.slots[hakoSlot.shadowId], ["ST-HAKO-01"]);
  assert.deepEqual(story.slots[targetSlot.shadowId], [
    second.tileId,
    first.tileId,
  ]);
  assert.deepEqual(
    second.locationTiles.map((tile) => tile.tileId),
    targetOriginal,
  );
  assert.deepEqual(first.locationTiles, []);
  setHakobitoPreviewRoom(story, "v1", hakoSlot.roomId);
  assert.throws(
    () =>
      moveHakobito(board, story, "v1", {
        roomId: hakoSlot.roomId,
        shadowId: hakoSlot.shadowId,
        flipFaceDown: [],
      }),
    (error: unknown) =>
      error instanceof Error &&
      "code" in error &&
      error.code === "HAKOBITO_ACTION_COMPLETE",
  );
});

test("two Hakobito keep independent LOCATION stacks", () => {
  const { board, story } = setup();
  const hakoSlot = board.shadowSlots.find((slot) =>
    story.slots[slot.shadowId]?.includes("ST-HAKO-01"),
  );
  assert.ok(hakoSlot);
  const first = createHakobitoFromDeath(
    board,
    story,
    "v1",
    hakoSlot.shadowId,
  );
  const second = createHakobitoFromDeath(
    board,
    story,
    "v2",
    hakoSlot.shadowId,
  );
  const targets = board.shadowSlots.filter(
    (slot) =>
      slot.roomId === hakoSlot.roomId && slot.shadowId !== hakoSlot.shadowId,
  );
  assert.ok(targets.length >= 2);
  const firstTarget = targets[0];
  const secondTarget = targets[1];
  assert.ok(firstTarget);
  assert.ok(secondTarget);
  story.slots[firstTarget.shadowId] = ["ST-DIARY-08"];
  story.faceUp[firstTarget.shadowId] = true;
  story.slots[secondTarget.shadowId] = ["ST-DIARY-09"];

  setHakobitoPreviewRoom(story, "v1", hakoSlot.roomId);
  moveHakobito(board, story, "v1", {
    roomId: hakoSlot.roomId,
    shadowId: firstTarget.shadowId,
    flipFaceDown: ["ST-DIARY-08"],
  });
  setHakobitoPreviewRoom(story, "v2", hakoSlot.roomId);
  moveHakobito(board, story, "v2", {
    roomId: hakoSlot.roomId,
    shadowId: secondTarget.shadowId,
    flipFaceDown: [],
  });

  assert.deepEqual(
    first.locationTiles.map((tile) => tile.tileId),
    ["ST-DIARY-08"],
  );
  assert.equal(first.locationTiles[0]?.faceUp, false);
  assert.equal(story.faceUp[firstTarget.shadowId], false);
  assert.deepEqual(
    second.locationTiles.map((tile) => tile.tileId),
    ["ST-DIARY-09"],
  );
  assert.notEqual(first.locationTiles, second.locationTiles);
});

test("Hakobito flip validation is atomic and its preview is private data", () => {
  const { board, story } = setup();
  const hakoSlot = board.shadowSlots.find((slot) =>
    story.slots[slot.shadowId]?.includes("ST-HAKO-01"),
  );
  assert.ok(hakoSlot);
  const record = createHakobitoFromDeath(
    board,
    story,
    "v1",
    hakoSlot.shadowId,
  );
  assert.throws(
    () => createHakobitoMovePreview(board, story, "v1", "basement"),
    (error: unknown) =>
      error instanceof Error &&
      "code" in error &&
      error.code === "ENEMY_ROOM_NOT_CONNECTED",
  );
  const targetSlot = board.shadowSlots.find(
    (slot) =>
      slot.roomId === hakoSlot.roomId && slot.shadowId !== hakoSlot.shadowId,
  );
  assert.ok(targetSlot);
  story.slots[targetSlot.shadowId] = ["ST-DIARY-10"];
  story.faceUp[targetSlot.shadowId] = false;
  const preview = createHakobitoMovePreview(
    board,
    story,
    "v1",
    hakoSlot.roomId,
  );
  assert.ok(
    preview.shadows.some((shadow) =>
      shadow.tiles.some((tile) => tile.id === record.tileId),
    ),
  );
  setHakobitoPreviewRoom(story, "v1", hakoSlot.roomId);
  const before = JSON.stringify({
    slots: story.slots,
    faceUp: story.faceUp,
    record,
  });
  assert.throws(
    () =>
      moveHakobito(board, story, "v1", {
        roomId: hakoSlot.roomId,
        shadowId: targetSlot.shadowId,
        flipFaceDown: ["ST-DIARY-10"],
      }),
    (error: unknown) =>
      error instanceof Error &&
      "code" in error &&
      error.code === "INVALID_HAKOBITO_FLIP_TARGET",
  );
  assert.equal(
    JSON.stringify({ slots: story.slots, faceUp: story.faceUp, record }),
    before,
  );
});

test("Hakobito movement synchronizes Safe through its own LOCATION", () => {
  const { board, story } = setup();
  const hakoSlot = board.shadowSlots.find((slot) =>
    story.slots[slot.shadowId]?.includes("ST-HAKO-01"),
  );
  const safeSlot = board.shadowSlots.find(
    (slot) => slot.shadowId === story.safeShadowId,
  );
  assert.ok(hakoSlot);
  assert.ok(safeSlot);
  story.safeOpened = true;
  story.carried.v1 = ["ST-ITEM-04"];
  const record = createHakobitoFromDeath(
    board,
    story,
    "v1",
    hakoSlot.shadowId,
  );
  setHakobitoPreviewRoom(story, "v1", "study");
  moveHakobito(board, story, "v1", {
    roomId: "study",
    shadowId: safeSlot.shadowId,
    flipFaceDown: [],
  });
  assert.equal(story.safeShadowId, null);
  assert.equal(story.safeOpened, true);
  assert.deepEqual(story.carried.v1, ["ST-ITEM-04"]);
  assert.deepEqual(
    record.locationTiles.map((tile) => tile.tileId),
    ["ST-ITEM-03"],
  );

  record.moveUsed = false;
  record.ready = false;
  setHakobitoPreviewRoom(story, "v1", hakoSlot.roomId);
  const returnTarget = board.shadowSlots.find(
    (slot) =>
      slot.roomId === hakoSlot.roomId && slot.shadowId !== hakoSlot.shadowId,
  );
  assert.ok(returnTarget);
  moveHakobito(board, story, "v1", {
    roomId: hakoSlot.roomId,
    shadowId: returnTarget.shadowId,
    flipFaceDown: [],
  });
  assert.equal(story.safeShadowId, safeSlot.shadowId);
  assert.equal(story.safeOpened, true);
  assert.deepEqual(story.carried.v1, ["ST-ITEM-04"]);
  assert.deepEqual(story.slots[safeSlot.shadowId], ["ST-ITEM-03"]);
});

test("portable Peek requires a take-or-leave decision and replaces the slot", () => {
  const { story, hallShadow } = setup();
  story.slots[hallShadow.shadowId] = ["ST-ITEM-05"];

  const result = peekShadow(story, hallShadow.shadowId, "v1");
  assert.equal(result.outcome, "portable");
  assert.equal(result.canTake, true);
  assert.equal(story.pendingPeek?.playerId, "v1");
  assert.deepEqual(
    resolvePendingPeek(story, "v1", true),
    {
      killedPlayerId: null,
      outcome: "portable",
    },
  );
  assert.deepEqual(
    carriedTiles(story, "v1").map((tile) => tile.displayName),
    ["Doll Mary"],
  );
  assert.match(
    story.slots[hallShadow.shadowId]?.[0] ?? "",
    /^ST-EMPTY-/,
  );
});

test("leaving a portable tile keeps the private front result while the map slot is face down", () => {
  const { board, story, hallShadow } = setup();
  story.slots[hallShadow.shadowId] = ["ST-COMBINATION-04"];

  peekShadow(story, hallShadow.shadowId, "v1");
  assert.deepEqual(resolvePendingPeek(story, "v1", false), {
    killedPlayerId: null,
    outcome: "portable",
  });

  assert.equal(lastPeekView(story, "v1")?.tiles[0]?.id, "ST-COMBINATION-04");
  assert.equal(story.pendingPeek, null);
  assert.equal(story.faceUp[hallShadow.shadowId], false);
  const publicForOther = publicShadows(board, story, "v2", true);
  const hallView = publicForOther.find(
    (shadow) => shadow.shadowId === hallShadow.shadowId,
  );
  assert.equal(hallView?.occupied, true);
  assert.equal(hallView?.faceUp, false);
  assert.equal(JSON.stringify(hallView).includes("ST-COMBINATION-04"), false);
});

test("Diary Peek is revealed to the viewer and replaced immediately", () => {
  const { story, hallShadow } = setup();
  story.slots[hallShadow.shadowId] = ["ST-DIARY-03"];

  const result = peekShadow(story, hallShadow.shadowId, "v1");
  assert.equal(result.outcome, "diary");
  assert.equal(result.tiles[0]?.displayName, "Diary Page 3");
  assert.deepEqual(story.diaryTiles, ["ST-DIARY-03"]);
  assert.match(
    story.slots[hallShadow.shadowId]?.[0] ?? "",
    /^ST-EMPTY-/,
  );
});

test("Hako Onna Peek is returned as a hazard without leaking globally", () => {
  const { board, story, hallShadow } = setup();
  story.slots[hallShadow.shadowId] = ["ST-HAKO-01"];

  const result = peekShadow(story, hallShadow.shadowId, "v1");
  assert.equal(result.outcome, "hazard");
  assert.equal(result.tiles[0]?.category, "hako-onna");
  assert.equal(story.pendingPeek, null);

  const publicForViewer = publicShadows(board, story, "v1", true);
  const publicForOther = publicShadows(board, story, "v2", true);
  assert.ok(
    publicForViewer.every((shadow) => !("tiles" in shadow)),
  );
  assert.ok(publicForOther.every((shadow) => !("tiles" in shadow)));
});

test("Hakobito runtime definitions are available for future placements", () => {
  const { board, story, hallShadow } = setup();
  story.slots[hallShadow.shadowId] = ["ST-HAKOBITO-03"];

  const result = peekShadow(story, hallShadow.shadowId, "v1");
  assert.equal(result.outcome, "hazard");
  assert.equal(result.tiles[0]?.category, "hakobito");
  assert.equal(result.tiles[0]?.displayName, "Hakobito Color Slot 03");
  assert.match(result.tiles[0]?.effectText ?? "", /死亡/);
  assert.equal(
    story.faceUp[hallShadow.shadowId],
    false,
    "私有 Peek 不应把暗格内容改成公开朝上",
  );

  const publicForOther = publicShadows(board, story, "v2", true);
  assert.equal(
    JSON.stringify(publicForOther).includes("ST-HAKOBITO-03"),
    false,
  );
});

test("public Shadow snapshots expose geometry and occupancy only", () => {
  const { board, story } = setup();
  const shadows = publicShadows(board, story, "v1", true);
  const forbidden = [
    "tileId",
    "category",
    "displayName",
    "front",
    "effectText",
  ];

  for (const shadow of shadows) {
    assert.equal(shadow.revealedTile, null);
    for (const key of forbidden) {
      assert.equal(
        Object.hasOwn(shadow, key),
        false,
        `${shadow.shadowId} 不应公开 ${key}`,
      );
    }
  }
});

test("Safe accepts an order-independent combination and grants one Key Ring", () => {
  const { board, story, hallShadow } = setup();
  story.slots[hallShadow.shadowId] = ["ST-ITEM-03"];
  story.safeShadowId = hallShadow.shadowId;

  const result = peekShadow(story, hallShadow.shadowId, "v1");
  assert.equal(result.outcome, "safe");
  assert.equal(result.canTake, false);
  assert.equal(story.pendingPeek, null);
  assert.deepEqual(safeAttemptView(story, "v1"), {
    shadowId: hallShadow.shadowId,
  });

  const attempt = attemptSafe(story, "v1", hallShadow.shadowId, [3, 1, 2]);
  assert.equal(attempt.correct, true);
  assert.equal(attempt.keyRingGranted, true);
  assert.equal(story.safeOpened, true);
  assert.equal(story.pendingSafe, null);
  assert.equal(story.faceUp[hallShadow.shadowId], true);
  assert.deepEqual(
    carriedItems(story, "v1").map((tile) => tile.displayName),
    ["Key Ring"],
  );
  assert.equal(lastPeekView(story, "v1")?.message.includes("Key Ring"), true);

  const publicForOther = publicShadows(board, story, "v2", false);
  assert.equal(
    publicForOther.find((shadow) => shadow.shadowId === hallShadow.shadowId)
      ?.revealedTile?.displayName,
    "Safe",
  );
});

test("an incorrect Safe combination ends this turn without a retry", () => {
  const { story, hallShadow } = setup();
  story.slots[hallShadow.shadowId] = ["ST-ITEM-03"];
  story.safeShadowId = hallShadow.shadowId;
  peekShadow(story, hallShadow.shadowId, "v1");

  const attempt = attemptSafe(story, "v1", hallShadow.shadowId, [1, 2, 4]);
  assert.equal(attempt.correct, false);
  assert.equal(attempt.keyRingGranted, false);
  assert.equal(story.pendingSafe, null);
  assert.equal(story.faceUp[hallShadow.shadowId], false);
  assert.deepEqual(carriedTiles(story, "v1"), []);
  assert.match(lastPeekView(story, "v1")?.message ?? "", /本回合立即结束/);
  assert.throws(
    () => attemptSafe(story, "v1", hallShadow.shadowId, [1, 2, 3]),
    (error: unknown) =>
      error instanceof Error &&
      "code" in error &&
      error.code === "NO_PENDING_SAFE",
  );
});

test("Secret Exit only wins when the same visitor holds Key Ring", () => {
  const { story, hallShadow } = setup();
  story.slots[hallShadow.shadowId] = ["ST-ITEM-02"];

  const withoutKey = peekShadow(story, hallShadow.shadowId, "v1");
  assert.equal(withoutKey.outcome, "conditional");
  assert.equal(story.faceUp[hallShadow.shadowId], false);

  story.carried.v1 = ["ST-ITEM-04"];
  const withKey = peekShadow(story, hallShadow.shadowId, "v1");
  assert.equal(withKey.outcome, "visitors-win");
  assert.match(withKey.message, /访客阵营获胜/);
  assert.equal(story.faceUp[hallShadow.shadowId], true);
});

test("Bones only wins when the same visitor holds Doll Mary", () => {
  const { story, hallShadow } = setup();
  story.slots[hallShadow.shadowId] = ["ST-ITEM-01"];

  const withoutDoll = peekShadow(story, hallShadow.shadowId, "v1");
  assert.equal(withoutDoll.outcome, "conditional");
  assert.equal(story.faceUp[hallShadow.shadowId], false);

  story.carried.v1 = ["ST-ITEM-05"];
  const withDoll = peekShadow(story, hallShadow.shadowId, "v1");
  assert.equal(withDoll.outcome, "visitors-win");
  assert.match(withDoll.message, /Doll Mary/);
  assert.equal(story.faceUp[hallShadow.shadowId], true);
});

test("death discards all carried tiles and returns what becomes public", () => {
  const { story, hallShadow } = setup();
  story.slots[hallShadow.shadowId] = ["ST-ITEM-05"];
  peekShadow(story, hallShadow.shadowId, "v1");
  resolvePendingPeek(story, "v1", true);

  assert.deepEqual(
    discardCarriedTiles(story, "v1").map((tile) => tile.displayName),
    ["Doll Mary"],
  );
  assert.deepEqual(carriedTiles(story, "v1"), []);
});
