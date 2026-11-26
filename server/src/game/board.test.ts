import assert from "node:assert/strict";
import test from "node:test";

import {
  availableMoves,
  connectedRoomIds,
  createBoard,
  moveVisitor,
  placeVisitors,
  publicBoardRooms,
  publicBoardTiles,
} from "./board.ts";

function createTestBoard() {
  return createBoard({
    shuffle: (tileIds) => [...tileIds],
    selectHakoStart: () => "red-bedroom",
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
