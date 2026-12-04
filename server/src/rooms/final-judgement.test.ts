import assert from "node:assert/strict";
import test from "node:test";

import type { GameActionPayload } from "@hako/shared";

import type { BoardState } from "../game/board.ts";
import { createPowerState } from "../game/powers.ts";
import {
  createStoryState,
  evaluateVisitorVictoryPossibility,
  recordPermanentStoryTileRemovals,
  type StoryState,
} from "../game/story.ts";
import {
  RuleError,
  type NoiseGameState,
} from "../rules/noise.ts";
import { RoomManager } from "./room-manager.ts";

const ROOM_CODE = "FINAL2";

function ruleError(code: string) {
  return (error: unknown) =>
    error instanceof RuleError && error.code === code;
}

function createFinalRoom() {
  let boardState: BoardState | null = null;
  let storyState: StoryState | null = null;
  let gameState: NoiseGameState | null = null;
  const rooms = new RoomManager({
    roomCodeFactory: () => ROOM_CODE,
    shuffleCards: (values) => [...values],
    shuffleRooms: (tileIds) => [...tileIds],
    shuffleStoryTiles: <T>(values: T[]) => [...values],
    shufflePowers: <T>(values: T[]) => [...values],
    selectHakoOnna: (playerIds) => playerIds[3] ?? playerIds.at(-1) ?? "",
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
      return createPowerState({
        shuffle: (values) => [...values],
      });
    },
    gameStateFixture: ({ game }) => {
      gameState = game;
    },
    now: () => 1_800_002_000_000,
  });
  const host = rooms.createRoom(
    { displayName: "访客甲", visitorItemPoolMode: "standard" },
    "final-a",
  );
  const second = rooms.joinRoom(
    { roomCode: ROOM_CODE, displayName: "访客乙" },
    "final-b",
  );
  const third = rooms.joinRoom(
    { roomCode: ROOM_CODE, displayName: "访客丙" },
    "final-c",
  );
  const hako = rooms.joinRoom(
    { roomCode: ROOM_CODE, displayName: "箱女" },
    "final-d",
  );
  rooms.startGame(ROOM_CODE, host.session.playerId);
  assert.ok(boardState);
  assert.ok(storyState);
  assert.ok(gameState);
  return {
    rooms,
    host,
    second,
    third,
    hako,
    board: boardState as BoardState,
    story: storyState as StoryState,
    game: gameState as NoiseGameState,
  };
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
  for (const hakobito of Object.values(story.hakobitoByPlayer)) {
    hakobito.locationTiles = hakobito.locationTiles.filter(
      (entry) => entry.tileId !== tileId,
    );
  }
  if (
    story.hakoStolenItem?.kind === "story-tile" &&
    story.hakoStolenItem.tileId === tileId
  ) {
    story.hakoStolenItem = null;
  }
  if (tileId === "ST-ITEM-02") {
    // Secret Exit 没有独立位置字段。
  }
  if (tileId === "ST-ITEM-03") {
    story.safeShadowId = null;
  }
  if (tileId === "ST-ITEM-01") {
    story.bonesShadowId = null;
  }
}

function markRemoved(story: StoryState, tileIds: string[]): void {
  for (const tileId of tileIds) {
    detachTile(story, tileId);
  }
  recordPermanentStoryTileRemovals(
    story,
    tileIds.map(() => ({
      reason: "dangerous-target" as const,
      playerId: null,
      actionId: null,
      turnId: null,
      gameRound: 1,
    })),
    tileIds,
  );
}

function perform(
  context: ReturnType<typeof createFinalRoom>,
  playerId: string,
  action: GameActionPayload,
) {
  return context.rooms.performAction(ROOM_CODE, playerId, action);
}

function continueWithoutInterrupt(
  context: ReturnType<typeof createFinalRoom>,
  suffix: string,
) {
  const current = context.rooms.getSnapshot(
    ROOM_CODE,
    context.hako.session.playerId,
  );
  if (current.game?.phase !== "P06_INTERRUPT_WINDOW") {
    return current;
  }
  return perform(context, context.hako.session.playerId, {
    type: "power.p06.decline",
    actionId: `final-${suffix}-decline`,
  }).snapshot;
}

function startSurrender(
  context: ReturnType<typeof createFinalRoom>,
  playerId: string,
  suffix: string,
) {
  return perform(context, playerId, {
    type: "visitor.surrender.start",
    actionId: `surrender-start-${suffix}`,
  });
}

function approve(
  context: ReturnType<typeof createFinalRoom>,
  playerId: string,
  requestId: string,
  suffix: string,
) {
  return perform(context, playerId, {
    type: "visitor.surrender.approve",
    requestId,
    actionId: `surrender-approve-${suffix}`,
  });
}

function enterMainAction(context: ReturnType<typeof createFinalRoom>) {
  const card = context.rooms
    .getSnapshot(ROOM_CODE, context.game.visitorOrder[context.game.currentVisitorIndex]!)
    .game?.noise.cards.find((candidate) => candidate.status === "face-down");
  assert.ok(card);
  const visitorId =
    context.game.visitorOrder[context.game.currentVisitorIndex];
  assert.ok(visitorId);
  return perform(context, visitorId, {
    type: "noise.flip",
    cardPosition: card.position,
    actionId: `final-noise-${String(context.game.visitorTurnSerial)}`,
  }).snapshot;
}

function detachHako(context: ReturnType<typeof createFinalRoom>): void {
  detachTile(context.story, "ST-HAKO-01");
}

function placeHako(
  context: ReturnType<typeof createFinalRoom>,
  roomId: string,
): string {
  detachHako(context);
  const slot = context.board.shadowSlots.find(
    (candidate) => candidate.roomId === roomId,
  );
  assert.ok(slot);
  context.story.slots[slot.shadowId] = [
    ...(context.story.slots[slot.shadowId] ?? []),
    "ST-HAKO-01",
  ];
  context.story.hakoShadowId = slot.shadowId;
  context.board.hakoRoomId = roomId;
  return slot.shadowId;
}

function forcePeekWin(
  context: ReturnType<typeof createFinalRoom>,
): void {
  const currentId = context.game.visitorOrder[context.game.currentVisitorIndex];
  assert.ok(currentId);
  const currentRoom = context.board.positions[currentId];
  assert.ok(currentRoom);
  const slot = context.board.shadowSlots.find(
    (candidate) =>
      candidate.roomId === currentRoom &&
      candidate.shadowId !== context.story.hakoShadowId,
  );
  assert.ok(slot);
  for (const tileId of context.story.slots[slot.shadowId] ?? []) {
    detachTile(context.story, tileId);
  }
  detachTile(context.story, "ST-ITEM-02");
  context.story.slots[slot.shadowId] = [
    "ST-ITEM-02",
  ];
  context.story.carried[currentId] = [
    ...(context.story.carried[currentId] ?? []),
    "ST-ITEM-04",
  ];
  enterMainAction(context);
  perform(context, currentId, {
    type: "visitor.action.declare",
    action: { type: "peek", shadowId: slot.shadowId },
    actionId: "final-win-declare",
  });
  continueWithoutInterrupt(context, "win");
  const resolved = perform(context, currentId, {
    type: "visitor.action.resolve",
    actionId: "final-win-resolve",
  });
  assert.equal(
    resolved.snapshot.lastPeek?.outcome,
    "visitors-win",
    JSON.stringify({
      phase: resolved.snapshot.game?.phase,
      lastPeek: resolved.snapshot.lastPeek,
      carried: context.story.carried[currentId],
      slot: context.story.slots[slot.shadowId],
    }),
  );
}

function killCurrentVisitor(
  context: ReturnType<typeof createFinalRoom>,
): void {
  const currentId = context.game.visitorOrder[context.game.currentVisitorIndex];
  assert.ok(currentId);
  const currentRoom = context.board.positions[currentId];
  assert.ok(currentRoom);
  const hakoShadowId = placeHako(context, currentRoom);
  enterMainAction(context);
  perform(context, currentId, {
    type: "visitor.action.declare",
    action: { type: "peek", shadowId: hakoShadowId },
    actionId: "final-death-declare",
  });
  continueWithoutInterrupt(context, "death");
  perform(context, currentId, {
    type: "visitor.action.resolve",
    actionId: "final-death-resolve",
  });
}

test("three visitor victory routes remain possible in a normal game", () => {
  const context = createFinalRoom();
  const possibility = evaluateVisitorVictoryPossibility(
    context.story,
    context.board,
    context.game,
  );
  assert.deepEqual(possibility, {
    escapePossible: true,
    defeatPossible: true,
    giveRestPossible: true,
    cause: null,
  });
});

test("removing only Secret Exit, Key Ring, or an unopened Safe disables Escape only", () => {
  for (const tileId of ["ST-ITEM-02", "ST-ITEM-04", "ST-ITEM-03"]) {
    const context = createFinalRoom();
    markRemoved(context.story, [tileId]);
    const possibility = evaluateVisitorVictoryPossibility(
      context.story,
      context.board,
      context.game,
    );
    assert.equal(possibility.escapePossible, false);
    assert.equal(possibility.defeatPossible, true);
    assert.equal(possibility.giveRestPossible, true);
    assert.equal(possibility.cause, null);
  }
});

test("an already opened Safe may be removed after Key Ring is acquired", () => {
  const context = createFinalRoom();
  context.story.safeOpened = true;
  markRemoved(context.story, ["ST-ITEM-03"]);
  const possibility = evaluateVisitorVictoryPossibility(
    context.story,
    context.board,
    context.game,
  );
  assert.equal(possibility.escapePossible, true);
});

test("the real weakness item, Doll Mary, and Bones each disable only their route", () => {
  const weakness = createFinalRoom();
  weakness.story.weaknessTileId = "ST-WEAKNESS-02";
  markRemoved(weakness.story, ["ST-ITEM-09"]);
  assert.deepEqual(
    evaluateVisitorVictoryPossibility(
      weakness.story,
      weakness.board,
      weakness.game,
    ),
    {
      escapePossible: true,
      defeatPossible: false,
      giveRestPossible: true,
      cause: null,
    },
  );

  for (const tileId of ["ST-ITEM-05", "ST-ITEM-01"]) {
    const context = createFinalRoom();
    markRemoved(context.story, [tileId]);
    const possibility = evaluateVisitorVictoryPossibility(
      context.story,
      context.board,
      context.game,
    );
    assert.equal(possibility.escapePossible, true);
    assert.equal(possibility.defeatPossible, true);
    assert.equal(possibility.giveRestPossible, false);
    assert.equal(possibility.cause, null);
  }
});

test("LOCATION, STOLEN ITEMS, Shadow, and not-yet-acquired areas are not permanent loss", () => {
  const context = createFinalRoom();
  context.story.locationTiles = [
    { tileId: "ST-ITEM-02", faceUp: false },
  ];
  context.story.hakoStolenItem = {
    kind: "story-tile",
    tileId: "ST-ITEM-04",
    faceUp: false,
  };
  const possibility = evaluateVisitorVictoryPossibility(
    context.story,
    context.board,
    context.game,
  );
  assert.equal(possibility.cause, null);
  assert.equal(possibility.escapePossible, true);
});

test("all three permanently failed routes end the game after a normal server action", () => {
  const context = createFinalRoom();
  context.story.weaknessTileId = "ST-WEAKNESS-03";
  markRemoved(context.story, [
    "ST-ITEM-02",
    "ST-ITEM-04",
    "ST-ITEM-10",
    "ST-ITEM-05",
    "ST-ITEM-01",
  ]);
  const currentId =
    context.game.visitorOrder[context.game.currentVisitorIndex];
  assert.ok(currentId);
  const card = context.rooms
    .getSnapshot(ROOM_CODE, currentId)
    .game?.noise.cards.find((candidate) => candidate.status === "face-down");
  assert.ok(card);
  const result = perform(context, currentId, {
    type: "noise.flip",
    cardPosition: card.position,
    actionId: "final-inevitable-action",
  });
  assert.equal(result.snapshot.game?.phase, "GAME_OVER");
  assert.equal(result.snapshot.game?.winner, "hako-onna");
  assert.equal(
    result.snapshot.game?.endReason,
    "visitors-no-longer-can-win",
  );
  assert.ok(
    result.snapshot.log.some((line) =>
      line.includes("箱子已经不可能被击败、访客无法逃脱且无法让箱女安息"),
    ),
  );
  assert.throws(
    () =>
      perform(context, currentId, {
        type: "visitor.surrender.start",
        actionId: "final-after-game-over",
      }),
    ruleError("GAME_OVER"),
  );
});

test("a dangerous item that performs the final permanent removal triggers inevitable", () => {
  const context = createFinalRoom();
  context.story.weaknessTileId = "ST-WEAKNESS-02";
  markRemoved(context.story, [
    "ST-ITEM-02",
    "ST-ITEM-04",
    "ST-ITEM-09",
  ]);
  const hostId = context.host.session.playerId;
  const currentRoom = context.board.positions[hostId];
  assert.ok(currentRoom);
  placeHako(context, currentRoom === "basement" ? "1f-hall" : "basement");
  const target = context.board.shadowSlots.find(
    (slot) => slot.roomId === currentRoom,
  );
  assert.ok(target);
  detachTile(context.story, "ST-ITEM-05");
  detachTile(context.story, "ST-ITEM-01");
  context.story.slots[target.shadowId] = ["ST-ITEM-05", "ST-ITEM-01"];
  context.story.carried[hostId] = ["ST-ITEM-08"];
  const main = enterMainAction(context);
  assert.notEqual(
    main.game?.phase,
    "GAME_OVER",
    JSON.stringify(
      evaluateVisitorVictoryPossibility(
        context.story,
        context.board,
        context.game,
      ),
    ),
  );
  perform(context, hostId, {
    type: "visitor.action.declare",
    action: {
      type: "useItem",
      itemId: "ST-ITEM-08",
      shadowId: target.shadowId,
    },
    actionId: "final-danger-declare",
  });
  continueWithoutInterrupt(context, "danger");
  const ended = perform(context, hostId, {
    type: "visitor.action.resolve",
    actionId: "final-danger-resolve",
  });
  assert.equal(ended.snapshot.game?.phase, "GAME_OVER");
  assert.equal(
    ended.snapshot.game?.endReason,
    "visitors-no-longer-can-win",
  );
  assert.equal(
    context.story.permanentRemovals.some(
      (record) => record.tileId === "ST-ITEM-01",
    ),
    true,
  );
});

test("surrender starts with the initiator approved and exposes every required player", () => {
  const context = createFinalRoom();
  const started = startSurrender(
    context,
    context.host.session.playerId,
    "public",
  );
  const request = started.snapshot.visitorSurrender;
  assert.ok(request);
  assert.equal(request.initiatedByPlayerId, context.host.session.playerId);
  assert.equal(request.requiredPlayers.length, 3);
  assert.equal(
    request.requiredPlayers.find(
      (player) => player.playerId === context.host.session.playerId,
    )?.approved,
    true,
  );
  assert.deepEqual(request.awaitingPlayerIds.sort(), [
    context.second.session.playerId,
    context.third.session.playerId,
  ].sort());
  assert.equal(started.snapshot.canStartSurrender, false);
  assert.equal(started.snapshot.canApproveSurrender, false);
  assert.equal(started.snapshot.canWithdrawSurrender, true);
  assert.equal(started.snapshot.canCancelSurrender, true);
});

test("Hako Onna and Hakobito cannot start or vote in surrender", () => {
  const context = createFinalRoom();
  assert.throws(
    () =>
      startSurrender(
        context,
        context.hako.session.playerId,
        "hako-forbidden",
      ),
    ruleError("VISITOR_SURRENDER_VISITOR_ONLY"),
  );
  killCurrentVisitor(context);
  assert.throws(
    () =>
      startSurrender(
        context,
        context.host.session.playerId,
        "hakobito-forbidden",
      ),
    ruleError("VISITOR_SURRENDER_VISITOR_ONLY"),
  );
});

test("all living visitors must approve before surrender ends the game", () => {
  const context = createFinalRoom();
  const started = startSurrender(
    context,
    context.host.session.playerId,
    "complete",
  );
  const requestId = started.snapshot.visitorSurrender?.requestId;
  assert.ok(requestId);
  const oneVote = approve(
    context,
    context.second.session.playerId,
    requestId,
    "complete-one",
  );
  assert.equal(oneVote.snapshot.game?.phase, "VISITOR_NOISE_STEP");
  assert.equal(oneVote.snapshot.visitorSurrender?.awaitingPlayerIds.length, 1);
  const complete = approve(
    context,
    context.third.session.playerId,
    requestId,
    "complete-two",
  );
  assert.equal(complete.snapshot.game?.phase, "GAME_OVER");
  assert.equal(complete.snapshot.game?.winner, "hako-onna");
  assert.equal(complete.snapshot.game?.endReason, "visitors-surrendered");
  assert.equal(complete.snapshot.visitorSurrender, null);
});

test("normal visitor actions continue while a surrender request is pending", () => {
  const context = createFinalRoom();
  const started = startSurrender(
    context,
    context.host.session.playerId,
    "normal-action",
  );
  assert.equal(started.snapshot.game?.phase, "VISITOR_NOISE_STEP");
  const flipped = enterMainAction(context);
  assert.equal(flipped.game?.phase, "VISITOR_MAIN_ACTION");
  assert.equal(
    flipped.visitorSurrender?.requestId,
    started.snapshot.visitorSurrender?.requestId,
  );
  const destination = flipped.board?.availableMoves[0];
  assert.ok(destination);
  perform(context, context.host.session.playerId, {
    type: "visitor.action.declare",
    action: { type: "move", roomId: destination },
    actionId: "surrender-normal-move-declare",
  });
  continueWithoutInterrupt(context, "surrender-normal-move");
  const moved = perform(context, context.host.session.playerId, {
    type: "visitor.action.resolve",
    actionId: "surrender-normal-move-resolve",
  });
  assert.equal(moved.snapshot.board?.currentRoomId, destination);
  assert.equal(
    moved.snapshot.visitorSurrender?.requestId,
    started.snapshot.visitorSurrender?.requestId,
  );
});

test("approval can be withdrawn, and only the initiator can cancel the request", () => {
  const context = createFinalRoom();
  const started = startSurrender(
    context,
    context.host.session.playerId,
    "withdraw",
  );
  const requestId = started.snapshot.visitorSurrender?.requestId;
  assert.ok(requestId);
  approve(context, context.second.session.playerId, requestId, "withdraw");
  const withdrawn = perform(context, context.second.session.playerId, {
    type: "visitor.surrender.withdraw",
    requestId,
    actionId: "surrender-withdraw-self",
  });
  assert.equal(
    withdrawn.snapshot.visitorSurrender?.requiredPlayers.find(
      (player) => player.playerId === context.second.session.playerId,
    )?.approved,
    false,
  );
  assert.throws(
    () =>
      perform(context, context.second.session.playerId, {
        type: "visitor.surrender.cancel",
        requestId,
        actionId: "surrender-cancel-other",
      }),
    ruleError("VISITOR_SURRENDER_CANCEL_FORBIDDEN"),
  );
  const cancelled = perform(context, context.host.session.playerId, {
    type: "visitor.surrender.cancel",
    requestId,
    actionId: "surrender-cancel-initiator",
  });
  assert.equal(cancelled.snapshot.visitorSurrender, null);
});

test("disconnect keeps the request pending and reconnect restores approval", () => {
  const context = createFinalRoom();
  const started = startSurrender(
    context,
    context.host.session.playerId,
    "disconnect",
  );
  const requestId = started.snapshot.visitorSurrender?.requestId;
  assert.ok(requestId);
  context.rooms.markDisconnected("final-b");
  const waiting = context.rooms.getSnapshot(
    ROOM_CODE,
    context.host.session.playerId,
  );
  assert.equal(waiting.visitorSurrender?.status, "pending");
  assert.equal(
    waiting.visitorSurrender?.requiredPlayers.find(
      (player) => player.playerId === context.second.session.playerId,
    )?.connected,
    false,
  );
  context.rooms.reconnect(
    {
      roomCode: ROOM_CODE,
      playerId: context.second.session.playerId,
      reconnectToken: context.second.session.reconnectToken,
    },
    "final-b-reconnected",
  );
  approve(context, context.second.session.playerId, requestId, "reconnected");
  const complete = approve(
    context,
    context.third.session.playerId,
    requestId,
    "reconnected-final",
  );
  assert.equal(complete.snapshot.game?.endReason, "visitors-surrendered");
});

test("approval is idempotent and a stale requestId cannot affect a new request", () => {
  const context = createFinalRoom();
  const first = startSurrender(
    context,
    context.host.session.playerId,
    "stale-first",
  );
  const firstId = first.snapshot.visitorSurrender?.requestId;
  assert.ok(firstId);
  const firstApprove = approve(
    context,
    context.second.session.playerId,
    firstId,
    "stale-once",
  );
  const duplicateApprove = approve(
    context,
    context.second.session.playerId,
    firstId,
    "stale-twice",
  );
  assert.equal(duplicateApprove.duplicate, true);
  assert.deepEqual(
    duplicateApprove.snapshot.visitorSurrender?.requiredPlayers
      .filter((player) => player.approved)
      .map((player) => player.playerId)
      .sort(),
    firstApprove.snapshot.visitorSurrender?.requiredPlayers
      .filter((player) => player.approved)
      .map((player) => player.playerId)
      .sort(),
  );
  perform(context, context.host.session.playerId, {
    type: "visitor.surrender.cancel",
    requestId: firstId,
    actionId: "surrender-stale-cancel",
  });
  const next = startSurrender(
    context,
    context.host.session.playerId,
    "stale-next",
  );
  const nextId = next.snapshot.visitorSurrender?.requestId;
  assert.ok(nextId);
  assert.notEqual(nextId, firstId);
  assert.throws(
    () => approve(context, context.third.session.playerId, firstId, "stale-old"),
    ruleError("VISITOR_SURRENDER_REQUEST_NOT_FOUND"),
  );
  assert.equal(next.snapshot.visitorSurrender?.requestId, nextId);
});

test("visitor victory during a pending surrender clears the request and wins", () => {
  const context = createFinalRoom();
  const started = startSurrender(
    context,
    context.host.session.playerId,
    "visitor-wins",
  );
  assert.ok(started.snapshot.visitorSurrender);
  placeHako(context, "basement");
  forcePeekWin(context);
  const won = context.rooms.getSnapshot(
    ROOM_CODE,
    context.host.session.playerId,
  );
  assert.equal(won.game?.winner, "visitors");
  assert.equal(won.game?.endReason, "visitors-escaped");
  assert.equal(won.visitorSurrender, null);
});

test("a surviving visitor death invalidates the old surrender set", () => {
  const context = createFinalRoom();
  const started = startSurrender(
    context,
    context.second.session.playerId,
    "invalidate",
  );
  assert.ok(started.snapshot.visitorSurrender);
  const currentId =
    context.game.visitorOrder[context.game.currentVisitorIndex];
  assert.equal(currentId, context.host.session.playerId);
  killCurrentVisitor(context);
  const invalidated = context.rooms.getSnapshot(
    ROOM_CODE,
    context.second.session.playerId,
  );
  assert.equal(invalidated.visitorSurrender, null);
  assert.ok(
    invalidated.log.some((line) =>
      line.includes("存活访客集合发生变化，原一致放弃请求失效"),
    ),
  );
  const restarted = startSurrender(
    context,
    context.second.session.playerId,
    "invalidate-restart",
  );
  assert.equal(restarted.snapshot.visitorSurrender?.requiredPlayers.length, 2);
});
