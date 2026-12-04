import assert from "node:assert/strict";
import test from "node:test";

import type { GameActionPayload } from "@hako/shared";

import type { BoardState } from "../game/board.ts";
import {
  createPowerState,
  type PowerState,
} from "../game/powers.ts";
import {
  createStoryState,
  type StoryState,
} from "../game/story.ts";
import { RuleError } from "../rules/noise.ts";
import { RoomManager } from "./room-manager.ts";

const ROOM_CODE = "AUTOSK";

function ruleError(code: string) {
  return (error: unknown) =>
    error instanceof RuleError && error.code === code;
}

function detachTile(story: StoryState, tileId: string): void {
  for (const tileIds of Object.values(story.slots)) {
    const index = tileIds.indexOf(tileId);
    if (index >= 0) {
      tileIds.splice(index, 1);
    }
  }
  for (const tileIds of Object.values(story.carried)) {
    const index = tileIds.indexOf(tileId);
    if (index >= 0) {
      tileIds.splice(index, 1);
    }
  }
}

function detachVisitorItemCard(story: StoryState, cardId: string): void {
  for (const playerId of Object.keys(story.visitorItemCards)) {
    story.visitorItemCards[playerId] = (
      story.visitorItemCards[playerId] ?? []
    ).filter((candidate) => candidate !== cardId);
  }
  story.unusedVisitorItemCardIds = story.unusedVisitorItemCardIds.filter(
    (candidate) => candidate !== cardId,
  );
}

function createAutoRoom(options: {
  setCards?: [string | null, string | null];
  mutate?: (board: BoardState, story: StoryState) => void;
} = {}) {
  let boardState: BoardState | null = null;
  let storyState: StoryState | null = null;
  let powerState: PowerState | null = null;
  const setCards = options.setCards ?? [null, null];
  const rooms = new RoomManager({
    roomCodeFactory: () => ROOM_CODE,
    shuffleCards: (values) => [...values],
    shuffleRooms: (tileIds) => [...tileIds],
    shuffleStoryTiles: <T>(values: T[]) => [...values],
    shufflePowers: <T>(values: T[]) => [...values],
    selectHakoOnna: (playerIds) => playerIds.at(-1) ?? "",
    autoCompleteHakoStartSetup: true,
    autoCompleteVisitorItemSetup: true,
    storyStateFactory: (board) => {
      const story = createStoryState(board, {
        shuffle: (values) => [...values],
      });
      options.mutate?.(board, story);
      boardState = board;
      storyState = story;
      return story;
    },
    powerStateFactory: () => {
      const powers = createPowerState({
        shuffle: (values) => [...values],
        initialHand: setCards.filter(
          (cardId): cardId is string => cardId !== null,
        ),
      });
      powers.hand = [];
      powers.setPowers = {
        left: setCards[0],
        right: setCards[1],
      };
      powerState = powers;
      return powers;
    },
    now: () => 1_800_100_000_000,
  });
  const host = rooms.createRoom(
    { displayName: "访客甲", visitorItemPoolMode: "standard" },
    "auto-a",
  );
  const second = rooms.joinRoom(
    { roomCode: ROOM_CODE, displayName: "访客乙" },
    "auto-b",
  );
  const third = rooms.joinRoom(
    { roomCode: ROOM_CODE, displayName: "访客丙" },
    "auto-c",
  );
  const hako = rooms.joinRoom(
    { roomCode: ROOM_CODE, displayName: "箱女" },
    "auto-d",
  );
  rooms.startGame(ROOM_CODE, host.session.playerId);
  return {
    rooms,
    host,
    second,
    third,
    hako,
    getBoard: (): BoardState => {
      assert.ok(boardState);
      return boardState;
    },
    getStory: (): StoryState => {
      assert.ok(storyState);
      return storyState;
    },
    getPowers: (): PowerState => {
      assert.ok(powerState);
      return powerState;
    },
  };
}

function enterMainAction(context: ReturnType<typeof createAutoRoom>) {
  return context.rooms.performAction(
    ROOM_CODE,
    context.host.session.playerId,
    {
      type: "noise.flip",
      cardPosition: 0,
      actionId: "auto-main-noise",
    },
  ).snapshot;
}

function declare(
  context: ReturnType<typeof createAutoRoom>,
  action: Extract<
    GameActionPayload,
    { type: "visitor.action.declare" }
  >["action"],
  actionId = "auto-declare",
) {
  return context.rooms.performAction(
    ROOM_CODE,
    context.host.session.playerId,
    {
      type: "visitor.action.declare",
      action,
      actionId,
    },
  );
}

test("empty and non-interrupt Set Power slots do not create a visible window", () => {
  const scenarios: Array<[string | null, string | null]> = [
    [null, null],
    ["P01", "P02"],
    ["P03", "P04"],
    ["P05", "P09"],
  ];
  for (const setCards of scenarios) {
    const context = createAutoRoom({ setCards });
    const main = enterMainAction(context);
    const destination = main.board?.availableMoves[0];
    assert.ok(destination);
    const declared = declare(
      context,
      { type: "move", roomId: destination },
      `auto-declare-${setCards.join("-")}`,
    ).snapshot;

    assert.equal(declared.game?.phase, "VISITOR_ACTION_DECLARED");
    assert.equal(declared.visitorAction?.status, "declared");
    assert.deepEqual(declared.game?.allowedActions, [
      "visitor.action.resolve",
    ]);
    assert.equal(
      declared.log.some((line) =>
        line.includes("没有适用于当前行动的中断 Power"),
      ),
      true,
    );
    assert.equal(
      declared.log.some((line) =>
        line.includes("等待箱女决定是否中断"),
      ),
      false,
    );
    assert.equal(
      JSON.stringify(declared).includes(
        setCards.find((cardId) => cardId !== null) ?? "\u0000",
      ),
      false,
    );
  }
});

test("P08 without Mary and used P10 are not legal interrupts", () => {
  const noMary = createAutoRoom({ setCards: ["P08", null] });
  const noMaryMain = enterMainAction(noMary);
  const noMaryDestination = noMaryMain.board?.availableMoves[0];
  assert.ok(noMaryDestination);
  const noMaryDeclared = declare(noMary, {
    type: "move",
    roomId: noMaryDestination,
  }).snapshot;
  assert.equal(
    noMaryDeclared.game?.phase,
    "VISITOR_ACTION_DECLARED",
  );
  assert.equal(noMaryDeclared.p08Binding, null);

  const usedP10 = createAutoRoom({ setCards: ["P10", null] });
  usedP10.getPowers().p10State.usedThisGame = true;
  usedP10.getPowers().p10State.status = "complete";
  const usedMain = enterMainAction(usedP10);
  const usedDestination = usedMain.board?.availableMoves[0];
  assert.ok(usedDestination);
  const usedDeclared = declare(
    usedP10,
    { type: "move", roomId: usedDestination },
    "auto-declare-used-p10",
  ).snapshot;
  assert.equal(
    usedDeclared.game?.phase,
    "VISITOR_ACTION_DECLARED",
  );
  assert.equal(
    usedDeclared.game?.allowedActions.includes(
      "power.p10.interrupt",
    ),
    false,
  );
});

test("each interrupt card remains available only with a legal action target", () => {
  const p06 = createAutoRoom({
    setCards: ["P06", null],
    mutate: (board, story) => {
      const hall = board.shadowSlots.find(
        (slot) => slot.roomId === "1f-hall",
      );
      assert.ok(hall);
      detachTile(story, "ST-DIARY-01");
      story.slots[hall.shadowId] = ["ST-DIARY-01"];
    },
  });
  const p06Main = enterMainAction(p06);
  const p06Hall = p06.getBoard().shadowSlots.find(
    (slot) => slot.roomId === p06Main.board?.currentRoomId,
  );
  assert.ok(p06Hall);
  const p06Declared = declare(
    p06,
    { type: "peek", shadowId: p06Hall.shadowId },
    "auto-p06-window",
  ).snapshot;
  assert.equal(p06Declared.game?.phase, "P06_INTERRUPT_WINDOW");
  const p06HakoView = p06.rooms.getSnapshot(
    ROOM_CODE,
    p06.hako.session.playerId,
  );
  assert.ok(
    p06HakoView.game?.allowedActions.includes("power.p06.interrupt"),
  );

  const p07 = createAutoRoom({ setCards: ["P07", null] });
  detachVisitorItemCard(p07.getStory(), "V01");
  p07.getStory().visitorItemCards[p07.host.session.playerId] = ["V01"];
  const p07Main = enterMainAction(p07);
  const p07Hall = p07.getBoard().shadowSlots.find(
    (slot) => slot.roomId === p07Main.board?.currentRoomId,
  );
  assert.ok(p07Hall);
  const p07Declared = declare(
    p07,
    { type: "peek", shadowId: p07Hall.shadowId },
    "auto-p07-window",
  ).snapshot;
  assert.equal(p07Declared.game?.phase, "P06_INTERRUPT_WINDOW");
  const p07HakoView = p07.rooms.getSnapshot(
    ROOM_CODE,
    p07.hako.session.playerId,
  );
  assert.ok(
    p07HakoView.game?.allowedActions.includes(
      "power.p07.stealVisitorItem",
    ),
  );

  const p08 = createAutoRoom({ setCards: ["P08", null] });
  detachTile(p08.getStory(), "ST-ITEM-05");
  p08.getStory().carried[p08.second.session.playerId] = ["ST-ITEM-05"];
  const p08Main = enterMainAction(p08);
  const p08Destination = p08Main.board?.availableMoves[0];
  assert.ok(p08Destination);
  const p08Declared = declare(
    p08,
    { type: "move", roomId: p08Destination },
    "auto-p08-window",
  ).snapshot;
  assert.equal(p08Declared.game?.phase, "P06_INTERRUPT_WINDOW");
  const p08HakoView = p08.rooms.getSnapshot(
    ROOM_CODE,
    p08.hako.session.playerId,
  );
  assert.ok(
    p08HakoView.game?.allowedActions.includes("power.p08.interrupt"),
  );

  const p10 = createAutoRoom({ setCards: ["P10", null] });
  const p10Main = enterMainAction(p10);
  const p10Destination = p10Main.board?.availableMoves[0];
  assert.ok(p10Destination);
  const p10Declared = declare(
    p10,
    { type: "move", roomId: p10Destination },
    "auto-p10-window",
  ).snapshot;
  assert.equal(p10Declared.game?.phase, "P06_INTERRUPT_WINDOW");
  const p10HakoView = p10.rooms.getSnapshot(
    ROOM_CODE,
    p10.hako.session.playerId,
  );
  assert.ok(
    p10HakoView.game?.allowedActions.includes("power.p10.interrupt"),
  );
});

test("an auto-skipped Move resolves through the existing declaration path", () => {
  const context = createAutoRoom();
  const main = enterMainAction(context);
  const destination = main.board?.availableMoves[0];
  assert.ok(destination);
  const declared = declare(context, {
    type: "move",
    roomId: destination,
  }).snapshot;
  assert.equal(declared.game?.phase, "VISITOR_ACTION_DECLARED");

  const resolved = context.rooms.performAction(
    ROOM_CODE,
    context.host.session.playerId,
    {
      type: "visitor.action.resolve",
      actionId: "auto-resolve-move",
    },
  ).snapshot;
  assert.equal(
    context.getBoard().positions[context.host.session.playerId],
    destination,
  );
  assert.equal(resolved.board?.mainActionUsed, true);
  assert.deepEqual(resolved.game?.allowedActions, ["turn.endVisitor"]);
});

test("an auto-skipped Visitor Item use resolves without a manual decline", () => {
  const context = createAutoRoom();
  const hostId = context.host.session.playerId;
  detachVisitorItemCard(context.getStory(), "V04");
  context.getStory().visitorItemCards[hostId] = ["V04"];
  enterMainAction(context);
  const declared = declare(
    context,
    {
      type: "useVisitorItem",
      cardId: "V04",
      request: { kind: "camera", roomId: "living-room" },
    },
    "auto-visitor-item-declare",
  ).snapshot;
  assert.equal(declared.game?.phase, "VISITOR_ACTION_DECLARED");
  assert.equal(
    declared.game?.allowedActions.includes("visitor.action.resolve"),
    true,
  );
  assert.equal(
    declared.log.some((line) =>
      line.includes("没有适用于当前行动的中断 Power"),
    ),
    true,
  );

  const resolved = context.rooms.performAction(
    ROOM_CODE,
    hostId,
    {
      type: "visitor.action.resolve",
      actionId: "auto-visitor-item-resolve",
    },
  ).snapshot;
  assert.equal(resolved.lastVisitorItemUse?.cardId, "V04");
  assert.equal(resolved.lastVisitorItemUse?.status, "resolved");
  assert.deepEqual(resolved.yourVisitorItemCards, []);
  assert.equal(resolved.board?.mainActionUsed, true);
});

test("auto-skipped V13 Peek keeps reward, replacement, and privacy ordering", () => {
  const context = createAutoRoom({
    mutate: (board, story) => {
      const hall = board.shadowSlots.find(
        (slot) => slot.roomId === "1f-hall",
      );
      const basement = board.shadowSlots.find(
        (slot) => slot.roomId === "basement",
      );
      assert.ok(hall);
      assert.ok(basement);
      detachTile(story, "ST-DIARY-02");
      detachTile(story, "ST-HAKO-01");
      story.slots[hall.shadowId] = ["ST-DIARY-02"];
      story.slots[basement.shadowId] = ["ST-HAKO-01"];
      story.hakoShadowId = basement.shadowId;
      board.hakoRoomId = "basement";
    },
  });
  detachVisitorItemCard(context.getStory(), "V13");
  detachVisitorItemCard(context.getStory(), "V01");
  context.getStory().unusedVisitorItemCardIds = ["V01"];
  context.getStory().visitorItemCards[context.host.session.playerId] = [
    "V13",
  ];
  context.getStory().infraredGoggles.status = "faceup";
  const hall = context.getBoard().shadowSlots.find(
    (slot) => slot.roomId === "1f-hall",
  );
  assert.ok(hall);
  assert.deepEqual(context.getStory().slots[hall.shadowId], [
    "ST-DIARY-02",
  ]);
  assert.equal(context.getBoard().hakoRoomId, "basement");
  enterMainAction(context);
  const declared = declare(
    context,
    {
      type: "peek",
      shadowId: hall.shadowId,
      useInfraredGoggles: true,
    },
    "auto-v13-declare",
  ).snapshot;
  assert.equal(declared.game?.phase, "VISITOR_ACTION_DECLARED");
  const peeked = context.rooms.performAction(
    ROOM_CODE,
    context.host.session.playerId,
    {
      type: "visitor.action.resolve",
      actionId: "auto-v13-resolve",
    },
  ).snapshot;
  assert.ok(
    peeked.pendingInfraredReward,
    JSON.stringify({
      lastPeek: peeked.lastPeek,
      infraredGoggles: peeked.infraredGoggles,
      slots: context.getStory().slots[hall.shadowId],
    }),
  );
  assert.equal(peeked.pendingReplacement, null);
  assert.equal(peeked.infraredGoggles?.status, "facedown");

  const reward = peeked.pendingInfraredReward;
  assert.ok(reward);
  const claimed = context.rooms.performAction(
    ROOM_CODE,
    context.host.session.playerId,
    {
      type: "visitor.item.takeUnused",
      pendingPeekId: reward.pendingPeekId,
      cardId: "V01",
      actionId: "auto-v13-claim",
    },
  ).snapshot;
  assert.equal(claimed.pendingReplacement?.totalSteps, 1);
  const completed = context.rooms.performAction(
    ROOM_CODE,
    context.host.session.playerId,
    {
      type: "peek.replacement.choose",
      pendingReplacementId:
        claimed.pendingReplacement?.pendingReplacementId ?? "",
      choice: { kind: "none" },
      actionId: "auto-v13-replacement",
    },
  ).snapshot;
  assert.equal(completed.pendingReplacement, null);
  assert.equal(
    context.rooms.getSnapshot(
      ROOM_CODE,
      context.second.session.playerId,
    ).lastPeek,
    null,
  );
});

test("auto-skip declaration stays idempotent and detects actionId conflicts", () => {
  const context = createAutoRoom();
  const main = enterMainAction(context);
  const firstDestination = main.board?.availableMoves[0];
  const conflictDestination = main.board?.availableMoves[1];
  assert.ok(firstDestination);
  assert.ok(conflictDestination);
  const action: GameActionPayload = {
    type: "visitor.action.declare",
    action: { type: "move", roomId: firstDestination },
    actionId: "auto-idempotent-declare",
  };
  const first = context.rooms.performAction(
    ROOM_CODE,
    context.host.session.playerId,
    action,
  );
  const duplicate = context.rooms.performAction(
    ROOM_CODE,
    context.host.session.playerId,
    action,
  );
  assert.equal(first.duplicate, false);
  assert.equal(duplicate.duplicate, true);
  assert.equal(duplicate.snapshot.revision, first.snapshot.revision);
  assert.throws(
    () =>
      context.rooms.performAction(
        ROOM_CODE,
        context.host.session.playerId,
        {
          ...action,
          action: { type: "move", roomId: conflictDestination },
        },
      ),
    ruleError("ACTION_ID_CONFLICT"),
  );
});
