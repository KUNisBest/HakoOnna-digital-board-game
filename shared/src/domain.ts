import type { PublicBoardView } from "./board.ts";

export type RoomStatus = "lobby" | "playing";
export type PlayerRole = "unassigned" | "hako-onna" | "visitor";
export type GamePhase =
  | "VISITOR_NOISE_STEP"
  | "VISITOR_MAIN_ACTION"
  | "HAKO_TURN";
export type PendingTrigger = "none" | "made-noise" | "time-overdue";
export type NoiseCardStatus = "face-down" | "revealed" | "taken";

export interface ClientSession {
  roomCode: string;
  playerId: string;
  reconnectToken: string;
}

export interface PlayerSnapshot {
  playerId: string;
  displayName: string;
  role: PlayerRole;
  connected: boolean;
  isHost: boolean;
}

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

export interface RoomSnapshot {
  roomCode: string;
  status: RoomStatus;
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
  board: PublicBoardView | null;
  log: string[];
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

export interface RoomDescription {
  roomCode: string;
  status: RoomStatus;
  playerCount: number;
}
