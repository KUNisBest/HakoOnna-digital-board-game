import assert from "node:assert/strict";
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { io, type Socket } from "socket.io-client";

import type {
  ActionResult,
  HakoMovePreview,
  HakobitoMovePreview,
  ReconnectResponse,
  RoomSnapshot,
  SessionResponse,
} from "@hako/shared";

import { createGameServer } from "./app.ts";

function createStaticFixture() {
  const directory = mkdtempSync(join(tmpdir(), "hako-static-"));
  mkdirSync(join(directory, "assets"));
  writeFileSync(
    join(directory, "index.html"),
    '<!doctype html><script type="module" src="/assets/main-ABCDEFGH.js"></script>',
  );
  writeFileSync(
    join(directory, "assets", "main-ABCDEFGH.js"),
    `console.log(${JSON.stringify("compressed JavaScript ".repeat(120))});`,
  );
  writeFileSync(
    join(directory, "assets", "diagram-ABCDEFGH.svg"),
    `<svg xmlns="http://www.w3.org/2000/svg"><text>${"compressible svg ".repeat(120)}</text></svg>`,
  );
  writeFileSync(
    join(directory, "assets", "image-ABCDEFGH.png"),
    Buffer.alloc(4096, 7),
  );
  return directory;
}

interface Ack<T> {
  ok: boolean;
  data?: T;
  error?: { code: string; message: string };
}

function emitAck<ResponseBody>(
  socket: Socket,
  event: string,
  payload: unknown,
): Promise<Ack<ResponseBody>> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`${event} acknowledgement timed out`)),
      3_000,
    );
    socket.emit(event, payload, (ack: Ack<ResponseBody>) => {
      clearTimeout(timer);
      resolve(ack);
    });
  });
}

async function connect(
  uri: string,
): Promise<Socket> {
  const socket = io(uri, {
    transports: ["websocket"],
    forceNew: true,
    reconnection: false,
  });
  if (!socket.connected) {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error("Socket.IO connection timed out")),
        3_000,
      );
      socket.once("connect", () => {
        clearTimeout(timer);
        resolve();
      });
      socket.once("connect_error", (error) => {
        clearTimeout(timer);
        reject(error);
      });
    });
  }
  return socket;
}

async function waitFor(
  predicate: () => boolean,
  timeoutMs = 2_000,
): Promise<void> {
  const started = Date.now();
  while (!predicate()) {
    if (Date.now() - started > timeoutMs) {
      throw new Error("condition was not reached before timeout");
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

test("Socket.IO room flow assigns roles, hides values, and resumes a seat", async () => {
  const gameServer = createGameServer({
    roomCodeFactory: () => "TEST24",
    shuffleCards: (values) => [...values],
    shuffleRooms: (tileIds) => [...tileIds],
    shuffleStoryTiles: <T>(values: T[]) => [...values],
    selectHakoOnna: (playerIds) => playerIds[2] ?? playerIds[0] ?? "",
    autoCompleteHakoStartSetup: true,
    autoCompleteVisitorItemSetup: true,
    allowLegacyUnannouncedVisitorActions: true,
    serveClient: false,
  });
  await gameServer.app.listen({ host: "127.0.0.1", port: 0 });
  const address = gameServer.app.server.address();
  assert.ok(address && typeof address !== "string");
  const uri = `http://127.0.0.1:${address.port}`;
  const clients: Socket[] = [];

  try {
    const health = await gameServer.app.inject({
      method: "GET",
      url: "/health",
    });
    assert.equal(health.statusCode, 200);
    assert.equal(health.json().ok, true);

    const host = await connect(uri);
    const second = await connect(uri);
    const third = await connect(uri);
    clients.push(host, second, third);

    const hostCreated = await emitAck<SessionResponse>(
      host,
      "room.create",
      { displayName: "房主", visitorItemPoolMode: "standard" },
    );
    assert.equal(hostCreated.ok, true);
    assert.ok(hostCreated.data);
    const rebound = await emitAck<SessionResponse>(
      host,
      "room.create",
      { displayName: "重复绑定" },
    );
    assert.equal(rebound.ok, false);
    assert.equal(rebound.error?.code, "SOCKET_ALREADY_IN_ROOM");

    const secondJoined = await emitAck<SessionResponse>(
      second,
      "room.join",
      { roomCode: "TEST24", displayName: "二号" },
    );
    const thirdJoined = await emitAck<SessionResponse>(
      third,
      "room.join",
      { roomCode: "test24", displayName: "三号" },
    );
    assert.ok(secondJoined.data);
    assert.ok(thirdJoined.data);

    const latest = new Map<Socket, RoomSnapshot>();
    host.on("room.snapshot", (snapshot: RoomSnapshot) => {
      latest.set(host, snapshot);
    });
    second.on("room.snapshot", (snapshot: RoomSnapshot) => {
      latest.set(second, snapshot);
    });
    third.on("room.snapshot", (snapshot: RoomSnapshot) => {
      latest.set(third, snapshot);
    });

    const started = await emitAck<RoomSnapshot>(
      host,
      "game.start",
      {},
    );
    assert.equal(started.ok, true);
    assert.ok(started.data);
    await waitFor(() => latest.size === 3);

    const hostView = latest.get(host);
    const secondView = latest.get(second);
    const thirdView = latest.get(third);
    assert.ok(hostView?.game);
    assert.ok(secondView?.game);
    assert.ok(thirdView?.game);
    assert.equal(thirdView.you.role, "hako-onna");
    assert.deepEqual(secondView.game.allowedActions, []);
    assert.deepEqual(hostView.game.allowedActions, [
      "noise.flip",
      "noise.pass",
    ]);
    assert.ok(
      secondView.game.noise.cards.every((card) => card.value === null),
    );
    const deniedPreview = await emitAck<HakoMovePreview>(
      host,
      "hako.move.preview",
      { roomId: "1f-hall" },
    );
    assert.equal(deniedPreview.ok, false);
    assert.equal(deniedPreview.error?.code, "INVALID_PHASE");
    const deniedHakobitoPreview = await emitAck<HakobitoMovePreview>(
      host,
      "hakobito.move.preview",
      { roomId: "1f-hall" },
    );
    assert.equal(deniedHakobitoPreview.ok, false);
    assert.equal(deniedHakobitoPreview.error?.code, "INVALID_PHASE");

    const action = {
      type: "noise.flip" as const,
      cardPosition: 0,
      actionId: "integration-flip-001",
    };
    const firstFlip = await emitAck<ActionResult>(
      host,
      "game.action",
      action,
    );
    const duplicateFlip = await emitAck<ActionResult>(
      host,
      "game.action",
      action,
    );
    assert.ok(firstFlip.data);
    assert.ok(duplicateFlip.data);
    assert.equal(firstFlip.data.duplicate, false);
    assert.equal(duplicateFlip.data.duplicate, true);
    assert.equal(
      duplicateFlip.data.snapshot.revision,
      firstFlip.data.snapshot.revision,
    );
    const destination = firstFlip.data.snapshot.board?.availableMoves[0];
    assert.ok(destination);
    const moved = await emitAck<ActionResult>(host, "game.action", {
      type: "visitor.move",
      roomId: destination,
      actionId: "integration-move-001",
    });
    assert.equal(moved.ok, true);
    assert.ok(moved.data);
    assert.equal(
      moved.data.snapshot.board?.currentRoomId,
      destination,
    );
    assert.equal(moved.data.snapshot.board?.mainActionUsed, true);

    const savedSession = secondJoined.data.session;
    second.disconnect();
    await waitFor(() => {
      const snapshot = latest.get(host);
      return (
        snapshot?.players.find(
          (player) => player.playerId === savedSession.playerId,
        )?.connected === false
      );
    });

    const resumedSocket = await connect(uri);
    clients.push(resumedSocket);
    const resumed = await emitAck<ReconnectResponse>(
      resumedSocket,
      "room.reconnect",
      savedSession,
    );
    assert.equal(resumed.ok, true);
    assert.ok(resumed.data);
    assert.equal(
      resumed.data.snapshot.you.playerId,
      savedSession.playerId,
    );

    const summary = await gameServer.app.inject({
      method: "GET",
      url: "/api/rooms/test24",
    });
    assert.equal(summary.statusCode, 200);
    assert.deepEqual(summary.json(), {
      roomCode: "TEST24",
      status: "playing",
      playerCount: 3,
    });
  } finally {
    for (const client of clients) {
      client.disconnect();
    }
    await gameServer.app.close();
  }
});

test("production static files use compression and version-safe caching", async () => {
  const staticRoot = createStaticFixture();
  const gameServer = createGameServer({
    serveClient: true,
    clientDistPath: staticRoot,
  });

  try {
    const index = await gameServer.app.inject({
      method: "GET",
      url: "/",
    });
    assert.equal(index.statusCode, 200);
    assert.equal(index.headers["cache-control"], "no-cache");

    const javascript = await gameServer.app.inject({
      method: "GET",
      url: "/assets/main-ABCDEFGH.js",
      headers: {
        "accept-encoding": "gzip",
      },
    });
    assert.equal(javascript.statusCode, 200);
    assert.equal(
      javascript.headers["cache-control"],
      "public, max-age=31536000, immutable",
    );
    assert.equal(javascript.headers["content-encoding"], "gzip");
    assert.match(
      String(javascript.headers["content-type"]),
      /javascript/,
    );

    const svg = await gameServer.app.inject({
      method: "GET",
      url: "/assets/diagram-ABCDEFGH.svg",
      headers: {
        "accept-encoding": "br",
      },
    });
    assert.equal(svg.statusCode, 200);
    assert.equal(svg.headers["content-encoding"], "br");
    assert.match(String(svg.headers["content-type"]), /svg/);

    const png = await gameServer.app.inject({
      method: "GET",
      url: "/assets/image-ABCDEFGH.png",
      headers: {
        "accept-encoding": "br, gzip",
      },
    });
    assert.equal(png.statusCode, 200);
    assert.equal(
      png.headers["cache-control"],
      "public, max-age=31536000, immutable",
    );
    assert.equal(png.headers["content-encoding"], undefined);
  } finally {
    await gameServer.app.close();
    rmSync(staticRoot, { recursive: true, force: true });
  }
});
