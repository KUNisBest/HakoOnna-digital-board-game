import assert from "node:assert/strict";
import test from "node:test";

import type { BoardState } from "../game/board.ts";
import {
  createStoryState,
  type StoryState,
} from "../game/story.ts";
import { RuleError } from "../rules/noise.ts";
import { RoomManager } from "./room-manager.ts";

const ROOM_CODE = "RPLACE";

function ruleError(code: string) {
  return (error: unknown) =>
    error instanceof RuleError && error.code === code;
}

function createReplacementRoom() {
  let boardState: BoardState | null = null;
  let storyState: StoryState | null = null;
  const rooms = new RoomManager({
    roomCodeFactory: () => ROOM_CODE,
    shuffleCards: (values) => [...values],
    shuffleRooms: (tileIds) => [...tileIds],
    shuffleStoryTiles: <T>(values: T[]) => [...values],
    shufflePowers: <T>(values: T[]) => [...values],
    selectHakoOnna: (playerIds) => playerIds.at(-1) ?? "",
    autoCompleteHakoStartSetup: true,
    autoCompleteVisitorItemSetup: true,
    allowLegacyUnannouncedVisitorActions: true,
    storyStateFactory: (board) => {
      const story = createStoryState(board, {
        shuffle: (values) => [...values],
      });
      boardState = board;
      storyState = story;
      return story;
    },
    now: () => 1_800_100_000_000,
  });
  const host = rooms.createRoom(
    { displayName: "访客甲", visitorItemPoolMode: "standard" },
    "replacement-a",
  );
  const second = rooms.joinRoom(
    { roomCode: ROOM_CODE, displayName: "访客乙" },
    "replacement-b",
  );
  const third = rooms.joinRoom(
    { roomCode: ROOM_CODE, displayName: "访客丙" },
    "replacement-c",
  );
  const hako = rooms.joinRoom(
    { roomCode: ROOM_CODE, displayName: "箱女" },
    "replacement-d",
  );
  rooms.startGame(ROOM_CODE, host.session.playerId);
  const board = boardState as unknown as BoardState;
  const story = storyState as unknown as StoryState;
  const initial = rooms.getSnapshot(ROOM_CODE, host.session.playerId);
  const currentVisitorId = initial.game?.currentVisitorId;
  assert.ok(currentVisitorId);
  const sessions = [host, second, third];
  const current =
    sessions.find(
      (session) => session.session.playerId === currentVisitorId,
    ) ?? host;
  return {
    rooms,
    host,
    second,
    third,
    hako,
    current,
    currentVisitorId,
    getBoard: () => board,
    getStory: () => story,
  };
}

type Context = ReturnType<typeof createReplacementRoom>;

function detach(story: StoryState, tileIds: readonly string[]): void {
  const ids = new Set(tileIds);
  for (const shadowId of Object.keys(story.slots)) {
    story.slots[shadowId] = (story.slots[shadowId] ?? []).filter(
      (tileId) => !ids.has(tileId),
    );
  }
  for (const playerId of Object.keys(story.carried)) {
    story.carried[playerId] = (story.carried[playerId] ?? []).filter(
      (tileId) => !ids.has(tileId),
    );
  }
}

function hall(context: Context): {
  shadowId: string;
  roomId: string;
} {
  const slot = context.getBoard().shadowSlots.find(
    (candidate) => candidate.roomId === "1f-hall",
  );
  assert.ok(slot);
  return { shadowId: slot.shadowId, roomId: slot.roomId };
}

function placeHall(
  context: Context,
  tileIds: readonly string[],
): string {
  const slot = hall(context);
  detach(context.getStory(), tileIds);
  context.getStory().slots[slot.shadowId] = [...tileIds];
  return slot.shadowId;
}

function enterMainAction(context: Context): void {
  context.rooms.performAction(
    ROOM_CODE,
    context.currentVisitorId,
    {
      type: "noise.flip",
      cardPosition: 0,
      actionId: "replacement-noise",
    },
  );
}

function peek(context: Context, shadowId: string, suffix: string) {
  return context.rooms.performAction(
    ROOM_CODE,
    context.currentVisitorId,
    {
      type: "shadow.peek",
      shadowId,
      actionId: `replacement-peek-${suffix}`,
    },
  ).snapshot;
}

function otherVisitorId(context: Context): string {
  const ids = [
    context.host.session.playerId,
    context.second.session.playerId,
    context.third.session.playerId,
  ];
  return ids.find((id) => id !== context.currentVisitorId) ?? ids[0]!;
}

function socketIdFor(context: Context, playerId: string): string {
  if (playerId === context.host.session.playerId) {
    return "replacement-a";
  }
  if (playerId === context.second.session.playerId) {
    return "replacement-b";
  }
  if (playerId === context.third.session.playerId) {
    return "replacement-c";
  }
  return "replacement-d";
}

test("replacement blocks other actions and hides candidates from third parties", () => {
  const context = createReplacementRoom();
  const shadowId = placeHall(context, ["ST-DIARY-01"]);
  detach(context.getStory(), ["ST-ITEM-08"]);
  context.getStory().carried[context.currentVisitorId] = ["ST-ITEM-08"];
  enterMainAction(context);
  const peeked = peek(context, shadowId, "privacy");

  const pending = peeked.pendingReplacement;
  assert.ok(pending);
  assert.deepEqual(
    pending.ownTileCandidates.map((tile) => tile.id),
    ["ST-ITEM-08"],
  );
  const other = context.rooms.getSnapshot(
    ROOM_CODE,
    otherVisitorId(context),
  );
  assert.equal(other.pendingReplacement, null);
  assert.equal(other.pendingReplacementStatus?.currentStep, 1);
  assert.equal(other.pendingReplacementStatus?.totalSteps, 1);
  assert.equal(JSON.stringify(other).includes("ST-ITEM-08"), false);
  assert.equal(JSON.stringify(other).includes("ST-DIARY-01"), false);
  assert.equal(peeked.canStartSurrender, false);
  assert.throws(
    () =>
      context.rooms.performAction(
        ROOM_CODE,
        context.currentVisitorId,
        {
          type: "turn.endVisitor",
          actionId: "replacement-blocked-end",
        },
      ),
    ruleError("REPLACEMENT_PENDING"),
  );
});

test("disconnect preserves the same pending step and reconnect continues", () => {
  const context = createReplacementRoom();
  const shadowId = placeHall(context, ["ST-DIARY-02"]);
  enterMainAction(context);
  const peeked = peek(context, shadowId, "reconnect");
  assert.ok(peeked.pendingReplacement);
  const pendingId = peeked.pendingReplacement.pendingReplacementId;

  context.rooms.markDisconnected(
    socketIdFor(context, context.currentVisitorId),
  );
  const other = context.rooms.getSnapshot(
    ROOM_CODE,
    otherVisitorId(context),
  );
  assert.equal(
    other.pendingReplacementStatus?.waitingPlayerConnected,
    false,
  );

  const reconnected = context.rooms.reconnect(
    {
      roomCode: ROOM_CODE,
      playerId: context.currentVisitorId,
      reconnectToken: context.current.session.reconnectToken,
    },
    "replacement-reconnected",
  );
  assert.equal(
    reconnected.snapshot.pendingReplacement?.pendingReplacementId,
    pendingId,
  );
  assert.equal(
    reconnected.snapshot.pendingReplacement?.currentStep,
    1,
  );
});

test("two taken Portable and one Diary advance through three separate steps", () => {
  const context = createReplacementRoom();
  const shadowId = placeHall(context, [
    "ST-DIARY-03",
    "ST-ITEM-05",
    "ST-COMBINATION-01",
  ]);
  detach(context.getStory(), ["ST-ITEM-08"]);
  context.getStory().carried[context.currentVisitorId] = ["ST-ITEM-08"];
  enterMainAction(context);
  const peeked = peek(context, shadowId, "triple");
  assert.deepEqual(peeked.pendingPeek?.portableTileIds, [
    "ST-ITEM-05",
    "ST-COMBINATION-01",
  ]);
  const taken = context.rooms.performAction(
    ROOM_CODE,
    context.currentVisitorId,
    {
      type: "shadow.take",
      actionId: "replacement-take-three",
    },
  ).snapshot;
  const pendingId =
    taken.pendingReplacement?.pendingReplacementId ?? "";
  assert.equal(taken.pendingReplacement?.totalSteps, 3);

  const first = context.rooms.performAction(
    ROOM_CODE,
    context.currentVisitorId,
    {
      type: "peek.replacement.choose",
      pendingReplacementId: pendingId,
      choice: { kind: "empty" },
      actionId: "replacement-three-1",
    },
  ).snapshot;
  assert.equal(first.pendingReplacement?.currentStep, 2);
  assert.equal(context.getStory().emptyTileIds.length, 23);

  const second = context.rooms.performAction(
    ROOM_CODE,
    context.currentVisitorId,
    {
      type: "peek.replacement.choose",
      pendingReplacementId: pendingId,
      choice: { kind: "own-tile", tileId: "ST-ITEM-08" },
      actionId: "replacement-three-2",
    },
  ).snapshot;
  assert.equal(second.pendingReplacement?.currentStep, 3);
  assert.equal(
    context.getStory().carried[context.currentVisitorId]?.includes(
      "ST-ITEM-08",
    ),
    false,
  );

  const completed = context.rooms.performAction(
    ROOM_CODE,
    context.currentVisitorId,
    {
      type: "peek.replacement.choose",
      pendingReplacementId: pendingId,
      choice: { kind: "none" },
      actionId: "replacement-three-3",
    },
  ).snapshot;
  assert.equal(completed.pendingReplacement, null);
  assert.deepEqual(context.getStory().slots[shadowId], [
    "ST-EMPTY-01",
    "ST-ITEM-08",
  ]);
  assert.deepEqual(completed.game?.allowedActions, ["turn.endVisitor"]);
});

test("actionId duplicate and conflict are enforced across replacement steps", () => {
  const context = createReplacementRoom();
  const shadowId = placeHall(context, [
    "ST-DIARY-04",
    "ST-DIARY-05",
  ]);
  enterMainAction(context);
  const peeked = peek(context, shadowId, "idempotency");
  const pendingId =
    peeked.pendingReplacement?.pendingReplacementId ?? "";
  assert.equal(peeked.pendingReplacement?.totalSteps, 2);
  const first = context.rooms.performAction(
    ROOM_CODE,
    context.currentVisitorId,
    {
      type: "peek.replacement.choose",
      pendingReplacementId: pendingId,
      choice: { kind: "none" },
      actionId: "replacement-idempotent",
    },
  );
  assert.equal(first.duplicate, false);
  const duplicate = context.rooms.performAction(
    ROOM_CODE,
    context.currentVisitorId,
    {
      type: "peek.replacement.choose",
      pendingReplacementId: pendingId,
      choice: { kind: "none" },
      actionId: "replacement-idempotent",
    },
  );
  assert.equal(duplicate.duplicate, true);
  assert.throws(
    () =>
      context.rooms.performAction(
        ROOM_CODE,
        context.currentVisitorId,
        {
          type: "peek.replacement.choose",
          pendingReplacementId: pendingId,
          choice: { kind: "empty" },
          actionId: "replacement-idempotent",
        },
      ),
    ruleError("ACTION_ID_CONFLICT"),
  );
});

test("only the acting visitor may submit and Empty shortage fails atomically", () => {
  const context = createReplacementRoom();
  const shadowId = placeHall(context, ["ST-DIARY-06"]);
  context.getStory().emptyTileIds = [];
  enterMainAction(context);
  const peeked = peek(context, shadowId, "authority");
  const pending = peeked.pendingReplacement;
  assert.ok(pending);
  assert.equal(pending.canChooseEmpty, false);
  assert.throws(
    () =>
      context.rooms.performAction(
        ROOM_CODE,
        otherVisitorId(context),
        {
          type: "peek.replacement.choose",
          pendingReplacementId: pending.pendingReplacementId,
          choice: { kind: "none" },
          actionId: "replacement-other-player",
        },
      ),
    ruleError("REPLACEMENT_NOT_PENDING"),
  );
  assert.throws(
    () =>
      context.rooms.performAction(
        ROOM_CODE,
        context.currentVisitorId,
        {
          type: "peek.replacement.choose",
          pendingReplacementId: pending.pendingReplacementId,
          choice: { kind: "empty" },
          actionId: "replacement-empty-shortage",
        },
      ),
    ruleError("EMPTY_SUPPLY_UNAVAILABLE"),
  );
  assert.equal(
    context.rooms.getSnapshot(
      ROOM_CODE,
      context.currentVisitorId,
    ).pendingReplacement?.currentStep,
    1,
  );
});
