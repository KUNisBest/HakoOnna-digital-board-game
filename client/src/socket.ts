import { io, type Socket } from "socket.io-client";

import type {
  ActionResult,
  ClientSession,
  ClientToServerEvents,
  GameActionPayload,
  HakoMovePreview,
  HakoStartPreview,
  HakobitoMovePreview,
  P04RoomPreview,
  ReconnectResponse,
  RoomSnapshot,
  ServerToClientEvents,
  SessionResponse,
  SocketAck,
  VisitorItemPoolMode,
} from "@hako/shared";

export const socket = io({
  autoConnect: false,
  reconnection: true,
  reconnectionDelay: 500,
  reconnectionDelayMax: 3_000,
}) as Socket<ServerToClientEvents, ClientToServerEvents>;

function emitAck<ResponseBody>(
  emit: (respond: (ack: SocketAck<ResponseBody>) => void) => void,
): Promise<ResponseBody> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error("服务器响应超时。"));
    }, 10_000);
    emit((ack) => {
      window.clearTimeout(timer);
      if (!ack.ok) {
        reject(new Error(ack.error.message));
        return;
      }
      resolve(ack.data);
    });
  });
}

export async function ensureConnected(): Promise<void> {
  if (socket.connected) {
    return;
  }
  await new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      cleanup();
      reject(new Error("无法连接服务器。"));
    }, 10_000);
    const onConnect = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error("无法连接服务器。"));
    };
    const cleanup = () => {
      window.clearTimeout(timer);
      socket.off("connect", onConnect);
      socket.off("connect_error", onError);
    };
    socket.once("connect", onConnect);
    socket.once("connect_error", onError);
    socket.connect();
  });
}

export async function createRoom(
  displayName: string,
  visitorItemPoolMode: VisitorItemPoolMode,
): Promise<SessionResponse> {
  await ensureConnected();
  return emitAck((respond) => {
    socket.emit(
      "room.create",
      { displayName, visitorItemPoolMode },
      respond,
    );
  });
}

export async function joinRoom(
  roomCode: string,
  displayName: string,
): Promise<SessionResponse> {
  await ensureConnected();
  return emitAck((respond) => {
    socket.emit("room.join", { roomCode, displayName }, respond);
  });
}

export async function reconnectRoom(
  session: ClientSession,
): Promise<ReconnectResponse> {
  await ensureConnected();
  return emitAck((respond) => {
    socket.emit("room.reconnect", session, respond);
  });
}

export async function startGame(): Promise<RoomSnapshot> {
  return emitAck((respond) => {
    socket.emit("game.start", {}, respond);
  });
}

export async function performAction(
  action: GameActionPayload,
): Promise<ActionResult> {
  return emitAck((respond) => {
    socket.emit("game.action", action, respond);
  });
}

export async function previewHakoStart(
  roomId: string,
): Promise<HakoStartPreview> {
  return emitAck((respond) => {
    socket.emit("setup.hakoStart.preview", { roomId }, respond);
  });
}

export async function previewHakoMove(
  roomId: string,
): Promise<HakoMovePreview> {
  return emitAck((respond) => {
    socket.emit("hako.move.preview", { roomId }, respond);
  });
}

export async function cancelHakoMovePreview(): Promise<null> {
  return emitAck((respond) => {
    socket.emit("hako.move.cancel", {}, respond);
  });
}

export async function previewP04Room(
  roomId: string,
): Promise<P04RoomPreview> {
  return emitAck((respond) => {
    socket.emit("power.p04.preview", { roomId }, respond);
  });
}

export async function cancelP04Preview(): Promise<null> {
  return emitAck((respond) => {
    socket.emit("power.p04.cancel", {}, respond);
  });
}

export async function previewHakobitoMove(
  roomId: string,
): Promise<HakobitoMovePreview> {
  return emitAck((respond) => {
    socket.emit("hakobito.move.preview", { roomId }, respond);
  });
}

export async function cancelHakobitoMovePreview(): Promise<null> {
  return emitAck((respond) => {
    socket.emit("hakobito.move.cancel", {}, respond);
  });
}
