import assert from "node:assert/strict";
import test from "node:test";

import {
  RuleError,
  canPassNoise,
  createNoiseGame,
  eliminateVisitor,
  eliminateVisitors,
  enterHakoTurnAfterFireExtinguisher,
  endHakoOnnaTurn,
  endVisitorTurn,
  flipNoiseCard,
  passWithNoiseCard,
  publicNoiseView,
  setVisitorNoiseRequirement,
  visitorsWin,
  type NoiseGameState,
  type NoiseValue,
} from "./noise.ts";

const PLAYERS = {
  hakoOnnaId: "hako",
  visitorOrder: ["v1", "v2", "v3"],
};

function orderedGame(order: NoiseValue[] = [0, 1, 2, 3, 4, 5]) {
  return createNoiseGame({
    ...PLAYERS,
    shuffleCards: () => [...order],
  });
}

function flip(
  state: NoiseGameState,
  playerId: string,
  cardPosition: number,
  actionId: string,
) {
  return flipNoiseCard(state, { playerId, cardPosition, actionId });
}

function endVisitor(
  state: NoiseGameState,
  playerId: string,
  actionId: string,
) {
  return endVisitorTurn(state, { playerId, actionId });
}

test("created game hides every face-down value from the public view", () => {
  const state = orderedGame();
  const view = publicNoiseView(state);

  assert.equal(view.noise.cards.length, 6);
  assert.equal(view.noise.revealedTotal, 0);
  assert.equal(view.noise.remainingFaceDown, 6);
  assert.equal(view.noise.passBlockedByZero, false);
  assert.ok(view.noise.cards.every((card) => card.value === null));
  assert.equal("processedActions" in view, false);
});

test("a successful flip grants one main action and ends with the next visitor", () => {
  const first = flip(orderedGame(), "v1", 0, "a1");
  assert.equal(first.state.phase, "VISITOR_MAIN_ACTION");
  assert.equal(first.state.revealedTotal, 0);
  assert.equal(publicNoiseView(first.state).noise.cards[0]?.value, 0);

  const ended = endVisitor(first.state, "v1", "a2");
  assert.equal(ended.state.phase, "VISITOR_NOISE_STEP");
  assert.equal(publicNoiseView(ended.state).currentVisitorId, "v2");
  assert.equal(
    publicNoiseView(ended.state).noise.passBlockedByZero,
    true,
  );
  assert.equal(publicNoiseView(ended.state).noise.canPass, false);
});

test("reaching 11 opens the Fire Extinguisher response and duplicate actions are idempotent", () => {
  let state = orderedGame([0, 1, 2, 4, 5, 3]);
  const sequence = [
    ["v1", 0, "a1"],
    ["v2", 1, "a2"],
    ["v3", 2, "a3"],
    ["v1", 3, "a4"],
  ] as const;

  for (const [playerId, position, actionId] of sequence) {
    const result = flip(state, playerId, position, actionId);
    state = endVisitor(result.state, playerId, `${actionId}-end`).state;
  }

  assert.equal(state.revealedTotal, 7);
  const triggered = flip(state, "v2", 4, "trigger");
  assert.equal(triggered.state.phase, "FIRE_EXTINGUISHER_RESPONSE");
  assert.equal(triggered.state.pendingTrigger, "made-noise");
  assert.equal(triggered.state.revealedTotal, 12);

  const duplicate = flip(triggered.state, "v2", 4, "trigger");
  assert.equal(duplicate.duplicate, true);
  assert.equal(duplicate.state.revision, triggered.state.revision);
  assert.deepEqual(duplicate.events, triggered.events);
});

test("after Made Noise and no response the Hako turn resets cards for the same visitor", () => {
  let state = orderedGame([0, 1, 2, 4, 5, 3]);
  for (const [playerId, position, actionId] of [
    ["v1", 0, "a1"],
    ["v2", 1, "a2"],
    ["v3", 2, "a3"],
    ["v1", 3, "a4"],
  ] as const) {
    const result = flip(state, playerId, position, actionId);
    state = endVisitor(result.state, playerId, `${actionId}-end`).state;
  }
  state = enterHakoTurnAfterFireExtinguisher(
    flip(state, "v2", 4, "trigger").state,
  );

  const ended = endHakoOnnaTurn(
    state,
    { playerId: "hako", actionId: "hako-end" },
    { shuffleCards: (values) => values },
  );
  assert.equal(ended.state.phase, "VISITOR_NOISE_STEP");
  assert.equal(ended.state.pendingTrigger, "none");
  assert.equal(ended.state.revealedTotal, 0);
  assert.equal(publicNoiseView(ended.state).currentVisitorId, "v2");
  assert.equal(publicNoiseView(ended.state).noise.remainingFaceDown, 6);
});

test("revealing the fifth card triggers Time Overdue after the visitor action", () => {
  let state = orderedGame();
  for (const [index, playerId] of ["v1", "v2", "v3", "v1"].entries()) {
    const result = flip(state, playerId, index, `a${index}`);
    state = endVisitor(result.state, playerId, `a${index}-end`).state;
  }

  const pending = flip(state, "v2", 4, "fifth");
  assert.equal(pending.state.phase, "VISITOR_MAIN_ACTION");
  assert.equal(pending.state.pendingTrigger, "time-overdue");
  assert.equal(publicNoiseView(pending.state).noise.remainingFaceDown, 1);

  const visitorEnded = endVisitor(pending.state, "v2", "visitor-end");
  assert.equal(visitorEnded.state.phase, "HAKO_TURN");

  const hakoEnded = endHakoOnnaTurn(
    visitorEnded.state,
    { playerId: "hako", actionId: "hako-end" },
    { shuffleCards: (values) => values },
  );
  assert.equal(hakoEnded.state.phase, "VISITOR_NOISE_STEP");
  assert.equal(publicNoiseView(hakoEnded.state).currentVisitorId, "v3");
});

test("a normal pass takes an unopened card and immediately advances the visitor", () => {
  const passed = passWithNoiseCard(orderedGame(), {
    playerId: "v1",
    cardPosition: 5,
    actionId: "pass-1",
  });

  assert.equal(passed.state.phase, "VISITOR_NOISE_STEP");
  assert.deepEqual(
    passed.state.noiseCards.find((card) => card.position === 5),
    {
      position: 5,
      value: 5,
      status: "taken",
      takenBy: "v1",
    },
  );
  assert.equal(publicNoiseView(passed.state).currentVisitorId, "v2");
  assert.equal(publicNoiseView(passed.state).noise.cards[5]?.value, null);
});

test("taking the fifth card during a pass starts Time Overdue", () => {
  let state = orderedGame();
  for (const [index, playerId] of ["v1", "v2", "v3", "v1"].entries()) {
    state = passWithNoiseCard(state, {
      playerId,
      cardPosition: index,
      actionId: `pass-${index}`,
    }).state;
  }

  const fifth = passWithNoiseCard(state, {
    playerId: "v2",
    cardPosition: 4,
    actionId: "pass-4",
  });
  assert.equal(fifth.state.phase, "HAKO_TURN");
  assert.equal(fifth.state.pendingTrigger, "time-overdue");
  assert.equal(publicNoiseView(fifth.state).noise.remainingFaceDown, 1);
});

test("passing is forbidden after card 0 has been revealed", () => {
  const flipped = flip(orderedGame(), "v1", 0, "flip-zero");
  const ended = endVisitor(flipped.state, "v1", "end-zero");
  assert.equal(canPassNoise(ended.state), false);
  assert.throws(
    () =>
      passWithNoiseCard(ended.state, {
        playerId: "v2",
        cardPosition: 1,
        actionId: "illegal-pass",
      }),
    (error: unknown) =>
      error instanceof RuleError && error.code === "PASS_FORBIDDEN_BY_ZERO",
  );
});

test("one actionId cannot be reused for a different action", () => {
  const first = flip(orderedGame(), "v1", 0, "same-id");
  assert.throws(
    () =>
      flipNoiseCard(first.state, {
        playerId: "v1",
        cardPosition: 1,
        actionId: "same-id",
      }),
    (error: unknown) =>
      error instanceof RuleError && error.code === "ACTION_ID_CONFLICT",
  );
});

test("a non-current visitor cannot flip a card", () => {
  assert.throws(
    () =>
      flipNoiseCard(orderedGame(), {
        playerId: "v2",
        cardPosition: 0,
        actionId: "wrong-player",
      }),
    (error: unknown) =>
      error instanceof RuleError && error.code === "NOT_CURRENT_VISITOR",
  );
});

test("the generated deck must contain exactly values 0 through 5", () => {
  assert.throws(
    () =>
      createNoiseGame({
        ...PLAYERS,
        shuffleCards: () => [0, 1, 2, 3, 4, 4],
      }),
    (error: unknown) =>
      error instanceof RuleError && error.code === "INVALID_NOISE_DECK",
  );
});

test("eliminating the final visitor ends the game in favor of the Hako Onna", () => {
  let state = orderedGame();
  for (const playerId of ["v1", "v2", "v3"]) {
    const flipped = flip(
      state,
      playerId,
      state.noiseCards.find((card) => card.status === "face-down")
        ?.position ?? 0,
      `death-step-${playerId}`,
    );
    state = flipped.state;
    state = eliminateVisitor(state, playerId);
  }

  assert.equal(state.phase, "GAME_OVER");
  assert.equal(state.winner, "hako-onna");
  assert.equal(state.endReason, "all-visitors-dead");
  assert.equal(publicNoiseView(state).endReason, "all-visitors-dead");
  assert.deepEqual(state.visitorOrder, []);
  assert.equal(publicNoiseView(state).actorId, null);
});

test("batch elimination preserves the noise maker or chooses the next survivor", () => {
  const state = orderedGame();
  const survivorPreserved = eliminateVisitors(state, ["v2"]);
  assert.deepEqual(survivorPreserved.visitorOrder, ["v1", "v3"]);
  assert.equal(
    survivorPreserved.visitorOrder[survivorPreserved.currentVisitorIndex],
    "v1",
  );

  const currentRemoved = eliminateVisitors(state, ["v1", "v2"]);
  assert.deepEqual(currentRemoved.visitorOrder, ["v3"]);
  assert.equal(
    currentRemoved.visitorOrder[currentRemoved.currentVisitorIndex],
    "v3",
  );
  assert.equal(currentRemoved.phase, state.phase);
});

test("batch elimination of every visitor ends the game", () => {
  const eliminated = eliminateVisitors(orderedGame(), ["v1", "v2", "v3"]);
  assert.equal(eliminated.phase, "GAME_OVER");
  assert.equal(eliminated.winner, "hako-onna");
  assert.equal(eliminated.endReason, "all-visitors-dead");
  assert.deepEqual(eliminated.visitorOrder, []);
});

test("a visitor victory enters GAME_OVER and exposes no active actor", () => {
  const state = visitorsWin(orderedGame(), "hako-onna-defeated");
  const view = publicNoiseView(state);

  assert.equal(state.phase, "GAME_OVER");
  assert.equal(state.winner, "visitors");
  assert.equal(state.endReason, "hako-onna-defeated");
  assert.equal(view.endReason, "hako-onna-defeated");
  assert.equal(view.actorId, null);
  assert.deepEqual(view.allowedActions, []);
});

test("P08 extra noise requires two successful flips before the main action", () => {
  const state = orderedGame([1, 0, 2, 3, 4, 5]);
  setVisitorNoiseRequirement(state, 2, false);

  const first = flip(state, "v1", 0, "p08-first-success");
  assert.equal(first.state.phase, "VISITOR_NOISE_STEP");
  assert.equal(first.state.noiseSuccessesCompleted, 1);
  assert.equal(first.state.noiseSuccessesRequired, 2);
  assert.deepEqual(publicNoiseView(first.state).allowedActions, ["noise.flip"]);
  assert.equal(publicNoiseView(first.state).noise.canPass, false);
  assert.equal(
    publicNoiseView(first.state).noise.passBlockedByRequiredNoise,
    true,
  );
  assert.throws(
    () =>
      passWithNoiseCard(first.state, {
        playerId: "v1",
        cardPosition: 2,
        actionId: "p08-forbidden-pass",
      }),
    (error: unknown) =>
      error instanceof RuleError &&
      error.code === "REQUIRED_NOISE_SUCCESS_PENDING",
  );

  const second = flip(first.state, "v1", 1, "p08-second-success");
  assert.equal(second.state.phase, "VISITOR_MAIN_ACTION");
  assert.equal(second.state.noiseSuccessesCompleted, 2);
  assert.ok(publicNoiseView(second.state).allowedActions.includes("turn.endVisitor"));
});

test("P08 retains required noise progress across a reset for the same visitor", () => {
  let state = orderedGame([0, 1, 2, 3, 4, 5]);
  setVisitorNoiseRequirement(state, 2, false);
  state = flip(state, "v1", 0, "p08-before-noise").state;
  state = { ...state, revealedTotal: 10 };
  state = flip(state, "v1", 1, "p08-made-noise").state;
  assert.equal(state.phase, "FIRE_EXTINGUISHER_RESPONSE");
  assert.equal(state.noiseSuccessesCompleted, 1);

  state = enterHakoTurnAfterFireExtinguisher(state);
  state = endHakoOnnaTurn(
    state,
    { playerId: "hako", actionId: "p08-hako-end" },
    { shuffleCards: (values) => values },
  ).state;
  assert.equal(state.phase, "VISITOR_NOISE_STEP");
  assert.equal(publicNoiseView(state).currentVisitorId, "v1");
  assert.equal(state.noiseSuccessesCompleted, 1);

  const completed = flip(state, "v1", 0, "p08-after-reset");
  assert.equal(completed.state.phase, "VISITOR_MAIN_ACTION");
  assert.equal(completed.state.noiseSuccessesCompleted, 2);
});

test("a new visitor turn resets completed P08 noise successes", () => {
  const state = orderedGame();
  setVisitorNoiseRequirement(state, 2, false);
  const first = flip(state, "v1", 0, "p08-turn-finish-first");
  const second = flip(
    first.state,
    "v1",
    1,
    "p08-turn-finish-second",
  );
  const ended = endVisitor(
    second.state,
    "v1",
    "p08-turn-finish-end",
  ).state;

  assert.equal(publicNoiseView(ended).currentVisitorId, "v2");
  assert.equal(ended.noiseSuccessesRequired, 1);
  assert.equal(ended.noiseSuccessesCompleted, 0);
  assert.notEqual(ended.visitorTurnId, state.visitorTurnId);
});

test("P08 checks the last-card boundary and real Made Noise on the second flip", () => {
  let state = orderedGame();
  for (const [index, playerId] of ["v1", "v2", "v3", "v1"].entries()) {
    state = endVisitor(
      flip(state, playerId, index, `p08-last-${index}`).state,
      playerId,
      `p08-last-end-${index}`,
    ).state;
  }
  setVisitorNoiseRequirement(state, 2, false);
  const first = flip(state, "v2", 4, "p08-last-first");
  assert.equal(first.state.phase, "VISITOR_NOISE_STEP");
  assert.equal(first.state.pendingTrigger, "time-overdue");
  assert.equal(publicNoiseView(first.state).noise.remainingFaceDown, 1);

  const second = flip(first.state, "v2", 5, "p08-last-second");
  assert.equal(second.state.phase, "FIRE_EXTINGUISHER_RESPONSE");
  assert.equal(second.state.pendingTrigger, "made-noise");
  assert.equal(second.state.noiseSuccessesCompleted, 1);
});
