import assert from "node:assert/strict";
import test from "node:test";

import { createBoard } from "./board.ts";
import {
  attemptSafe,
  carriedItems,
  carriedTiles,
  createStoryState,
  discardCarriedTiles,
  lastPeekView,
  peekShadow,
  publicShadows,
  resolvePendingPeek,
  safeAttemptView,
  STORY_TILE_IDS,
} from "./story.ts";

function setup() {
  const board = createBoard({
    shuffle: (tileIds) => [...tileIds],
    selectHakoStart: () => "red-bedroom",
  });
  board.positions.v1 = "1f-hall";
  const story = createStoryState(board, {
    shuffle: (values) => [...values],
  });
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
  assert.ok(story.safeShadowId.includes("study-shadow"));
  assert.ok(story.bonesShadowId !== story.safeShadowId);
  assert.ok(
    story.hakoShadowId.startsWith("red-bedroom-shadow") ||
      story.hakoShadowId.startsWith("kids-bedroom-shadow"),
  );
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
