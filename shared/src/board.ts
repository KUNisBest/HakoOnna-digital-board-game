import type { StoryTileSnapshot } from "./domain.ts";

export type MapFloor = "first" | "second" | "basement";
export type DoorSide = "north" | "east" | "south" | "west";
export type RoomArea = "north" | "south" | "single";
export type MapLinkKind = "door" | "internal" | "stairs";
export type VerificationStatus = "confirmed" | "pending";
export type ShadowSlotKind = "fixed" | "suitcase";
export type RoomMarkerKind =
  | "grudge"
  | "stairway"
  | "entrance"
  | "room-name"
  | "other";

/** 印刷标记坐标相对于所属地图板块，不依赖当前屏幕尺寸。 */
export interface RoomMarkerSnapshot {
  markerId: string;
  kind: RoomMarkerKind;
  label: string;
  x: number;
  y: number;
  verification: VerificationStatus;
  /** 仅楼梯标记使用，明确印刷目标楼层。 */
  destinationFloor?: MapFloor;
}

export interface MapTileSnapshot {
  tileId: string;
  title: string;
  subtitle: string;
  floor: MapFloor;
  column: number;
  row: number;
  aspectRatio: number;
}

export interface MapRoomSnapshot {
  roomId: string;
  name: string;
  subtitle: string;
  tileId: string;
  area: RoomArea;
  grudge: boolean;
  entrances: string[];
  markers: RoomMarkerSnapshot[];
}

export interface MapLinkSnapshot {
  /** 供服务器校验 Door Barrier 的稳定连接标识。 */
  linkId: string;
  fromRoomId: string;
  toRoomId: string;
  kind: MapLinkKind;
}

export interface MapOccupantSnapshot {
  playerId: string;
  displayName: string;
  roomId: string;
}

export interface MapShadowSnapshot {
  shadowId: string;
  kind: ShadowSlotKind;
  roomId: string;
  /** 所属地图板块；不是故事板块 ID。 */
  mapTileId: string;
  /** 印刷位置名称，属于公开信息；无法确认时为 null。 */
  label: string | null;
  labelVerification: VerificationStatus;
  x: number;
  y: number;
  occupied: boolean;
  faceUp: boolean;
  /** 仅当服务器已公开翻开该板块时才包含具体内容。 */
  revealedTile: StoryTileSnapshot | null;
  selectable: boolean;
}

export interface PublicBoardView {
  tiles: MapTileSnapshot[];
  rooms: MapRoomSnapshot[];
  links: MapLinkSnapshot[];
  occupants: MapOccupantSnapshot[];
  /** Shadow 只公开“是否有板块”，具体板块内容仅进入 Peek 私有结果。 */
  shadows: MapShadowSnapshot[];
  /** 这些目标由服务端按当前行动者计算，非当前玩家会收到空数组。 */
  availableMoves: string[];
  currentRoomId: string | null;
  mainActionUsed: boolean;
}
