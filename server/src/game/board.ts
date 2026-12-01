import type {
  DoorSide,
  MapFloor,
  MapLinkKind,
  MapRoomSnapshot,
  ShadowSlotKind,
  MapTileSnapshot,
  RoomArea,
  RoomMarkerSnapshot,
} from "@hako/shared";

import { RuleError } from "../rules/noise.ts";

interface RoomDefinition {
  roomId: string;
  name: string;
  subtitle: string;
  area: RoomArea;
  grudge?: boolean;
  entrances?: string[];
  markers?: RoomMarkerSnapshot[];
}

interface DoorDefinition {
  side: DoorSide;
  roomId: string;
}

interface TileDefinition {
  tileId: string;
  title: string;
  subtitle: string;
  floor: MapFloor;
  aspectRatio: number;
  rooms: RoomDefinition[];
  doors: DoorDefinition[];
  internalLinks: Array<[string, string]>;
}

interface PlacedTile {
  tileId: string;
  column: number;
  row: number;
}

export interface BoardLink {
  linkId: string;
  fromRoomId: string;
  toRoomId: string;
  kind: MapLinkKind;
}

export interface BoardState {
  tiles: PlacedTile[];
  links: BoardLink[];
  /** Shadow 坐标相对于所属地图板块，供前端直接定位热点。 */
  shadowSlots: ShadowSlot[];
  positions: Record<string, string>;
  /** 箱女起点属于服务端秘密状态，不会进入 PublicBoardView。 */
  hakoRoomId: string | null;
  mainActionUsed: boolean;
}

export interface ShadowSlot {
  shadowId: string;
  kind: ShadowSlotKind;
  roomId: string;
  tileId: string;
  x: number;
  y: number;
  label: string | null;
  labelVerification: "confirmed" | "pending";
}

export interface CreateBoardOptions {
  shuffle?: (tileIds: string[]) => string[];
}

/**
 * 房间外部门位来自已确认 SVG 的绘制注释。
 * 双房间板块的外门绑定到实际连通的具体房间，而不是整个板块。
 */
const TILE_DEFINITIONS: Record<string, TileDefinition> = {
  hall: {
    tileId: "hall",
    title: "1F Hall / Entrance",
    subtitle: "1 楼大厅 / 入口",
    floor: "first",
    aspectRatio: 1200 / 1800,
    rooms: [
      {
        roomId: "1f-hall",
        name: "1F Hall",
        subtitle: "1 楼大厅",
        area: "single",
        entrances: ["Entrance"],
        markers: [
          marker("stairway-1f-hall", "stairway", "2F", 22, 25, "second"),
          marker("entrance-hall", "entrance", "Entrance", 24, 88),
        ],
      },
    ],
    doors: [
      { side: "north", roomId: "1f-hall" },
      { side: "west", roomId: "1f-hall" },
      { side: "east", roomId: "1f-hall" },
    ],
    internalLinks: [],
  },
  "study-red": {
    tileId: "study-red",
    title: "Study / Red Bedroom",
    subtitle: "书房 / 红色卧室",
    floor: "first",
    aspectRatio: 1,
    rooms: [
      {
        roomId: "study",
        name: "Study",
        subtitle: "书房",
        area: "north",
      },
      {
        roomId: "red-bedroom",
        name: "Red Bedroom",
        subtitle: "红色卧室",
        area: "south",
        grudge: true,
        markers: [
          marker("grudge-red-bedroom", "grudge", "GRUDGE", 82, 72),
        ],
      },
    ],
    doors: [
      { side: "north", roomId: "study" },
      { side: "east", roomId: "red-bedroom" },
    ],
    internalLinks: [["study", "red-bedroom"]],
  },
  "blue-2f": {
    tileId: "blue-2f",
    title: "Blue Bedroom / 2F Hall",
    subtitle: "蓝色卧室 / 2 楼大厅",
    floor: "second",
    aspectRatio: 1,
    rooms: [
      {
        roomId: "blue-bedroom",
        name: "Blue Bedroom",
        subtitle: "蓝色卧室",
        area: "north",
      },
      {
        roomId: "2f-hall",
        name: "2F Hall",
        subtitle: "2 楼大厅",
        area: "south",
        markers: [
          marker("stairway-2f-hall", "stairway", "1F", 22, 76, "first"),
        ],
      },
    ],
    doors: [
      { side: "west", roomId: "2f-hall" },
      { side: "east", roomId: "2f-hall" },
    ],
    internalLinks: [["blue-bedroom", "2f-hall"]],
  },
  bath: {
    tileId: "bath",
    title: "Toilet / Bathroom",
    subtitle: "厕所 / 浴室",
    floor: "first",
    aspectRatio: 1,
    rooms: [
      {
        roomId: "toilet",
        name: "Toilet",
        subtitle: "厕所",
        area: "north",
      },
      {
        roomId: "bathroom",
        name: "Bathroom",
        subtitle: "浴室",
        area: "south",
      },
    ],
    doors: [
      { side: "west", roomId: "bathroom" },
      { side: "east", roomId: "bathroom" },
      { side: "south", roomId: "bathroom" },
    ],
    internalLinks: [["toilet", "bathroom"]],
  },
  storage: {
    tileId: "storage",
    title: "Storage Room / Kitchen",
    subtitle: "储藏室 / 厨房",
    floor: "first",
    aspectRatio: 1,
    rooms: [
      {
        roomId: "storage-room",
        name: "Storage Room",
        subtitle: "储藏室",
        area: "north",
        markers: [
          marker(
            "stairway-storage-room",
            "stairway",
            "B",
            22,
            24,
            "basement",
          ),
        ],
      },
      {
        roomId: "kitchen",
        name: "Kitchen",
        subtitle: "厨房",
        area: "south",
      },
    ],
    doors: [{ side: "west", roomId: "kitchen" }],
    internalLinks: [["storage-room", "kitchen"]],
  },
  living: {
    tileId: "living",
    title: "Living Room",
    subtitle: "客厅",
    floor: "first",
    aspectRatio: 1,
    rooms: [
      {
        roomId: "living-room",
        name: "Living Room",
        subtitle: "客厅",
        area: "single",
      },
    ],
    doors: [
      { side: "north", roomId: "living-room" },
      { side: "east", roomId: "living-room" },
      { side: "south", roomId: "living-room" },
      { side: "west", roomId: "living-room" },
    ],
    internalLinks: [],
  },
  kids: {
    tileId: "kids",
    title: "Kid's Bedroom",
    subtitle: "儿童卧室",
    floor: "first",
    aspectRatio: 1,
    rooms: [
      {
        roomId: "kids-bedroom",
        name: "Kid's Bedroom",
        subtitle: "儿童卧室",
        area: "single",
        grudge: true,
        markers: [
          marker("grudge-kids-bedroom", "grudge", "GRUDGE", 82, 66),
        ],
      },
    ],
    doors: [
      { side: "north", roomId: "kids-bedroom" },
      { side: "east", roomId: "kids-bedroom" },
      { side: "west", roomId: "kids-bedroom" },
    ],
    internalLinks: [],
  },
  dining: {
    tileId: "dining",
    title: "Dining Room",
    subtitle: "餐厅",
    floor: "first",
    aspectRatio: 1,
    rooms: [
      {
        roomId: "dining-room",
        name: "Dining Room",
        subtitle: "餐厅",
        area: "single",
      },
    ],
    doors: [
      { side: "north", roomId: "dining-room" },
      { side: "east", roomId: "dining-room" },
      { side: "west", roomId: "dining-room" },
    ],
    internalLinks: [],
  },
  basement: {
    tileId: "basement",
    title: "Basement",
    subtitle: "地下室",
    floor: "basement",
    aspectRatio: 1,
    rooms: [
      {
        roomId: "basement",
        name: "Basement",
        subtitle: "地下室",
        area: "single",
        markers: [
          marker("stairway-basement", "stairway", "1F", 82, 22, "first"),
        ],
      },
    ],
    doors: [],
    internalLinks: [],
  },
};

const FIRST_FLOOR_TILE_IDS = [
  "study-red",
  "bath",
  "storage",
  "living",
  "kids",
  "dining",
] as const;

const START_ROOM_ID = "1f-hall";
export const HAKO_START_ROOM_IDS = [
  "red-bedroom",
  "kids-bedroom",
] as const;
const CARDINAL_OFFSETS: Record<DoorSide, { column: number; row: number }> = {
  north: { column: 0, row: -1 },
  east: { column: 1, row: 0 },
  south: { column: 0, row: 1 },
  west: { column: -1, row: 0 },
};

const SHADOW_LABELS: Record<
  string,
  { label: string; verification: "confirmed" }
> = {
  "living-room-shadow-1": {
    label: "UNDER THE 3-SEAT SOFA",
    verification: "confirmed",
  },
  "living-room-shadow-2": {
    label: "INSIDE THE LARGE VASE",
    verification: "confirmed",
  },
  "living-room-shadow-3": {
    label: "INSIDE THE GRAMOPHONE",
    verification: "confirmed",
  },
  "1f-hall-shadow-1": {
    label: "INSIDE THE GRANDFATHER CLOCK",
    verification: "confirmed",
  },
  "kids-bedroom-shadow-1": {
    label: "IN THE SINK",
    verification: "confirmed",
  },
  "kids-bedroom-shadow-2": {
    label: "INSIDE THE DRAWERS",
    verification: "confirmed",
  },
  "kids-bedroom-shadow-3": {
    label: "UNDER THE BUNK BED",
    verification: "confirmed",
  },
  "kids-bedroom-shadow-4": {
    label: "UNDERNEATH THE TOYS",
    verification: "confirmed",
  },
  "storage-room-shadow-1": {
    label: "INSIDE A LARGE WOODEN CRATE",
    verification: "confirmed",
  },
  "kitchen-shadow-1": {
    label: "INSIDE THE FRIDGE",
    verification: "confirmed",
  },
  "kitchen-shadow-2": {
    label: "IN THE SINK",
    verification: "confirmed",
  },
  "basement-shadow-1": {
    label: "INSIDE A SMELLY OIL DRUM",
    verification: "confirmed",
  },
};

/**
 * Suitcase 不修改地图图源，而是在所属具体房间的空白位置叠加热点。
 * 每个坐标已避开该房间的固定 Shadow，洗牌只移动整张地图板块。
 */
const SUITCASE_SHADOW_ANCHORS: Readonly<
  Record<string, { x: number; y: number }>
> = Object.freeze({
  "1f-hall": { x: 50, y: 50 },
  study: { x: 50, y: 25 },
  "red-bedroom": { x: 50, y: 54 },
  "blue-bedroom": { x: 50, y: 25 },
  "2f-hall": { x: 50, y: 74 },
  toilet: { x: 50, y: 25 },
  bathroom: { x: 50, y: 75 },
  "storage-room": { x: 50, y: 34 },
  kitchen: { x: 50, y: 72 },
  "living-room": { x: 50, y: 50 },
  "kids-bedroom": { x: 50, y: 50 },
  basement: { x: 50, y: 50 },
  "dining-room": { x: 50, y: 55 },
});

/**
 * 前 24 个槽位用于初始故事板块与特殊板块，最终保留一个空 Shadow。
 * 坐标取各自 SVG 卡槽中心，再换算为板块内百分比。
 */
const SHADOW_SLOTS: ShadowSlot[] = [
  slot("1f-hall", "hall", 1, 917, 453, 1800),
  slot("study", "study-red", 1, 972, 295),
  slot("red-bedroom", "study-red", 1, 240, 650),
  slot("red-bedroom", "study-red", 2, 240, 914),
  slot("red-bedroom", "study-red", 3, 930, 914),
  slot("blue-bedroom", "blue-2f", 1, 930, 294),
  slot("2f-hall", "blue-2f", 1, 830, 816),
  slot("storage-room", "storage", 1, 946, 412),
  slot("kitchen", "storage", 1, 248, 860),
  slot("kitchen", "storage", 2, 946, 860),
  slot("living-room", "living", 1, 600, 281),
  slot("living-room", "living", 2, 272, 935),
  slot("living-room", "living", 3, 928, 935),
  slot("kids-bedroom", "kids", 1, 224, 288),
  slot("kids-bedroom", "kids", 2, 878, 324),
  slot("kids-bedroom", "kids", 3, 224, 906),
  slot("kids-bedroom", "kids", 4, 878, 906),
  slot("toilet", "bath", 1, 224, 294),
  slot("toilet", "bath", 2, 934, 294),
  slot("bathroom", "bath", 1, 224, 906),
  slot("basement", "basement", 1, 224, 294),
  slot("basement", "basement", 2, 976, 294),
  slot("basement", "basement", 3, 224, 904),
  slot("dining-room", "dining", 1, 600, 430),
  slot("dining-room", "dining", 2, 600, 890),
];

export function createBoard(options: CreateBoardOptions = {}): BoardState {
  const shuffle = options.shuffle ?? shuffleValues;
  let firstFloor: PlacedTile[] | null = null;

  // 固定门位下并非每种抽取顺序都能完成组盘，因此重新洗牌重试。
  for (let attempt = 0; attempt < 80; attempt += 1) {
    firstFloor = tryPlaceFirstFloor(shuffle);
    if (firstFloor) {
      break;
    }
  }
  if (!firstFloor) {
    throw new RuleError(
      "MAP_SETUP_FAILED",
      "无法按现有门位组合出完整的一楼地图。",
    );
  }

  const tiles: PlacedTile[] = [
    ...firstFloor,
    { tileId: "blue-2f", column: 0, row: 0 },
    { tileId: "basement", column: 0, row: 0 },
  ];
  const links = buildBoardLinks(firstFloor);
  links.push(
    {
      linkId: linkId("stairs", "1f-hall", "2f-hall"),
      fromRoomId: "1f-hall",
      toRoomId: "2f-hall",
      kind: "stairs",
    },
    {
      linkId: linkId("stairs", "storage-room", "basement"),
      fromRoomId: "storage-room",
      toRoomId: "basement",
      kind: "stairs",
    },
  );

  return {
    tiles,
    links,
    shadowSlots: SHADOW_SLOTS.map((entry) => ({ ...entry })),
    positions: {},
    hakoRoomId: null,
    mainActionUsed: false,
  };
}

function slot(
  roomId: string,
  tileId: string,
  index: number,
  centerX: number,
  centerY: number,
  canvasHeight = 1200,
): ShadowSlot {
  // 大厅画布高度为 1800，其余方形板块为 1200；纵坐标不能统一尺寸。
  return {
    shadowId: `${roomId}-shadow-${index}`,
    kind: "fixed",
    roomId,
    tileId,
    x: Math.round((centerX / 1200) * 10_000) / 100,
    y: Math.round((centerY / canvasHeight) * 10_000) / 100,
    label: SHADOW_LABELS[`${roomId}-shadow-${index}`]?.label ?? null,
    labelVerification:
      SHADOW_LABELS[`${roomId}-shadow-${index}`]?.verification ?? "pending",
  };
}

export function createSuitcaseShadowSlot(
  board: BoardState,
  roomId: string,
): ShadowSlot {
  const roomSlots = board.shadowSlots.filter(
    (slot) => slot.roomId === roomId,
  );
  const fixedSlot = roomSlots.find((slot) => slot.kind === "fixed");
  if (!fixedSlot) {
    throw new RuleError(
      "SUITCASE_ROOM_INVALID",
      "Suitcase 必须绑定到当前地图上的具体房间。",
    );
  }
  if (roomSlots.some((slot) => slot.kind === "suitcase")) {
    throw new RuleError(
      "SUITCASE_DUPLICATE_STATE",
      "该房间已经有服务器权威的 Suitcase Shadow。",
    );
  }
  const anchor = SUITCASE_SHADOW_ANCHORS[roomId] ?? { x: 50, y: 50 };
  return {
    shadowId: `${roomId}-suitcase-1`,
    kind: "suitcase",
    roomId,
    tileId: fixedSlot.tileId,
    x: anchor.x,
    y: anchor.y,
    label: "INSIDE THE SUITCASE",
    labelVerification: "confirmed",
  };
}

function marker(
  markerId: string,
  kind: RoomMarkerSnapshot["kind"],
  label: string,
  x: number,
  y: number,
  destinationFloor?: MapFloor,
): RoomMarkerSnapshot {
  return {
    markerId,
    kind,
    label,
    x,
    y,
    verification: "confirmed",
    ...(destinationFloor ? { destinationFloor } : {}),
  };
}

export function placeVisitors(
  board: BoardState,
  visitorIds: string[],
): void {
  board.positions = Object.fromEntries(
    visitorIds.map((playerId) => [playerId, START_ROOM_ID]),
  );
  board.mainActionUsed = false;
}

export function availableMoves(
  board: BoardState,
  playerId: string,
  blockedLinkIds: readonly string[] = [],
): string[] {
  const currentRoomId = board.positions[playerId];
  if (!currentRoomId) {
    return [];
  }
  return connectedRoomIds(board, currentRoomId, blockedLinkIds).filter(
    (roomId) => roomId !== currentRoomId,
  );
}

/** 包含当前房间本身，以及通过门、内部门或固定楼梯直接相连的房间。 */
export function connectedRoomIds(
  board: BoardState,
  currentRoomId: string,
  blockedLinkIds: readonly string[] = [],
): string[] {
  const blocked = new Set(blockedLinkIds);
  return board.links
    .flatMap((link) => {
      if (blocked.has(link.linkId)) {
        return [];
      }
      if (link.fromRoomId === currentRoomId) {
        return [link.toRoomId];
      }
      if (link.toRoomId === currentRoomId) {
        return [link.fromRoomId];
      }
      return [];
    })
    .filter((roomId, index, values) => values.indexOf(roomId) === index)
    .concat(currentRoomId)
    .filter((roomId, index, values) => values.indexOf(roomId) === index)
    .sort();
}

/**
 * Uses only the authoritative door/internal/stair graph.
 * One graph edge always costs one room step, regardless of table geometry.
 */
export function distanceToRoom(
  board: BoardState,
  fromRoomId: string,
  targetRoomId: string,
  blockedLinkIds: readonly string[] = [],
): number | null {
  if (fromRoomId === targetRoomId) {
    return 0;
  }
  const blocked = new Set(blockedLinkIds);
  const adjacency = new Map<string, Set<string>>();
  for (const link of board.links) {
    if (blocked.has(link.linkId)) {
      continue;
    }
    addNeighbor(adjacency, link.fromRoomId, link.toRoomId);
    addNeighbor(adjacency, link.toRoomId, link.fromRoomId);
  }

  const distances = new Map<string, number>([[fromRoomId, 0]]);
  const queue = [fromRoomId];
  for (let index = 0; index < queue.length; index += 1) {
    const roomId = queue[index];
    if (!roomId) {
      continue;
    }
    const distance = distances.get(roomId);
    if (distance === undefined) {
      continue;
    }
    for (const neighbor of [...(adjacency.get(roomId) ?? [])].sort()) {
      if (distances.has(neighbor)) {
        continue;
      }
      const nextDistance = distance + 1;
      if (neighbor === targetRoomId) {
        return nextDistance;
      }
      distances.set(neighbor, nextDistance);
      queue.push(neighbor);
    }
  }
  return null;
}

/**
 * Returns every connected room that reduces the shortest legal graph
 * distance by exactly one. Equal-length shortest routes remain available.
 */
export function movesTowardRoom(
  board: BoardState,
  fromRoomId: string,
  targetRoomId: string,
  blockedLinkIds: readonly string[] = [],
): string[] {
  const currentDistance = distanceToRoom(
    board,
    fromRoomId,
    targetRoomId,
    blockedLinkIds,
  );
  if (currentDistance === null || currentDistance === 0) {
    return [];
  }
  return connectedRoomIds(board, fromRoomId, blockedLinkIds)
    .filter((roomId) => roomId !== fromRoomId)
    .filter(
      (roomId) =>
        distanceToRoom(
          board,
          roomId,
          targetRoomId,
          blockedLinkIds,
        ) === currentDistance - 1,
    )
    .sort();
}

export function moveVisitor(
  board: BoardState,
  playerId: string,
  roomId: string,
  blockedLinkIds: readonly string[] = [],
): void {
  if (board.mainActionUsed) {
    throw new RuleError(
      "MAIN_ACTION_ALREADY_USED",
      "本回合的主动作已经使用。",
    );
  }
  const moves = availableMoves(board, playerId, blockedLinkIds);
  if (!moves.includes(roomId)) {
    throw new RuleError(
      "ROOM_NOT_ADJACENT",
      "只能移动到通过门或楼梯连接的房间。",
    );
  }
  board.positions[playerId] = roomId;
  board.mainActionUsed = true;
}

export function roomIdsForFloor(
  board: BoardState,
  roomId: string,
): string[] {
  const floor = roomFloor(board, roomId);
  return publicBoardRooms()
    .filter((room) => {
      const tile = board.tiles.find((candidate) => candidate.tileId === room.tileId);
      return tile ? requireTile(tile.tileId).floor === floor : false;
    })
    .map((room) => room.roomId)
    .sort();
}

export function roomFloor(
  board: BoardState,
  roomId: string,
): MapFloor | null {
  const room = publicBoardRooms().find((candidate) => candidate.roomId === roomId);
  if (!room) {
    return null;
  }
  const tile = board.tiles.find((candidate) => candidate.tileId === room.tileId);
  return tile ? requireTile(tile.tileId).floor : null;
}

export function publicBoardRooms(): MapRoomSnapshot[] {
  return Object.values(TILE_DEFINITIONS).flatMap((tile) =>
    tile.rooms.map((room) => {
      const nameMarker = marker(
        `room-name-${room.roomId}`,
        "room-name",
        room.name,
        50,
        room.area === "north"
          ? 32
          : room.area === "south"
            ? 70
            : 50,
      );
      return {
        roomId: room.roomId,
        name: room.name,
        subtitle: room.subtitle,
        tileId: tile.tileId,
        area: room.area,
        grudge: room.grudge ?? false,
        entrances: [...(room.entrances ?? [])],
        markers: [
          ...(room.markers ?? []).map((entry) => ({ ...entry })),
          nameMarker,
        ],
      };
    }),
  );
}

export function roomName(roomId: string): string {
  return (
    publicBoardRooms().find((room) => room.roomId === roomId)?.name ??
    roomId
  );
}

export function publicBoardTiles(tiles: PlacedTile[]): MapTileSnapshot[] {
  return tiles.map((placed) => {
    const definition = requireTile(placed.tileId);
    // 1F Hall 原图是 2:3 长方形，必须保留比例，不能由前端压成正方形。
    return {
      tileId: definition.tileId,
      title: definition.title,
      subtitle: definition.subtitle,
      floor: definition.floor,
      column: placed.column,
      row: placed.row,
      aspectRatio: definition.aspectRatio,
    };
  });
}

export function boardLinks(board: BoardState): BoardLink[] {
  return board.links.map((link) => ({ ...link }));
}

function tryPlaceFirstFloor(
  shuffle: (tileIds: string[]) => string[],
): PlacedTile[] | null {
  const placed: PlacedTile[] = [
    { tileId: "hall", column: 0, row: 0 },
  ];
  const order = shuffle([...FIRST_FLOOR_TILE_IDS]);

  for (const tileId of order) {
    const candidates = findPlacements(placed, tileId);
    const candidate = candidates[0];
    if (!candidate) {
      return null;
    }
    placed.push({ tileId, ...candidate });
  }
  return placed;
}

function findPlacements(
  placed: PlacedTile[],
  tileId: string,
): Array<{ column: number; row: number }> {
  // 只考虑与已放置房间通过一对相对门相连的空格。
  const candidates = new Map<string, { column: number; row: number }>();
  for (const existing of placed) {
    for (const offset of Object.values(CARDINAL_OFFSETS)) {
      const column = existing.column + offset.column;
      const row = existing.row + offset.row;
      if (placed.some((tile) => tile.column === column && tile.row === row)) {
        continue;
      }
      if (hasConnectingDoor(placed, tileId, column, row)) {
        candidates.set(`${column},${row}`, { column, row });
      }
    }
  }
  return [...candidates.values()].sort(
    (left, right) => left.row - right.row || left.column - right.column,
  );
}

function hasConnectingDoor(
  placed: PlacedTile[],
  tileId: string,
  column: number,
  row: number,
): boolean {
  const tile = requireTile(tileId);
  for (const [side, offset] of Object.entries(CARDINAL_OFFSETS) as Array<
    [DoorSide, { column: number; row: number }]
  >) {
    const neighbor = placed.find(
      (candidate) =>
        candidate.column === column + offset.column &&
        candidate.row === row + offset.row,
    );
    if (!neighbor) {
      continue;
    }
    const opposite = oppositeSide(side);
    const neighborDefinition = requireTile(neighbor.tileId);
    if (
      tile.doors.some((door) => door.side === side) &&
      neighborDefinition.doors.some((door) => door.side === opposite)
    ) {
      return true;
    }
  }
  return false;
}

function buildBoardLinks(firstFloor: PlacedTile[]): BoardLink[] {
  const links: BoardLink[] = [];
  for (const placed of firstFloor) {
    const tile = requireTile(placed.tileId);
    for (const door of tile.doors) {
      const offset = CARDINAL_OFFSETS[door.side];
      const neighbor = firstFloor.find(
        (candidate) =>
          candidate.column === placed.column + offset.column &&
          candidate.row === placed.row + offset.row,
      );
      if (!neighbor) {
        continue;
      }
      const oppositeDoor = requireTile(neighbor.tileId).doors.find(
        (candidate) => candidate.side === oppositeSide(door.side),
      );
      // 只有双方在共享边上都有门，才建立可移动连接。
      if (oppositeDoor) {
        links.push(
          createBoardLink(
            "door",
            door.roomId,
            oppositeDoor.roomId,
          ),
        );
      }
    }
    for (const [fromRoomId, toRoomId] of tile.internalLinks) {
      // 同一板块内的双房间通过内部房门相连。
      links.push(createBoardLink("internal", fromRoomId, toRoomId));
    }
  }
  return deduplicateLinks(links);
}

function createBoardLink(
  kind: MapLinkKind,
  fromRoomId: string,
  toRoomId: string,
): BoardLink {
  return {
    linkId: linkId(kind, fromRoomId, toRoomId),
    fromRoomId,
    toRoomId,
    kind,
  };
}

function linkId(
  kind: MapLinkKind,
  fromRoomId: string,
  toRoomId: string,
): string {
  return `${kind}:${[fromRoomId, toRoomId].sort().join("__")}`;
}

function deduplicateLinks(links: BoardLink[]): BoardLink[] {
  const seen = new Set<string>();
  return links.filter((link) => {
    const rooms = [link.fromRoomId, link.toRoomId].sort().join("|");
    const key = `${rooms}|${link.kind}`;
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

function addNeighbor(
  adjacency: Map<string, Set<string>>,
  fromRoomId: string,
  toRoomId: string,
): void {
  const neighbors = adjacency.get(fromRoomId) ?? new Set<string>();
  neighbors.add(toRoomId);
  adjacency.set(fromRoomId, neighbors);
}

function oppositeSide(side: DoorSide): DoorSide {
  switch (side) {
    case "north":
      return "south";
    case "east":
      return "west";
    case "south":
      return "north";
    case "west":
      return "east";
  }
}

function requireTile(tileId: string): TileDefinition {
  const tile = TILE_DEFINITIONS[tileId];
  if (!tile) {
    throw new RuleError("UNKNOWN_MAP_TILE", `未知地图板块：${tileId}`);
  }
  return tile;
}

function shuffleValues<T>(values: T[]): T[] {
  for (let index = values.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    const value = values[index];
    const swapValue = values[swapIndex];
    if (value === undefined || swapValue === undefined) {
      continue;
    }
    values[index] = swapValue;
    values[swapIndex] = value;
  }
  return values;
}

function randomItem<T>(items: T[]): T {
  const item = items[Math.floor(Math.random() * items.length)];
  if (item === undefined) {
    throw new RuleError("EMPTY_SELECTION", "无法从空列表中选择地图位置。");
  }
  return item;
}
