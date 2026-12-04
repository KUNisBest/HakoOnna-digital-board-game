import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

import compress from "@fastify/compress";
import fastifyStatic from "@fastify/static";
import Fastify, { type FastifyInstance } from "fastify";
import { Server as SocketIOServer } from "socket.io";
import { ZodError } from "zod";

import {
  createRoomPayloadSchema,
  gameActionPayloadSchema,
  hakoStartPreviewPayloadSchema,
  hakoMovePreviewPayloadSchema,
  p04PreviewPayloadSchema,
  hakobitoMovePreviewPayloadSchema,
  joinRoomPayloadSchema,
  reconnectPayloadSchema,
  type ActionResult,
  type ClientToServerEvents,
  type ReconnectResponse,
  type RoomDescription,
  type RoomSnapshot,
  type ServerToClientEvents,
  type SessionResponse,
  type SocketAck,
} from "@hako/shared";
import {
  RoomError,
  RoomManager,
  type RoomManagerOptions,
} from "./rooms/room-manager.ts";
import { RuleError } from "./rules/noise.ts";
import {
  openHakoDatabase,
  type HakoDatabase,
} from "./persistence/database.ts";
import { SqliteRoomRepository } from "./persistence/room-repository.ts";
import {
  RoomCleanupScheduler,
} from "./rooms/room-cleanup-scheduler.ts";
import type { RoomRetentionPolicy } from "./rooms/room-retention.ts";

interface InterServerEvents {}

interface SocketData {
  roomCode?: string;
  playerId?: string;
}

export interface GameServer {
  app: FastifyInstance;
  io: SocketIOServer<
    ClientToServerEvents,
    ServerToClientEvents,
    InterServerEvents,
    SocketData
  >;
  rooms: RoomManager;
  database: HakoDatabase | null;
  roomCleanupScheduler: RoomCleanupScheduler | null;
}

export interface GameServerOptions extends RoomManagerOptions {
  logger?: boolean;
  serveClient?: boolean;
  clientDistPath?: string;
  /** 省略时保持纯内存模式；生产入口会提供默认 data/ 路径。 */
  databasePath?: string;
  /** 生产入口传入时启用启动清理与定时清理；测试和夹具默认不启用。 */
  roomRetentionPolicy?: RoomRetentionPolicy;
}

export function createGameServer(
  options: GameServerOptions = {},
): GameServer {
  const logger = options.logger ?? false;
  const app = Fastify({ logger });
  void app.register(compress, {
    global: true,
    threshold: 1024,
    encodings: ["br", "gzip"],
    customTypes: (contentType) =>
      /^(?:text\/|application\/(?:javascript|json|xml|manifest\+json)|image\/svg\+xml)/i.test(
        contentType,
      ),
  });
  const database = options.databasePath
    ? openHakoDatabase(options.databasePath)
    : null;
  let rooms: RoomManager;
  try {
    rooms = new RoomManager({
      ...options,
      ...(database
        ? { repository: new SqliteRoomRepository(database) }
        : {}),
    });
  } catch (error) {
    database?.close();
    throw error;
  }
  let roomCleanupScheduler: RoomCleanupScheduler | null = null;
  try {
    if (options.roomRetentionPolicy) {
      roomCleanupScheduler = new RoomCleanupScheduler({
        rooms,
        policy: options.roomRetentionPolicy,
        ...(options.now ? { now: options.now } : {}),
        logger: {
          info: (fields, message) => {
            app.log.info(fields, message);
          },
          error: (fields, message) => {
            app.log.error(fields, message);
          },
        },
      });
      roomCleanupScheduler.start();
    }
  } catch (error) {
    roomCleanupScheduler?.close();
    rooms.close();
    throw error;
  }
  app.addHook("onClose", async () => {
    roomCleanupScheduler?.close();
    rooms.close();
  });
  const io = new SocketIOServer<
    ClientToServerEvents,
    ServerToClientEvents,
    InterServerEvents,
    SocketData
  >(app.server, {
    cors: {
      origin: true,
      credentials: true,
    },
  });

  app.get("/health", async () => ({
    ok: true,
    service: "hako-onna-room-server",
  }));
  app.get<{ Params: { roomCode: string } }>(
    "/api/rooms/:roomCode",
    async (request, reply): Promise<RoomDescription | void> => {
      try {
        return rooms.describeRoom(request.params.roomCode);
      } catch (error) {
        const normalized = normalizeError(error);
        return reply.code(404).send(normalized);
      }
    },
  );

  const clientDist =
    options.clientDistPath ??
    fileURLToPath(new URL("../../client/dist", import.meta.url));
  const serveClient =
    (options.serveClient ?? true) && existsSync(clientDist);
  if (serveClient) {
    void app.register(fastifyStatic, {
      root: clientDist,
      prefix: "/",
      cacheControl: false,
      setHeaders(response, filePath) {
        response.setHeader(
          "Cache-Control",
          staticCacheControl(filePath),
        );
      },
    });
    app.setNotFoundHandler(async (request, reply) => {
      if (request.method === "GET" && !request.url.startsWith("/api/")) {
        reply.header("Cache-Control", "no-cache");
        return reply.sendFile("index.html");
      }
      return reply.code(404).send({
        code: "NOT_FOUND",
        message: "请求的资源不存在。",
      });
    });
  }

  io.on("connection", (socket) => {
    socket.on("room.create", (payload, respond) => {
      reply(respond, () => {
        assertSocketUnbound(socket);
        const input = createRoomPayloadSchema.parse(payload);
        const result = rooms.createRoom(input, socket.id);
        bindSocket(socket, result.session.roomCode, result.session.playerId);
        return result;
      });
    });

    socket.on("room.join", (payload, respond) => {
      reply(respond, () => {
        assertSocketUnbound(socket);
        const input = joinRoomPayloadSchema.parse(payload);
        const result = rooms.joinRoom(input, socket.id);
        bindSocket(socket, result.session.roomCode, result.session.playerId);
        broadcast(io, rooms, result.session.roomCode);
        return result;
      });
    });

    socket.on("room.reconnect", (payload, respond) => {
      reply(respond, () => {
        const input = reconnectPayloadSchema.parse(payload);
        const result = rooms.reconnect(input, socket.id);
        if (
          result.replacedSocketId &&
          result.replacedSocketId !== socket.id
        ) {
          const previousSocket = io.sockets.sockets.get(
            result.replacedSocketId,
          );
          previousSocket?.emit("session.replaced");
          previousSocket?.disconnect(true);
        }
        bindSocket(socket, result.session.roomCode, result.session.playerId);
        broadcast(io, rooms, result.session.roomCode);
        return result;
      });
    });

    socket.on("game.start", (_payload, respond) => {
      reply(respond, () => {
        const identity = requireSocketIdentity(socket);
        const snapshot = rooms.startGame(
          identity.roomCode,
          identity.playerId,
        );
        broadcast(io, rooms, identity.roomCode);
        return snapshot;
      });
    });

    socket.on("game.action", (payload, respond) => {
      reply(respond, () => {
        const identity = requireSocketIdentity(socket);
        const action = gameActionPayloadSchema.parse(payload);
        const result = rooms.performAction(
          identity.roomCode,
          identity.playerId,
          action,
        );
        broadcast(io, rooms, identity.roomCode);
        return result;
      });
    });

    socket.on("setup.hakoStart.preview", (payload, respond) => {
      reply(respond, () => {
        const identity = requireSocketIdentity(socket);
        const input = hakoStartPreviewPayloadSchema.parse(payload);
        return rooms.previewHakoStart(
          identity.roomCode,
          identity.playerId,
          input.roomId,
        );
      });
    });

    socket.on("hako.move.preview", (payload, respond) => {
      reply(respond, () => {
        const identity = requireSocketIdentity(socket);
        const input = hakoMovePreviewPayloadSchema.parse(payload);
        const preview = rooms.previewHakoMove(
          identity.roomCode,
          identity.playerId,
          input.roomId,
        );
        broadcast(io, rooms, identity.roomCode);
        return preview;
      });
    });

    socket.on("hako.move.cancel", (_payload, respond) => {
      reply(respond, () => {
        const identity = requireSocketIdentity(socket);
        const result = rooms.cancelHakoMovePreview(
          identity.roomCode,
          identity.playerId,
        );
        broadcast(io, rooms, identity.roomCode);
        return result;
      });
    });

    socket.on("power.p04.preview", (payload, respond) => {
      reply(respond, () => {
        const identity = requireSocketIdentity(socket);
        const input = p04PreviewPayloadSchema.parse(payload);
        const preview = rooms.previewP04Room(
          identity.roomCode,
          identity.playerId,
          input.roomId,
        );
        broadcast(io, rooms, identity.roomCode);
        return preview;
      });
    });

    socket.on("power.p04.cancel", (_payload, respond) => {
      reply(respond, () => {
        const identity = requireSocketIdentity(socket);
        const result = rooms.cancelP04Preview(
          identity.roomCode,
          identity.playerId,
        );
        broadcast(io, rooms, identity.roomCode);
        return result;
      });
    });

    socket.on("hakobito.move.preview", (payload, respond) => {
      reply(respond, () => {
        const identity = requireSocketIdentity(socket);
        const input = hakobitoMovePreviewPayloadSchema.parse(payload);
        const preview = rooms.previewHakobitoMove(
          identity.roomCode,
          identity.playerId,
          input.roomId,
        );
        broadcast(io, rooms, identity.roomCode);
        return preview;
      });
    });

    socket.on("hakobito.move.cancel", (_payload, respond) => {
      reply(respond, () => {
        const identity = requireSocketIdentity(socket);
        const result = rooms.cancelHakobitoMovePreview(
          identity.roomCode,
          identity.playerId,
        );
        broadcast(io, rooms, identity.roomCode);
        return result;
      });
    });

    socket.on("room.snapshot", (_payload, respond) => {
      reply(respond, () => {
        const identity = requireSocketIdentity(socket);
        return rooms.getSnapshot(identity.roomCode, identity.playerId);
      });
    });

    socket.on("disconnect", () => {
      const roomCode = rooms.markDisconnected(socket.id);
      if (roomCode) {
        broadcast(io, rooms, roomCode);
      }
    });
  });

  return { app, io, rooms, database, roomCleanupScheduler };
}

function staticCacheControl(filePath: string): string {
  const normalized = filePath.replaceAll("\\", "/");
  if (
    /\/assets\/[^/]+-[A-Za-z0-9_-]{8,}\.[^./]+$/.test(normalized)
  ) {
    return "public, max-age=31536000, immutable";
  }
  return "no-cache";
}

function bindSocket(
  socket: {
    data: SocketData;
    join: (room: string) => Promise<void> | void;
  },
  roomCode: string,
  playerId: string,
): void {
  socket.data.roomCode = roomCode;
  socket.data.playerId = playerId;
  void socket.join(roomCode);
}

function requireSocketIdentity(socket: {
  data: SocketData;
}): { roomCode: string; playerId: string } {
  const { roomCode, playerId } = socket.data;
  if (!roomCode || !playerId) {
    throw new RoomError(
      "NOT_IN_ROOM",
      "请先创建、加入或重新连接房间。",
    );
  }
  return { roomCode, playerId };
}

function assertSocketUnbound(socket: { data: SocketData }): void {
  if (socket.data.roomCode || socket.data.playerId) {
    throw new RoomError(
      "SOCKET_ALREADY_IN_ROOM",
      "当前连接已经绑定了一个玩家席位。",
    );
  }
}

function broadcast(
  io: SocketIOServer<
    ClientToServerEvents,
    ServerToClientEvents,
    InterServerEvents,
    SocketData
  >,
  rooms: RoomManager,
  roomCode: string,
): void {
  for (const player of rooms.getConnectedPlayers(roomCode)) {
    io.to(player.socketId).emit(
      "room.snapshot",
      rooms.getSnapshot(roomCode, player.playerId),
    );
  }
}

function reply<ResponseBody>(
  respond: (ack: SocketAck<ResponseBody>) => void,
  work: () => ResponseBody,
): void {
  try {
    respond({ ok: true, data: work() });
  } catch (error) {
    respond({ ok: false, error: normalizeError(error) });
  }
}

function normalizeError(error: unknown): { code: string; message: string } {
  if (error instanceof RoomError || error instanceof RuleError) {
    return { code: error.code, message: error.message };
  }
  if (error instanceof ZodError) {
    return {
      code: "INVALID_REQUEST",
      message: error.issues[0]?.message ?? "请求格式不正确。",
    };
  }
  return {
    code: "INTERNAL_ERROR",
    message: "服务器处理请求时发生错误。",
  };
}
