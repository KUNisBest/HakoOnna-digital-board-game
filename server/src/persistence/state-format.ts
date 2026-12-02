export const ROOM_STATE_FORMAT_VERSION = 2;

export interface PersistedRoomState {
  game: unknown;
  board: unknown;
  story: unknown;
  powers: unknown;
}
