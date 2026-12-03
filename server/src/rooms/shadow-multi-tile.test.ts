import assert from "node:assert/strict";
import test from "node:test";

import {
  createStoryState,
  type StoryState,
} from "../game/story.ts";
import type { BoardState } from "../game/board.ts";
import { RoomManager } from "./room-manager.ts";

function createContext(
  mutate?: (board: BoardState, story: StoryState) => void,
) {
  let boardState: BoardState | null = null;
  let storyState: StoryState | null = null;
  const rooms = new RoomManager({
    roomCodeFactory: () => "TEST26",
    shuffleCards: (values) => [...values],
    shuffleRooms: (tileIds) => [...tileIds],
    shuffleStoryTiles: <T>(values: T[]) => [...values],
    selectHakoOnna: (playerIds) => playerIds[2] ?? playerIds[0] ?? "",
    autoCompleteHakoStartSetup: true,
    autoCompleteVisitorItemSetup: true,
    allowLegacyUnannouncedVisitorActions: true,
    storyStateFactory: (board) => {
      const story = createStoryState(board, {
        shuffle: (values) => [...values],
      });
      mutate?.(board, story);
      boardState = board;
      storyState = story;
      return story;
    },
    now: () => 1_800_000_000_000,
  });
  const host = rooms.createRoom(
    { displayName: "房主", visitorItemPoolMode: "house-unused-pool" },
    "socket-1",
  );
  const second = rooms.joinRoom(
    { roomCode: "TEST26", displayName: "二号" },
    "socket-2",
  );
  const third = rooms.joinRoom(
    { roomCode: "TEST26", displayName: "三号" },
    "socket-3",
  );
  rooms.startGame("TEST26", host.session.playerId);
  const initial = rooms.getSnapshot("TEST26", host.session.playerId);
  const currentVisitorId = initial.game?.currentVisitorId;
  assert.ok(currentVisitorId);
  const current =
    [host, second].find(
      (session) => session.session.playerId === currentVisitorId,
    ) ?? host;
  rooms.performAction("TEST26", currentVisitorId, {
    type: "noise.flip",
    cardPosition: 0,
    actionId: "multi-noise-001",
  });
  assert.ok(boardState);
  assert.ok(storyState);
  return {
    rooms,
    host,
    second,
    third,
    current,
    currentVisitorId,
    getBoard: () => boardState as BoardState,
    getStory: () => storyState as StoryState,
  };
}

function hallShadowId(board: BoardState): string {
  const shadow = board.shadowSlots.find(
    (slot) => slot.roomId === "1f-hall",
  );
  assert.ok(shadow);
  return shadow.shadowId;
}

function legacyPeek(
  context: ReturnType<typeof createContext>,
  actionId: string,
) {
  const shadowId = hallShadowId(context.getBoard());
  context.rooms.performAction(
    "TEST26",
    context.currentVisitorId,
    {
      type: "shadow.peek",
      shadowId,
      actionId,
    },
  );
  return shadowId;
}

test("Safe plus multiple Portable advances only after a correct combination", () => {
  const context = createContext((_board, story) => {
    const shadowId =
      _board.shadowSlots.find((slot) => slot.roomId === "1f-hall")
        ?.shadowId;
    assert.ok(shadowId);
    story.slots[shadowId] = [
      "ST-ITEM-03",
      "ST-ITEM-05",
      "ST-ITEM-09",
    ];
    story.safeShadowId = shadowId;
    story.safeCombination = [1, 2, 3];
  });
  const shadowId = legacyPeek(context, "multi-safe-peek");
  assert.ok(context.getStory().pendingSafe);
  assert.equal(context.getStory().pendingPeek, null);
  const reconnected = context.rooms.reconnect(
    {
      roomCode: "TEST26",
      playerId: context.currentVisitorId,
      reconnectToken: context.current.session.reconnectToken,
    },
    "multi-safe-reconnected",
  );
  assert.equal(reconnected.snapshot.safeAttempt?.shadowId, shadowId);
  assert.deepEqual(
    reconnected.snapshot.lastPeek?.portableTileIds,
    ["ST-ITEM-05", "ST-ITEM-09"],
  );

  const resolved = context.rooms.performAction(
    "TEST26",
    context.currentVisitorId,
    {
      type: "safe.attempt",
      shadowId,
      numbers: [3, 1, 2],
      actionId: "multi-safe-correct",
    },
  );
  assert.equal(resolved.snapshot.pendingPeek?.portableTileIds.length, 2);
  assert.deepEqual(resolved.snapshot.pendingPeek?.portableTileIds, [
    "ST-ITEM-05",
    "ST-ITEM-09",
  ]);
  assert.equal(resolved.snapshot.lastPeek?.tiles.length, 3);
  assert.deepEqual(
    context.getStory().carried[context.currentVisitorId],
    ["ST-ITEM-04"],
  );
});

test("an incorrect Safe ends choices and leaves the Portable group untouched", () => {
  const context = createContext((board, story) => {
    const shadowId = hallShadowId(board);
    story.slots[shadowId] = ["ST-ITEM-03", "ST-ITEM-05"];
    story.safeShadowId = shadowId;
    story.safeCombination = [1, 2, 3];
  });
  const shadowId = legacyPeek(context, "multi-safe-wrong-peek");
  const wrong = context.rooms.performAction(
    "TEST26",
    context.currentVisitorId,
    {
      type: "safe.attempt",
      shadowId,
      numbers: [1, 2, 4],
      actionId: "multi-safe-wrong",
    },
  );
  assert.equal(wrong.snapshot.pendingPeek, null);
  assert.equal(wrong.snapshot.safeAttempt, null);
  assert.equal(wrong.snapshot.board?.mainActionUsed, true);
  assert.equal(
    context.getStory().slots[shadowId]?.includes("ST-ITEM-05"),
    true,
  );
  assert.equal(
    Object.values(context.getStory().carried).flat().includes("ST-ITEM-04"),
    false,
  );
});

test("Portable Peek is one atomic group with idempotent take and reconnect", () => {
  const context = createContext((board, story) => {
    const shadowId = hallShadowId(board);
    story.slots[shadowId] = ["ST-ITEM-05", "ST-COMBINATION-01"];
  });
  const shadowId = legacyPeek(context, "multi-portable-peek");
  const before = context.rooms.getSnapshot(
    "TEST26",
    context.currentVisitorId,
  );
  assert.deepEqual(before.pendingPeek?.portableTileIds, [
    "ST-ITEM-05",
    "ST-COMBINATION-01",
  ]);
  const otherId =
    context.second.session.playerId === context.currentVisitorId
      ? context.host.session.playerId
      : context.second.session.playerId;
  assert.equal(
    context.rooms.getSnapshot("TEST26", otherId).pendingPeek,
    null,
  );

  const reconnected = context.rooms.reconnect(
    {
      roomCode: "TEST26",
      playerId: context.currentVisitorId,
      reconnectToken: context.current.session.reconnectToken,
    },
    "multi-reconnect",
  );
  assert.deepEqual(
    reconnected.snapshot.pendingPeek?.portableTileIds,
    ["ST-ITEM-05", "ST-COMBINATION-01"],
  );

  const taken = context.rooms.performAction(
    "TEST26",
    context.currentVisitorId,
    {
      type: "shadow.take",
      actionId: "multi-take",
    },
  );
  assert.equal(taken.snapshot.pendingPeek, null);
  assert.deepEqual(
    context.getStory().carried[context.currentVisitorId],
    ["ST-ITEM-05", "ST-COMBINATION-01"],
  );
  assert.deepEqual(context.getStory().slots[shadowId], []);
  assert.equal(taken.snapshot.pendingReplacement?.totalSteps, 2);
  assert.equal(context.getStory().emptyTileIds.length, 24);
  const duplicate = context.rooms.performAction(
    "TEST26",
    context.currentVisitorId,
    {
      type: "shadow.take",
      actionId: "multi-take",
    },
  );
  assert.equal(duplicate.duplicate, true);
  const firstReplacement = context.rooms.performAction(
    "TEST26",
    context.currentVisitorId,
    {
      type: "peek.replacement.choose",
      pendingReplacementId:
        taken.snapshot.pendingReplacement?.pendingReplacementId ?? "",
      choice: { kind: "empty" },
      actionId: "multi-replacement-1",
    },
  ).snapshot;
  assert.equal(firstReplacement.pendingReplacement?.currentStep, 2);
  assert.equal(context.getStory().emptyTileIds.length, 23);
});

test("Enemy plus Diary reveals Diary, kills once, and creates one Hakobito", () => {
  const context = createContext((board, story) => {
    const shadowId = hallShadowId(board);
    story.slots[shadowId] = [
      "ST-HAKO-01",
      "ST-HAKOBITO-01",
      "ST-HAKOBITO-02",
      "ST-DIARY-06",
      "ST-ITEM-05",
    ];
  });
  legacyPeek(context, "multi-enemy-diary");
  const peek = context.rooms.getSnapshot(
    "TEST26",
    context.currentVisitorId,
  ).lastPeek;
  assert.deepEqual(peek?.enemyTileIds, [
    "ST-HAKO-01",
    "ST-HAKOBITO-01",
    "ST-HAKOBITO-02",
  ]);
  const story = context.getStory();
  assert.deepEqual(story.diaryTiles, ["ST-DIARY-06"]);
  assert.equal(
    Object.hasOwn(story.hakobitoByPlayer, context.currentVisitorId),
    true,
  );
  assert.equal(Object.keys(story.hakobitoByPlayer).length, 1);
  assert.equal(story.pendingPeek, null);
  assert.equal(
    story.slots[hallShadowId(context.getBoard())]?.includes("ST-ITEM-05"),
    true,
  );
});

test("visitor victory wins over a collocated enemy without Hakobito", () => {
  const context = createContext((board, story) => {
    const shadowId = hallShadowId(board);
    story.slots[shadowId] = ["ST-ITEM-02", "ST-HAKO-01"];
  });
  // 上下文创建后才知道当前访客 ID，因此把 Key Ring 放入真正的调查者。
  context.getStory().carried[context.currentVisitorId] = ["ST-ITEM-04"];
  legacyPeek(context, "multi-win-priority");
  const snapshot = context.rooms.getSnapshot(
    "TEST26",
    context.currentVisitorId,
  );
  assert.equal(snapshot.game?.phase, "GAME_OVER");
  assert.equal(snapshot.game?.winner, "visitors");
  assert.equal(snapshot.game?.endReason, "visitors-escaped");
  assert.equal(
    Object.hasOwn(
      context.getStory().hakobitoByPlayer,
      context.currentVisitorId,
    ),
    false,
  );
  assert.throws(
    () =>
      context.rooms.performAction(
        "TEST26",
        context.currentVisitorId,
        {
          type: "shadow.take",
          actionId: "multi-after-game-over",
        },
      ),
    (error: unknown) =>
      error instanceof Error &&
      "code" in error &&
      error.code === "GAME_OVER",
  );
});
