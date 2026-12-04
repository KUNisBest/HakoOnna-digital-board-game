import assert from "node:assert/strict";
import test from "node:test";

import type { GameActionPayload } from "@hako/shared";

import {
  createPowerState,
  powerCardSnapshot,
  type PowerState,
} from "../game/powers.ts";
import {
  createStoryState,
  type StoryState,
} from "../game/story.ts";
import type { BoardState } from "../game/board.ts";
import { RuleError } from "../rules/noise.ts";
import { RoomManager } from "./room-manager.ts";

const ROOM_CODE = "VTENRM";

function ruleError(code: string) {
  return (error: unknown) =>
    error instanceof RuleError && error.code === code;
}

function createV10Room(options: {
  setLeft?: string | null;
  setRight?: string | null;
} = {}) {
  let boardState: BoardState | null = null;
  let storyState: StoryState | null = null;
  let powerState: PowerState | null = null;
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
    now: () => 1_800_000_400_000,
  });
  const host = rooms.createRoom(
    { displayName: "腹语者", visitorItemPoolMode: "standard" },
    "v10-a",
  );
  const second = rooms.joinRoom(
    { roomCode: ROOM_CODE, displayName: "第二名访客" },
    "v10-b",
  );
  const third = rooms.joinRoom(
    { roomCode: ROOM_CODE, displayName: "第三名访客" },
    "v10-c",
  );
  const hako = rooms.joinRoom(
    { roomCode: ROOM_CODE, displayName: "箱女" },
    "v10-d",
  );
  rooms.startGame(ROOM_CODE, host.session.playerId);
  const board = boardState as unknown as BoardState;
  const story = storyState as unknown as StoryState;
  const powers = powerState as unknown as PowerState;
  story.visitorItemCards[host.session.playerId] = ["V10"];
  powers.setPowers = {
    left: options.setLeft ?? null,
    right: options.setRight ?? null,
  };
  return {
    rooms,
    host,
    second,
    third,
    hako,
    getBoard: (): BoardState => board,
    getStory: (): StoryState => story,
    getPowers: (): PowerState => powers,
  };
}

type Context = ReturnType<typeof createV10Room>;

function enterMainAction(context: Context, playerId: string) {
  const snapshot = context.rooms.getSnapshot(ROOM_CODE, playerId);
  if (snapshot.game?.phase === "VISITOR_MAIN_ACTION") {
    return snapshot;
  }
  const card = snapshot.game?.noise.cards.find(
    (candidate) => candidate.status === "face-down",
  );
  assert.ok(card);
  return context.rooms.performAction(ROOM_CODE, playerId, {
    type: "noise.flip",
    cardPosition: card.position,
    actionId: `v10-noise-${playerId}-${card.position}`,
  }).snapshot;
}

function declareV10(
  context: Context,
  roomId: string,
  playerId = context.host.session.playerId,
  actionId = "v10-declare",
) {
  return context.rooms.performAction(ROOM_CODE, playerId, {
    type: "visitor.action.declare",
    action: {
      type: "useVisitorItem",
      cardId: "V10",
      request: { kind: "ventriloquist-doll", roomId },
    },
    actionId,
  });
}

function declineInterrupt(context: Context, actionId = "v10-no-interrupt") {
  const current = context.rooms.getSnapshot(
    ROOM_CODE,
    context.hako.session.playerId,
  );
  if (current.game?.phase !== "P06_INTERRUPT_WINDOW") {
    return current;
  }
  return context.rooms.performAction(
    ROOM_CODE,
    context.hako.session.playerId,
    {
      type: "power.p06.decline",
      actionId,
    },
  ).snapshot;
}

function resolveV10(
  context: Context,
  playerId = context.host.session.playerId,
  actionId = "v10-resolve",
) {
  return context.rooms.performAction(ROOM_CODE, playerId, {
    type: "visitor.action.resolve",
    actionId,
  });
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
  story.locationTiles = story.locationTiles.filter(
    (entry) => entry.tileId !== tileId,
  );
  for (const record of Object.values(story.hakobitoByPlayer)) {
    record.locationTiles = record.locationTiles.filter(
      (entry) => entry.tileId !== tileId,
    );
  }
  if (
    story.hakoStolenItem?.kind === "story-tile" &&
    story.hakoStolenItem.tileId === tileId
  ) {
    story.hakoStolenItem = null;
  }
  delete story.tileFaceUp[tileId];
}

function placeRoomStacks(
  context: Context,
  roomId: string,
  stacks: string[][],
): string[] {
  const board = context.getBoard();
  const story = context.getStory();
  const slots = board.shadowSlots.filter((slot) => slot.roomId === roomId);
  assert.ok(slots.length >= stacks.length);
  const allIds = stacks.flat();
  for (const tileId of allIds) {
    detachTile(story, tileId);
  }
  for (const slot of slots) {
    story.slots[slot.shadowId] = [];
    story.faceUp[slot.shadowId] = false;
  }
  stacks.forEach((tileIds, index) => {
    const slot = slots[index];
    assert.ok(slot);
    story.slots[slot.shadowId] = [...tileIds];
    story.faceUp[slot.shadowId] = tileIds.some(
      (tileId) => story.tileFaceUp[tileId] ?? false,
    );
    if (tileIds.includes("ST-HAKO-01")) {
      story.hakoShadowId = slot.shadowId;
      board.hakoRoomId = roomId;
    }
  });
  return slots.map((slot) => slot.shadowId);
}

function moveHakoToRoom(context: Context, roomId: string): string {
  const board = context.getBoard();
  const story = context.getStory();
  const shadowIds = placeRoomStacks(context, roomId, [["ST-HAKO-01"]]);
  story.hakoShadowId = shadowIds[0] ?? null;
  board.hakoRoomId = roomId;
  assert.ok(story.hakoShadowId);
  return story.hakoShadowId;
}

test("V10 requires ownership and the current visitor, selects a public room, and spends one main action", () => {
  const context = createV10Room();
  const hostId = context.host.session.playerId;
  const secondId = context.second.session.playerId;
  placeRoomStacks(context, "living-room", [["ST-ITEM-06"]]);
  enterMainAction(context, hostId);
  assert.throws(
    () => declareV10(context, "living-room", secondId, "v10-not-current"),
    ruleError("NOT_CURRENT_VISITOR"),
  );
  assert.throws(
    () => declareV10(context, "not-a-room", hostId, "v10-invalid-room"),
    ruleError("V10_ROOM_INVALID"),
  );
  assert.equal(context.getBoard().mainActionUsed, false);
  assert.deepEqual(context.getStory().diaryTiles, []);
  const owned = context.getStory().visitorItemCards[hostId];
  context.getStory().visitorItemCards[hostId] = [];
  assert.throws(
    () => declareV10(context, "living-room", hostId, "v10-not-owned"),
    ruleError("VISITOR_ITEM_NOT_OWNED"),
  );
  context.getStory().visitorItemCards[hostId] = owned ?? [];

  const declared = declareV10(context, "living-room");
  assert.equal(
    declared.snapshot.game?.phase,
    "VISITOR_ACTION_DECLARED",
  );
  assert.equal(declared.snapshot.visitorAction?.roomName, "Living Room");
  assert.equal(declared.snapshot.board?.mainActionUsed, false);
  declineInterrupt(context);
  const resolved = resolveV10(context);
  assert.equal(resolved.snapshot.game?.phase, "VISITOR_MAIN_ACTION");
  assert.equal(resolved.snapshot.board?.mainActionUsed, true);
  assert.deepEqual(
    resolved.snapshot.yourVisitorItemCards.map((card) => card.id),
    ["V10"],
  );
  assert.equal(resolved.snapshot.lastV10Result?.roomName, "Living Room");
});

test("V10 cannot be resolved before declaration and P06 prevents the room inspection", () => {
  const context = createV10Room({ setLeft: "P06" });
  const hostId = context.host.session.playerId;
  const shadowIds = placeRoomStacks(context, "living-room", [
    ["ST-DIARY-01"],
  ]);
  enterMainAction(context, hostId);
  assert.throws(
    () => resolveV10(context, hostId, "v10-unannounced"),
    ruleError("INVALID_PHASE"),
  );
  declareV10(context, "living-room");
  const interrupted = context.rooms.performAction(
    ROOM_CODE,
    context.hako.session.playerId,
    {
      type: "power.p06.interrupt",
      actionId: "v10-p06-interrupt",
    },
  );
  assert.equal(interrupted.snapshot.game?.phase, "FORCED_PEEK");
  assert.equal(context.getStory().v10Inspection, null);
  assert.deepEqual(context.getStory().diaryTiles, []);
  assert.deepEqual(context.getStory().slots[shadowIds[0]!], ["ST-DIARY-01"]);
  assert.equal(interrupted.snapshot.board?.mainActionUsed, false);
});

test("P07 stealing V10 cancels the original effect without revealing the room", () => {
  const context = createV10Room({ setLeft: "P07" });
  const hostId = context.host.session.playerId;
  const shadowIds = placeRoomStacks(context, "living-room", [
    ["ST-DIARY-02", "ST-ITEM-06"],
  ]);
  enterMainAction(context, hostId);
  declareV10(context, "living-room");
  const stolen = context.rooms.performAction(
    ROOM_CODE,
    context.hako.session.playerId,
    {
      type: "power.p07.stealVisitorItem",
      cardId: "V10",
      actionId: "v10-p07-steal",
    },
  );
  assert.equal(stolen.snapshot.game?.phase, "VISITOR_MAIN_ACTION");
  assert.equal(stolen.snapshot.board?.mainActionUsed, false);
  assert.equal(stolen.snapshot.visitorAction, null);
  assert.deepEqual(stolen.snapshot.yourVisitorItemCards, []);
  assert.equal(context.getStory().v10Inspection, null);
  assert.deepEqual(context.getStory().diaryTiles, []);
  assert.deepEqual(
    context.getStory().slots[shadowIds[0]!],
    ["ST-DIARY-02", "ST-ITEM-06"],
  );
});

test("P10 Move-only blocks V10 and never treats it as a free shortcut", () => {
  const context = createV10Room();
  const hostId = context.host.session.playerId;
  context.getPowers().p10State = {
    ...context.getPowers().p10State,
    usedThisGame: true,
    status: "active",
  };
  enterMainAction(context, hostId);
  assert.equal(
    context.rooms.getSnapshot(ROOM_CODE, hostId).visitorItemAction,
    null,
  );
  assert.throws(
    () => declareV10(context, "living-room"),
    ruleError("P10_MOVE_ONLY"),
  );
});

test("Hako in the V10 user's room kills before inspection and bypasses set interrupts", () => {
  const context = createV10Room({ setLeft: "P06" });
  const hostId = context.host.session.playerId;
  moveHakoToRoom(context, "1f-hall");
  placeRoomStacks(context, "living-room", [["ST-DIARY-03"]]);
  enterMainAction(context, hostId);
  const died = declareV10(context, "living-room");
  assert.equal(died.snapshot.you.role, "hakobito");
  assert.equal(died.snapshot.lastV10Result, null);
  assert.equal(died.snapshot.v10Inspection, null);
  assert.equal(
    died.snapshot.lastPublicEnemyReveal?.sourceCardId,
    "V10",
  );
  assert.equal(
    died.snapshot.lastPublicEnemyReveal?.tile.id,
    "ST-HAKO-01",
  );
  assert.equal(
    died.snapshot.lastPublicEnemyReveal?.roomId,
    "1f-hall",
  );
  assert.equal(context.getStory().v10Inspection, null);
  assert.deepEqual(context.getStory().diaryTiles, []);
  assert.equal(
    JSON.stringify(died.snapshot).includes("ST-DIARY-03"),
    false,
  );
});

test("the last visitor killed by V10 same-room danger gives Hako Onna the win", () => {
  const context = createV10Room();
  const hostId = context.host.session.playerId;
  const secondId = context.second.session.playerId;
  const thirdId = context.third.session.playerId;
  moveHakoToRoom(context, "1f-hall");
  enterMainAction(context, hostId);
  declareV10(context, "living-room");
  assert.equal(
    context.rooms.getSnapshot(ROOM_CODE, hostId).game?.phase,
    "VISITOR_NOISE_STEP",
  );

  context.getStory().visitorItemCards[secondId] = ["V10"];
  const secondMain = enterMainAction(context, secondId);
  assert.equal(secondMain.game?.phase, "VISITOR_MAIN_ACTION");
  const secondDied = declareV10(
    context,
    "living-room",
    secondId,
    "v10-second-declare",
  );
  assert.equal(secondDied.snapshot.game?.phase, "VISITOR_NOISE_STEP");

  context.getStory().visitorItemCards[thirdId] = ["V10"];
  const thirdMain = enterMainAction(context, thirdId);
  assert.equal(thirdMain.game?.phase, "VISITOR_MAIN_ACTION");
  const died = declareV10(
    context,
    "living-room",
    thirdId,
    "v10-third-declare",
  );
  assert.equal(died.snapshot.game?.phase, "GAME_OVER");
  assert.equal(died.snapshot.game?.winner, "hako-onna");
  assert.equal(died.snapshot.game?.endReason, "all-visitors-dead");
  assert.equal(context.getStory().v10Inspection, null);
});

test("an empty V10 room resolves as a main action without fake Mary or Diary results", () => {
  const context = createV10Room();
  const hostId = context.host.session.playerId;
  const hakoId = context.hako.session.playerId;
  placeRoomStacks(context, "2f-hall", []);
  enterMainAction(context, hostId);
  declareV10(context, "2f-hall");
  declineInterrupt(context);
  const resolved = resolveV10(context);
  assert.equal(resolved.snapshot.board?.mainActionUsed, true);
  assert.equal(resolved.snapshot.lastV10Result?.maryAnnouncement, null);
  assert.deepEqual(
    resolved.snapshot.lastV10Result?.revealedDiaryTileIds,
    [],
  );
  const hakoView = context.rooms.getSnapshot(ROOM_CODE, hakoId);
  assert.ok(hakoView.v10Inspection);
  assert.ok(
    hakoView.v10Inspection.shadows.every(
      (shadow) => shadow.tiles.length === 0,
    ),
  );
});

test("Hako privately receives every Shadow, stack, name, and orientation while visitors do not", () => {
  const context = createV10Room();
  const hostId = context.host.session.playerId;
  const hakoId = context.hako.session.playerId;
  const shadowIds = placeRoomStacks(context, "living-room", [
    ["ST-DIARY-01", "ST-ITEM-06"],
    ["ST-ITEM-08"],
    [],
  ]);
  context.getStory().tileFaceUp["ST-ITEM-06"] = true;
  enterMainAction(context, hostId);
  declareV10(context, "living-room");
  declineInterrupt(context);
  resolveV10(context);

  const hakoView = context.rooms.getSnapshot(ROOM_CODE, hakoId);
  assert.ok(hakoView.v10Inspection);
  assert.equal(hakoView.v10Inspection.shadows.length, 3);
  assert.deepEqual(
    hakoView.v10Inspection.shadows.map((shadow) => shadow.shadowId),
    shadowIds,
  );
  assert.deepEqual(
    hakoView.v10Inspection.shadows[0]?.tiles.map((tile) => ({
      id: tile.id,
      faceUp: tile.faceUp,
    })),
    [
      { id: "ST-DIARY-01", faceUp: false },
      { id: "ST-ITEM-06", faceUp: true },
    ],
  );
  assert.equal(
    hakoView.v10Inspection.shadows[1]?.tiles[0]?.displayName,
    "Wooden Stake",
  );

  const actor = context.rooms.getSnapshot(ROOM_CODE, hostId);
  const third = context.rooms.getSnapshot(
    ROOM_CODE,
    context.third.session.playerId,
  );
  assert.equal(actor.v10Inspection, null);
  assert.equal(third.v10Inspection, null);
  assert.equal(JSON.stringify(actor).includes("ST-ITEM-08"), false);
  assert.equal(JSON.stringify(third).includes("ST-ITEM-08"), false);
  assert.equal(JSON.stringify(actor).includes("Wooden Stake"), false);
});

test("Doll Mary is announced publicly without revealing the tile or its Shadow", () => {
  const context = createV10Room();
  const hostId = context.host.session.playerId;
  const hakoId = context.hako.session.playerId;
  const shadowIds = placeRoomStacks(context, "living-room", [
    ["ST-HAKO-01", "ST-ITEM-05"],
  ]);
  enterMainAction(context, hostId);
  declareV10(context, "living-room");
  declineInterrupt(context);
  const resolved = resolveV10(context);
  assert.equal(
    resolved.snapshot.lastV10Result?.maryAnnouncement,
    "I am Mary!",
  );
  assert.equal(resolved.snapshot.you.role, "visitor");
  assert.equal(resolved.snapshot.game?.winner, null);
  assert.equal(
    JSON.stringify(resolved.snapshot.lastV10Result).includes("ST-ITEM-05"),
    false,
  );
  assert.equal(
    JSON.stringify(resolved.snapshot.lastV10Result).includes(shadowIds[0]!),
    false,
  );
  const hakoView = context.rooms.getSnapshot(ROOM_CODE, hakoId);
  assert.equal(hakoView.v10Inspection?.foundDollMary, true);
  assert.equal(
    hakoView.v10Inspection?.shadows[0]?.shadowId,
    shadowIds[0],
  );
  assert.equal(
    hakoView.v10Inspection?.shadows[0]?.tiles.some(
      (tile) => tile.id === "ST-ITEM-05",
    ),
    true,
  );
});

test("V10 reveals every found Diary, defers replacement, and immediately unlocks Powers", () => {
  const context = createV10Room();
  const hostId = context.host.session.playerId;
  const shadowIds = placeRoomStacks(context, "living-room", [
    ["ST-DIARY-02", "ST-ITEM-06"],
    ["ST-COMBINATION-01"],
  ]);
  const combinationBefore = [...context.getStory().slots[shadowIds[1]!]!];
  const itemBefore = [...context.getStory().slots[shadowIds[0]!]!];
  enterMainAction(context, hostId);
  declareV10(context, "living-room");
  declineInterrupt(context);
  const resolved = resolveV10(context);
  assert.deepEqual(context.getStory().diaryTiles, ["ST-DIARY-02"]);
  assert.deepEqual(context.getStory().slots[shadowIds[0]!], ["ST-ITEM-06"]);
  assert.equal(resolved.snapshot.pendingReplacement?.totalSteps, 1);
  assert.deepEqual(
    context.getStory().slots[shadowIds[1]!],
    combinationBefore,
  );
  assert.equal(
    itemBefore.filter((tileId) => tileId !== "ST-DIARY-02").at(0),
    "ST-ITEM-06",
  );
  assert.equal(
    powerCardSnapshot("P02", context.getStory().diaryTiles).unlocked,
    true,
  );
  assert.deepEqual(resolved.snapshot.lastV10Result?.revealedDiaryNumbers, [2]);
  assert.equal(resolved.snapshot.game?.winner, null);
  assert.equal(context.getStory().pendingSafe, null);
  const replaced = context.rooms.performAction(
    ROOM_CODE,
    hostId,
    {
      type: "peek.replacement.choose",
      pendingReplacementId:
        resolved.snapshot.pendingReplacement?.pendingReplacementId ?? "",
      choice: { kind: "empty" },
      actionId: "v10-diary-replacement",
    },
  ).snapshot;
  assert.deepEqual(context.getStory().slots[shadowIds[0]!], [
    "ST-EMPTY-01",
    "ST-ITEM-06",
  ]);
  assert.equal(replaced.lastV10Result?.replacementRecords.length, 1);
  assert.equal(
    replaced.lastV10Result?.replacementRecords[0]?.replacementKind,
    "empty",
  );
});

test("V10 reveals multiple Diaries in deterministic Shadow and stack order", () => {
  const context = createV10Room();
  const hostId = context.host.session.playerId;
  placeRoomStacks(context, "living-room", [
    ["ST-DIARY-04"],
    ["ST-DIARY-03"],
    [],
  ]);
  enterMainAction(context, hostId);
  declareV10(context, "living-room");
  declineInterrupt(context);
  const resolved = resolveV10(context);
  assert.deepEqual(context.getStory().diaryTiles, [
    "ST-DIARY-04",
    "ST-DIARY-03",
  ]);
  assert.deepEqual(resolved.snapshot.lastV10Result?.revealedDiaryNumbers, [
    4,
    3,
  ]);
  assert.equal(
    powerCardSnapshot("P03", context.getStory().diaryTiles).unlocked,
    true,
  );
  assert.equal(
    powerCardSnapshot("P04", context.getStory().diaryTiles).unlocked,
    true,
  );
  assert.equal(resolved.snapshot.pendingReplacement?.totalSteps, 2);
  let pendingId =
    resolved.snapshot.pendingReplacement?.pendingReplacementId ?? "";
  for (const step of [1, 2]) {
    const next = context.rooms.performAction(
      ROOM_CODE,
      hostId,
      {
        type: "peek.replacement.choose",
        pendingReplacementId: pendingId,
        choice: { kind: "empty" },
        actionId: `v10-multi-diary-replacement-${step}`,
      },
    ).snapshot;
    if (step === 1) {
      pendingId = next.pendingReplacement?.pendingReplacementId ?? "";
      assert.equal(next.pendingReplacement?.currentStep, 2);
    } else {
      assert.equal(next.pendingReplacement, null);
    }
  }
});

test("other V10 room tiles never trigger Safe, Secret Exit, Bones, death, or victory", () => {
  const context = createV10Room();
  const hostId = context.host.session.playerId;
  placeRoomStacks(context, "living-room", [
    ["ST-ITEM-03"],
    ["ST-ITEM-02"],
    ["ST-ITEM-01"],
  ]);
  const beforeSlots = structuredClone(context.getStory().slots);
  enterMainAction(context, hostId);
  declareV10(context, "living-room");
  declineInterrupt(context);
  const resolved = resolveV10(context);
  assert.equal(resolved.snapshot.you.role, "visitor");
  assert.equal(resolved.snapshot.game?.winner, null);
  assert.equal(context.getStory().safeOpened, false);
  assert.equal(context.getStory().pendingSafe, null);
  assert.deepEqual(context.getStory().slots, beforeSlots);
  assert.deepEqual(context.getStory().diaryTiles, []);
});

test("duplicate Doll Mary is rejected atomically without half-revealing a Diary", () => {
  const context = createV10Room();
  const hostId = context.host.session.playerId;
  const shadowIds = placeRoomStacks(context, "living-room", [
    ["ST-ITEM-05", "ST-DIARY-05"],
    [],
    [],
  ]);
  context.getStory().slots[shadowIds[1]!] = ["ST-ITEM-05"];
  enterMainAction(context, hostId);
  declareV10(context, "living-room");
  declineInterrupt(context);
  const before = JSON.stringify(context.getStory());
  assert.throws(
    () => resolveV10(context),
    ruleError("DUPLICATE_DOLL_MARY_STATE"),
  );
  assert.equal(JSON.stringify(context.getStory()), before);
  assert.equal(context.getBoard().mainActionUsed, false);
});

test("P08 uses the shared interrupt chain and prevents the V10 room inspection", () => {
  const context = createV10Room({ setLeft: "P08" });
  const hostId = context.host.session.playerId;
  const secondId = context.second.session.playerId;
  detachTile(context.getStory(), "ST-ITEM-05");
  context.getStory().carried[secondId] = ["ST-ITEM-05"];
  placeRoomStacks(context, "living-room", [["ST-DIARY-07"]]);
  enterMainAction(context, hostId);
  declareV10(context, "living-room");
  const interrupted = context.rooms.performAction(
    ROOM_CODE,
    context.hako.session.playerId,
    {
      type: "power.p08.interrupt",
      actionId: "v10-p08-interrupt",
    },
  );
  assert.equal(interrupted.snapshot.game?.phase, "VISITOR_MAIN_ACTION");
  assert.equal(interrupted.snapshot.visitorAction, null);
  assert.equal(interrupted.snapshot.board?.mainActionUsed, false);
  assert.equal(context.getStory().v10Inspection, null);
  assert.deepEqual(context.getStory().diaryTiles, []);
  assert.equal(
    interrupted.snapshot.p08Binding?.recipientPlayerId,
    secondId,
  );
});

test("P09 has no effect on V10 and the result is idempotent and reconnect-safe", () => {
  const context = createV10Room({ setLeft: "P09" });
  const hostId = context.host.session.playerId;
  const hakoId = context.hako.session.playerId;
  placeRoomStacks(context, "living-room", [
    ["ST-DIARY-06"],
    ["ST-ITEM-05"],
  ]);
  enterMainAction(context, hostId);
  declareV10(context, "living-room");
  declineInterrupt(context);
  const resolveAction: GameActionPayload = {
    type: "visitor.action.resolve",
    actionId: "v10-idempotent-resolve",
  };
  const first = context.rooms.performAction(ROOM_CODE, hostId, resolveAction);
  const duplicate = context.rooms.performAction(
    ROOM_CODE,
    hostId,
    resolveAction,
  );
  assert.equal(first.duplicate, false);
  assert.equal(duplicate.duplicate, true);
  assert.deepEqual(context.getStory().diaryTiles, ["ST-DIARY-06"]);
  assert.equal(first.snapshot.lastV10Result?.maryAnnouncement, "I am Mary!");
  assert.equal(
    JSON.stringify(first.snapshot).includes("p09Active"),
    false,
  );

  const hakoResumed = context.rooms.reconnect(
    {
      roomCode: ROOM_CODE,
      playerId: hakoId,
      reconnectToken: context.hako.session.reconnectToken,
    },
    "v10-hako-reconnect",
  );
  const hostResumed = context.rooms.reconnect(
    {
      roomCode: ROOM_CODE,
      playerId: hostId,
      reconnectToken: context.host.session.reconnectToken,
    },
    "v10-host-reconnect",
  );
  assert.equal(hakoResumed.snapshot.v10Inspection?.foundDollMary, true);
  assert.equal(
    hostResumed.snapshot.lastV10Result?.maryAnnouncement,
    "I am Mary!",
  );
  assert.equal(hostResumed.snapshot.v10Inspection, null);
});

test("one actionId cannot be reused for a different V10 target", () => {
  const context = createV10Room();
  const hostId = context.host.session.playerId;
  enterMainAction(context, hostId);
  declareV10(context, "living-room", hostId, "v10-conflict-action");
  declineInterrupt(context);
  assert.throws(
    () =>
      context.rooms.performAction(ROOM_CODE, hostId, {
        type: "visitor.action.declare",
        action: {
          type: "useVisitorItem",
          cardId: "V10",
          request: {
            kind: "ventriloquist-doll",
            roomId: "2f-hall",
          },
        },
        actionId: "v10-conflict-action",
      }),
    ruleError("ACTION_ID_CONFLICT"),
  );
});
