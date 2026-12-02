export const ROOM_STATE_FORMAT_VERSION = 1;

export interface PersistedRoomState {
  game: unknown;
  board: unknown;
  story: unknown;
  powers: unknown;
}
