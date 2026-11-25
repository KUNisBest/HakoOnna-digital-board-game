export type MapFloor = "first" | "second" | "basement";
export type DoorSide = "north" | "east" | "south" | "west";
export type RoomArea = "north" | "south" | "single";
export type MapLinkKind = "door" | "internal" | "stairs";

export interface MapTileSnapshot {
  tileId: string;
  title: string;
  subtitle: string;
  floor: MapFloor;
  column: number;
  row: number;
}

export interface MapRoomSnapshot {
  roomId: string;
  name: string;
  subtitle: string;
  tileId: string;
  area: RoomArea;
}

export interface MapLinkSnapshot {
  fromRoomId: string;
  toRoomId: string;
  kind: MapLinkKind;
}

export interface MapOccupantSnapshot {
  playerId: string;
  displayName: string;
  roomId: string;
}

export interface PublicBoardView {
  tiles: MapTileSnapshot[];
  rooms: MapRoomSnapshot[];
  links: MapLinkSnapshot[];
  occupants: MapOccupantSnapshot[];
  availableMoves: string[];
  currentRoomId: string | null;
  mainActionUsed: boolean;
}
