import assert from "node:assert/strict";
import test from "node:test";

import type { BoardState } from "../game/board.ts";
import {
  createPowerState,
  type PowerState,
} from "../game/powers.ts";
import {
  assertUniqueStoryObjectState,
  createStoryState,
  type StoryState,
} from "../game/story.ts";
import { RuleError } from "../rules/noise.ts";
import { RoomManager } from "./room-manager.ts";

const ROOM_CODE = "GV23XX";

function ruleError(code: string) {
  return (error: unknown) =>
    error instanceof RuleError && error.code === code;
}

function createV13Room(options: {
  setLeft?: string | null;
  mutate?: (
    board: BoardState,
    story: StoryState,
    powers: PowerState,
  ) => void;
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
      story.visitorItemCards = {};
      story.unusedVisitorItemCardIds = [];
      return story;
    },
    powerStateFactory: () => {
      const powers = createPowerState({
        shuffle: (values) => [...values],
      });
      powers.setPowers = {
        left: options.setLeft ?? null,
        right: null,
      };
      powerState = powers;
      return powers;
    },
    now: () => 1_800_001_300_000,
  });
  const host = rooms.createRoom(
    { displayName: "眼镜访客", visitorItemPoolMode: "standard" },
    "v13-a",
  );
  const second = rooms.joinRoom(
    { roomCode: ROOM_CODE, displayName: "旁观摩仿" },
    "v13-b",
  );
  const third = rooms.joinRoom(
    { roomCode: ROOM_CODE, displayName: "第三访客" },
    "v13-c",
  );
  const hako = rooms.joinRoom(
    { roomCode: ROOM_CODE, displayName: "箱女" },
    "v13-d",
  );
  rooms.startGame(ROOM_CODE, host.session.playerId);
  const board = boardState as unknown as BoardState;
  const story = storyState as unknown as StoryState;
  const powers = powerState as unknown as PowerState;
  story.visitorItemCards[host.session.playerId] = ["V13"];
  moveHakoToRoom({ board, story }, "basement");
  options.mutate?.(board, story, powers);
  return {
    rooms,
    host,
    second,
    third,
    hako,
    getBoard: () => board,
    getStory: () => story,
    getPowers: () => powers,
  };
}

type Context = ReturnType<typeof createV13Room>;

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
  delete story.tileFaceUp[tileId];
}

function moveHakoToRoom(
  state: { board: BoardState; story: StoryState },
  roomId: string,
): string {
  detachTile(state.story, "ST-HAKO-01");
  const slot = state.board.shadowSlots.find(
    (candidate) =>
      candidate.roomId === roomId && candidate.kind === "fixed",
  );
  assert.ok(slot);
  state.story.slots[slot.shadowId] = [
    ...(state.story.slots[slot.shadowId] ?? []),
    "ST-HAKO-01",
  ];
  state.story.hakoShadowId = slot.shadowId;
  state.board.hakoRoomId = roomId;
  return slot.shadowId;
}

function currentRoomShadow(
  context: Context,
  index = 0,
): string {
  const board = context.getBoard();
  const roomId = board.positions[context.host.session.playerId];
  assert.ok(roomId);
  const slots = board.shadowSlots.filter((slot) => slot.roomId === roomId);
  const shadowId = slots[index]?.shadowId;
  assert.ok(shadowId);
  return shadowId;
}

function otherShadow(context: Context, shadowId: string): string {
  const candidate = context
    .getBoard()
    .shadowSlots.find((slot) => slot.shadowId !== shadowId)?.shadowId;
  assert.ok(candidate);
  return candidate;
}

function placeTile(
  context: Context,
  tileId: string,
  shadowId = currentRoomShadow(context),
): void {
  detachTile(context.getStory(), tileId);
  context.getStory().slots[shadowId] = [tileId];
  context.getStory().faceUp[shadowId] = false;
}

function enterMainAction(
  context: Context,
  suffix = "main",
) {
  const card = context.rooms
    .getSnapshot(ROOM_CODE, context.host.session.playerId)
    .game?.noise.cards.find(
      (candidate) => candidate.status === "face-down",
    );
  assert.ok(card);
  return context.rooms.performAction(
    ROOM_CODE,
    context.host.session.playerId,
    {
      type: "noise.flip",
      cardPosition: card.position,
      actionId: `v13-noise-${suffix}`,
    },
  ).snapshot;
}

function declarePeek(
  context: Context,
  shadowId: string,
  useInfraredGoggles: boolean,
  actionId = "v13-declare-peek",
) {
  return context.rooms.performAction(
    ROOM_CODE,
    context.host.session.playerId,
    {
      type: "visitor.action.declare",
      action: {
        type: "peek",
        shadowId,
        useInfraredGoggles,
      },
      actionId,
    },
  );
}

function declineInterrupt(
  context: Context,
  actionId = "v13-no-interrupt",
) {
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

function resolvePeek(
  context: Context,
  actionId = "v13-resolve",
) {
  return context.rooms.performAction(
    ROOM_CODE,
    context.host.session.playerId,
    {
      type: "visitor.action.resolve",
      actionId,
    },
  );
}

function resolveGogglesPeek(
  context: Context,
  shadowId = currentRoomShadow(context),
  suffix = "once",
) {
  enterMainAction(context, suffix);
  declarePeek(
    context,
    shadowId,
    true,
    `v13-declare-${suffix}`,
  );
  declineInterrupt(context, `v13-decline-${suffix}`);
  return resolvePeek(context, `v13-resolve-${suffix}`).snapshot;
}

test("Peek declares whether it uses the owner's faceup V13 before reveal", () => {
  const context = createV13Room();
  const hostId = context.host.session.playerId;
  const secondId = context.second.session.playerId;
  const shadowId = currentRoomShadow(context);
  placeTile(context, "ST-ITEM-05", shadowId);
  enterMainAction(context);

  assert.throws(
    () =>
      context.rooms.performAction(ROOM_CODE, secondId, {
        type: "visitor.action.declare",
        action: {
          type: "peek",
          shadowId,
          useInfraredGoggles: true,
        },
        actionId: "v13-wrong-player",
      }),
    ruleError("NOT_CURRENT_VISITOR"),
  );

  const declared = declarePeek(
    context,
    shadowId,
    true,
    "v13-declare-owner",
  );
  assert.equal(
    declared.snapshot.visitorAction?.useInfraredGoggles,
    true,
  );
  assert.equal(declared.snapshot.infraredGoggles?.status, "faceup");
  assert.equal(declared.snapshot.infraredGoggles?.ownerPlayerId, hostId);

  const duplicate = context.rooms.performAction(
    ROOM_CODE,
    hostId,
    {
      type: "visitor.action.declare",
      action: {
        type: "peek",
        shadowId,
        useInfraredGoggles: true,
      },
      actionId: "v13-declare-owner",
    },
  );
  assert.equal(duplicate.duplicate, true);
  assert.throws(
    () =>
      context.rooms.performAction(ROOM_CODE, hostId, {
        type: "visitor.action.declare",
        action: {
          type: "peek",
          shadowId: otherShadow(context, shadowId),
          useInfraredGoggles: true,
        },
        actionId: "v13-declare-owner",
      }),
    ruleError("ACTION_ID_CONFLICT"),
  );
});

test("using V13 on a non-Diary Peek flips it publicly and keeps ownership", () => {
  const context = createV13Room();
  const hostId = context.host.session.playerId;
  const secondId = context.second.session.playerId;
  const shadowId = currentRoomShadow(context);
  placeTile(context, "ST-ITEM-05", shadowId);

  const resolved = resolveGogglesPeek(context, shadowId, "portable");
  assert.equal(resolved.board?.mainActionUsed, true);
  assert.equal(resolved.pendingInfraredReward, null);
  assert.equal(context.getStory().infraredGoggles.status, "facedown");
  assert.equal(
    context.getStory().visitorItemCards[hostId]?.includes("V13"),
    true,
  );

  const selfView = context.rooms.getSnapshot(ROOM_CODE, hostId);
  const otherView = context.rooms.getSnapshot(ROOM_CODE, secondId);
  assert.equal(selfView.infraredGoggles?.status, "facedown");
  assert.equal(otherView.infraredGoggles?.status, "facedown");
  assert.equal(
    JSON.stringify(otherView).includes("unusedVisitorItemCardIds"),
    false,
  );
});

test("same-room V13 with a non-Diary target resolves normally", () => {
  const context = createV13Room();
  const board = context.getBoard();
  const story = context.getStory();
  board.positions[context.host.session.playerId] = "living-room";
  moveHakoToRoom({ board, story }, "living-room");
  const target = currentRoomShadow(context, 1);
  placeTile(context, "ST-ITEM-05", target);

  const resolved = resolveGogglesPeek(
    context,
    target,
    "same-room-non-diary",
  );
  assert.equal(resolved.you.role, "visitor");
  assert.equal(story.infraredGoggles.status, "facedown");
  assert.equal(resolved.lastPublicEnemyReveal, null);
  assert.equal(resolved.pendingInfraredReward, null);
  assert.equal(
    story.visitorItemCards[context.host.session.playerId]?.includes("V13"),
    true,
  );
});

test("different-room V13 Diary keeps the normal unused-card reward", () => {
  const context = createV13Room({
    mutate: (_board, story) => {
      story.unusedVisitorItemCardIds = ["V01"];
    },
  });
  const target = currentRoomShadow(context);
  placeTile(context, "ST-DIARY-02", target);

  const resolved = resolveGogglesPeek(
    context,
    target,
    "different-room-diary",
  );
  assert.equal(resolved.you.role, "visitor");
  assert.equal(context.getStory().infraredGoggles.status, "facedown");
  assert.equal(resolved.lastPublicEnemyReveal, null);
  assert.deepEqual(
    resolved.pendingInfraredReward?.candidates.map((card) => card.id),
    ["V01"],
  );
});

test("same-room V13 Diary kills without flipping V13 or granting a reward", () => {
  const context = createV13Room({
    mutate: (board, story) => {
      moveHakoToRoom({ board, story }, "living-room");
      story.unusedVisitorItemCardIds = ["V01"];
    },
  });
  const hostId = context.host.session.playerId;
  context.getBoard().positions[hostId] = "living-room";
  const target = currentRoomShadow(context, 1);
  placeTile(context, "ST-DIARY-02", target);

  const resolved = resolveGogglesPeek(
    context,
    target,
    "same-room-diary",
  );
  assert.equal(resolved.you.role, "hakobito");
  assert.deepEqual(context.getStory().diaryTiles, ["ST-DIARY-02"]);
  assert.equal(context.getStory().infraredGoggles.status, "faceup");
  assert.equal(resolved.pendingInfraredReward, null);
  assert.deepEqual(context.getStory().unusedVisitorItemCardIds, ["V01"]);
  assert.ok(context.getStory().hakobitoByPlayer[hostId]);
  assert.equal(
    Object.values(context.getStory().hakobitoByPlayer).length,
    1,
  );
  assert.equal(resolved.lastPublicEnemyReveal?.sourceCardId, "V13");
  assert.equal(resolved.lastPublicEnemyReveal?.tile.id, "ST-HAKO-01");
  assert.equal(
    context.getStory().tileFaceUp["ST-HAKO-01"] ?? false,
    false,
  );
  const otherView = context.rooms.getSnapshot(
    ROOM_CODE,
    context.second.session.playerId,
  );
  assert.deepEqual(
    otherView.lastPublicEnemyReveal,
    resolved.lastPublicEnemyReveal,
  );
  assert.equal(otherView.pendingInfraredReward, null);
  assert.equal(JSON.stringify(otherView).includes("V01"), false);
  assert.equal(
    resolved.log.some((line) => line.includes("发现了敌人板块")),
    false,
  );
  const duplicate = context.rooms.performAction(
    ROOM_CODE,
    hostId,
    {
      type: "visitor.action.resolve",
      actionId: "v13-resolve-same-room-diary",
    },
  );
  assert.equal(duplicate.duplicate, true);
  assert.deepEqual(
    duplicate.snapshot.lastPublicEnemyReveal,
    resolved.lastPublicEnemyReveal,
  );
  assert.equal(
    duplicate.snapshot.log.filter((line) =>
      line.includes("箱女公开 ST-HAKO-01"),
    ).length,
    resolved.log.filter((line) =>
      line.includes("箱女公开 ST-HAKO-01"),
    ).length,
  );
});

test("same-room V13 with Diary and Hakobito reveals Diary and kills once", () => {
  const context = createV13Room({
    mutate: (board, story) => {
      moveHakoToRoom({ board, story }, "living-room");
      story.unusedVisitorItemCardIds = ["V01"];
    },
  });
  const hostId = context.host.session.playerId;
  context.getBoard().positions[hostId] = "living-room";
  const target = currentRoomShadow(context, 1);
  placeTile(context, "ST-DIARY-04", target);
  context.getStory().slots[target] = [
    "ST-DIARY-04",
    "ST-HAKOBITO-02",
    "ST-ITEM-05",
  ];

  const resolved = resolveGogglesPeek(
    context,
    target,
    "same-room-diary-hakobito",
  );
  assert.equal(resolved.you.role, "hakobito");
  assert.deepEqual(context.getStory().diaryTiles, ["ST-DIARY-04"]);
  assert.equal(context.getStory().infraredGoggles.status, "faceup");
  assert.equal(resolved.pendingInfraredReward, null);
  assert.equal(resolved.pendingPeek, null);
  assert.equal(
    Object.values(context.getStory().hakobitoByPlayer).length,
    1,
  );
  assert.ok(context.getStory().hakobitoByPlayer[hostId]);
  assert.equal(resolved.lastPublicEnemyReveal?.sourceCardId, "V13");
});

test("a facedown V13 cannot be selected for a later Peek", () => {
  const context = createV13Room({
    mutate: (_board, story) => {
      story.infraredGoggles.status = "facedown";
    },
  });
  const shadowId = currentRoomShadow(context);
  placeTile(context, "ST-ITEM-05", shadowId);
  enterMainAction(context, "facedown");
  assert.throws(
    () => declarePeek(context, shadowId, true, "v13-facedown-reuse"),
    ruleError("INFRARED_GOGGLES_NOT_USABLE"),
  );
  assert.equal(context.getStory().infraredGoggles.status, "facedown");
});

test("an empty unused pool lets a V13 Diary Peek finish without a reward step", () => {
  const context = createV13Room();
  const shadowId = currentRoomShadow(context);
  placeTile(context, "ST-DIARY-02", shadowId);

  const resolved = resolveGogglesPeek(context, shadowId, "empty-pool");
  assert.equal(resolved.pendingInfraredReward, null);
  assert.equal(context.getStory().infraredGoggles.status, "facedown");
  assert.deepEqual(context.getStory().diaryTiles, ["ST-DIARY-02"]);
  assert.deepEqual(context.getStory().slots[shadowId], []);
  assert.equal(resolved.pendingReplacement?.totalSteps, 1);
});

test("a Diary Peek exposes only the legal unused pool to the V13 user", () => {
  const context = createV13Room({
    mutate: (_board, story) => {
      story.unusedVisitorItemCardIds = ["V01", "V04"];
    },
  });
  const hostId = context.host.session.playerId;
  const secondId = context.second.session.playerId;
  const shadowId = currentRoomShadow(context);
  placeTile(context, "ST-DIARY-03", shadowId);

  const resolved = resolveGogglesPeek(context, shadowId, "diary");
  const pending = resolved.pendingInfraredReward;
  assert.ok(pending);
  assert.deepEqual(
    pending.candidates.map((card) => card.id),
    ["V01", "V04"],
  );
  assert.equal(pending.candidates[1]?.officialName, null);
  assert.deepEqual(resolved.game?.allowedActions, [
    "visitor.item.takeUnused",
    "visitor.item.declineUnused",
  ]);
  assert.equal(
    context.rooms.getSnapshot(ROOM_CODE, secondId).pendingInfraredReward,
    null,
  );
  assert.equal(
    JSON.stringify(
      context.rooms.getSnapshot(ROOM_CODE, secondId),
    ).includes("V01"),
    false,
  );
  const pendingReconnect = context.rooms.reconnect(
    {
      roomCode: ROOM_CODE,
      playerId: hostId,
      reconnectToken: context.host.session.reconnectToken,
    },
    "v13-pending-reconnected",
  );
  assert.equal(
    pendingReconnect.snapshot.pendingInfraredReward?.pendingPeekId,
    pending.pendingPeekId,
  );

  assert.throws(
    () =>
      context.rooms.performAction(ROOM_CODE, hostId, {
        type: "visitor.item.takeUnused",
        pendingPeekId: pending.pendingPeekId,
        cardId: "V08",
        actionId: "v13-invalid-claim",
      }),
    ruleError("INFRARED_REWARD_CARD_NOT_AVAILABLE"),
  );
  assert.deepEqual(context.getStory().unusedVisitorItemCardIds, [
    "V01",
    "V04",
  ]);
  assert.ok(context.getStory().pendingInfraredReward);

  const claimed = context.rooms.performAction(
    ROOM_CODE,
    hostId,
    {
      type: "visitor.item.takeUnused",
      pendingPeekId: pending.pendingPeekId,
      cardId: "V01",
      actionId: "v13-claim-v01",
    },
  );
  assert.equal(claimed.snapshot.pendingInfraredReward, null);
  assert.deepEqual(context.getStory().unusedVisitorItemCardIds, ["V04"]);
  assert.deepEqual(context.getStory().visitorItemCards[hostId], [
    "V13",
    "V01",
  ]);
  assert.equal(context.getStory().infraredGoggles.status, "facedown");

  const duplicate = context.rooms.performAction(
    ROOM_CODE,
    hostId,
    {
      type: "visitor.item.takeUnused",
      pendingPeekId: pending.pendingPeekId,
      cardId: "V01",
      actionId: "v13-claim-v01",
    },
  );
  assert.equal(duplicate.duplicate, true);
  assert.deepEqual(context.getStory().unusedVisitorItemCardIds, ["V04"]);
  assert.throws(
    () =>
      context.rooms.performAction(ROOM_CODE, hostId, {
        type: "visitor.item.takeUnused",
        pendingPeekId: pending.pendingPeekId,
        cardId: "V04",
        actionId: "v13-claim-v01",
      }),
    ruleError("ACTION_ID_CONFLICT"),
  );

  const reconnected = context.rooms.reconnect(
    {
      roomCode: ROOM_CODE,
      playerId: hostId,
      reconnectToken: context.host.session.reconnectToken,
    },
    "v13-reconnected",
  );
  assert.deepEqual(
    reconnected.snapshot.yourVisitorItemCards.map((card) => card.id),
    ["V13", "V01"],
  );
  assert.equal(reconnected.snapshot.infraredGoggles?.status, "facedown");
});

test("multiple Diary in one Shadow reveal together but grant only one card", () => {
  const context = createV13Room({
    mutate: (_board, story) => {
      story.unusedVisitorItemCardIds = ["V01"];
    },
  });
  const hostId = context.host.session.playerId;
  const shadowId = currentRoomShadow(context);
  for (const tileId of ["ST-DIARY-09", "ST-DIARY-10"]) {
    detachTile(context.getStory(), tileId);
  }
  context.getStory().slots[shadowId] = [
    "ST-DIARY-09",
    "ST-DIARY-10",
  ];

  const resolved = resolveGogglesPeek(
    context,
    shadowId,
    "multi-diary",
  );
  assert.deepEqual(context.getStory().diaryTiles, [
    "ST-DIARY-09",
    "ST-DIARY-10",
  ]);
  assert.equal(resolved.pendingInfraredReward?.candidates.length, 1);
  const pending = resolved.pendingInfraredReward;
  assert.ok(pending);
  context.rooms.performAction(ROOM_CODE, hostId, {
    type: "visitor.item.takeUnused",
    pendingPeekId: pending.pendingPeekId,
    cardId: "V01",
    actionId: "v13-multi-diary-claim",
  });
  assert.deepEqual(context.getStory().unusedVisitorItemCardIds, []);
  assert.deepEqual(context.getStory().visitorItemCards[hostId], [
    "V13",
    "V01",
  ]);
});

test("the V13 owner may decline the one-card reward without changing the pool", () => {
  const context = createV13Room({
    mutate: (_board, story) => {
      story.unusedVisitorItemCardIds = ["V01"];
    },
  });
  const hostId = context.host.session.playerId;
  const shadowId = currentRoomShadow(context);
  placeTile(context, "ST-DIARY-04", shadowId);

  const pending = resolveGogglesPeek(
    context,
    shadowId,
    "decline",
  ).pendingInfraredReward;
  assert.ok(pending);
  const declined = context.rooms.performAction(
    ROOM_CODE,
    hostId,
    {
      type: "visitor.item.declineUnused",
      pendingPeekId: pending.pendingPeekId,
      actionId: "v13-decline-reward",
    },
  );
  assert.equal(declined.snapshot.pendingInfraredReward, null);
  assert.deepEqual(context.getStory().unusedVisitorItemCardIds, ["V01"]);
  assert.deepEqual(context.getStory().visitorItemCards[hostId], ["V13"]);
});

test("P06 forced Peek can use V13 and completes one reward before ending", () => {
  const context = createV13Room({
    setLeft: "P06",
    mutate: (_board, story) => {
      story.unusedVisitorItemCardIds = ["V01"];
    },
  });
  const shadowId = currentRoomShadow(context);
  placeTile(context, "ST-DIARY-05", shadowId);
  enterMainAction(context, "p06");
  declarePeek(
    context,
    shadowId,
    false,
    "v13-p06-original",
  );
  context.rooms.performAction(
    ROOM_CODE,
    context.hako.session.playerId,
    {
      type: "power.p06.interrupt",
      actionId: "v13-p06-interrupt",
    },
  );
  const forced = context.rooms.performAction(
    ROOM_CODE,
    context.host.session.playerId,
    {
      type: "power.p06.peek",
      shadowId,
      useInfraredGoggles: true,
      actionId: "v13-p06-forced-peek",
    },
  ).snapshot;
  assert.equal(forced.forcedPeek?.status, "pending");
  assert.equal(forced.infraredGoggles?.status, "facedown");
  const pending = forced.pendingInfraredReward;
  assert.ok(pending);

  const completed = context.rooms.performAction(
    ROOM_CODE,
    context.host.session.playerId,
    {
      type: "visitor.item.takeUnused",
      pendingPeekId: pending.pendingPeekId,
      cardId: "V01",
      actionId: "v13-p06-claim",
    },
  ).snapshot;
  assert.equal(completed.pendingInfraredReward, null);
  assert.equal(completed.forcedPeek?.status, "pending");
  assert.equal(completed.board?.mainActionUsed, true);
  assert.equal(completed.pendingReplacement?.totalSteps, 1);
  const fullyResolved = context.rooms.performAction(
    ROOM_CODE,
    context.host.session.playerId,
    {
      type: "peek.replacement.choose",
      pendingReplacementId:
        completed.pendingReplacement?.pendingReplacementId ?? "",
      choice: { kind: "none" },
      actionId: "v13-p06-replacement",
    },
  ).snapshot;
  assert.equal(fullyResolved.forcedPeek?.status, "resolved");
  assert.equal(fullyResolved.pendingReplacement, null);
});

test("P06 forced Peek uses same-room V13 Diary death without a reward", () => {
  const context = createV13Room({
    setLeft: "P06",
    mutate: (board, story) => {
      moveHakoToRoom({ board, story }, "living-room");
      story.unusedVisitorItemCardIds = ["V01"];
    },
  });
  const hostId = context.host.session.playerId;
  context.getBoard().positions[hostId] = "living-room";
  const target = currentRoomShadow(context, 1);
  placeTile(context, "ST-DIARY-05", target);
  enterMainAction(context, "p06-same-room");
  declarePeek(
    context,
    target,
    false,
    "v13-p06-same-room-original",
  );
  context.rooms.performAction(
    ROOM_CODE,
    context.hako.session.playerId,
    {
      type: "power.p06.interrupt",
      actionId: "v13-p06-same-room-interrupt",
    },
  );
  const forced = context.rooms.performAction(
    ROOM_CODE,
    hostId,
    {
      type: "power.p06.peek",
      shadowId: target,
      useInfraredGoggles: true,
      actionId: "v13-p06-same-room-forced",
    },
  ).snapshot;
  assert.equal(forced.you.role, "hakobito");
  assert.deepEqual(context.getStory().diaryTiles, ["ST-DIARY-05"]);
  assert.equal(context.getStory().infraredGoggles.status, "faceup");
  assert.equal(forced.pendingInfraredReward, null);
  assert.deepEqual(context.getStory().unusedVisitorItemCardIds, ["V01"]);
  assert.equal(forced.lastPublicEnemyReveal?.sourceCardId, "V13");
  assert.equal(
    Object.values(context.getStory().hakobitoByPlayer).length,
    1,
  );
});

test("P07 can steal a faceup V13 before the Peek and cancels the effect", () => {
  const context = createV13Room({
    setLeft: "P07",
    mutate: (_board, story) => {
      story.unusedVisitorItemCardIds = ["V01"];
    },
  });
  const hostId = context.host.session.playerId;
  const shadowId = currentRoomShadow(context);
  placeTile(context, "ST-DIARY-06", shadowId);
  enterMainAction(context, "p07");
  declarePeek(context, shadowId, true, "v13-p07-declare");
  context.rooms.performAction(
    ROOM_CODE,
    context.hako.session.playerId,
    {
      type: "power.p07.stealVisitorItem",
      cardId: "V13",
      actionId: "v13-p07-steal",
    },
  );
  assert.equal(
    context.getStory().visitorItemCards[hostId]?.includes("V13"),
    false,
  );
  const stolen = context.getStory().hakoStolenItem;
  assert.equal(
    stolen?.kind === "visitor-item" ? stolen.cardId : null,
    "V13",
  );
  assert.equal(context.getStory().infraredGoggles.status, "faceup");
  assert.deepEqual(context.getStory().diaryTiles, []);
  const view = context.rooms.getSnapshot(
    ROOM_CODE,
    context.hako.session.playerId,
  );
  assert.equal(view.infraredGoggles?.ownerPlayerName, "箱女");
  assert.equal(
    context.rooms.getSnapshot(
      ROOM_CODE,
      context.host.session.playerId,
    ).infraredGoggles?.status,
    "faceup",
  );
  assert.equal(
    context.rooms.getSnapshot(
      ROOM_CODE,
      context.second.session.playerId,
    ).infraredGoggles,
    null,
  );
  assert.equal(view.lastPublicEnemyReveal, null);
  assert.equal(view.hakoStolenItem?.kind, "visitor-item");
  if (view.hakoStolenItem?.kind === "visitor-item") {
    assert.equal(view.hakoStolenItem.faceUp, true);
  }
});

test("P07 preserves a facedown V13 when it is stolen", () => {
  const context = createV13Room({
    setLeft: "P07",
    mutate: (_board, story) => {
      story.infraredGoggles.status = "facedown";
    },
  });
  const shadowId = currentRoomShadow(context);
  placeTile(context, "ST-ITEM-05", shadowId);
  enterMainAction(context, "p07-facedown");
  declarePeek(context, shadowId, false, "v13-p07-facedown-declare");
  context.rooms.performAction(
    ROOM_CODE,
    context.hako.session.playerId,
    {
      type: "power.p07.stealVisitorItem",
      cardId: "V13",
      actionId: "v13-p07-facedown-steal",
    },
  );
  const view = context.rooms.getSnapshot(
    ROOM_CODE,
    context.hako.session.playerId,
  );
  assert.equal(view.infraredGoggles?.status, "facedown");
  if (view.hakoStolenItem?.kind === "visitor-item") {
    assert.equal(view.hakoStolenItem.faceUp, false);
  }
});

test("Hako Onna in the target stack reveals Diary, kills, and grants no V13 reward", () => {
  const context = createV13Room();
  const board = context.getBoard();
  const story = context.getStory();
  moveHakoToRoom({ board, story }, "1f-hall");
  const shadowId = currentRoomShadow(context);
  detachTile(story, "ST-DIARY-07");
  story.slots[shadowId] = [
    ...(story.slots[shadowId] ?? []),
    "ST-DIARY-07",
  ];

  const resolved = resolveGogglesPeek(
    context,
    shadowId,
    "same-room",
  );
  assert.equal(resolved.pendingInfraredReward, null);
  assert.equal(story.diaryTiles.includes("ST-DIARY-07"), true);
  assert.ok(story.slots[shadowId]?.includes("ST-HAKO-01"));
  assert.equal(story.slots[shadowId]?.includes("ST-DIARY-07"), false);
  assert.match(
    story.slots[shadowId]?.find((tileId) => tileId.startsWith("ST-EMPTY-")) ??
      "",
    /^ST-EMPTY-/,
  );
  assert.equal(
    Object.values(story.visitorItemCards)
      .flat()
      .includes("V13"),
    false,
  );
  assert.equal(resolved.infraredGoggles, null);
  assert.equal(resolved.lastPublicEnemyReveal?.sourceCardId, "V13");
  assert.equal(
    story.tileFaceUp["ST-HAKO-01"] ?? false,
    false,
  );
});

test("Safe, Secret Exit, Bones, and portable Peek do not create V13 rewards", () => {
  for (const tileId of [
    "ST-ITEM-03",
    "ST-ITEM-02",
    "ST-ITEM-01",
    "ST-ITEM-05",
  ]) {
    const context = createV13Room({
      mutate: (_board, story) => {
        story.unusedVisitorItemCardIds = ["V01"];
      },
    });
    const shadowId = currentRoomShadow(context);
    placeTile(context, tileId, shadowId);
    if (tileId === "ST-ITEM-03") {
      context.getStory().safeShadowId = shadowId;
    }
    const resolved = resolveGogglesPeek(
      context,
      shadowId,
      `non-diary-${tileId}`,
    );
    assert.equal(resolved.pendingInfraredReward, null, tileId);
    assert.deepEqual(
      context.getStory().unusedVisitorItemCardIds,
      ["V01"],
      tileId,
    );
    assert.equal(
      context.getStory().infraredGoggles.status,
      "facedown",
      tileId,
    );
  }
});

test("P10 Move-only rejects a declared V13 Peek without flipping it", () => {
  const context = createV13Room({ setLeft: "P10" });
  const hostId = context.host.session.playerId;
  const shadowId = currentRoomShadow(context);
  placeTile(context, "ST-DIARY-08", shadowId);
  const main = enterMainAction(context, "p10");
  const moveRoomId = main.board?.availableMoves.find(
    (roomId) => roomId !== "living-room",
  );
  assert.ok(moveRoomId);
  context.rooms.performAction(ROOM_CODE, hostId, {
    type: "visitor.action.declare",
    action: {
      type: "move",
      roomId: moveRoomId,
    },
    actionId: "v13-p10-move",
  });
  context.rooms.performAction(
    ROOM_CODE,
    context.hako.session.playerId,
    {
      type: "power.p10.interrupt",
      actionId: "v13-p10-interrupt",
    },
  );
  assert.throws(
    () => declarePeek(context, shadowId, true, "v13-p10-peek"),
    ruleError("P10_MOVE_ONLY"),
  );
  assert.equal(context.getStory().infraredGoggles.status, "faceup");
  assert.deepEqual(context.getStory().diaryTiles, []);
});

test("the unused pool accepts only Visitor Item card IDs and stays disjoint", () => {
  const storyTileContext = createV13Room({
    mutate: (_board, story) => {
      story.unusedVisitorItemCardIds = ["ST-ITEM-05"];
    },
  });
  assert.throws(
    () => assertUniqueStoryObjectState(storyTileContext.getStory()),
    ruleError("UNKNOWN_VISITOR_ITEM_CARD"),
  );

  const powerContext = createV13Room({
    mutate: (_board, story) => {
      story.unusedVisitorItemCardIds = ["P06"];
    },
  });
  assert.throws(
    () => assertUniqueStoryObjectState(powerContext.getStory()),
    ruleError("UNKNOWN_VISITOR_ITEM_CARD"),
  );

  const duplicateContext = createV13Room({
    mutate: (_board, story) => {
      story.unusedVisitorItemCardIds = ["V13"];
    },
  });
  assert.throws(
    () => assertUniqueStoryObjectState(duplicateContext.getStory()),
    ruleError("DUPLICATE_VISITOR_ITEM_CARD_STATE"),
  );
});

test("Enemy plus Diary under V13 reveals Diary but never opens a reward", () => {
  const context = createV13Room({
    mutate: (board, story) => {
      story.unusedVisitorItemCardIds = ["V01"];
      const shadowId = board.shadowSlots.find(
        (slot) => slot.roomId === "1f-hall",
      )?.shadowId;
      assert.ok(shadowId);
      for (const tileId of ["ST-HAKO-01", "ST-DIARY-07"]) {
        detachTile(story, tileId);
      }
      story.slots[shadowId] = [
        "ST-HAKO-01",
        "ST-DIARY-07",
        "ST-ITEM-05",
      ];
    },
  });
  const shadowId = currentRoomShadow(context);
  const resolved = resolveGogglesPeek(
    context,
    shadowId,
    "enemy-diary-reward",
  );

  assert.deepEqual(context.getStory().diaryTiles, ["ST-DIARY-07"]);
  assert.equal(resolved.pendingInfraredReward, null);
  assert.equal(resolved.pendingPeek, null);
  assert.equal(resolved.infraredGoggles, null);
  assert.ok(context.getStory().hakobitoByPlayer[context.host.session.playerId]);
});

test("Safe, V13, and Portable resolve as one ordered Peek chain", () => {
  let shadowId = "";
  const context = createV13Room({
    mutate: (board, story) => {
      shadowId = board.shadowSlots.find(
        (slot) => slot.roomId === "1f-hall",
      )?.shadowId ?? "";
      assert.ok(shadowId);
      for (const tileId of [
        "ST-ITEM-03",
        "ST-DIARY-08",
        "ST-ITEM-05",
        "ST-COMBINATION-01",
      ]) {
        detachTile(story, tileId);
      }
      story.slots[shadowId] = [
        "ST-ITEM-03",
        "ST-DIARY-08",
        "ST-ITEM-05",
        "ST-COMBINATION-01",
      ];
      story.safeShadowId = shadowId;
      story.unusedVisitorItemCardIds = ["V01"];
    },
  });
  const hostId = context.host.session.playerId;
  const safePending = resolveGogglesPeek(
    context,
    shadowId,
    "safe-chain",
  );
  assert.ok(safePending.safeAttempt);
  assert.equal(safePending.pendingInfraredReward, null);
  assert.equal(safePending.pendingPeek, null);
  assert.deepEqual(context.getStory().diaryTiles, ["ST-DIARY-08"]);

  const combination = [...context.getStory().safeCombination];
  const safeResolved = context.rooms.performAction(
    ROOM_CODE,
    hostId,
    {
      type: "safe.attempt",
      shadowId,
      numbers: combination as [number, number, number],
      actionId: "v13-safe-chain-correct",
    },
  ).snapshot;
  const reward = safeResolved.pendingInfraredReward;
  assert.ok(reward);
  assert.deepEqual(reward.portableTileIds, [
    "ST-ITEM-05",
    "ST-COMBINATION-01",
  ]);
  assert.equal(safeResolved.pendingPeek, null);
  assert.deepEqual(
    context.getStory().carried[hostId]?.includes("ST-ITEM-04"),
    true,
  );

  const rewardResolved = context.rooms.performAction(
    ROOM_CODE,
    hostId,
    {
      type: "visitor.item.takeUnused",
      pendingPeekId: reward.pendingPeekId,
      cardId: "V01",
      actionId: "v13-safe-chain-reward",
    },
  ).snapshot;
  assert.equal(rewardResolved.pendingInfraredReward, null);
  assert.deepEqual(rewardResolved.pendingPeek?.portableTileIds, [
    "ST-ITEM-05",
    "ST-COMBINATION-01",
  ]);

  const portableResolved = context.rooms.performAction(
    ROOM_CODE,
    hostId,
    {
      type: "shadow.take",
      actionId: "v13-safe-chain-portable",
    },
  ).snapshot;
  assert.equal(portableResolved.pendingPeek, null);
  assert.equal(portableResolved.pendingReplacement?.totalSteps, 3);
  assert.deepEqual(
    context.getStory().carried[hostId]?.filter((tileId) =>
      ["ST-ITEM-05", "ST-COMBINATION-01"].includes(tileId),
    ),
    ["ST-ITEM-05", "ST-COMBINATION-01"],
  );
});

test("visitor victory under V13 suppresses both death and reward", () => {
  let shadowId = "";
  const context = createV13Room({
    mutate: (board, story) => {
      moveHakoToRoom({ board, story }, "1f-hall");
      shadowId = board.shadowSlots.find(
        (slot) => slot.roomId === "1f-hall",
      )?.shadowId ?? "";
      assert.ok(shadowId);
      for (const tileId of ["ST-HAKO-01", "ST-ITEM-02", "ST-DIARY-09"]) {
        detachTile(story, tileId);
      }
      story.slots[shadowId] = [
        "ST-HAKO-01",
        "ST-ITEM-02",
        "ST-DIARY-09",
      ];
      story.unusedVisitorItemCardIds = ["V01"];
    },
  });
  context.getStory().carried[context.host.session.playerId] = ["ST-ITEM-04"];
  const resolved = resolveGogglesPeek(
    context,
    shadowId,
    "victory-overrides",
  );

  assert.equal(resolved.game?.phase, "GAME_OVER");
  assert.equal(resolved.game?.winner, "visitors");
  assert.equal(resolved.game?.endReason, "visitors-escaped");
  assert.equal(resolved.pendingInfraredReward, null);
  assert.equal(context.getStory().infraredGoggles.status, "faceup");
  assert.equal(resolved.lastPublicEnemyReveal, null);
  assert.deepEqual(context.getStory().diaryTiles, ["ST-DIARY-09"]);
  assert.equal(
    Object.hasOwn(
      context.getStory().hakobitoByPlayer,
      context.host.session.playerId,
    ),
    false,
  );
});
