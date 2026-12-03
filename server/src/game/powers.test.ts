import assert from "node:assert/strict";
import test from "node:test";

import {
  POWER_CARD_DEFINITIONS,
  TIME_OF_DESPAIR_DEFINITION,
  activateP06Interrupt,
  activateP07Interrupt,
  activateP10Interrupt,
  activatePowerCard,
  advancePowerSubPhase,
  assertUniquePowerState,
  beginHakoPowerTurn,
  chooseInitialPower,
  clearP04PreviewRoom,
  completeP04Resolution,
  completeP10ThePhoneRings,
  createPowerState,
  doorBarrierCandidates,
  finishPowerTurn,
  hakoMoveRules,
  moveTimeOfDespairToBottom,
  powerCardSnapshot,
  p10StateView,
  removeSetPowerForStrangeCharm,
  screamPower,
  setP04PreviewRoom,
  setPowerCard,
  takeBackPowerCard,
  type PowerState,
} from "./powers.ts";
import { createBoard } from "./board.ts";
import { RuleError } from "../rules/noise.ts";

const ORDER = [
  "P01",
  "P02",
  "P03",
  "P04",
  "P05",
  "P06",
  "P07",
  "P08",
  "P09",
  "P10",
] as const;

function board() {
  return createBoard({
    shuffle: (tileIds) => [...tileIds],
  });
}

function started(initialHand: string[] = []): PowerState {
  const created = createPowerState({
    shuffle: (values) => [...values],
    initialHand,
  });
  return beginHakoPowerTurn(created).state;
}

function toPowerSet(state: PowerState): PowerState {
  return advancePowerSubPhase(state, true);
}

function toPowerActivate(state: PowerState): PowerState {
  return advancePowerSubPhase(toPowerSet(state), true);
}

function toMove(state: PowerState): PowerState {
  return advancePowerSubPhase(toPowerActivate(state), true);
}

function ruleError(code: string) {
  return (error: unknown) =>
    error instanceof RuleError && error.code === code;
}

test("P01-P12 definitions preserve verified official identifiers and text", () => {
  assert.equal(POWER_CARD_DEFINITIONS.length, 12);
  const first = POWER_CARD_DEFINITIONS[0];
  const second = POWER_CARD_DEFINITIONS[1];
  const third = POWER_CARD_DEFINITIONS[2];
  const tenth = POWER_CARD_DEFINITIONS[9];
  const eleventh = POWER_CARD_DEFINITIONS[10];
  const twelfth = POWER_CARD_DEFINITIONS[11];
  assert.ok(first);
  assert.ok(second);
  assert.ok(third);
  assert.ok(tenth);
  assert.ok(eleventh);
  assert.ok(twelfth);
  assert.equal(first.id, "P01");
  assert.equal(first.printedNumber, "26");
  assert.equal(
    first.officialText,
    "During this movement, you may move to ANY room on the same floor.",
  );
  assert.equal(second.officialText, "During this movement, you may move twice.");
  assert.match(third.officialText, /You may not activate this power two turns/);
  assert.equal(
    tenth.officialText,
    "This power can only be used once per game. Use as an interrupt. Force all Visitors to only use the Move action on their turn to move towards the Living Room until someone reaches it. Other interrupts may still be used.",
  );
  assert.equal(tenth.effectStatus, "implemented");
  assert.equal(eleventh.verification, "conflict");
  assert.equal(twelfth.officialName, "A Fake Scream");
  assert.equal(
    TIME_OF_DESPAIR_DEFINITION.printedNumber,
    "36",
  );
});

test("the normal Power deck contains P01-P10 and puts Time of Despair at the bottom", () => {
  const state = createPowerState({
    shuffle: (values) => [...values],
  });
  assert.deepEqual(state.drawPile.slice(0, 10), ORDER);
  assert.equal(state.drawPile.at(-1), "T01");
  assert.deepEqual(state.hand, []);
  assert.deepEqual(state.setPowers, { left: null, right: null });
});

test("V07 moves a middle Time of Despair to the bottom without reordering others", () => {
  const state = createPowerState({
    shuffle: (values) => [...values],
  });
  const mixed = {
    ...state,
    drawPile: ["P03", "T01", "P01", "P02"],
  };
  const resolution = moveTimeOfDespairToBottom(mixed);
  assert.equal(resolution.outcome, "moved");
  assert.deepEqual(resolution.state.drawPile, ["P03", "P01", "P02", "T01"]);
  assert.deepEqual(mixed.drawPile, ["P03", "T01", "P01", "P02"]);
});

test("V07 reports an already-bottom Time of Despair without changing the deck", () => {
  const state = createPowerState({
    shuffle: (values) => [...values],
  });
  const mixed = {
    ...state,
    drawPile: ["P03", "P01", "T01"],
  };
  const resolution = moveTimeOfDespairToBottom(mixed);
  assert.equal(resolution.outcome, "already-at-bottom");
  assert.deepEqual(resolution.state.drawPile, mixed.drawPile);
});

test("V07 reports absent and duplicate Time of Despair state without mutation", () => {
  const state = createPowerState({
    shuffle: (values) => [...values],
  });
  const absent = {
    ...state,
    drawPile: ["P01", "P02"],
  };
  assert.equal(moveTimeOfDespairToBottom(absent).outcome, "absent-pending");
  assert.deepEqual(
    moveTimeOfDespairToBottom(absent).state.drawPile,
    ["P01", "P02"],
  );

  const duplicate = {
    ...state,
    drawPile: ["T01", "P01", "T01"],
  };
  assert.equal(moveTimeOfDespairToBottom(duplicate).outcome, "invalid");
  assert.deepEqual(
    moveTimeOfDespairToBottom(duplicate).state.drawPile,
    ["T01", "P01", "T01"],
  );
});

test("production initial Power setup waits for one of three private candidates", () => {
  const state = createPowerState({
    deferInitialSelection: true,
    shuffle: (values) => [...values],
  });
  assert.deepEqual(state.pendingInitialPower, ["P01", "P02", "P03"]);
  assert.deepEqual(state.drawPile, [
    "P04",
    "P05",
    "P06",
    "P07",
    "P08",
    "P09",
    "P10",
  ]);
  assert.deepEqual(state.hand, []);
  assert.equal(state.drawPile.includes("T01"), false);
});

test("initial Power cannot be P04 and reshuffles the two cards not chosen", () => {
  const p04First = <T>(values: T[]): T[] => {
    const ids = values as unknown as string[];
    if (!ids.includes("P04")) {
      return [...values];
    }
    const reordered = [
      "P04",
      ...ids.filter((cardId) => cardId !== "P04"),
    ];
    return reordered.map((cardId) => values[ids.indexOf(cardId)]!) as T[];
  };
  const state = createPowerState({
    deferInitialSelection: true,
    shuffle: p04First,
  });
  assert.deepEqual(state.pendingInitialPower, ["P04", "P01", "P02"]);
  const before = JSON.stringify(state);
  assert.throws(
    () => chooseInitialPower(state, "P04"),
    ruleError("P04_CANNOT_BE_STARTING_POWER"),
  );
  assert.equal(JSON.stringify(state), before);
  assert.throws(
    () => chooseInitialPower(state, "P03"),
    ruleError("INITIAL_POWER_NOT_IN_CANDIDATES"),
  );
  assert.equal(JSON.stringify(state), before);

  const chosen = chooseInitialPower(
    state,
    "P02",
    (values) => [...values],
  );
  assert.deepEqual(chosen.hand, ["P02"]);
  assert.equal(chosen.pendingInitialPower, null);
  assert.equal(chosen.drawPile.length, 10);
  assert.equal(chosen.drawPile.at(-1), "T01");
  assert.equal(new Set(chosen.drawPile).size, 10);
  assert.equal(chosen.drawPile.includes("P02"), false);
  assert.equal(chosen.drawPile.includes("P04"), true);
  assert.equal(chosen.drawPile.includes("P01"), true);
  assert.equal(chosen.currentTurn, null);
  assert.equal(chosen.turnCount, 0);
});

test("Scream keeps only an unlocked matching Power and otherwise returns it to the bottom", () => {
  const locked = screamPower(
    started(),
    "red-bedroom",
    [],
  );
  assert.equal(locked.result.drawnCard?.id, "P01");
  assert.equal(locked.result.outcome, "returned-to-bottom");
  assert.equal(locked.state.drawPile.at(-1), "P01");

  const unlocked = screamPower(
    started(),
    "red-bedroom",
    ["ST-DIARY-01"],
  );
  assert.equal(unlocked.result.outcome, "kept");
  assert.deepEqual(unlocked.state.hand, ["P01"]);
  assert.ok(unlocked.result.drawnCard?.unlocked);
});

test("Time of Despair returns to the bottom and draws two cards even when locked", () => {
  const state = started();
  state.drawPile = ["T01", "P04", "P05", "P06"];
  const resolved = screamPower(state, "kids-bedroom", []);
  assert.equal(resolved.result.outcome, "time-of-despair");
  assert.equal(resolved.state.drawPile.at(-1), "T01");
  assert.deepEqual(resolved.state.hand, ["P04", "P05"]);
  assert.deepEqual(
    resolved.result.bonusCards.map((card) => card.id),
    ["P04", "P05"],
  );
});

test("Set/Take back allows exactly one of the two operations per Hako turn", () => {
  const setState = setPowerCard(
    toPowerSet(started(["P01"])),
    "P01",
    "left",
  );
  assert.equal(setState.setPowers.left, "P01");
  assert.equal(setState.currentTurn?.currentSubPhase, "POWER_ACTIVATE");
  assert.equal(setState.currentTurn?.powerSetActionUsed, true);

  assert.throws(
    () => takeBackPowerCard(setState, "P01"),
    ruleError("INVALID_HAKO_SUB_PHASE"),
  );
  const preset = {
    ...toPowerSet(started(["P01"])),
    setPowers: { left: "P01" as const, right: null },
    hand: [],
  };
  const takenBack = takeBackPowerCard(preset, "P01");
  assert.equal(takenBack.setPowers.left, null);
  assert.deepEqual(takenBack.hand, ["P01"]);

  const afterSet = setPowerCard(
    toPowerSet(started(["P01", "P02"])),
    "P01",
    "left",
  );
  assert.throws(
    () => setPowerCard(afterSet, "P02", "right"),
    ruleError("INVALID_HAKO_SUB_PHASE"),
  );
});

test("implemented Powers return to hand and set the official movement modifiers", () => {
  const p01 = activatePowerCard(
    setPowerCard(toPowerSet(started(["P01"])), "P01", "left"),
    board(),
    "P01",
    undefined,
    0,
  ).state;
  assert.deepEqual(hakoMoveRules(p01), {
    canMoveToAnyRoomOnFloor: true,
    moveLimit: 1,
  });
  assert.deepEqual(p01.hand, ["P01"]);
  assert.deepEqual(p01.setPowers, { left: null, right: null });

  const p02 = activatePowerCard(
    setPowerCard(toPowerSet(started(["P02"])), "P02", "right"),
    board(),
    "P02",
    undefined,
    3,
  ).state;
  assert.deepEqual(hakoMoveRules(p02), {
    canMoveToAnyRoomOnFloor: false,
    moveLimit: 2,
  });

  const bothSet = {
    ...p01,
    setPowers: { left: "P01", right: "P02" },
    hand: [],
  };
  const afterFirst = activatePowerCard(
    bothSet,
    board(),
    "P01",
    undefined,
    3,
  ).state;
  const combined = activatePowerCard(
    afterFirst,
    board(),
    "P02",
    undefined,
    3,
  ).state;
  assert.deepEqual(hakoMoveRules(combined), {
    canMoveToAnyRoomOnFloor: true,
    moveLimit: 2,
  });
});

test("P02 cannot activate before three Powers are unlocked", () => {
  const state = setPowerCard(
    toPowerSet(started(["P02"])),
    "P02",
    "left",
  );
  assert.throws(
    () =>
      activatePowerCard(
        state,
        board(),
        "P02",
        undefined,
        2,
      ),
    ruleError("POWER_NOT_UNLOCKED"),
  );
});

test("P05 is automatic-only and never consumes its Set Power slot", () => {
  const state = setPowerCard(
    toPowerSet(started(["P05"])),
    "P05",
    "left",
  );
  const before = JSON.stringify(state);
  assert.throws(
    () => activatePowerCard(state, board(), "P05", undefined, 10),
    ruleError("P05_AUTOMATIC_ONLY"),
  );
  assert.equal(JSON.stringify(state), before);
  assert.equal(
    POWER_CARD_DEFINITIONS.find((card) => card.id === "P05")
      ?.effectStatus,
    "implemented",
  );
});

test("a rejected P05 activation does not consume the normal Power activation step", () => {
  const state = toPowerActivate(started(["P01", "P05"]));
  state.setPowers = { left: "P05", right: "P01" };
  state.hand = [];
  assert.throws(
    () => activatePowerCard(state, board(), "P05", undefined, 10),
    ruleError("P05_AUTOMATIC_ONLY"),
  );
  const activated = activatePowerCard(
    state,
    board(),
    "P01",
    undefined,
    10,
  ).state;
  assert.deepEqual(activated.setPowers, { left: "P05", right: null });
  assert.deepEqual(activated.hand, ["P01"]);
  assert.deepEqual(activated.currentTurn?.activatedPowerIds, ["P01"]);
});

test("P09 is passive-only while P10 is interrupt-only", () => {
  const p09 = setPowerCard(
    toPowerSet(started(["P09"])),
    "P09",
    "left",
  );
  const before = JSON.stringify(p09);
  assert.throws(
    () => activatePowerCard(p09, board(), "P09", undefined, 10),
    ruleError("PASSIVE_POWER_ONLY"),
  );
  assert.equal(JSON.stringify(p09), before);
  assert.equal(
    POWER_CARD_DEFINITIONS.find((card) => card.id === "P09")
      ?.effectStatus,
    "implemented",
  );
  assert.deepEqual(p09.currentTurn?.activatedPowerIds, []);

  const p10 = setPowerCard(
    toPowerSet(started(["P10"])),
    "P10",
    "left",
  );
  assert.throws(
    () => activatePowerCard(p10, board(), "P10", undefined, 10),
    ruleError("INTERRUPT_POWER_ONLY"),
  );
  assert.equal(
    p10.setPowers.left,
    "P10",
  );
});

test("P10 returns to hand once, persists usedThisGame, and cannot be set again", () => {
  const set = setPowerCard(
    toPowerSet(started(["P10"])),
    "P10",
    "left",
  );
  const activated = activateP10Interrupt(
    set,
    "hako-player",
    "visitor-turn-7",
  );

  assert.deepEqual(activated.hand, ["P10"]);
  assert.deepEqual(activated.setPowers, { left: null, right: null });
  assert.equal(activated.p10State.usedThisGame, true);
  assert.equal(activated.p10State.status, "active");
  assert.equal(activated.p10State.triggeredByPlayerId, "hako-player");
  assert.equal(activated.p10State.triggerTurnId, "visitor-turn-7");
  assert.equal(p10StateView(activated).targetRoomName, "Living Room");
  assert.throws(
    () => activateP10Interrupt(activated, "hako-player", "visitor-turn-8"),
    ruleError("P10_ALREADY_USED"),
  );

  const nextSetTurn = advancePowerSubPhase(
    beginHakoPowerTurn({
      ...activated,
      currentTurn: null,
    }).state,
    true,
  );
  assert.throws(
    () => setPowerCard(nextSetTurn, "P10", "right"),
    ruleError("P10_ALREADY_USED"),
  );
  assert.equal(nextSetTurn.p10State.usedThisGame, true);
});

test("Strange Charm removes a real Set Power permanently and forbids re-setting or activation", () => {
  const powerSetPhase = toPowerSet(started(["P01"]));
  const set = setPowerCard(powerSetPhase, "P01", "left");
  const removed = removeSetPowerForStrangeCharm(
    set,
    "left",
    {
      sourcePlayerId: "visitor-1",
      actionId: "strange-power-remove",
      turnId: "visitor-turn-1",
      gameRound: 1,
    },
  );
  assert.equal(removed.removedPowerId, "P01");
  assert.equal(removed.state.setPowers.left, null);
  assert.equal(removed.state.hand.includes("P01"), false);
  assert.equal(removed.state.drawPile.includes("P01"), false);
  assert.deepEqual(removed.state.outOfPlay, [
    {
      cardId: "P01",
      originalSlot: "left",
      sourcePlayerId: "visitor-1",
      actionId: "strange-power-remove",
      turnId: "visitor-turn-1",
      gameRound: 1,
    },
  ]);

  const retrySet: PowerState = {
    ...removed.state,
    hand: ["P01"],
    currentTurn: removed.state.currentTurn
      ? {
          ...removed.state.currentTurn,
          currentSubPhase: "POWER_SET",
          powerSetActionUsed: false,
        }
      : null,
  };
  assert.throws(
    () => setPowerCard(retrySet, "P01", "left"),
    ruleError("POWER_OUT_OF_PLAY"),
  );
  const retryActivate: PowerState = {
    ...removed.state,
    hand: ["P03"],
    setPowers: { left: "P01", right: null },
    currentTurn: removed.state.currentTurn
      ? {
          ...removed.state.currentTurn,
          currentSubPhase: "POWER_ACTIVATE",
        }
      : null,
  };
  assert.throws(
    () => activatePowerCard(retryActivate, board(), "P01", undefined, 10),
    ruleError("POWER_OUT_OF_PLAY"),
  );
  assert.throws(
    () =>
      assertUniquePowerState({
        ...removed.state,
        hand: ["P01"],
      }),
    ruleError("DUPLICATE_POWER_STATE"),
  );
});

test("P10 completion is distinct from one-time activation", () => {
  const active = activateP10Interrupt(
    setPowerCard(
      toPowerSet(started(["P10"])),
      "P10",
      "left",
    ),
    "hako-player",
    "visitor-turn-1",
  );
  const complete = completeP10ThePhoneRings(active, "visitor-2");

  assert.equal(complete.p10State.status, "complete");
  assert.equal(complete.p10State.usedThisGame, true);
  assert.equal(complete.p10State.completedByPlayerId, "visitor-2");
  assert.equal(complete.p10State.completedAtActivation, false);
  assert.equal(
    completeP10ThePhoneRings(active, "visitor-2", true).p10State
      .completedAtActivation,
    true,
  );
  assert.throws(
    () => completeP10ThePhoneRings(complete, "visitor-3"),
    ruleError("P10_NOT_ACTIVE"),
  );
});

test("P06-P08 cannot use the Hako Power phase and P06/P07 return to hand from a set interrupt slot", () => {
  const set = setPowerCard(
    toPowerSet(started(["P06"])),
    "P06",
    "right",
  );
  const before = JSON.stringify(set);
  assert.throws(
    () => activatePowerCard(set, board(), "P06", undefined, 10),
    ruleError("INTERRUPT_POWER_ONLY"),
  );
  assert.equal(JSON.stringify(set), before);

  const spent = activateP06Interrupt(set);
  assert.deepEqual(spent.hand, ["P06"]);
  assert.deepEqual(spent.setPowers, { left: null, right: null });
  assert.throws(
    () => activateP06Interrupt(spent),
    ruleError("POWER_NOT_SET"),
  );

  const p07 = setPowerCard(
    toPowerSet(started(["P07"])),
    "P07",
    "left",
  );
  assert.throws(
    () => activatePowerCard(p07, board(), "P07", undefined, 10),
    ruleError("INTERRUPT_POWER_ONLY"),
  );
  const p07Spent = activateP07Interrupt(p07);
  assert.deepEqual(p07Spent.hand, ["P07"]);
  assert.deepEqual(p07Spent.setPowers, { left: null, right: null });

  const p08 = setPowerCard(
    toPowerSet(started(["P08"])),
    "P08",
    "left",
  );
  assert.throws(
    () => activatePowerCard(p08, board(), "P08", undefined, 10),
    ruleError("INTERRUPT_POWER_ONLY"),
  );
});

test("P04 opens a private pending effect and returns to hand only after completion", () => {
  const set = setPowerCard(
    toPowerSet(started(["P04"])),
    "P04",
    "left",
  );
  const activated = activatePowerCard(
    set,
    board(),
    "P04",
    undefined,
    0,
  ).state;
  assert.equal(
    activated.pendingP04?.stage,
    "PENDING_P04_ROOM",
  );
  assert.equal(activated.setPowers.left, "P04");
  assert.deepEqual(activated.hand, []);
  assert.deepEqual(activated.currentTurn?.activatedPowerIds, ["P04"]);
  assert.throws(
    () => advancePowerSubPhase(activated, true),
    ruleError("P04_EFFECT_PENDING"),
  );
  assert.throws(
    () =>
      activatePowerCard(
        {
          ...activated,
          setPowers: { left: "P04", right: "P01" },
        },
        board(),
        "P01",
        undefined,
        0,
      ),
    ruleError("P04_EFFECT_PENDING"),
  );

  const previewed = setP04PreviewRoom(activated, "living-room");
  assert.equal(
    previewed.pendingP04?.stage,
    "PENDING_P04_REARRANGE",
  );
  assert.equal(previewed.pendingP04?.roomId, "living-room");
  const cleared = clearP04PreviewRoom(previewed);
  assert.equal(cleared.pendingP04?.stage, "PENDING_P04_ROOM");
  const completed = completeP04Resolution({
    ...previewed,
    currentTurn: previewed.currentTurn,
  });
  assert.equal(completed.pendingP04, null);
  assert.deepEqual(completed.hand, ["P04"]);
  assert.equal(completed.setPowers.left, null);
  assert.deepEqual(completed.currentTurn?.activatedPowerIds, ["P04"]);
});

test("P03 places a server-validated Door Barrier and cannot activate on consecutive turns", () => {
  const gameBoard = board();
  const first = activatePowerCard(
    setPowerCard(toPowerSet(started(["P03"])), "P03", "left"),
    gameBoard,
    "P03",
    gameBoard.links.find((link) => link.kind === "door")?.linkId,
    0,
  ).state;
  assert.equal(first.doorBarrier?.barrierId, "M01");
  assert.equal(first.doorBarrier?.placedOnTurn, 1);
  assert.equal(first.doorBarrier?.removeOnTurn, 2);
  assert.deepEqual(first.hand, ["P03"]);

  const ended = finishPowerTurn({
    ...first,
    currentTurn: {
      ...first.currentTurn!,
      currentSubPhase: "HAKO_TURN_END",
    },
  });
  const next = beginHakoPowerTurn(ended);
  assert.equal(next.removedBarrier?.barrierId, "M01");
  assert.equal(next.state.doorBarrier, null);
  const consecutive = setPowerCard(
    advancePowerSubPhase(next.state, true),
    "P03",
    "left",
  );
  assert.throws(
    () =>
      activatePowerCard(
        consecutive,
        gameBoard,
        "P03",
        gameBoard.links.find((link) => link.kind === "door")?.linkId,
        0,
      ),
    ruleError("P03_CONSECUTIVE_TURNS_FORBIDDEN"),
  );
});

test("P03 rejects forged or staircase targets atomically", () => {
  const gameBoard = board();
  const state = setPowerCard(
    toPowerSet(started(["P03"])),
    "P03",
    "left",
  );
  const before = JSON.stringify(state);
  assert.throws(
    () =>
      activatePowerCard(
        state,
        gameBoard,
        "P03",
        "door:forged__connection",
        0,
      ),
    ruleError("INVALID_DOOR_BARRIER_TARGET"),
  );
  assert.equal(JSON.stringify(state), before);
  assert.ok(gameBoard.links.some((link) => link.kind === "stairs"));
  assert.equal(
    doorBarrierCandidates(gameBoard).some((link) => link.kind === "stairs"),
    false,
  );
});

test("the ordered sub-state machine cannot jump backwards", () => {
  let state = started();
  assert.equal(state.currentTurn?.currentSubPhase, "SCREAM");
  state = advancePowerSubPhase(state, true);
  assert.equal(state.currentTurn?.currentSubPhase, "POWER_SET");
  state = advancePowerSubPhase(state, true);
  assert.equal(state.currentTurn?.currentSubPhase, "POWER_ACTIVATE");
  state = advancePowerSubPhase(state, true);
  assert.equal(state.currentTurn?.currentSubPhase, "MOVE");
  state = advancePowerSubPhase(state, true);
  assert.equal(state.currentTurn?.currentSubPhase, "HAKO_TURN_END");
  assert.throws(
    () => advancePowerSubPhase(state, true),
    ruleError("NO_NEXT_SUB_PHASE"),
  );
});

test("Power snapshots expose unlock status without changing official wording", () => {
  assert.equal(
    powerCardSnapshot("P01", []).officialName,
    "Close to You",
  );
  assert.equal(powerCardSnapshot("P01", []).unlocked, false);
  assert.equal(
    powerCardSnapshot("P01", ["ST-DIARY-01"]).unlocked,
    true,
  );
  assert.equal(powerCardSnapshot("P04", []).effectStatus, "implemented");
  assert.equal(powerCardSnapshot("P08", []).effectStatus, "implemented");
  assert.equal(powerCardSnapshot("P11", []).verification, "conflict");
});
