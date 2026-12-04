import assert from "node:assert/strict";
import test from "node:test";

import type {
  GameActionPayload,
  VisitorItemAnswer,
  VisitorItemActionCardId,
  VisitorItemUseRequest,
} from "@hako/shared";

import {
  createPowerState,
  type PowerState,
} from "../game/powers.ts";
import {
  createStoryState,
  type StoryState,
} from "../game/story.ts";
import type { BoardState } from "../game/board.ts";
import { RuleError } from "../rules/noise.ts";
import { RoomManager } from "./room-manager.ts";

function ruleError(code: string) {
  return (error: unknown) =>
    error instanceof RuleError && error.code === code;
}

function createVisitorItemRoom(options: {
  cards?: VisitorItemActionCardId[];
  setLeft?: string | null;
  setRight?: string | null;
  hand?: string[];
} = {}) {
  let boardState: BoardState | null = null;
  let storyState: StoryState | null = null;
  let powerState: PowerState | null = null;
  const rooms = new RoomManager({
    roomCodeFactory: () => "ITEMS2",
    shuffleCards: (values) => [...values],
    shuffleRooms: (tileIds) => [...tileIds],
    shuffleStoryTiles: <T>(values: T[]) => [...values],
    shufflePowers: <T>(values: T[]) => [...values],
    selectHakoOnna: (playerIds) => playerIds[2] ?? playerIds[0] ?? "",
    autoCompleteHakoStartSetup: true,
    autoCompleteVisitorItemSetup: true,
    storyStateFactory: (board) => {
      const story = createStoryState(board, {
        shuffle: (values) => [...values],
      });
      boardState = board;
      storyState = story;
      return story;
    },
    powerStateFactory: () => {
      const powers = createPowerState({
        shuffle: (values) => [...values],
      });
      powerState = powers;
      return powers;
    },
    now: () => 1_800_000_300_000,
  });
  const host = rooms.createRoom(
    { displayName: "物品访客", visitorItemPoolMode: "standard" },
    "item-a",
  );
  const second = rooms.joinRoom(
    { roomCode: "ITEMS2", displayName: "同房访客" },
    "item-b",
  );
  const hako = rooms.joinRoom(
    { roomCode: "ITEMS2", displayName: "箱女" },
    "item-c",
  );
  rooms.startGame("ITEMS2", host.session.playerId);
  assert.ok(boardState);
  const story = storyState as unknown as StoryState;
  const powers = powerState as unknown as PowerState;
  delete story.visitorItemCards[host.session.playerId];
  delete story.visitorItemCards[second.session.playerId];
  story.visitorItemCards[host.session.playerId] = [
    ...(options.cards ?? ["V01", "V02", "V03"]),
  ];
  powers.setPowers = {
    left: options.setLeft ?? null,
    right: options.setRight ?? null,
  };
  powers.hand = [...(options.hand ?? [])];
  return {
    rooms,
    host,
    second,
    hako,
    getBoard: (): BoardState => boardState!,
    getStory: (): StoryState => storyState!,
    getPowers: (): PowerState => powerState!,
  };
}

type Context = ReturnType<typeof createVisitorItemRoom>;

function enterMainAction(context: Context) {
  return context.rooms.performAction(
    "ITEMS2",
    context.host.session.playerId,
    {
      type: "noise.flip",
      cardPosition: 0,
      actionId: "item-main-noise",
    },
  ).snapshot;
}

function declareItem(
  context: Context,
  cardId: VisitorItemActionCardId,
  request: VisitorItemUseRequest,
  actionId = `item-declare-${cardId}`,
) {
  return context.rooms.performAction(
    "ITEMS2",
    context.host.session.playerId,
    {
      type: "visitor.action.declare",
      action: {
        type: "useVisitorItem",
        cardId,
        request,
      },
      actionId,
    },
  );
}

function declineInterrupt(context: Context, actionId = "item-no-interrupt") {
  const current = context.rooms.getSnapshot(
    "ITEMS2",
    context.hako.session.playerId,
  );
  if (current.game?.phase !== "P06_INTERRUPT_WINDOW") {
    return current;
  }
  return context.rooms.performAction(
    "ITEMS2",
    context.hako.session.playerId,
    {
      type: "power.p06.decline",
      actionId,
    },
  ).snapshot;
}

function resolveItem(context: Context, actionId = "item-resolve") {
  return context.rooms.performAction(
    "ITEMS2",
    context.host.session.playerId,
    {
      type: "visitor.action.resolve",
      actionId,
    },
  );
}

function answerItem(
  context: Context,
  pendingUseId: string,
  answer: VisitorItemAnswer,
  actionId = "item-answer",
) {
  return context.rooms.performAction(
    "ITEMS2",
    context.hako.session.playerId,
    {
      type: "visitor.item.answer",
      pendingUseId,
      answer,
      actionId,
    },
  );
}

function moveHakoToRoom(context: Context, roomId: string): void {
  const board = context.getBoard();
  const story = context.getStory();
  for (const tileIds of Object.values(story.slots)) {
    const index = tileIds.indexOf("ST-HAKO-01");
    if (index >= 0) {
      tileIds.splice(index, 1);
    }
  }
  const target = board.shadowSlots.find((slot) => slot.roomId === roomId);
  assert.ok(target);
  story.slots[target.shadowId] = [
    ...(story.slots[target.shadowId] ?? []),
    "ST-HAKO-01",
  ];
  story.hakoShadowId = target.shadowId;
  board.hakoRoomId = roomId;
}

function placeDiaryInHall(context: Context): string {
  const hall = context
    .getBoard()
    .shadowSlots.find((slot) => slot.roomId === "1f-hall");
  assert.ok(hall);
  context.getStory().slots[hall.shadowId] = ["ST-DIARY-01"];
  return hall.shadowId;
}

function detachStoryTile(story: StoryState, tileId: string): void {
  for (const tileIds of Object.values(story.slots)) {
    const index = tileIds.indexOf(tileId);
    if (index >= 0) {
      tileIds.splice(index, 1);
    }
  }
  story.locationTiles = story.locationTiles.filter(
    (entry) => entry.tileId !== tileId,
  );
}

test("V01-V03 require the owner, current visitor turn, and a public declaration", () => {
  const context = createVisitorItemRoom({
    setLeft: "P01",
    cards: ["V02"],
  });
  const hostId = context.host.session.playerId;
  const secondId = context.second.session.playerId;
  enterMainAction(context);

  assert.throws(
    () =>
      context.rooms.performAction("ITEMS2", secondId, {
        type: "visitor.action.declare",
        action: {
          type: "useVisitorItem",
          cardId: "V02",
          request: { kind: "dowsing-rod" },
        },
        actionId: "item-not-current",
      }),
    ruleError("NOT_CURRENT_VISITOR"),
  );
  assert.throws(
    () =>
      context.rooms.performAction("ITEMS2", hostId, {
        type: "visitor.action.resolve",
        actionId: "item-unannounced-resolve",
      }),
    ruleError("INVALID_PHASE"),
  );
  assert.throws(
    () =>
      context.rooms.performAction("ITEMS2", hostId, {
        type: "visitor.action.declare",
        action: {
          type: "useVisitorItem",
          cardId: "V01",
          request: {
            kind: "smartphone-set-power",
            slot: "left",
          },
        },
        actionId: "item-not-owned",
      }),
    ruleError("VISITOR_ITEM_NOT_OWNED"),
  );

  const declared = declareItem(
    context,
    "V02",
    { kind: "dowsing-rod" },
  );
  assert.equal(
    declared.snapshot.game?.phase,
    "VISITOR_ACTION_DECLARED",
  );
  assert.equal(declared.snapshot.visitorAction?.kind, "use-item");
  assert.equal(
    declared.snapshot.visitorAction?.visitorItemCardId,
    "V02",
  );
  assert.equal(declared.snapshot.board?.mainActionUsed, false);
  assert.deepEqual(
    context.getStory().visitorItemCards[hostId],
    ["V02"],
  );
});

test("Smartphone privately returns one set Power and keeps the card", () => {
  const context = createVisitorItemRoom({
    cards: ["V01"],
    setLeft: "P01",
    setRight: "P09",
    hand: ["P02"],
  });
  const hostId = context.host.session.playerId;
  const hakoId = context.hako.session.playerId;
  enterMainAction(context);
  const declaration = declareItem(
    context,
    "V01",
    { kind: "smartphone-set-power", slot: "left" },
  );
  assert.equal(
    declaration.snapshot.visitorItemAction,
    null,
  );
  declineInterrupt(context);
  const resolved = resolveItem(context);

  assert.equal(resolved.snapshot.board?.mainActionUsed, true);
  assert.equal(
    resolved.snapshot.lastVisitorItemUse?.viewedPower?.id,
    "P01",
  );
  assert.deepEqual(
    resolved.snapshot.yourVisitorItemCards.map((card) => card.id),
    ["V01"],
  );
  assert.equal(
    context.rooms.getSnapshot("ITEMS2", hakoId).lastVisitorItemUse,
    null,
  );
  assert.equal(
    JSON.stringify(resolved.snapshot).includes('"P02"'),
    false,
  );
  assert.equal(
    resolved.snapshot.log.some(
      (entry) => entry.includes("Close to You"),
    ),
    false,
  );
});

test("Smartphone can select an opaque hand position without receiving the hand list", () => {
  const context = createVisitorItemRoom({
    cards: ["V01"],
    hand: ["P02", "P09"],
  });
  enterMainAction(context);
  const before = context.rooms.getSnapshot(
    "ITEMS2",
    context.host.session.playerId,
  );
  assert.equal(before.visitorItemAction?.handCardCount, 2);
  assert.equal(
    JSON.stringify(before.visitorItemAction).includes("P02"),
    false,
  );
  assert.equal(
    JSON.stringify(before.visitorItemAction).includes("P09"),
    false,
  );
  declareItem(
    context,
    "V01",
    { kind: "smartphone-hand", position: 1 },
  );
  declineInterrupt(context);
  const resolved = resolveItem(context);
  assert.equal(
    resolved.snapshot.lastVisitorItemUse?.viewedPower?.id,
    "P09",
  );
  assert.equal(
    JSON.stringify(resolved.snapshot).includes("Preventive"),
    false,
  );
});

test("Smartphone without any legal Power target cannot enter declaration", () => {
  const context = createVisitorItemRoom({
    cards: ["V01"],
    hand: [],
  });
  enterMainAction(context);
  const before = context.rooms.getSnapshot(
    "ITEMS2",
    context.host.session.playerId,
  );
  assert.equal(before.visitorItemAction?.cards[0]?.canUse, false);
  assert.throws(
    () =>
      declareItem(
        context,
        "V01",
        { kind: "smartphone-hand", position: 0 },
      ),
    ruleError("SMARTPHONE_HAND_POSITION_INVALID"),
  );
  assert.equal(
    context.rooms.getSnapshot(
      "ITEMS2",
      context.host.session.playerId,
    ).board?.mainActionUsed,
    false,
  );
});

test("Smartphone is idempotent and survives reconnect after resolution", () => {
  const context = createVisitorItemRoom({
    cards: ["V01"],
    setRight: "P03",
  });
  const hostId = context.host.session.playerId;
  enterMainAction(context);
  const declaration: GameActionPayload = {
    type: "visitor.action.declare",
    action: {
      type: "useVisitorItem",
      cardId: "V01",
      request: { kind: "smartphone-set-power", slot: "right" },
    },
    actionId: "item-smartphone-declare-idempotent",
  };
  const first = context.rooms.performAction(
    "ITEMS2",
    hostId,
    declaration,
  );
  const duplicate = context.rooms.performAction(
    "ITEMS2",
    hostId,
    declaration,
  );
  assert.equal(first.duplicate, false);
  assert.equal(duplicate.duplicate, true);
  assert.equal(duplicate.snapshot.revision, first.snapshot.revision);
  declineInterrupt(context);
  const resolveAction: GameActionPayload = {
    type: "visitor.action.resolve",
    actionId: "item-smartphone-resolve-idempotent",
  };
  const resolved = context.rooms.performAction(
    "ITEMS2",
    hostId,
    resolveAction,
  );
  const duplicateResolve = context.rooms.performAction(
    "ITEMS2",
    hostId,
    resolveAction,
  );
  assert.equal(duplicateResolve.duplicate, true);
  const resumed = context.rooms.reconnect(
    {
      roomCode: "ITEMS2",
      playerId: hostId,
      reconnectToken: context.host.session.reconnectToken,
    },
    "item-smartphone-reconnect",
  );
  assert.equal(
    resumed.snapshot.lastVisitorItemUse?.viewedPower?.id,
    "P03",
  );
  assert.equal(resolved.duplicate, false);
  assert.deepEqual(
    resumed.snapshot.yourVisitorItemCards.map((card) => card.id),
    ["V01"],
  );
});

test("Dowsing Rod accepts the real floor and rejects a forged lie without P09", () => {
  const context = createVisitorItemRoom({ cards: ["V02"] });
  enterMainAction(context);
  declareItem(context, "V02", { kind: "dowsing-rod" });
  declineInterrupt(context);
  const question = resolveItem(context).snapshot;
  assert.equal(question.game?.phase, "VISITOR_ITEM_ANSWER");
  assert.equal(question.board?.mainActionUsed, false);
  assert.equal(
    question.visitorAction?.visitorItemCardId,
    "V02",
  );
  const hakoView = context.rooms.getSnapshot(
    "ITEMS2",
    context.hako.session.playerId,
  );
  const otherView = context.rooms.getSnapshot(
    "ITEMS2",
    context.second.session.playerId,
  );
  const hakoQuestion = hakoView.visitorItemQuestion;
  assert.ok(hakoQuestion);
  assert.equal(hakoQuestion.answerKind, "floor");
  assert.deepEqual(hakoQuestion.options, [
    { kind: "floor", floor: "first" },
  ]);
  assert.equal(hakoQuestion.p09Active, false);
  assert.equal(question.visitorItemQuestion, null);
  assert.equal(otherView.visitorItemQuestion, null);
  assert.equal(otherView.lastVisitorItemUse, null);
  assert.equal(
    JSON.stringify(otherView).includes('"trueAnswer"'),
    false,
  );

  const pendingUseId = hakoQuestion.pendingUseId;
  assert.throws(
    () =>
      context.rooms.performAction("ITEMS2", context.second.session.playerId, {
        type: "visitor.item.answer",
        pendingUseId,
        answer: { kind: "floor", floor: "first" },
        actionId: "item-dowsing-wrong-hako",
      }),
    ruleError("NOT_HAKO_ONNA"),
  );
  assert.throws(
    () =>
      answerItem(
        context,
        pendingUseId,
        { kind: "floor", floor: "second" },
        "item-dowsing-forged-floor",
      ),
    ruleError("FALSE_ANSWER_FORBIDDEN"),
  );
  assert.equal(
    context.getStory().pendingVisitorItemUse?.status,
    "awaiting_hako_answer",
  );
  assert.equal(
    context.getBoard().mainActionUsed,
    false,
  );

  const answered = answerItem(
    context,
    pendingUseId,
    { kind: "floor", floor: "first" },
    "item-dowsing-real-floor",
  );
  assert.equal(answered.snapshot.game?.phase, "VISITOR_MAIN_ACTION");
  assert.equal(answered.snapshot.board?.mainActionUsed, true);
  assert.deepEqual(
    context.rooms.getSnapshot(
      "ITEMS2",
      context.host.session.playerId,
    ).lastVisitorItemUse?.answer,
    {
      kind: "floor",
      floor: "first",
    },
  );
  assert.equal(
    JSON.stringify(answered.snapshot).includes("wasLie"),
    false,
  );
  assert.equal(
    context.rooms.getSnapshot("ITEMS2", context.second.session.playerId)
      .lastVisitorItemUse,
    null,
  );
  assert.deepEqual(
    context.getStory().visitorItemCards[
      context.host.session.playerId
    ],
    ["V02"],
  );
});

test("False Answers allows either floor, records a private lie, and survives reconnect", () => {
  const context = createVisitorItemRoom({
    cards: ["V02"],
    setLeft: "P09",
  });
  const hostId = context.host.session.playerId;
  const hakoId = context.hako.session.playerId;
  enterMainAction(context);
  declareItem(context, "V02", { kind: "dowsing-rod" });
  declineInterrupt(context);
  resolveItem(context);
  const hakoQuestion = context.rooms.getSnapshot(
    "ITEMS2",
    hakoId,
  ).visitorItemQuestion;
  assert.ok(hakoQuestion);
  assert.equal(hakoQuestion.p09Active, true);
  assert.deepEqual(hakoQuestion.options, [
    { kind: "floor", floor: "basement" },
    { kind: "floor", floor: "first" },
    { kind: "floor", floor: "second" },
  ]);
  const otherBefore = JSON.stringify(
    context.rooms.getSnapshot("ITEMS2", context.second.session.playerId),
  );
  assert.equal(otherBefore.includes("p09Active"), false);
  assert.equal(otherBefore.includes("trueAnswer"), false);
  assert.equal(otherBefore.includes("P09"), false);

  const answered = answerItem(
    context,
    hakoQuestion.pendingUseId,
    { kind: "floor", floor: "second" },
    "item-dowsing-lie",
  );
  assert.deepEqual(
    context.rooms.getSnapshot("ITEMS2", hostId).lastVisitorItemUse?.answer,
    {
      kind: "floor",
      floor: "second",
    },
  );
  assert.equal(
    JSON.stringify(answered.snapshot).includes("wasLie"),
    false,
  );
  assert.equal(
    JSON.stringify(answered.snapshot.log).includes("wasLie"),
    false,
  );
  assert.deepEqual(context.getPowers().setPowers, {
    left: "P09",
    right: null,
  });
  context.getPowers().setPowers = { left: "P01", right: null };
  assert.deepEqual(
    context.rooms.getSnapshot("ITEMS2", hostId).lastVisitorItemUse?.answer,
    { kind: "floor", floor: "second" },
  );
  const resumedHako = context.rooms.reconnect(
    {
      roomCode: "ITEMS2",
      playerId: hakoId,
      reconnectToken: context.hako.session.reconnectToken,
    },
    "item-p09-reconnect",
  );
  assert.equal(resumedHako.snapshot.powerTable?.filledSetPowerSlots, 1);
  assert.deepEqual(
    resumedHako.snapshot.hakoOnnaState?.power.activatedPowerIds ?? [],
    [],
  );
  assert.deepEqual(
    context.rooms.getSnapshot("ITEMS2", hostId).lastVisitorItemUse?.answer,
    { kind: "floor", floor: "second" },
  );
});

test("Dowsing Rod answer is atomic, idempotent, and rejects the wrong answer type", () => {
  const context = createVisitorItemRoom({
    cards: ["V02"],
    setLeft: "P09",
  });
  enterMainAction(context);
  declareItem(context, "V02", { kind: "dowsing-rod" });
  declineInterrupt(context);
  resolveItem(context);
  const pendingUseId =
    context.rooms.getSnapshot(
      "ITEMS2",
      context.hako.session.playerId,
    ).visitorItemQuestion?.pendingUseId;
  assert.ok(pendingUseId);
  assert.throws(
    () =>
      answerItem(
        context,
        pendingUseId,
        { kind: "yes-no", value: true },
        "item-dowsing-wrong-type",
      ),
    ruleError("VISITOR_ITEM_ANSWER_TYPE_INVALID"),
  );
  const action: GameActionPayload = {
    type: "visitor.item.answer",
    pendingUseId,
    answer: { kind: "floor", floor: "first" },
    actionId: "item-dowsing-once",
  };
  const first = context.rooms.performAction(
    "ITEMS2",
    context.hako.session.playerId,
    action,
  );
  const duplicate = context.rooms.performAction(
    "ITEMS2",
    context.hako.session.playerId,
    action,
  );
  const different = answerItem(
    context,
    pendingUseId,
    { kind: "floor", floor: "second" },
    "item-dowsing-second-submit",
  );
  assert.equal(first.duplicate, false);
  assert.equal(duplicate.duplicate, true);
  assert.equal(different.duplicate, true);
  assert.equal(
    context.getStory().pendingVisitorItemUse?.answeredByActionId,
    "item-dowsing-once",
  );
  assert.equal(
    context.getStory().pendingVisitorItemUse?.submittedAnswer?.kind,
    "floor",
  );
});

test("P09 is passive-only, must remain set at answer time, and never joins activated Powers", () => {
  const context = createVisitorItemRoom({
    cards: ["V02"],
    setLeft: "P09",
  });
  enterMainAction(context);
  declareItem(context, "V02", { kind: "dowsing-rod" });
  declineInterrupt(context);
  resolveItem(context);
  const pendingUseId =
    context.rooms.getSnapshot(
      "ITEMS2",
      context.hako.session.playerId,
    ).visitorItemQuestion?.pendingUseId;
  assert.ok(pendingUseId);
  context.getPowers().setPowers = { left: "P01", right: null };
  assert.throws(
    () =>
      answerItem(
        context,
        pendingUseId,
        { kind: "floor", floor: "second" },
        "item-p09-removed-lie",
      ),
    ruleError("FALSE_ANSWER_FORBIDDEN"),
  );
  const truth = answerItem(
    context,
    pendingUseId,
    { kind: "floor", floor: "first" },
    "item-p09-removed-truth",
  );
  const hostView = context.rooms.getSnapshot(
    "ITEMS2",
    context.host.session.playerId,
  );
  assert.equal(hostView.board?.mainActionUsed, true);
  assert.deepEqual(
    hostView.lastVisitorItemUse?.answer,
    { kind: "floor", floor: "first" },
  );
  assert.equal(
    JSON.stringify(truth.snapshot).includes("wasLie"),
    false,
  );
});

test("Ouija Board requires another visitor in the same room and a real public room", () => {
  const noPeer = createVisitorItemRoom({ cards: ["V03"] });
  noPeer.getBoard().positions[noPeer.second.session.playerId] =
    "2f-hall";
  enterMainAction(noPeer);
  assert.throws(
    () =>
      declareItem(
        noPeer,
        "V03",
        { kind: "ouija-board", roomId: "living-room" },
      ),
    ruleError("OUIJA_REQUIRES_SAME_ROOM_VISITOR"),
  );

  const invalidRoom = createVisitorItemRoom({ cards: ["V03"] });
  enterMainAction(invalidRoom);
  assert.throws(
    () =>
      declareItem(
        invalidRoom,
        "V03",
        { kind: "ouija-board", roomId: "not-a-room" },
      ),
    ruleError("OUIJA_ROOM_INVALID"),
  );
});

test("Ouija Board completes a private Yes/No question and supports a false answer with P09", () => {
  const context = createVisitorItemRoom({
    cards: ["V03"],
    setLeft: "P09",
  });
  moveHakoToRoom(context, "study");
  enterMainAction(context);
  declareItem(
    context,
    "V03",
    { kind: "ouija-board", roomId: "living-room" },
  );
  declineInterrupt(context);
  resolveItem(context);
  const question = context.rooms.getSnapshot(
    "ITEMS2",
    context.hako.session.playerId,
  ).visitorItemQuestion;
  assert.ok(question);
  assert.equal(
    question.question,
    "Are you in the Living Room?",
  );
  assert.deepEqual(question.trueAnswer, {
    kind: "yes-no",
    value: false,
  });
  const answered = answerItem(
    context,
    question.pendingUseId,
    { kind: "yes-no", value: true },
    "item-ouija-lie",
  );
  assert.deepEqual(
    context.rooms.getSnapshot(
      "ITEMS2",
      context.host.session.playerId,
    ).lastVisitorItemUse?.answer,
    {
      kind: "yes-no",
      value: true,
    },
  );
  assert.equal(
    context.rooms.getSnapshot("ITEMS2", context.second.session.playerId)
      .lastVisitorItemUse,
    null,
  );
  assert.equal(
    answered.snapshot.log.some(
      (entry) => entry.includes("yes") || entry.includes("no"),
    ),
    false,
  );
  assert.deepEqual(
    context.getStory().visitorItemCards[
      context.host.session.playerId
    ],
    ["V03"],
  );
});

test("Ouija Board also resolves the truthful Yes/No response without P09", () => {
  const context = createVisitorItemRoom({ cards: ["V03"] });
  moveHakoToRoom(context, "study");
  enterMainAction(context);
  declareItem(
    context,
    "V03",
    { kind: "ouija-board", roomId: "study" },
  );
  declineInterrupt(context);
  resolveItem(context);
  const question = context.rooms.getSnapshot(
    "ITEMS2",
    context.hako.session.playerId,
  ).visitorItemQuestion;
  assert.ok(question);
  assert.deepEqual(question.options, [
    { kind: "yes-no", value: true },
  ]);
  answerItem(
    context,
    question.pendingUseId,
    { kind: "yes-no", value: true },
    "item-ouija-truth",
  );
  assert.deepEqual(
    context.rooms.getSnapshot(
      "ITEMS2",
      context.host.session.playerId,
    ).lastVisitorItemUse?.answer,
    { kind: "yes-no", value: true },
  );
});

test("P07 steals a declared Visitor Item card and the original effect never resolves", () => {
  const context = createVisitorItemRoom({
    cards: ["V03"],
    setLeft: "P07",
  });
  enterMainAction(context);
  declareItem(
    context,
    "V03",
    { kind: "ouija-board", roomId: "living-room" },
  );
  const stolen = context.rooms.performAction(
    "ITEMS2",
    context.hako.session.playerId,
    {
      type: "power.p07.stealVisitorItem",
      cardId: "V03",
      actionId: "item-p07-steal-v03",
    },
  );
  assert.equal(stolen.snapshot.game?.phase, "VISITOR_MAIN_ACTION");
  assert.equal(stolen.snapshot.visitorAction, null);
  assert.equal(stolen.snapshot.lastVisitorItemUse, null);
  assert.equal(stolen.snapshot.board?.mainActionUsed, false);
  assert.deepEqual(stolen.snapshot.yourVisitorItemCards, []);
  assert.equal(
    stolen.snapshot.hakoStolenItem?.kind,
    "visitor-item",
  );
});

test("P06 interrupts a Visitor Item card before any question or Smartphone result is created", () => {
  const context = createVisitorItemRoom({
    cards: ["V01"],
    setLeft: "P06",
    setRight: "P01",
  });
  const hallShadowId = placeDiaryInHall(context);
  const hostId = context.host.session.playerId;
  enterMainAction(context);
  declareItem(
    context,
    "V01",
    { kind: "smartphone-set-power", slot: "right" },
  );
  const interrupted = context.rooms.performAction(
    "ITEMS2",
    context.hako.session.playerId,
    {
      type: "power.p06.interrupt",
      actionId: "item-p06-interrupt",
    },
  );
  assert.equal(interrupted.snapshot.game?.phase, "FORCED_PEEK");
  assert.equal(interrupted.snapshot.lastVisitorItemUse, null);
  context.rooms.performAction("ITEMS2", hostId, {
    type: "power.p06.peek",
    shadowId: hallShadowId,
    actionId: "item-p06-forced-peek",
  });
  const after = context.rooms.getSnapshot("ITEMS2", hostId);
  assert.equal(after.lastVisitorItemUse, null);
  assert.equal(after.visitorItemQuestion, null);
  assert.deepEqual(
    after.yourVisitorItemCards.map((card) => card.id),
    ["V01"],
  );
});

test("P10 and P08 remain available in the Visitor Item interrupt chain without resolving the item", () => {
  const p10 = createVisitorItemRoom({
    cards: ["V03"],
    setLeft: "P10",
  });
  enterMainAction(p10);
  declareItem(
    p10,
    "V03",
    { kind: "ouija-board", roomId: "living-room" },
  );
  const p10Result = p10.rooms.performAction(
    "ITEMS2",
    p10.hako.session.playerId,
    {
      type: "power.p10.interrupt",
      actionId: "item-p10-interrupt",
    },
  );
  assert.equal(p10Result.snapshot.game?.phase, "VISITOR_MAIN_ACTION");
  assert.equal(p10Result.snapshot.visitorAction, null);
  assert.equal(p10Result.snapshot.lastVisitorItemUse, null);
  assert.equal(p10Result.snapshot.visitorItemQuestion, null);
  assert.equal(p10Result.snapshot.board?.mainActionUsed, false);

  const p08 = createVisitorItemRoom({
    cards: ["V02"],
    setLeft: "P08",
  });
  detachStoryTile(p08.getStory(), "ST-ITEM-05");
  p08.getStory().carried[p08.second.session.playerId] = ["ST-ITEM-05"];
  enterMainAction(p08);
  declareItem(p08, "V02", { kind: "dowsing-rod" });
  const p08Result = p08.rooms.performAction(
    "ITEMS2",
    p08.hako.session.playerId,
    {
      type: "power.p08.interrupt",
      actionId: "item-p08-interrupt",
    },
  );
  assert.equal(p08Result.snapshot.game?.phase, "VISITOR_MAIN_ACTION");
  assert.equal(p08Result.snapshot.visitorAction, null);
  assert.equal(p08Result.snapshot.lastVisitorItemUse, null);
  assert.equal(p08Result.snapshot.visitorItemQuestion, null);
  assert.equal(p08Result.snapshot.board?.mainActionUsed, false);
  assert.equal(
    p08Result.snapshot.p08Binding?.recipientPlayerId,
    p08.second.session.playerId,
  );
});

test("same-room V01-V03 publicly reveal Hako before death without exposing card secrets", () => {
  for (const cardId of ["V01", "V02", "V03"] as const) {
    const context = createVisitorItemRoom({
      cards: [cardId],
      setLeft: "P01",
    });
    moveHakoToRoom(context, "1f-hall");
    enterMainAction(context);
    const request: VisitorItemUseRequest =
      cardId === "V01"
        ? { kind: "smartphone-set-power", slot: "left" }
        : cardId === "V02"
          ? { kind: "dowsing-rod" }
          : { kind: "ouija-board", roomId: "living-room" };
    const died = declareItem(context, cardId, request);
    assert.equal(died.snapshot.you.role, "hakobito");
    assert.equal(died.snapshot.lastVisitorItemUse, null);
    assert.equal(died.snapshot.visitorItemQuestion, null);
    assert.equal(died.snapshot.yourVisitorItemCards.length, 0);
    const reveal = died.snapshot.lastPublicEnemyReveal;
    assert.ok(reveal);
    assert.equal(reveal.sourceCardId, cardId);
    assert.equal(reveal.sourceItemId, null);
    assert.equal(reveal.tile.id, "ST-HAKO-01");
    assert.equal(reveal.roomId, "1f-hall");
    assert.equal(reveal.shadowId, context.getStory().hakoShadowId);
    assert.equal(context.getStory().tileFaceUp["ST-HAKO-01"] ?? false, false);
    assert.match(
      died.snapshot.log.join("\n"),
      /箱女公开 ST-HAKO-01：1F Hall/,
    );
    const otherView = context.rooms.getSnapshot(
      "ITEMS2",
      context.second.session.playerId,
    );
    const hakoView = context.rooms.getSnapshot(
      "ITEMS2",
      context.hako.session.playerId,
    );
    assert.deepEqual(otherView.lastPublicEnemyReveal, reveal);
    assert.deepEqual(hakoView.lastPublicEnemyReveal, reveal);
    assert.equal(JSON.stringify(reveal).includes("hakoRoomId"), false);
    assert.equal(JSON.stringify(reveal).includes("setPowers"), false);
    assert.equal(JSON.stringify(reveal).includes("hand"), false);
    const revealLogCount = died.snapshot.log.filter((line) =>
      line.includes("箱女公开 ST-HAKO-01"),
    ).length;
    const duplicate = declareItem(context, cardId, request);
    assert.equal(duplicate.duplicate, true);
    assert.deepEqual(
      duplicate.snapshot.lastPublicEnemyReveal,
      reveal,
    );
    assert.equal(
      duplicate.snapshot.log.filter((line) =>
        line.includes("箱女公开 ST-HAKO-01"),
      ).length,
      revealLogCount,
    );
    assert.equal(
      context.getStory().pendingVisitorItemUse,
      null,
    );
    assert.equal(
      context.rooms.getSnapshot(
        "ITEMS2",
        context.hako.session.playerId,
      ).visitorItemQuestion,
      null,
    );
  }
});

test("pending answers survive both players reconnecting and block other actions", () => {
  const context = createVisitorItemRoom({
    cards: ["V02"],
    setLeft: "P09",
  });
  const hostId = context.host.session.playerId;
  const hakoId = context.hako.session.playerId;
  enterMainAction(context);
  declareItem(context, "V02", { kind: "dowsing-rod" });
  declineInterrupt(context);
  resolveItem(context);
  const before = context.rooms.getSnapshot("ITEMS2", hakoId);
  assert.ok(before.visitorItemQuestion);
  assert.throws(
    () =>
      context.rooms.performAction("ITEMS2", context.second.session.playerId, {
        type: "visitor.freeAction.shareInformation",
        actionId: "item-blocked-free-action",
      }),
    ruleError("VISITOR_ITEM_ANSWER_PENDING"),
  );
  context.rooms.markDisconnected("item-a");
  context.rooms.markDisconnected("item-c");
  const hostResumed = context.rooms.reconnect(
    {
      roomCode: "ITEMS2",
      playerId: hostId,
      reconnectToken: context.host.session.reconnectToken,
    },
    "item-a-resumed",
  );
  assert.equal(hostResumed.snapshot.game?.phase, "VISITOR_ITEM_ANSWER");
  assert.equal(hostResumed.snapshot.visitorItemQuestion, null);
  const hakoResumed = context.rooms.reconnect(
    {
      roomCode: "ITEMS2",
      playerId: hakoId,
      reconnectToken: context.hako.session.reconnectToken,
    },
    "item-c-resumed",
  );
  assert.equal(
    hakoResumed.snapshot.visitorItemQuestion?.question,
    "On which floor are you located?",
  );
  assert.deepEqual(
    hakoResumed.snapshot.game?.allowedActions,
    ["visitor.item.answer"],
  );
  const answered = answerItem(
    context,
    hakoResumed.snapshot.visitorItemQuestion!.pendingUseId,
    { kind: "floor", floor: "second" },
    "item-answer-after-reconnect",
  );
  assert.deepEqual(hostResumed.snapshot.lastVisitorItemUse, null);
  assert.deepEqual(
    context.rooms.getSnapshot("ITEMS2", hostId).lastVisitorItemUse?.answer,
    { kind: "floor", floor: "second" },
  );
  assert.equal(answered.snapshot.lastVisitorItemUse, null);
});

test("P10 Move-only still prevents Visitor Item card declarations", () => {
  const context = createVisitorItemRoom({
    cards: ["V02"],
    setLeft: "P01",
  });
  context.getPowers().p10State = {
    ...context.getPowers().p10State,
    usedThisGame: true,
    status: "active",
  };
  enterMainAction(context);
  const view = context.rooms.getSnapshot(
    "ITEMS2",
    context.host.session.playerId,
  );
  assert.equal(view.visitorItemAction, null);
  assert.throws(
    () => declareItem(context, "V02", { kind: "dowsing-rod" }),
    ruleError("P10_MOVE_ONLY"),
  );
});
