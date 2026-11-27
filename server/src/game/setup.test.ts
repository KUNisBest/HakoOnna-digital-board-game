import assert from "node:assert/strict";
import test from "node:test";

import { createBoard } from "./board.ts";
import {
  bonesCandidateSlots,
  chooseSafeCombination,
  chooseWeakness,
  createPendingStorySetupState,
  placeBones,
  planDangerousItemUse,
} from "./story.ts";
import { RuleError } from "../rules/noise.ts";

function createPending() {
  const board = createBoard({
    shuffle: (tileIds) => [...tileIds],
  });
  const story = createPendingStorySetupState(board);
  return { board, story };
}

function chooseSafeAndWeakness() {
  const state = createPending();
  chooseSafeCombination(state.story, [1, 3, 6]);
  chooseWeakness(
    state.story,
    state.board,
    "ST-WEAKNESS-02",
    (values) => [...values],
  );
  return state;
}

function ruleError(code: string) {
  return (error: unknown) =>
    error instanceof RuleError && error.code === code;
}

test("production story setup waits for exactly three unique Safe numbers", () => {
  const { board, story } = createPending();
  assert.equal(board.shadowSlots.filter((slot) => slot.roomId === "study").length, 1);
  assert.deepEqual(story.safeCombination, []);
  assert.equal(story.weaknessTileId, null);
  assert.equal(story.bonesShadowId, null);
  assert.ok(story.safeShadowId?.startsWith("study-shadow-"));

  const before = JSON.stringify(story);
  assert.throws(
    () => chooseSafeCombination(story, [1, 1, 6]),
    ruleError("INVALID_SAFE_COMBINATION_SELECTION"),
  );
  assert.throws(
    () => chooseSafeCombination(story, [1, 2]),
    ruleError("INVALID_SAFE_COMBINATION_SELECTION"),
  );
  assert.equal(JSON.stringify(story), before);

  chooseSafeCombination(story, [6, 1, 3]);
  assert.deepEqual(story.safeCombination, [6, 1, 3]);
  assert.throws(
    () => chooseSafeCombination(story, [2, 4, 5]),
    ruleError("SAFE_COMBINATION_ALREADY_CHOSEN"),
  );
  assert.deepEqual(story.safeCombination, [6, 1, 3]);
});

test("Weakness selection writes the unique authority and builds the 22-tile deck", () => {
  const { board, story } = createPending();
  chooseSafeCombination(story, [1, 2, 3]);

  const before = JSON.stringify(story);
  assert.throws(
    () => chooseWeakness(story, board, "ST-ITEM-08"),
    ruleError("INVALID_WEAKNESS_TILE"),
  );
  assert.equal(JSON.stringify(story), before);

  chooseWeakness(
    story,
    board,
    "ST-WEAKNESS-02",
    (values) => [...values],
  );
  assert.equal(story.weaknessTileId, "ST-WEAKNESS-02");
  const nonSafeTiles = Object.entries(story.slots)
    .filter(([shadowId]) => shadowId !== story.safeShadowId)
    .flatMap(([, tileIds]) => tileIds);
  assert.equal(nonSafeTiles.length, 22);
  assert.equal(new Set(nonSafeTiles).size, 22);
  assert.equal(nonSafeTiles.includes("ST-WEAKNESS-02"), false);
  assert.equal(
    nonSafeTiles.filter((tileId) => tileId.startsWith("ST-COMBINATION-"))
      .length,
    3,
  );
  assert.equal(
    nonSafeTiles.filter((tileId) => tileId.startsWith("ST-WEAKNESS-"))
      .length,
    2,
  );
  assert.equal(story.slots[story.safeShadowId!]?.[0], "ST-ITEM-03");
  assert.throws(
    () =>
      chooseWeakness(
        story,
        board,
        "ST-WEAKNESS-03",
      ),
    ruleError("WEAKNESS_ALREADY_CHOSEN"),
  );
});

test("Bones can replace an occupied Shadow and move its tile to the empty space", () => {
  const { board, story } = chooseSafeAndWeakness();
  const candidates = bonesCandidateSlots(board, story);
  assert.equal(
    candidates.some((slot) => slot.shadowId === story.safeShadowId),
    false,
  );
  const occupied = candidates.find(
    (slot) => (story.slots[slot.shadowId]?.length ?? 0) > 0,
  );
  const empty = candidates.find(
    (slot) => (story.slots[slot.shadowId]?.length ?? 0) === 0,
  );
  assert.ok(occupied);
  assert.ok(empty);
  const displacedTileId = story.slots[occupied.shadowId]?.[0];
  assert.ok(displacedTileId);
  const occupiedBefore = Object.values(story.slots).filter(
    (tileIds) => tileIds.length > 0,
  ).length;

  placeBones(story, board, occupied.shadowId);

  assert.deepEqual(story.slots[occupied.shadowId], ["ST-ITEM-01"]);
  assert.deepEqual(story.slots[empty.shadowId], [displacedTileId]);
  assert.equal(story.bonesShadowId, occupied.shadowId);
  assert.equal(
    Object.values(story.slots).filter((tileIds) => tileIds.length > 0)
      .length,
    occupiedBefore + 1,
  );
  assert.equal(
    Object.values(story.slots).filter((tileIds) => tileIds.length === 0)
      .length,
    1,
  );
  assert.equal(story.slots[story.safeShadowId!]?.[0], "ST-ITEM-03");
});

test("Bones rejects the Safe Shadow atomically", () => {
  const { board, story } = chooseSafeAndWeakness();
  const before = JSON.stringify({ board, story });
  assert.throws(
    () => placeBones(story, board, story.safeShadowId!),
    ruleError("BONES_SAFE_SHADOW_FORBIDDEN"),
  );
  assert.equal(JSON.stringify({ board, story }), before);
});

test("dangerous item comparison reuses the selected weaknessTileId", () => {
  const { board, story } = chooseSafeAndWeakness();
  const target = board.shadowSlots.find(
    (slot) => slot.roomId !== "study",
  );
  assert.ok(target);
  board.positions.v1 = target.roomId;
  story.carried.v1 = ["ST-ITEM-09"];
  story.slots[target.shadowId] = ["ST-HAKO-01"];

  const plan = planDangerousItemUse(
    board,
    story,
    "v1",
    "ST-ITEM-09",
    target.shadowId,
  );
  assert.equal(plan.outcome, "hako-defeated");
  assert.equal(story.weaknessTileId, "ST-WEAKNESS-02");
});
