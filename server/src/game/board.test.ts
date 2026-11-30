import assert from "node:assert/strict";
import test from "node:test";

import {
  availableMoves,
  connectedRoomIds,
  createBoard,
  distanceToRoom,
  moveVisitor,
  movesTowardRoom,
  placeVisitors,
  publicBoardRooms,
  publicBoardTiles,
} from "./board.ts";

function createTestBoard() {
  return createBoard({
    shuffle: (tileIds) => [...tileIds],
  });
}

test("first-floor rooms are placed once each without grid overlap", () => {
  const board = createTestBoard();
  const firstFloor = board.tiles.filter(
    (tile) => tile.tileId !== "blue-2f" && tile.tileId !== "basement",
  );

  assert.equal(firstFloor.length, 7);
  assert.equal(
    new Set(firstFloor.map((tile) => `${tile.column},${tile.row}`)).size,
    7,
  );
  assert.equal(new Set(firstFloor.map((tile) => tile.tileId)).size, 7);
});

test("the generated map includes every official room and fixed stairs", () => {
  const board = createTestBoard();
  const roomIds = new Set(publicBoardRooms().map((room) => room.roomId));

  assert.equal(roomIds.size, 13);
  assert.ok(roomIds.has("1f-hall"));
  assert.ok(roomIds.has("basement"));
  assert.ok(roomIds.has("2f-hall"));
  assert.deepEqual(
    board.links
      .filter((link) => link.kind === "stairs")
      .map((link) => [link.fromRoomId, link.toRoomId]),
    [
      ["1f-hall", "2f-hall"],
      ["storage-room", "basement"],
    ],
  );
});

test("visitors start in 1F Hall and can only move through connected rooms", () => {
  const board = createTestBoard();
  placeVisitors(board, ["v1", "v2"]);

  assert.equal(board.positions.v1, "1f-hall");
  assert.equal(board.positions.v2, "1f-hall");
  const moves = availableMoves(board, "v1");
  assert.ok(moves.includes("2f-hall"));
  assert.equal(moves.includes("basement"), false);

  moveVisitor(board, "v1", "2f-hall");
  assert.equal(board.positions.v1, "2f-hall");
  assert.equal(board.mainActionUsed, true);
  assert.throws(() => moveVisitor(board, "v1", "1f-hall"));
});

test("connected rooms include the current room and fixed stairs", () => {
  const board = createTestBoard();

  const hallLinks = connectedRoomIds(board, "1f-hall");
  assert.ok(hallLinks.includes("1f-hall"));
  assert.ok(hallLinks.includes("2f-hall"));
  assert.ok(connectedRoomIds(board, "storage-room").includes("basement"));
  assert.ok(connectedRoomIds(board, "red-bedroom").includes("study"));
  assert.equal(
    connectedRoomIds(board, "basement").includes("living-room"),
    false,
  );
});

test("public tile snapshots preserve floors and unique room ownership", () => {
  const board = createTestBoard();
  const tiles = publicBoardTiles(board.tiles);
  const rooms = publicBoardRooms();

  assert.ok(tiles.some((tile) => tile.floor === "second"));
  assert.ok(tiles.some((tile) => tile.floor === "basement"));
  assert.equal(new Set(rooms.map((room) => room.roomId)).size, rooms.length);
  assert.ok(
    rooms.every((room) =>
      tiles.some((tile) => tile.tileId === room.tileId),
    ),
  );
});

test("1F Hall keeps its tall aspect ratio and its Shadow is upper-right", () => {
  const board = createTestBoard();
  const hallTile = publicBoardTiles(board.tiles).find(
    (tile) => tile.tileId === "hall",
  );
  const hallShadow = board.shadowSlots.find(
    (slot) => slot.roomId === "1f-hall",
  );

  assert.ok(hallTile);
  assert.ok(Math.abs(hallTile.aspectRatio - 2 / 3) < 0.001);
  assert.ok(hallShadow);
  assert.ok(hallShadow.x > 70);
  assert.ok(hallShadow.y > 20 && hallShadow.y < 30);
});

test("Living Room exposes all three drawn Shadow slots", () => {
  const board = createTestBoard();
  const shadows = board.shadowSlots.filter(
    (slot) => slot.roomId === "living-room",
  );

  assert.equal(shadows.length, 3);
  assert.ok(shadows.some((slot) => slot.y < 30));
  assert.equal(shadows.filter((slot) => slot.y > 70).length, 2);
});

test("only Red Bedroom and Kid's Bedroom publish GRUDGE markers", () => {
  const rooms = publicBoardRooms();
  const grudged = rooms
    .filter((room) => room.grudge)
    .map((room) => room.roomId)
    .sort();

  assert.deepEqual(grudged, ["kids-bedroom", "red-bedroom"]);
  assert.ok(
    rooms
      .filter((room) => room.grudge)
      .every((room) =>
        room.markers.some((marker) => marker.kind === "grudge"),
      ),
  );
});

test("stairway and Entrance markers point to confirmed rooms and floors", () => {
  const rooms = publicBoardRooms();
  const stairways = rooms.flatMap((room) =>
    room.markers
      .filter((marker) => marker.kind === "stairway")
      .map((marker) => ({
        roomId: room.roomId,
        label: marker.label,
        floor: marker.destinationFloor,
      })),
  );

  assert.deepEqual(
    stairways.sort((left, right) => left.roomId.localeCompare(right.roomId)),
    [
      {
        roomId: "1f-hall",
        label: "2F",
        floor: "second",
      },
      {
        roomId: "2f-hall",
        label: "1F",
        floor: "first",
      },
      {
        roomId: "basement",
        label: "1F",
        floor: "first",
      },
      {
        roomId: "storage-room",
        label: "B",
        floor: "basement",
      },
    ],
  );

  const hall = rooms.find((room) => room.roomId === "1f-hall");
  assert.deepEqual(hall?.entrances, ["Entrance"]);
  assert.ok(
    hall?.markers.some(
      (marker) =>
        marker.kind === "entrance" && marker.label === "Entrance",
    ),
  );
  assert.equal(
    rooms.some((room) => room.roomId === "entrance"),
    false,
  );
});

test("confirmed Shadow labels remain bound to their tile-relative Shadow IDs", () => {
  const board = createTestBoard();
  const byId = new Map(
    board.shadowSlots.map((shadow) => [shadow.shadowId, shadow]),
  );

  assert.equal(
    byId.get("living-room-shadow-1")?.label,
    "UNDER THE 3-SEAT SOFA",
  );
  assert.equal(
    byId.get("living-room-shadow-2")?.label,
    "INSIDE THE LARGE VASE",
  );
  assert.equal(
    byId.get("living-room-shadow-3")?.label,
    "INSIDE THE GRAMOPHONE",
  );
  assert.equal(
    byId.get("kids-bedroom-shadow-4")?.label,
    "UNDERNEATH THE TOYS",
  );
  assert.equal(
    byId.get("kitchen-shadow-2")?.label,
    "IN THE SINK",
  );
  assert.equal(
    byId.get("kids-bedroom-shadow-1")?.label,
    "IN THE SINK",
  );
  assert.equal(
    byId.get("basement-shadow-1")?.label,
    "INSIDE A SMELLY OIL DRUM",
  );
  assert.equal(byId.get("study-shadow-1")?.label, null);
  assert.equal(
    byId.get("study-shadow-1")?.labelVerification,
    "pending",
  );
});

test("map metadata stays attached to the shuffled tile and room identity", () => {
  const board = createBoard({
    shuffle: (tileIds) => [...tileIds].reverse(),
  });
  const rooms = publicBoardRooms();
  const kids = rooms.find((room) => room.roomId === "kids-bedroom");
  const kidsTile = board.tiles.find((tile) => tile.tileId === "kids");
  const kidsShadows = board.shadowSlots.filter(
    (shadow) => shadow.roomId === "kids-bedroom",
  );

  assert.ok(kidsTile);
  assert.equal(kids?.tileId, "kids");
  assert.ok(
    kidsShadows.every((shadow) => shadow.tileId === kidsTile.tileId),
  );
  assert.equal(
    kidsShadows.filter((shadow) => shadow.label === "IN THE SINK").length,
    1,
  );
});

test("Living Room distance uses graph links and stairs rather than coordinates", () => {
  const board = createTestBoard();
  const hallDistance = distanceToRoom(
    board,
    "1f-hall",
    "living-room",
  );
  const stairMoves = movesTowardRoom(
    board,
    "2f-hall",
    "living-room",
  );
  const stairDistance = distanceToRoom(
    board,
    "2f-hall",
    "living-room",
  );

  assert.ok(hallDistance !== null && hallDistance > 0);
  assert.ok(stairDistance !== null && stairDistance > 0);
  assert.equal(distanceToRoom(board, "living-room", "living-room"), 0);
  assert.ok(stairMoves.includes("1f-hall"));
  assert.ok(
    stairMoves.every(
      (roomId) =>
        distanceToRoom(board, roomId, "living-room") ===
        stairDistance - 1,
    ),
  );
});

test("all equal-length shortest Living Room routes remain legal", () => {
  const board = createTestBoard();
  board.links = [
    {
      linkId: "door:a__b",
      fromRoomId: "a",
      toRoomId: "b",
      kind: "door",
    },
    {
      linkId: "stairs:a__c",
      fromRoomId: "a",
      toRoomId: "c",
      kind: "stairs",
    },
    {
      linkId: "internal:b__living-room",
      fromRoomId: "b",
      toRoomId: "living-room",
      kind: "internal",
    },
    {
      linkId: "door:c__living-room",
      fromRoomId: "c",
      toRoomId: "living-room",
      kind: "door",
    },
  ];

  assert.equal(distanceToRoom(board, "a", "living-room"), 2);
  assert.deepEqual(
    movesTowardRoom(board, "a", "living-room"),
    ["b", "c"],
  );
});

test("blocked links can make Living Room unreachable without a fabricated route", () => {
  const board = createTestBoard();
  const blocked = board.links.map((link) => link.linkId);

  assert.equal(
    distanceToRoom(board, "1f-hall", "living-room", blocked),
    null,
  );
  assert.deepEqual(
    movesTowardRoom(board, "1f-hall", "living-room", blocked),
    [],
  );
});
