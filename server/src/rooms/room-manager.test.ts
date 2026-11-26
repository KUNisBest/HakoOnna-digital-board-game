import assert from "node:assert/strict";
import test from "node:test";

import type { GameActionPayload } from "@hako/shared";

import type { BoardState } from "../game/board.ts";
import {
  createStoryState,
  type StoryState,
} from "../game/story.ts";
import { RuleError } from "../rules/noise.ts";
import { RoomError, RoomManager } from "./room-manager.ts";

function createManager() {
  return new RoomManager({
    roomCodeFactory: () => "TEST24",
    shuffleCards: (values) => [...values],
    shuffleRooms: (tileIds) => [...tileIds],
    shuffleStoryTiles: <T>(values: T[]) => [...values],
    selectHakoOnna: (playerIds) => playerIds[2] ?? playerIds[0] ?? "",
    selectHakoStart: () => "red-bedroom",
    now: () => 1_800_000_000_000,
  });
}

function createManagerWithHallTile(tileId: string) {
  return new RoomManager({
    roomCodeFactory: () => "TEST24",
    shuffleCards: (values) => [...values],
    shuffleRooms: (tileIds) => [...tileIds],
    shuffleStoryTiles: <T>(values: T[]) => [...values],
    selectHakoOnna: (playerIds) => playerIds[2] ?? playerIds[0] ?? "",
    selectHakoStart: () => "red-bedroom",
    storyStateFactory: (board) => {
      const story = createStoryState(board, {
        shuffle: (values) => [...values],
      });
      const hallShadow = board.shadowSlots.find(
        (slot) => slot.roomId === "1f-hall",
      );
      assert.ok(hallShadow);
      story.slots[hallShadow.shadowId] = [tileId];
      return story;
    },
    now: () => 1_800_000_000_000,
  });
}

function createManagerWithStoryState(
  mutate?: (board: BoardState, story: StoryState) => void,
) {
  let boardState: BoardState | null = null;
  let storyState: StoryState | null = null;
  const rooms = new RoomManager({
    roomCodeFactory: () => "TEST24",
    shuffleCards: (values) => [...values],
    shuffleRooms: (tileIds) => [...tileIds],
    shuffleStoryTiles: <T>(values: T[]) => [...values],
    selectHakoOnna: (playerIds) => playerIds[2] ?? playerIds[0] ?? "",
    selectHakoStart: () => "red-bedroom",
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
  return {
    rooms,
    getBoard: (): BoardState => {
      assert.ok(boardState);
      return boardState;
    },
    getStory: (): StoryState => {
      assert.ok(storyState);
      return storyState;
    },
  };
}

function createThreePlayerRoom(rooms = createManager()) {
  const host = rooms.createRoom({ displayName: "房主" }, "socket-1");
  const second = rooms.joinRoom(
    { roomCode: "TEST24", displayName: "二号" },
    "socket-2",
  );
  const third = rooms.joinRoom(
    { roomCode: "TEST24", displayName: "三号" },
    "socket-3",
  );
  return { rooms, host, second, third };
}

test("room snapshots never expose reconnect tokens or private socket ids", () => {
  const { host } = createThreePlayerRoom();
  const serialized = JSON.stringify(host.snapshot);

  assert.equal(serialized.includes(host.session.reconnectToken), false);
  assert.equal(serialized.includes("socket-1"), false);
  assert.equal(serialized.includes("reconnectToken"), false);
});

test("starting assigns one Hako Onna and two to four visitors", () => {
  const { rooms, host, second, third } = createThreePlayerRoom();
  rooms.startGame("TEST24", host.session.playerId);
  const hostView = rooms.getSnapshot("TEST24", host.session.playerId);
  const secondView = rooms.getSnapshot("TEST24", second.session.playerId);
  const thirdView = rooms.getSnapshot("TEST24", third.session.playerId);

  assert.equal(hostView.status, "playing");
  assert.equal(secondView.status, "playing");
  assert.equal(thirdView.you.role, "hako-onna");
  assert.equal(
    hostView.players.filter((player) => player.role === "visitor").length,
    2,
  );
  assert.equal(
    hostView.players.filter((player) => player.role === "hako-onna").length,
    1,
  );
  assert.equal(hostView.game?.visitorOrder.length, 2);
  assert.equal(hostView.game?.hakoOnnaId, third.session.playerId);
  assert.equal(hostView.board?.currentRoomId, "1f-hall");
  assert.equal(hostView.board?.occupants.length, 2);
  assert.ok(
    hostView.board?.occupants.every(
      (occupant) => occupant.roomId === "1f-hall",
    ),
  );
  assert.equal("hakoRoomId" in (hostView.board ?? {}), false);
  assert.equal(
    hostView.board?.occupants.some(
      (occupant) => occupant.playerId === third.session.playerId,
    ),
    false,
  );
});

test("each player receives a personalized action view while card values stay hidden", () => {
  const { rooms, host, second } = createThreePlayerRoom();
  rooms.startGame("TEST24", host.session.playerId);
  const hostView = rooms.getSnapshot("TEST24", host.session.playerId);
  const secondView = rooms.getSnapshot("TEST24", second.session.playerId);

  assert.equal(hostView.game?.actorId, host.session.playerId);
  assert.deepEqual(hostView.game?.allowedActions, [
    "noise.flip",
    "noise.pass",
  ]);
  assert.deepEqual(secondView.game?.allowedActions, []);
  assert.ok(
    secondView.game?.noise.cards.every((card) => card.value === null),
  );
  assert.equal(hostView.you.canAct, true);
  assert.equal(secondView.you.canAct, false);
});

test("actions are idempotent and a duplicate does not advance the game twice", () => {
  const { rooms, host } = createThreePlayerRoom();
  rooms.startGame("TEST24", host.session.playerId);
  const action: GameActionPayload = {
    type: "noise.flip",
    cardPosition: 0,
    actionId: "flip-once-001",
  };

  const first = rooms.performAction(
    "TEST24",
    host.session.playerId,
    action,
  );
  const duplicate = rooms.performAction(
    "TEST24",
    host.session.playerId,
    action,
  );

  assert.equal(first.duplicate, false);
  assert.equal(duplicate.duplicate, true);
  assert.equal(first.snapshot.revision, 1);
  assert.equal(duplicate.snapshot.revision, 1);
  assert.equal(
    first.snapshot.game?.noise.cards[0]?.status,
    "revealed",
  );
  assert.equal(first.snapshot.game?.noise.cards[0]?.value, 0);
  assert.equal(first.snapshot.log.length, duplicate.snapshot.log.length);
});

test("the current visitor can move once and a duplicate move is idempotent", () => {
  const { rooms, host, second } = createThreePlayerRoom();
  rooms.startGame("TEST24", host.session.playerId);
  const flip = rooms.performAction(
    "TEST24",
    host.session.playerId,
    {
      type: "noise.flip",
      cardPosition: 0,
      actionId: "move-setup-001",
    },
  );
  assert.equal(flip.snapshot.game?.phase, "VISITOR_MAIN_ACTION");
  assert.equal(flip.snapshot.board?.mainActionUsed, false);
  const destination = flip.snapshot.board?.availableMoves[0];
  assert.ok(destination);
  assert.ok(flip.snapshot.game?.allowedActions.includes("visitor.move"));

  const moveAction: GameActionPayload = {
    type: "visitor.move",
    roomId: destination,
    actionId: "move-action-001",
  };
  const moved = rooms.performAction(
    "TEST24",
    host.session.playerId,
    moveAction,
  );
  const duplicate = rooms.performAction(
    "TEST24",
    host.session.playerId,
    moveAction,
  );

  assert.equal(moved.duplicate, false);
  assert.equal(duplicate.duplicate, true);
  assert.equal(moved.snapshot.revision, duplicate.snapshot.revision);
  assert.equal(moved.snapshot.board?.currentRoomId, destination);
  assert.equal(moved.snapshot.board?.mainActionUsed, true);
  assert.deepEqual(moved.snapshot.board?.availableMoves, []);
  assert.equal(
    rooms.getSnapshot("TEST24", second.session.playerId).board?.occupants.find(
      (occupant) => occupant.playerId === host.session.playerId,
    )?.roomId,
    destination,
  );
  assert.throws(
    () =>
      rooms.performAction("TEST24", host.session.playerId, {
        type: "visitor.move",
        roomId: "basement",
        actionId: "move-action-002",
      }),
    (error: unknown) =>
      error instanceof RuleError &&
      error.code === "MAIN_ACTION_ALREADY_USED",
  );
});

test("a player cannot move before their successful noise step", () => {
  const { rooms, host } = createThreePlayerRoom();
  rooms.startGame("TEST24", host.session.playerId);
  assert.throws(
    () =>
      rooms.performAction("TEST24", host.session.playerId, {
        type: "visitor.move",
        roomId: "2f-hall",
        actionId: "early-move-001",
      }),
    (error: unknown) =>
      error instanceof RuleError && error.code === "INVALID_PHASE",
  );
});

test("Peek reveals a story tile only to the current visitor", () => {
  const { rooms, host, second } = createThreePlayerRoom(
    createManagerWithHallTile("ST-DIARY-01"),
  );
  rooms.startGame("TEST24", host.session.playerId);
  rooms.performAction("TEST24", host.session.playerId, {
    type: "noise.flip",
    cardPosition: 0,
    actionId: "peek-noise-001",
  });
  const before = rooms.getSnapshot("TEST24", host.session.playerId);
  const shadow = before.board?.shadows.find(
    (candidate) =>
      candidate.roomId === before.board?.currentRoomId &&
      candidate.occupied,
  );
  assert.ok(shadow);

  const peeked = rooms.performAction("TEST24", host.session.playerId, {
    type: "shadow.peek",
    shadowId: shadow.shadowId,
    actionId: "peek-action-001",
  });
  assert.equal(peeked.duplicate, false);
  assert.equal(peeked.snapshot.board?.mainActionUsed, true);
  assert.equal(peeked.snapshot.pendingPeek, null);
  assert.equal(peeked.snapshot.lastPeek?.outcome, "diary");
  assert.equal(
    peeked.snapshot.lastPeek?.tiles[0]?.displayName,
    "Diary Page 1",
  );

  const otherView = rooms.getSnapshot("TEST24", second.session.playerId);
  assert.equal(otherView.lastPeek, null);
  assert.equal(otherView.pendingPeek, null);
  assert.deepEqual(otherView.yourTiles, []);
  assert.ok(
    otherView.board?.shadows.every((candidate) => !candidate.selectable),
  );
  const serializedOtherView = JSON.stringify(otherView);
  assert.equal(
    serializedOtherView.includes(
      peeked.snapshot.lastPeek?.tiles[0]?.id ?? "",
    ),
    false,
  );
  for (const shadow of otherView.board?.shadows ?? []) {
    for (const key of [
      "tileId",
      "category",
      "displayName",
      "front",
      "effectText",
    ]) {
      assert.equal(Object.hasOwn(shadow, key), false);
    }
  }

  const duplicate = rooms.performAction("TEST24", host.session.playerId, {
    type: "shadow.peek",
    shadowId: shadow.shadowId,
    actionId: "peek-action-001",
  });
  assert.equal(duplicate.duplicate, true);
  assert.equal(duplicate.snapshot.revision, peeked.snapshot.revision);
});

test("taking a portable tile is private and survives reconnect", () => {
  const { rooms, host, second } = createThreePlayerRoom(
    createManagerWithHallTile("ST-ITEM-05"),
  );
  rooms.startGame("TEST24", host.session.playerId);
  rooms.performAction("TEST24", host.session.playerId, {
    type: "noise.flip",
    cardPosition: 0,
    actionId: "carry-noise-001",
  });
  const before = rooms.getSnapshot("TEST24", host.session.playerId);
  const hallShadow = before.board?.shadows.find(
    (shadow) => shadow.roomId === "1f-hall",
  );
  assert.ok(hallShadow);

  const peeked = rooms.performAction("TEST24", host.session.playerId, {
    type: "shadow.peek",
    shadowId: hallShadow.shadowId,
    actionId: "carry-peek-001",
  });
  assert.equal(peeked.snapshot.pendingPeek?.tiles[0]?.id, "ST-ITEM-05");
  const taken = rooms.performAction("TEST24", host.session.playerId, {
    type: "shadow.take",
    actionId: "carry-take-001",
  });
  assert.equal(taken.snapshot.pendingPeek, null);
  assert.deepEqual(
    taken.snapshot.yourTiles.map((tile) => tile.id),
    ["ST-ITEM-05"],
  );

  const otherView = rooms.getSnapshot("TEST24", second.session.playerId);
  assert.deepEqual(otherView.yourTiles, []);
  assert.equal(JSON.stringify(otherView).includes("ST-ITEM-05"), false);
  assert.equal(
    otherView.board?.shadows.find(
      (shadow) => shadow.shadowId === hallShadow.shadowId,
    )?.occupied,
    true,
  );

  const reconnected = rooms.reconnect(
    {
      roomCode: "TEST24",
      playerId: host.session.playerId,
      reconnectToken: host.session.reconnectToken,
    },
    "socket-1-reconnected",
  );
  assert.deepEqual(
    reconnected.snapshot.yourTiles.map((tile) => tile.id),
    ["ST-ITEM-05"],
  );
  assert.equal(reconnected.snapshot.lastPeek?.tiles[0]?.id, "ST-ITEM-05");
  assert.deepEqual(
    rooms.getSnapshot("TEST24", second.session.playerId).yourTiles,
    [],
  );
});

test("leaving a tile restores its face-down map state without losing the private preview", () => {
  const { rooms, host, second } = createThreePlayerRoom(
    createManagerWithHallTile("ST-COMBINATION-06"),
  );
  rooms.startGame("TEST24", host.session.playerId);
  rooms.performAction("TEST24", host.session.playerId, {
    type: "noise.flip",
    cardPosition: 0,
    actionId: "leave-noise-001",
  });
  const before = rooms.getSnapshot("TEST24", host.session.playerId);
  const hallShadow = before.board?.shadows.find(
    (shadow) => shadow.roomId === "1f-hall",
  );
  assert.ok(hallShadow);
  rooms.performAction("TEST24", host.session.playerId, {
    type: "shadow.peek",
    shadowId: hallShadow.shadowId,
    actionId: "leave-peek-001",
  });
  const left = rooms.performAction("TEST24", host.session.playerId, {
    type: "shadow.leave",
    actionId: "leave-tile-001",
  });

  assert.equal(left.snapshot.lastPeek?.tiles[0]?.id, "ST-COMBINATION-06");
  assert.deepEqual(left.snapshot.yourTiles, []);
  assert.equal(
    left.snapshot.board?.shadows.find(
      (shadow) => shadow.shadowId === hallShadow.shadowId,
    )?.faceUp,
    false,
  );
  assert.equal(
    JSON.stringify(rooms.getSnapshot("TEST24", second.session.playerId)).includes(
      "ST-COMBINATION-06",
    ),
    false,
  );
});

test("correct Safe attempt grants private Key Ring and is idempotent", () => {
  const { rooms, getStory } = createManagerWithStoryState((board) => {
    for (const playerId of Object.keys(board.positions)) {
      board.positions[playerId] = "study";
    }
  });
  const { host, second } = createThreePlayerRoom(rooms);
  rooms.startGame("TEST24", host.session.playerId);
  rooms.performAction("TEST24", host.session.playerId, {
    type: "noise.flip",
    cardPosition: 0,
    actionId: "safe-noise-ok-001",
  });
  const safeShadowId = getStory().safeShadowId;
  const peeked = rooms.performAction("TEST24", host.session.playerId, {
    type: "shadow.peek",
    shadowId: safeShadowId,
    actionId: "safe-peek-ok-001",
  });
  assert.equal(peeked.snapshot.lastPeek?.outcome, "safe");
  assert.deepEqual(peeked.snapshot.safeAttempt, {
    shadowId: safeShadowId,
  });
  assert.deepEqual(peeked.snapshot.game?.allowedActions, [
    "safe.attempt",
    "turn.endVisitor",
  ]);

  const action: GameActionPayload = {
    type: "safe.attempt",
    shadowId: safeShadowId,
    numbers: [3, 1, 2],
    actionId: "safe-attempt-ok-001",
  };
  const opened = rooms.performAction(
    "TEST24",
    host.session.playerId,
    action,
  );
  const duplicate = rooms.performAction(
    "TEST24",
    host.session.playerId,
    action,
  );
  assert.equal(opened.duplicate, false);
  assert.equal(duplicate.duplicate, true);
  assert.equal(opened.snapshot.safeAttempt, null);
  assert.deepEqual(
    opened.snapshot.yourItems.map((tile) => tile.id),
    ["ST-ITEM-04"],
  );
  assert.equal(duplicate.snapshot.yourItems.length, 1);
  assert.match(opened.snapshot.lastPeek?.message ?? "", /Key Ring/);
  assert.equal(
    opened.snapshot.board?.shadows.find(
      (shadow) => shadow.shadowId === safeShadowId,
    )?.revealedTile?.displayName,
    "Safe",
  );

  const otherView = rooms.getSnapshot("TEST24", second.session.playerId);
  assert.deepEqual(otherView.yourItems, []);
  assert.equal(otherView.safeAttempt, null);
  assert.equal(JSON.stringify(otherView).includes("ST-ITEM-04"), false);
  assert.equal(JSON.stringify(otherView).includes("safeCombination"), false);

  const reconnected = rooms.reconnect(
    {
      roomCode: "TEST24",
      playerId: host.session.playerId,
      reconnectToken: host.session.reconnectToken,
    },
    "socket-1-safe-reconnected",
  );
  assert.deepEqual(
    reconnected.snapshot.yourItems.map((tile) => tile.id),
    ["ST-ITEM-04"],
  );
});

test("incorrect Safe attempt ends the turn, keeps Safe hidden and cannot retry", () => {
  const { rooms, getStory } = createManagerWithStoryState((board) => {
    for (const playerId of Object.keys(board.positions)) {
      board.positions[playerId] = "study";
    }
  });
  const { host, second } = createThreePlayerRoom(rooms);
  rooms.startGame("TEST24", host.session.playerId);
  rooms.performAction("TEST24", host.session.playerId, {
    type: "noise.flip",
    cardPosition: 0,
    actionId: "safe-noise-bad-001",
  });
  const safeShadowId = getStory().safeShadowId;
  rooms.performAction("TEST24", host.session.playerId, {
    type: "shadow.peek",
    shadowId: safeShadowId,
    actionId: "safe-peek-bad-001",
  });
  const wrongAction: GameActionPayload = {
    type: "safe.attempt",
    shadowId: safeShadowId,
    numbers: [1, 2, 4],
    actionId: "safe-attempt-bad-001",
  };
  const wrong = rooms.performAction(
    "TEST24",
    host.session.playerId,
    wrongAction,
  );
  const duplicate = rooms.performAction(
    "TEST24",
    host.session.playerId,
    wrongAction,
  );

  assert.equal(wrong.duplicate, false);
  assert.equal(duplicate.duplicate, true);
  assert.equal(wrong.snapshot.safeAttempt, null);
  assert.deepEqual(wrong.snapshot.yourItems, []);
  assert.deepEqual(wrong.snapshot.game?.allowedActions, ["turn.endVisitor"]);
  assert.match(wrong.snapshot.lastPeek?.message ?? "", /本回合立即结束/);
  assert.equal(
    wrong.snapshot.board?.shadows.find(
      (shadow) => shadow.shadowId === safeShadowId,
    )?.faceUp,
    false,
  );
  assert.throws(
    () =>
      rooms.performAction("TEST24", host.session.playerId, {
        type: "safe.attempt",
        shadowId: safeShadowId,
        numbers: [1, 2, 3],
        actionId: "safe-attempt-retry-001",
      }),
    (error: unknown) =>
      error instanceof RuleError && error.code === "NO_PENDING_SAFE",
  );
  assert.equal(
    JSON.stringify(rooms.getSnapshot("TEST24", second.session.playerId)).includes(
      "ST-ITEM-03",
    ),
    false,
  );
});

test("only the current visitor in the Safe shadow room can attempt Safe", () => {
  const current = createManagerWithStoryState((board) => {
    for (const playerId of Object.keys(board.positions)) {
      board.positions[playerId] = "study";
    }
  });
  const currentRoom = createThreePlayerRoom(current.rooms);
  current.rooms.startGame("TEST24", currentRoom.host.session.playerId);
  current.rooms.performAction("TEST24", currentRoom.host.session.playerId, {
    type: "noise.flip",
    cardPosition: 0,
    actionId: "safe-current-noise-001",
  });
  const safeShadowId = current.getStory().safeShadowId;
  current.rooms.performAction("TEST24", currentRoom.host.session.playerId, {
    type: "shadow.peek",
    shadowId: safeShadowId,
    actionId: "safe-current-peek-001",
  });
  assert.throws(
    () =>
      current.rooms.performAction(
        "TEST24",
        currentRoom.second.session.playerId,
        {
          type: "safe.attempt",
          shadowId: safeShadowId,
          numbers: [1, 2, 3],
          actionId: "safe-wrong-actor-001",
        },
      ),
    (error: unknown) =>
      error instanceof RuleError && error.code === "NOT_CURRENT_VISITOR",
  );

  const wrongRoom = createManagerWithStoryState();
  const wrongRoomPlayers = createThreePlayerRoom(wrongRoom.rooms);
  wrongRoom.rooms.startGame(
    "TEST24",
    wrongRoomPlayers.host.session.playerId,
  );
  wrongRoom.rooms.performAction(
    "TEST24",
    wrongRoomPlayers.host.session.playerId,
    {
      type: "noise.flip",
      cardPosition: 0,
      actionId: "safe-room-noise-001",
    },
  );
  const story = wrongRoom.getStory();
  story.pendingSafe = {
    playerId: wrongRoomPlayers.host.session.playerId,
    shadowId: story.safeShadowId,
  };
  assert.throws(
    () =>
      wrongRoom.rooms.performAction(
        "TEST24",
        wrongRoomPlayers.host.session.playerId,
        {
          type: "safe.attempt",
          shadowId: story.safeShadowId,
          numbers: [1, 2, 3],
          actionId: "safe-wrong-room-001",
        },
      ),
    (error: unknown) =>
      error instanceof RuleError && error.code === "SAFE_NOT_IN_ROOM",
  );
});

test("Secret Exit Peek wins only for the visitor holding Key Ring", () => {
  const withoutKey = createManagerWithStoryState();
  const noKeyPlayers = createThreePlayerRoom(withoutKey.rooms);
  withoutKey.rooms.startGame("TEST24", noKeyPlayers.host.session.playerId);
  const exitShadow = withoutKey
    .getBoard()
    .shadowSlots.find((slot) =>
      withoutKey.getStory().slots[slot.shadowId]?.includes("ST-ITEM-02"),
    );
  assert.ok(exitShadow);
  withoutKey.getBoard().positions[noKeyPlayers.host.session.playerId] =
    exitShadow.roomId;
  withoutKey.rooms.performAction(
    "TEST24",
    noKeyPlayers.host.session.playerId,
    {
      type: "noise.flip",
      cardPosition: 0,
      actionId: "exit-none-noise-001",
    },
  );
  const noKeyPeek = withoutKey.rooms.performAction(
    "TEST24",
    noKeyPlayers.host.session.playerId,
    {
      type: "shadow.peek",
      shadowId: exitShadow.shadowId,
      actionId: "exit-none-peek-001",
    },
  );
  assert.equal(noKeyPeek.snapshot.lastPeek?.outcome, "conditional");
  assert.equal(noKeyPeek.snapshot.game?.winner, null);
  assert.equal(
    JSON.stringify(
      withoutKey.rooms.getSnapshot(
        "TEST24",
        noKeyPlayers.second.session.playerId,
      ),
    ).includes("ST-ITEM-02"),
    false,
  );

  const withKey = createManagerWithStoryState();
  const keyPlayers = createThreePlayerRoom(withKey.rooms);
  withKey.rooms.startGame("TEST24", keyPlayers.host.session.playerId);
  const keyExitShadow = withKey
    .getBoard()
    .shadowSlots.find((slot) =>
      withKey.getStory().slots[slot.shadowId]?.includes("ST-ITEM-02"),
    );
  assert.ok(keyExitShadow);
  withKey.getBoard().positions[keyPlayers.host.session.playerId] =
    keyExitShadow.roomId;
  withKey.getStory().carried[keyPlayers.host.session.playerId] = [
    "ST-ITEM-04",
  ];
  withKey.rooms.performAction("TEST24", keyPlayers.host.session.playerId, {
    type: "noise.flip",
    cardPosition: 0,
    actionId: "exit-key-noise-001",
  });
  const won = withKey.rooms.performAction(
    "TEST24",
    keyPlayers.host.session.playerId,
    {
      type: "shadow.peek",
      shadowId: keyExitShadow.shadowId,
      actionId: "exit-key-peek-001",
    },
  );
  assert.equal(won.snapshot.game?.winner, "visitors");
  assert.equal(won.snapshot.game?.phase, "GAME_OVER");
  assert.equal(won.snapshot.you.canAct, false);
  assert.deepEqual(won.snapshot.game?.allowedActions, []);
  assert.equal(
    won.snapshot.board?.shadows.find(
      (shadow) => shadow.shadowId === keyExitShadow.shadowId,
    )?.revealedTile?.displayName,
    "Secret Exit",
  );
  assert.throws(
    () =>
      withKey.rooms.performAction(
        "TEST24",
        keyPlayers.host.session.playerId,
        {
          type: "turn.endVisitor",
          actionId: "after-visitor-win-001",
        },
      ),
    (error: unknown) =>
      error instanceof RuleError && error.code === "GAME_OVER",
  );
  const reconnected = withKey.rooms.reconnect(
    {
      roomCode: "TEST24",
      playerId: keyPlayers.host.session.playerId,
      reconnectToken: keyPlayers.host.session.reconnectToken,
    },
    "socket-1-win",
  );
  assert.equal(reconnected.snapshot.game?.winner, "visitors");
});

test("Bones Peek wins only when the same visitor holds Doll Mary", () => {
  const setup = createManagerWithStoryState();
  const players = createThreePlayerRoom(setup.rooms);
  setup.rooms.startGame("TEST24", players.host.session.playerId);
  const bonesShadow = setup
    .getBoard()
    .shadowSlots.find((slot) =>
      setup.getStory().slots[slot.shadowId]?.includes("ST-ITEM-01"),
    );
  assert.ok(bonesShadow);
  setup.getBoard().positions[players.host.session.playerId] =
    bonesShadow.roomId;
  setup.getStory().carried[players.second.session.playerId] = ["ST-ITEM-05"];
  setup.rooms.performAction("TEST24", players.host.session.playerId, {
    type: "noise.flip",
    cardPosition: 0,
    actionId: "bones-other-doll-noise-001",
  });
  const otherDoll = setup.rooms.performAction(
    "TEST24",
    players.host.session.playerId,
    {
      type: "shadow.peek",
      shadowId: bonesShadow.shadowId,
      actionId: "bones-other-doll-peek-001",
    },
  );
  assert.equal(otherDoll.snapshot.lastPeek?.outcome, "conditional");
  assert.equal(otherDoll.snapshot.game?.winner, null);

  const withDoll = createManagerWithStoryState();
  const dollPlayers = createThreePlayerRoom(withDoll.rooms);
  withDoll.rooms.startGame("TEST24", dollPlayers.host.session.playerId);
  const winBonesShadow = withDoll
    .getBoard()
    .shadowSlots.find((slot) =>
      withDoll.getStory().slots[slot.shadowId]?.includes("ST-ITEM-01"),
    );
  assert.ok(winBonesShadow);
  withDoll.getBoard().positions[dollPlayers.host.session.playerId] =
    winBonesShadow.roomId;
  withDoll.getStory().carried[dollPlayers.host.session.playerId] = [
    "ST-ITEM-05",
  ];
  withDoll.rooms.performAction(
    "TEST24",
    dollPlayers.host.session.playerId,
    {
      type: "noise.flip",
      cardPosition: 0,
      actionId: "bones-same-doll-noise-001",
    },
  );
  const won = withDoll.rooms.performAction(
    "TEST24",
    dollPlayers.host.session.playerId,
    {
      type: "shadow.peek",
      shadowId: winBonesShadow.shadowId,
      actionId: "bones-same-doll-peek-001",
    },
  );
  assert.equal(won.snapshot.game?.winner, "visitors");
  assert.match(won.snapshot.lastPeek?.message ?? "", /Doll Mary/);
});

test("a dying visitor publicly discards carried items before becoming Hakobito", () => {
  const setup = createManagerWithStoryState();
  const players = createThreePlayerRoom(setup.rooms);
  setup.rooms.startGame("TEST24", players.host.session.playerId);
  const hallShadow = setup
    .getBoard()
    .shadowSlots.find((slot) => slot.roomId === "1f-hall");
  assert.ok(hallShadow);
  setup.getStory().slots[hallShadow.shadowId] = ["ST-HAKO-01"];
  setup.getStory().carried[players.host.session.playerId] = ["ST-ITEM-05"];
  setup.rooms.performAction("TEST24", players.host.session.playerId, {
    type: "noise.flip",
    cardPosition: 0,
    actionId: "death-discard-noise-001",
  });
  const died = setup.rooms.performAction(
    "TEST24",
    players.host.session.playerId,
    {
      type: "shadow.peek",
      shadowId: hallShadow.shadowId,
      actionId: "death-discard-peek-001",
    },
  );
  assert.equal(died.snapshot.you.role, "hakobito");
  assert.deepEqual(died.snapshot.yourItems, []);
  assert.deepEqual(died.snapshot.yourTiles, []);
  assert.equal(
    setup.rooms
      .getSnapshot("TEST24", players.second.session.playerId)
      .log.some((entry) => entry.includes("Doll Mary")),
    true,
  );
});

test("reconnect restores the same seat and replaces the old socket", () => {
  const { rooms, host, second } = createThreePlayerRoom();
  const reconnected = rooms.reconnect(
    {
      roomCode: "TEST24",
      playerId: second.session.playerId,
      reconnectToken: second.session.reconnectToken,
    },
    "socket-2-new",
  );

  assert.equal(reconnected.snapshot.players.length, 3);
  assert.equal(reconnected.snapshot.you.playerId, second.session.playerId);
  assert.equal(reconnected.replacedSocketId, "socket-2");

  rooms.markDisconnected("socket-2-new");
  const afterDisconnect = rooms.getSnapshot(
    "TEST24",
    host.session.playerId,
  );
  assert.equal(
    afterDisconnect.players.find(
      (player) => player.playerId === second.session.playerId,
    )?.connected,
    false,
  );
});

test("invalid reconnect credentials cannot take over a seat", () => {
  const { rooms, second } = createThreePlayerRoom();
  assert.throws(
    () =>
      rooms.reconnect(
        {
          roomCode: "TEST24",
          playerId: second.session.playerId,
          reconnectToken: "x".repeat(64),
        },
        "attacker",
      ),
    (error: unknown) =>
      error instanceof RoomError &&
      error.code === "INVALID_RECONNECT_TOKEN",
  );
});

test("only the host can start and a room accepts at most five players", () => {
  const { rooms, host, second } = createThreePlayerRoom();
  assert.throws(
    () => rooms.startGame("TEST24", second.session.playerId),
    (error: unknown) =>
      error instanceof RoomError && error.code === "HOST_ONLY",
  );

  rooms.joinRoom(
    { roomCode: "TEST24", displayName: "四号" },
    "socket-4",
  );
  rooms.joinRoom(
    { roomCode: "TEST24", displayName: "五号" },
    "socket-5",
  );
  assert.throws(
    () =>
      rooms.joinRoom(
        { roomCode: "TEST24", displayName: "六号" },
        "socket-6",
      ),
    (error: unknown) =>
      error instanceof RoomError && error.code === "ROOM_FULL",
  );
  rooms.startGame("TEST24", host.session.playerId);
});
