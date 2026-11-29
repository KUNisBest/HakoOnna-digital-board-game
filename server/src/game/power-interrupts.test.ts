import assert from "node:assert/strict";
import test from "node:test";

import { createBoard } from "./board.ts";
import { createPowerState } from "./powers.ts";
import { resolveP05PowerInterrupt } from "./power-interrupts.ts";
import { createHakobitoFromDeath, createStoryState } from "./story.ts";
import { createNoiseGame } from "../rules/noise.ts";

function fixture() {
  const board = createBoard({ shuffle: (tileIds) => [...tileIds] });
  const story = createStoryState(board, {
    shuffle: (values) => [...values],
  });
  const hallShadow = board.shadowSlots.find(
    (slot) => slot.roomId === "1f-hall",
  );
  const kitchenShadow = board.shadowSlots.find(
    (slot) => slot.roomId === "kitchen",
  );
  assert.ok(hallShadow);
  assert.ok(kitchenShadow);

  for (const [, tileIds] of Object.entries(story.slots)) {
    const index = tileIds.indexOf("ST-HAKO-01");
    if (index >= 0) {
      tileIds.splice(index, 1);
    }
  }
  story.slots[hallShadow.shadowId] = [
    ...(story.slots[hallShadow.shadowId] ?? []),
    "ST-HAKO-01",
  ];
  story.faceUp[hallShadow.shadowId] = false;
  story.hakoShadowId = hallShadow.shadowId;
  board.hakoRoomId = "1f-hall";

  board.positions.v1 = "1f-hall";
  board.positions.v2 = "kitchen";
  board.positions.v3 = "basement";
  board.positions.v4 = "living-room";

  const game = createNoiseGame({
    hakoOnnaId: "hako",
    visitorOrder: ["v1", "v2", "v3", "v4"],
    shuffleCards: (values) => [...values],
  });
  game.phase = "FIRE_EXTINGUISHER_RESPONSE";
  game.pendingTrigger = "made-noise";

  const powers = createPowerState({
    initialHand: ["P05"],
    shuffle: (values) => [...values],
  });
  powers.setPowers = { left: "P05", right: null };

  return {
    board,
    story,
    game,
    powers,
    hallShadow,
    kitchenShadow,
  };
}

function resolve(
  context: ReturnType<typeof fixture>,
  actionId = "p05-resolve-001",
) {
  return resolveP05PowerInterrupt({
    game: context.game,
    board: context.board,
    story: context.story,
    powers: context.powers,
    resolvedByActionId: actionId,
  });
}

test("P05 kills every visitor in the Hako room and keeps the set card", () => {
  const context = fixture();
  context.board.positions.v2 = "1f-hall";
  const beforePowers = structuredClone(context.powers);
  const result = resolve(context);

  assert.ok(result);
  assert.deepEqual(result.result.victimPlayerIds, ["v1", "v2"]);
  assert.deepEqual(
    result.result.revealedEnemies.map((enemy) => enemy.tile.id),
    ["ST-HAKO-01"],
  );
  assert.equal(
    result.result.victims.filter(
      (victim) => victim.hakobitoTileId === "ST-HAKOBITO-01",
    ).length,
    1,
  );
  assert.deepEqual(result.story.hakobitoByPlayer.v1?.shadowId, context.hallShadow.shadowId);
  assert.deepEqual(result.story.hakobitoByPlayer.v2?.shadowId, context.hallShadow.shadowId);
  assert.equal(result.story.faceUp[context.hallShadow.shadowId], false);
  assert.deepEqual(context.powers, beforePowers);
  assert.equal(result.story.powerInterrupt?.status, "resolved");
});

test("P05 without a set card does not alter the Made Noise state", () => {
  const context = fixture();
  context.powers.setPowers = { left: null, right: null };
  const before = structuredClone(context.game);
  const result = resolve(context);

  assert.equal(result, null);
  assert.deepEqual(context.game, before);
});

test("seven unlocked Powers ignore Hakobito rooms while eight include them", () => {
  const seven = fixture();
  seven.story.diaryTiles = Array.from(
    { length: 7 },
    (_, index) => `ST-DIARY-${String(index + 1).padStart(2, "0")}`,
  );
  createHakobitoFromDeath(
    seven.board,
    seven.story,
    "old-hakobito",
    seven.kitchenShadow.shadowId,
  );
  const sevenResult = resolve(seven);
  assert.ok(sevenResult);
  assert.deepEqual(sevenResult.result.victimPlayerIds, ["v1"]);
  assert.equal(sevenResult.story.hakobitoByPlayer.v2, undefined);

  const eight = fixture();
  eight.story.diaryTiles = Array.from(
    { length: 8 },
    (_, index) => `ST-DIARY-${String(index + 1).padStart(2, "0")}`,
  );
  createHakobitoFromDeath(
    eight.board,
    eight.story,
    "old-hakobito",
    eight.kitchenShadow.shadowId,
  );
  const eightResult = resolve(eight);
  assert.ok(eightResult);
  assert.deepEqual(eightResult.result.victimPlayerIds, ["v1", "v2"]);
  assert.deepEqual(
    eightResult.result.revealedEnemies.map((enemy) => enemy.tile.id),
    ["ST-HAKO-01", "ST-HAKOBITO-01"],
  );
  assert.equal(eightResult.story.hakobitoByPlayer.v2?.shadowId, eight.kitchenShadow.shadowId);
});

test("a visitor in both Hako and Hakobito rooms dies only once", () => {
  const context = fixture();
  context.story.diaryTiles = Array.from(
    { length: 8 },
    (_, index) => `ST-DIARY-${String(index + 1).padStart(2, "0")}`,
  );
  const hakobito = createHakobitoFromDeath(
    context.board,
    context.story,
    "old-hakobito",
    context.hallShadow.shadowId,
  );
  const result = resolve(context);

  assert.ok(result);
  assert.deepEqual(result.result.victimPlayerIds, ["v1"]);
  assert.equal(
    result.result.victims.filter((victim) => victim.playerId === "v1").length,
    1,
  );
  assert.deepEqual(
    result.result.revealedEnemies.map((enemy) => enemy.tile.id),
    ["ST-HAKO-01", hakobito.tileId],
  );
});

test("multiple Hakobito rooms are unioned without recursive victims", () => {
  const context = fixture();
  context.game = createNoiseGame({
    hakoOnnaId: "hako",
    visitorOrder: ["v1", "v2"],
    shuffleCards: (values) => [...values],
  });
  context.game.phase = "FIRE_EXTINGUISHER_RESPONSE";
  context.game.pendingTrigger = "made-noise";
  context.story.diaryTiles = Array.from(
    { length: 8 },
    (_, index) => `ST-DIARY-${String(index + 1).padStart(2, "0")}`,
  );
  const first = createHakobitoFromDeath(
    context.board,
    context.story,
    "hakobito-a",
    context.kitchenShadow.shadowId,
  );
  const basementShadow = context.board.shadowSlots.find(
    (slot) => slot.roomId === "basement",
  );
  assert.ok(basementShadow);
  createHakobitoFromDeath(
    context.board,
    context.story,
    "hakobito-b",
    basementShadow.shadowId,
  );
  const result = resolve(context);

  assert.ok(result);
  assert.deepEqual(result.result.victimPlayerIds, ["v1", "v2"]);
  assert.equal(result.result.victims.length, 2);
  assert.notEqual(
    result.result.victims.find((victim) => victim.playerId === "v2")
      ?.hakobitoTileId,
    first.tileId,
  );
  assert.equal(Object.keys(result.story.hakobitoByPlayer).length, 4);
});

test("the final P05 victim ends the game and stops the visitor order", () => {
  const context = fixture();
  context.board.positions.v2 = "1f-hall";
  context.board.positions.v3 = "1f-hall";
  context.board.positions.v4 = "1f-hall";
  const result = resolve(context);

  assert.ok(result);
  assert.equal(result.game.phase, "GAME_OVER");
  assert.equal(result.game.winner, "hako-onna");
  assert.deepEqual(result.game.visitorOrder, []);
  assert.equal(result.result.winner, "hako-onna");
});

test("P05 result stores only final public reveals and no enemy Shadow IDs", () => {
  const context = fixture();
  const result = resolve(context);
  assert.ok(result);
  const serialized = JSON.stringify(result.result);
  assert.equal(serialized.includes("shadowId"), false);
  assert.equal(serialized.includes("hakoRoomId"), false);
  assert.equal(serialized.includes("hakoShadowId"), false);
  assert.equal(
    result.story.faceUp[context.hallShadow.shadowId],
    false,
  );
});

test("all victim death locations come from the pre-resolution enemy set", () => {
  const context = fixture();
  context.board.positions.v2 = "1f-hall";
  const currentHakoShadow = context.story.hakoShadowId;
  const result = resolve(context);
  assert.ok(result);
  assert.ok(currentHakoShadow);
  assert.equal(
    result.story.hakobitoByPlayer.v1?.shadowId,
    currentHakoShadow,
  );
  assert.equal(
    result.story.hakobitoByPlayer.v2?.shadowId,
    currentHakoShadow,
  );
});
