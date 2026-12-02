import type { VisitorItemPoolMode } from "@hako/shared";

export const ROOM_STATE_FORMAT_VERSION = 3;

export interface PersistedRoomState {
  visitorItemPoolMode: VisitorItemPoolMode;
  game: unknown;
  board: unknown;
  story: unknown;
  powers: unknown;
}
