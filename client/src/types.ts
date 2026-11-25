export type PlayerRole = "unassigned" | "hako-onna" | "visitor";
export type GamePhase =
  | "VISITOR_NOISE_STEP"
  | "VISITOR_MAIN_ACTION"
  | "HAKO_TURN";
export type PendingTrigger = "none" | "made-noise" | "time-overdue";
export type NoiseCardStatus = "face-down" | "revealed" | "taken";

export interface PublicNoiseCard {
  position: number;
  status: NoiseCardStatus;
  value: number | null;
  selectable: boolean;
}

export interface PublicNoiseView {
  revision: number;
  phase: GamePhase;
  actorId: string;
  currentVisitorId: string;
  visitorOrder: string[];
  hakoOnnaId: string;
  pendingTrigger: PendingTrigger;
  noise: {
    cards: PublicNoiseCard[];
    revealedTotal: number;
    remainingFaceDown: number;
    canPass: boolean;
    passBlockedByZero: boolean;
    round: number;
  };
  allowedActions: string[];
}

export interface PlayerSnapshot {
  playerId: string;
  displayName: string;
  role: PlayerRole;
  connected: boolean;
  isHost: boolean;
}

export interface RoomSnapshot {
  roomCode: string;
  status: "lobby" | "playing";
  revision: number;
  players: PlayerSnapshot[];
  you: {
    playerId: string;
    displayName: string;
    role: PlayerRole;
    isHost: boolean;
    canAct: boolean;
  };
  canStart: boolean;
  game: PublicNoiseView | null;
  log: string[];
}

export interface ClientSession {
  roomCode: string;
  playerId: string;
  reconnectToken: string;
}

export interface SessionResponse {
  session: ClientSession;
  snapshot: RoomSnapshot;
}

export interface ReconnectResponse extends SessionResponse {
  replacedSocketId: string | null;
}

export interface ActionResult {
  snapshot: RoomSnapshot;
  duplicate: boolean;
}

export interface SocketError {
  code: string;
  message: string;
}

export type SocketAck<T> =
  | { ok: true; data: T }
  | { ok: false; error: SocketError };

export type GameActionPayload =
  | {
      type: "noise.flip" | "noise.pass";
      cardPosition: number;
      actionId: string;
    }
  | {
      type: "turn.endVisitor" | "turn.endHakoOnna";
      actionId: string;
    };

export interface ClientToServerEvents {
  "room.create": (
    payload: { displayName: string },
    respond: (ack: SocketAck<SessionResponse>) => void,
  ) => void;
  "room.join": (
    payload: { roomCode: string; displayName: string },
    respond: (ack: SocketAck<SessionResponse>) => void,
  ) => void;
  "room.reconnect": (
    payload: ClientSession,
    respond: (ack: SocketAck<ReconnectResponse>) => void,
  ) => void;
  "game.start": (
    payload: Record<string, never>,
    respond: (ack: SocketAck<RoomSnapshot>) => void,
  ) => void;
  "game.action": (
    payload: GameActionPayload,
    respond: (ack: SocketAck<ActionResult>) => void,
  ) => void;
  "room.snapshot": (
    payload: Record<string, never>,
    respond: (ack: SocketAck<RoomSnapshot>) => void,
  ) => void;
}

export interface ServerToClientEvents {
  "room.snapshot": (snapshot: RoomSnapshot) => void;
  "session.replaced": () => void;
}
