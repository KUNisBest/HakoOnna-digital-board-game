import assert from "node:assert/strict";
import test from "node:test";

import { createBoard } from "./board.ts";
import {
  carriedTiles,
  createStoryState,
  peekShadow,
  publicShadows,
  resolvePendingPeek,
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

test("Safe remains face down without a combination attempt", () => {
  const { story, hallShadow } = setup();
  story.slots[hallShadow.shadowId] = ["ST-ITEM-03"];

  const result = peekShadow(story, hallShadow.shadowId, "v1");
  assert.equal(result.outcome, "conditional");
  assert.equal(result.canTake, false);
  assert.equal(story.pendingPeek, null);
});
