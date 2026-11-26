import assert from "node:assert/strict";
import test from "node:test";

import { createBoard } from "./board.ts";
import {
  carriedTiles,
  createStoryState,
  lastPeekView,
  peekShadow,
  publicShadows,
  resolvePendingPeek,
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
    for (const key of forbidden) {
      assert.equal(
        Object.hasOwn(shadow, key),
        false,
        `${shadow.shadowId} 不应公开 ${key}`,
      );
    }
  }
});

test("Safe remains face down without a combination attempt", () => {
  const { story, hallShadow } = setup();
  story.slots[hallShadow.shadowId] = ["ST-ITEM-03"];

  const result = peekShadow(story, hallShadow.shadowId, "v1");
  assert.equal(result.outcome, "conditional");
  assert.equal(result.canTake, false);
  assert.equal(story.pendingPeek, null);
});
