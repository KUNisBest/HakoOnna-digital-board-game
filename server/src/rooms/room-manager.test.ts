import assert from "node:assert/strict";
import test from "node:test";

import type { GameActionPayload } from "../protocol.ts";
import { RoomError, RoomManager } from "./room-manager.ts";

function createManager() {
  return new RoomManager({
    roomCodeFactory: () => "TEST24",
    shuffleCards: (values) => [...values],
    selectHakoOnna: (playerIds) => playerIds[2] ?? playerIds[0] ?? "",
    now: () => 1_800_000_000_000,
  });
}

function createThreePlayerRoom() {
  const rooms = createManager();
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
