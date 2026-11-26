import assert from "node:assert/strict";
import test from "node:test";

import type { GameActionPayload } from "@hako/shared";

import { createStoryState } from "../game/story.ts";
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
