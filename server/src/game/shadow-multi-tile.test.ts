import assert from "node:assert/strict";
import test from "node:test";

import { createBoard } from "./board.ts";
import {
  createStoryState,
  peekShadow,
  type StoryState,
} from "./story.ts";

function setup(): {
  story: StoryState;
  shadowId: string;
} {
  const board = createBoard({
    shuffle: (tileIds) => [...tileIds],
  });
  board.positions.v1 = "1f-hall";
  const story = createStoryState(board, {
    shuffle: (values) => [...values],
  });
  const shadow = board.shadowSlots.find(
    (slot) => slot.roomId === "1f-hall",
  );
  assert.ok(shadow);
  return { story, shadowId: shadow.shadowId };
}

test("one Peek reveals every Diary while preserving a Portable group", () => {
  const { story, shadowId } = setup();
  story.slots[shadowId] = [
    "ST-DIARY-01",
    "ST-ITEM-05",
    "ST-DIARY-02",
    "ST-COMBINATION-01",
  ];

  const result = peekShadow(story, shadowId, "v1");

  assert.deepEqual(result.diaryTileIds, [
    "ST-DIARY-01",
    "ST-DIARY-02",
  ]);
  assert.deepEqual(result.portableTileIds, [
    "ST-ITEM-05",
    "ST-COMBINATION-01",
  ]);
  assert.deepEqual(story.diaryTiles, [
    "ST-DIARY-01",
    "ST-DIARY-02",
  ]);
  assert.deepEqual(story.pendingPeek?.tileIds, [
    "ST-ITEM-05",
    "ST-COMBINATION-01",
  ]);
  const slots = story.slots[shadowId] ?? [];
  assert.equal(slots.length, 4);
  assert.match(slots[0] ?? "", /^ST-EMPTY-/);
  assert.equal(slots[1], "ST-ITEM-05");
  assert.match(slots[2] ?? "", /^ST-EMPTY-/);
  assert.equal(slots[3], "ST-COMBINATION-01");
  assert.deepEqual(
    result.results
      .filter((entry) => entry.effect === "diary-revealed")
      .map((entry) => entry.replacedByEmptyTileId !== null),
    [true, true],
  );
});

test("enemy plus Diary reveals both and records one simultaneous death", () => {
  const { story, shadowId } = setup();
  story.slots[shadowId] = [
    "ST-HAKO-01",
    "ST-DIARY-03",
    "ST-ITEM-05",
  ];

  const result = peekShadow(story, shadowId, "v1");

  assert.equal(result.visitorDied, true);
  assert.equal(result.visitorsWinRoute, null);
  assert.deepEqual(result.enemyTileIds, ["ST-HAKO-01"]);
  assert.deepEqual(result.diaryTileIds, ["ST-DIARY-03"]);
  assert.deepEqual(story.diaryTiles, ["ST-DIARY-03"]);
  assert.equal(story.pendingPeek, null);
  assert.equal(story.pendingSafe, null);
  assert.equal(story.tileFaceUp["ST-HAKO-01"], false);
  assert.equal(result.results[1]?.effect, "diary-revealed");
});

test("enemy plus Safe and Portable leaves no player decision", () => {
  const { story, shadowId } = setup();
  story.slots[shadowId] = [
    "ST-HAKO-01",
    "ST-ITEM-03",
    "ST-ITEM-05",
    "ST-ITEM-09",
  ];
  story.safeShadowId = shadowId;

  const result = peekShadow(story, shadowId, "v1");

  assert.equal(result.visitorDied, true);
  assert.deepEqual(result.safeTileIds, ["ST-ITEM-03"]);
  assert.deepEqual(result.portableTileIds, [
    "ST-ITEM-05",
    "ST-ITEM-09",
  ]);
  assert.equal(story.pendingSafe, null);
  assert.equal(story.pendingPeek, null);
  assert.equal(result.canTake, false);
  assert.equal(result.canLeave, false);
});

test("Diary plus unopened Safe defers only the Portable follow-up", () => {
  const { story, shadowId } = setup();
  story.slots[shadowId] = [
    "ST-ITEM-05",
    "ST-DIARY-04",
    "ST-ITEM-03",
  ];
  story.safeShadowId = shadowId;

  const result = peekShadow(story, shadowId, "v1");

  assert.deepEqual(story.diaryTiles, ["ST-DIARY-04"]);
  assert.deepEqual(story.pendingSafe?.portableTileIds, ["ST-ITEM-05"]);
  assert.equal(story.pendingSafe?.result.tiles.length, 3);
  assert.equal(story.pendingPeek, null);
  assert.equal(result.primaryOutcome, "safe");
  assert.equal(result.results[1]?.effect, "diary-revealed");
});

test("Secret Exit wins before Bones and suppresses collocated enemy death", () => {
  const { story, shadowId } = setup();
  story.slots[shadowId] = [
    "ST-ITEM-01",
    "ST-ITEM-02",
    "ST-HAKO-01",
  ];
  story.carried.v1 = ["ST-ITEM-04", "ST-ITEM-05"];

  const result = peekShadow(story, shadowId, "v1");

  assert.equal(result.visitorsWinRoute, "secret-exit");
  assert.equal(result.visitorDied, false);
  assert.equal(result.primaryOutcome, "visitors-win");
  assert.equal(story.tileFaceUp["ST-ITEM-02"], true);
  assert.notEqual(story.tileFaceUp["ST-ITEM-01"], true);
  assert.equal(story.pendingPeek, null);
  assert.equal(story.pendingSafe, null);
});

test("Safe without Key Ring does not secretly satisfy Secret Exit", () => {
  const { story, shadowId } = setup();
  story.slots[shadowId] = ["ST-ITEM-03", "ST-ITEM-02"];
  story.safeShadowId = shadowId;

  const result = peekShadow(story, shadowId, "v1");

  assert.equal(result.visitorsWinRoute, null);
  assert.deepEqual(story.pendingSafe?.portableTileIds, []);
  assert.notEqual(story.tileFaceUp["ST-ITEM-02"], true);
});
