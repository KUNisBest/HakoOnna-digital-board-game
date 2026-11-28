import type {
  ActionResult,
  ClientSession,
  HakoStartPreview,
  HakoMovePreview,
  HakobitoMovePreview,
  P04RoomPreview,
  ReconnectResponse,
  RoomSnapshot,
  SessionResponse,
} from "./domain.ts";
import type {
  CreateRoomPayload,
  GameActionPayload,
  HakoStartPreviewPayload,
  HakoMovePreviewPayload,
  P04PreviewPayload,
  HakobitoMovePreviewPayload,
  JoinRoomPayload,
  SocketAck,
} from "./protocol.ts";

export type EmptyPayload = Record<string, never>;

export interface ClientToServerEvents {
  "room.create": (
    payload: CreateRoomPayload,
    respond: (ack: SocketAck<SessionResponse>) => void,
  ) => void;
  "room.join": (
    payload: JoinRoomPayload,
    respond: (ack: SocketAck<SessionResponse>) => void,
  ) => void;
  "room.reconnect": (
    payload: ClientSession,
    respond: (ack: SocketAck<ReconnectResponse>) => void,
  ) => void;
  "game.start": (
    payload: EmptyPayload,
    respond: (ack: SocketAck<RoomSnapshot>) => void,
  ) => void;
  "game.action": (
    payload: GameActionPayload,
    respond: (ack: SocketAck<ActionResult>) => void,
  ) => void;
  "setup.hakoStart.preview": (
    payload: HakoStartPreviewPayload,
    respond: (ack: SocketAck<HakoStartPreview>) => void,
  ) => void;
  "hako.move.preview": (
    payload: HakoMovePreviewPayload,
    respond: (ack: SocketAck<HakoMovePreview>) => void,
  ) => void;
  "hako.move.cancel": (
    payload: EmptyPayload,
    respond: (ack: SocketAck<null>) => void,
  ) => void;
  "power.p04.preview": (
    payload: P04PreviewPayload,
    respond: (ack: SocketAck<P04RoomPreview>) => void,
  ) => void;
  "power.p04.cancel": (
    payload: EmptyPayload,
    respond: (ack: SocketAck<null>) => void,
  ) => void;
  "hakobito.move.preview": (
    payload: HakobitoMovePreviewPayload,
    respond: (ack: SocketAck<HakobitoMovePreview>) => void,
  ) => void;
  "hakobito.move.cancel": (
    payload: EmptyPayload,
    respond: (ack: SocketAck<null>) => void,
  ) => void;
  "room.snapshot": (
    payload: EmptyPayload,
    respond: (ack: SocketAck<RoomSnapshot>) => void,
  ) => void;
}

export interface ServerToClientEvents {
  "room.snapshot": (snapshot: RoomSnapshot) => void;
  "session.replaced": () => void;
}
