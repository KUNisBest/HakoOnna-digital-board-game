import type {
  DoorSide,
  MapFloor,
  MapLinkKind,
  MapRoomSnapshot,
  MapTileSnapshot,
  RoomArea,
} from "@hako/shared";

import { RuleError } from "../rules/noise.ts";

interface RoomDefinition {
  roomId: string;
  name: string;
  subtitle: string;
  area: RoomArea;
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
  rooms: RoomDefinition[];
  doors: DoorDefinition[];
  internalLinks: Array<[string, string]>;
}

interface PlacedTile {
  tileId: string;
  column: number;
  row: number;
}

interface BoardLink {
  fromRoomId: string;
  toRoomId: string;
  kind: MapLinkKind;
}

export interface BoardState {
  tiles: PlacedTile[];
  links: BoardLink[];
  positions: Record<string, string>;
  hakoRoomId: string;
  mainActionUsed: boolean;
}

export interface CreateBoardOptions {
  shuffle?: (tileIds: string[]) => string[];
  selectHakoStart?: (roomIds: string[]) => string;
}

const TILE_DEFINITIONS: Record<string, TileDefinition> = {
  hall: {
    tileId: "hall",
    title: "1F Hall / Entrance",
    subtitle: "1 楼大厅 / 入口",
    floor: "first",
    rooms: [
      {
        roomId: "1f-hall",
        name: "1F Hall",
        subtitle: "1 楼大厅",
        area: "single",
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
    rooms: [
      {
        roomId: "storage-room",
        name: "Storage Room",
        subtitle: "储藏室",
        area: "north",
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
    rooms: [
      {
        roomId: "kids-bedroom",
        name: "Kid's Bedroom",
        subtitle: "儿童卧室",
        area: "single",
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
    rooms: [
      {
        roomId: "basement",
        name: "Basement",
        subtitle: "地下室",
        area: "single",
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
const HAKO_START_ROOM_IDS = ["red-bedroom", "kids-bedroom"] as const;
const CARDINAL_OFFSETS: Record<DoorSide, { column: number; row: number }> = {
  north: { column: 0, row: -1 },
  east: { column: 1, row: 0 },
  south: { column: 0, row: 1 },
  west: { column: -1, row: 0 },
};

export function createBoard(options: CreateBoardOptions = {}): BoardState {
  const shuffle = options.shuffle ?? shuffleValues;
  let firstFloor: PlacedTile[] | null = null;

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
      fromRoomId: "1f-hall",
      toRoomId: "2f-hall",
      kind: "stairs",
    },
    {
      fromRoomId: "storage-room",
      toRoomId: "basement",
      kind: "stairs",
    },
  );

  const selectHakoStart =
    options.selectHakoStart ?? ((roomIds) => randomItem(roomIds));
  const hakoRoomId = selectHakoStart([...HAKO_START_ROOM_IDS]);
  if (
    !HAKO_START_ROOM_IDS.includes(
      hakoRoomId as (typeof HAKO_START_ROOM_IDS)[number],
    )
  ) {
    throw new RuleError(
      "INVALID_HAKO_START",
      "箱女必须从红色卧室或儿童卧室开始。",
    );
  }

  return {
    tiles,
    links,
    positions: {},
    hakoRoomId,
    mainActionUsed: false,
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
): string[] {
  const currentRoomId = board.positions[playerId];
  if (!currentRoomId) {
    return [];
  }
  return board.links
    .flatMap((link) => {
      if (link.fromRoomId === currentRoomId) {
        return [link.toRoomId];
      }
      if (link.toRoomId === currentRoomId) {
        return [link.fromRoomId];
      }
      return [];
    })
    .filter((roomId, index, values) => values.indexOf(roomId) === index)
    .sort();
}

export function moveVisitor(
  board: BoardState,
  playerId: string,
  roomId: string,
): void {
  if (board.mainActionUsed) {
    throw new RuleError(
      "MAIN_ACTION_ALREADY_USED",
      "本回合的主动作已经使用。",
    );
  }
  const moves = availableMoves(board, playerId);
  if (!moves.includes(roomId)) {
    throw new RuleError(
      "ROOM_NOT_ADJACENT",
      "只能移动到通过门或楼梯连接的房间。",
    );
  }
  board.positions[playerId] = roomId;
  board.mainActionUsed = true;
}

export function publicBoardRooms(): MapRoomSnapshot[] {
  return Object.values(TILE_DEFINITIONS).flatMap((tile) =>
    tile.rooms.map((room) => ({
      roomId: room.roomId,
      name: room.name,
      subtitle: room.subtitle,
      tileId: tile.tileId,
      area: room.area,
    })),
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
    return {
      tileId: definition.tileId,
      title: definition.title,
      subtitle: definition.subtitle,
      floor: definition.floor,
      column: placed.column,
      row: placed.row,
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
      if (oppositeDoor) {
        links.push({
          fromRoomId: door.roomId,
          toRoomId: oppositeDoor.roomId,
          kind: "door",
        });
      }
    }
    for (const [fromRoomId, toRoomId] of tile.internalLinks) {
      links.push({ fromRoomId, toRoomId, kind: "internal" });
    }
  }
  return deduplicateLinks(links);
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
