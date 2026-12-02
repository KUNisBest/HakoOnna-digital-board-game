import type { VisitorItemPoolMode } from "@hako/shared";

export const ROOM_STATE_FORMAT_VERSION = 4;

export interface PersistedRoomState {
  visitorItemPoolMode: VisitorItemPoolMode;
  game: unknown;
  board: unknown;
  story: unknown;
  powers: unknown;
}
