import type {
  MapShadowSnapshot,
  PeekResultView,
  StoryTileCategory,
  StoryTileSnapshot,
} from "@hako/shared";

import {
  type BoardState,
  type ShadowSlot,
} from "./board.ts";
import { RuleError } from "../rules/noise.ts";

interface StoryTileDefinition {
  id: string;
  category: StoryTileCategory;
  displayName: string;
  effectText: string | null;
  portable: boolean;
}

interface PendingPeek {
  playerId: string;
  shadowId: string;
  tileIds: string[];
  canTake: boolean;
  canLeave: boolean;
  outcome: PeekResultView["outcome"];
  message: string;
}

export interface StoryState {
  slots: Record<string, string[]>;
  /** 这里只记录服务端真实朝向；对外结果通过个人 Peek 视图下发。 */
  faceUp: Record<string, boolean>;
  carried: Record<string, string[]>;
  diaryTiles: string[];
  pendingPeek: PendingPeek | null;
  lastPeek: Record<string, PeekResultView>;
  emptyTileIds: string[];
  safeShadowId: string;
  safeCombination: number[];
  weaknessTileId: string;
  bonesShadowId: string;
  hakoShadowId: string;
  locationTileId: string | null;
}

export interface StorySetupOptions {
  shuffle?: <T>(values: T[]) => T[];
}

export interface PeekResolution {
  killedPlayerId: string | null;
  outcome: PeekResultView["outcome"];
}

const DIARY_TILES: StoryTileDefinition[] = Array.from(
  { length: 10 },
  (_, index) => ({
    id: `ST-DIARY-${String(index + 1).padStart(2, "0")}`,
    category: "diary",
    displayName: `Diary Page ${index + 1}`,
    effectText: "揭示后放到对应的 Diary 卡上。",
    portable: false,
  }),
);

const COMBINATION_TILES: StoryTileDefinition[] = Array.from(
  { length: 6 },
  (_, index) => ({
    id: `ST-COMBINATION-${String(index + 1).padStart(2, "0")}`,
    category: "combination",
    displayName: `Combination ${index + 1}`,
    effectText: "可以面朝下拿走并放在自己面前，或留在原处。",
    portable: true,
  }),
);

const WEAKNESS_TILES: StoryTileDefinition[] = [
  weakness("ST-WEAKNESS-01", "Wooden Stake"),
  weakness("ST-WEAKNESS-02", "Rusty Chain"),
  weakness("ST-WEAKNESS-03", "Gasoline"),
];

const HAKOBITO_TILES: StoryTileDefinition[] = Array.from(
  { length: 4 },
  (_, index) => ({
    id: `ST-HAKOBITO-${String(index + 1).padStart(2, "0")}`,
    category: "hakobito",
    displayName: `Hakobito Color Slot ${String(index + 1).padStart(2, "0")}`,
    effectText: "查看者死亡，板块随后翻回面朝下。",
    portable: false,
  }),
);

const DISTRIBUTED_ITEMS: StoryTileDefinition[] = [
  item("ST-ITEM-02", "Secret Exit", false),
  item("ST-ITEM-05", "Doll Mary"),
  item("ST-ITEM-06", "Fire Extinguisher"),
  item("ST-ITEM-07", "Strange Charm"),
  item("ST-ITEM-08", "Wooden Stake"),
  item("ST-ITEM-09", "Rusty Chain"),
  item("ST-ITEM-10", "Gasoline"),
];

const SPECIAL_TILES: Record<string, StoryTileDefinition> = {
  "ST-ITEM-01": item("ST-ITEM-01", "Bones", false),
  "ST-ITEM-03": item("ST-ITEM-03", "Safe", false),
  "ST-ITEM-04": item("ST-ITEM-04", "Key Ring"),
  "ST-HAKO-01": {
    id: "ST-HAKO-01",
    category: "hako-onna",
    displayName: "Hako Onna",
    effectText: "查看者死亡，板块随后翻回面朝下。",
    portable: false,
  },
};

const EMPTY_TILES: StoryTileDefinition[] = Array.from(
  { length: 24 },
  (_, index) => ({
    id: `ST-EMPTY-${String(index + 1).padStart(2, "0")}`,
    category: "empty",
    displayName: "Empty",
    effectText: null,
    portable: false,
  }),
);

// 内部 ID 用于服务器追踪；未确认的独立卡面文字不会进入这份运行时表。
const ALL_TILES = new Map(
  [
    ...DIARY_TILES,
    ...COMBINATION_TILES,
    ...WEAKNESS_TILES,
    ...HAKOBITO_TILES,
    ...DISTRIBUTED_ITEMS,
    ...Object.values(SPECIAL_TILES),
    ...EMPTY_TILES,
  ].map((tile) => [tile.id, tile]),
);

export const STORY_TILE_IDS: readonly string[] = Object.freeze([
  ...ALL_TILES.keys(),
]);

export function createStoryState(
  board: BoardState,
  options: StorySetupOptions = {},
): StoryState {
  const shuffle = options.shuffle ?? shuffleValues;
  const slots = Object.fromEntries(
    board.shadowSlots.map((slot) => [slot.shadowId, [] as string[]]),
  );
  const faceUp = Object.fromEntries(
    board.shadowSlots.map((slot) => [slot.shadowId, false]),
  );

  // Safe 始终在 Study；其余板块才洗混后填入 Shadow。
  const safeSlots = board.shadowSlots.filter(
    (slot) => slot.roomId === "study",
  );
  const safeSlot = safeSlots[0];
  if (!safeSlot) {
    throw new RuleError("SAFE_SLOT_MISSING", "书房缺少固定的 Safe 暗格。");
  }
  slots[safeSlot.shadowId] = ["ST-ITEM-03"];

  // 箱女先秘密选择 3 个 Safe 数字，剩余 3 个数字才进入 Shadow 牌堆。
  const shuffledCombinations = shuffle([...COMBINATION_TILES]);
  const safeCombination = shuffledCombinations
    .slice(0, 3)
    .map((tile) => Number(tile.displayName.split(" ")[1]));
  const combinationDeck = shuffledCombinations.slice(3);
  const shuffledWeaknesses = shuffle([...WEAKNESS_TILES]);
  const weakness = shuffledWeaknesses[0];
  if (!weakness) {
    throw new RuleError("WEAKNESS_MISSING", "缺少箱女弱点板块。");
  }
  const deck = shuffle([
    ...DIARY_TILES,
    ...combinationDeck,
    ...shuffledWeaknesses.slice(1),
    ...DISTRIBUTED_ITEMS,
  ]);
  if (deck.length !== 22) {
    throw new RuleError(
      "INVALID_STORY_DECK",
      "初始 Shadow 牌堆必须包含 22 张故事板块。",
    );
  }

  const remainingSlots = board.shadowSlots.filter(
    (slot) => slot.shadowId !== safeSlot.shadowId,
  );
  const shuffledSlots = shuffle([...remainingSlots]);
  for (const [index, tile] of deck.entries()) {
    const slot = shuffledSlots[index];
    if (!slot) {
      throw new RuleError("SHADOW_CAPACITY", "Shadow 数量不足。");
    }
    slots[slot.shadowId] = [tile.id];
  }

  // 空板块只在拿走/揭示板块后补位，不参与初始洗牌。
  const emptyTileIds = EMPTY_TILES.map((tile) => tile.id);
  const emptySlots = shuffledSlots.slice(deck.length);

  const bonesCandidates = board.shadowSlots.filter(
    (slot) => slot.shadowId !== safeSlot.shadowId,
  );
  // Bones 由箱女秘密放置；若目标已有板块，则把原板块转移到空 Shadow。
  const bonesSlot = randomItem(bonesCandidates);
  const occupying = slots[bonesSlot.shadowId] ?? [];
  if (occupying.length > 0) {
    const emptySlot = emptySlots.find(
      (slot) => (slots[slot.shadowId] ?? []).length === 0,
    );
    if (!emptySlot) {
      throw new RuleError("SHADOW_CAPACITY", "无法放置 Bones。");
    }
    slots[emptySlot.shadowId] = occupying;
  }
  slots[bonesSlot.shadowId] = ["ST-ITEM-01"];

  // 箱女从 Red Bedroom 或 Kid's Bedroom 的已有板块中替换一个位置。
  const hakoStartSlots = board.shadowSlots.filter(
    (slot) =>
      slot.roomId === board.hakoRoomId &&
      slot.shadowId !== safeSlot.shadowId &&
      slot.shadowId !== bonesSlot.shadowId &&
      (slots[slot.shadowId]?.length ?? 0) > 0,
  );
  const hakoSlot = randomItem(hakoStartSlots);
  const hakoOccupants = slots[hakoSlot.shadowId] ?? [];
  const locationTileId = hakoOccupants.pop() ?? null;
  hakoOccupants.push("ST-HAKO-01");
  slots[hakoSlot.shadowId] = hakoOccupants;

  return {
    slots,
    faceUp,
    carried: {},
    diaryTiles: [],
    pendingPeek: null,
    lastPeek: {},
    emptyTileIds,
    safeShadowId: safeSlot.shadowId,
    safeCombination,
    weaknessTileId: weakness.id,
    bonesShadowId: bonesSlot.shadowId,
    hakoShadowId: hakoSlot.shadowId,
    locationTileId,
  };
}

export function publicShadows(
  board: BoardState,
  story: StoryState,
  playerId: string,
  selectable: boolean,
): MapShadowSnapshot[] {
  const currentRoomId = board.positions[playerId];
  return board.shadowSlots.map((slot) => ({
    shadowId: slot.shadowId,
    roomId: slot.roomId,
    mapTileId: slot.tileId,
    x: slot.x,
    y: slot.y,
    occupied: (story.slots[slot.shadowId]?.length ?? 0) > 0,
    faceUp: story.faceUp[slot.shadowId] ?? false,
    selectable:
      selectable &&
      slot.roomId === currentRoomId &&
      (story.slots[slot.shadowId]?.length ?? 0) > 0,
  }));
}

export function peekShadow(
  story: StoryState,
  shadowId: string,
  playerId: string,
): PeekResultView {
  if (story.pendingPeek) {
    throw new RuleError(
      "PEEK_DECISION_PENDING",
      "请先处理当前暗格的查看结果。",
    );
  }
  const tileIds = story.slots[shadowId] ?? [];
  if (tileIds.length === 0) {
    throw new RuleError("SHADOW_EMPTY", "这个暗格没有可以查看的板块。");
  }
  const tiles = tileIds.map(requireTile);
  // 先处理危险和日记等立即结算类别，再决定可携带板块的玩家选择。
  const hazard = tiles.some(
    (tile) =>
      tile.category === "hako-onna" || tile.category === "hakobito",
  );
  const diary = tiles.find((tile) => tile.category === "diary");
  const portable = !hazard && !diary && tiles.every((tile) => tile.portable);
  const conditional = !hazard && !diary && !portable;
  const outcome: PeekResultView["outcome"] = hazard
    ? "hazard"
    : diary
      ? "diary"
      : portable
        ? "portable"
        : conditional
          ? "conditional"
          : "empty";

  let message: string;
  if (hazard) {
    message = "发现箱女：该访客死亡。";
  } else if (diary) {
    message = "发现日记页，已放入日记收藏。";
    removeTilesAndReplace(story, shadowId, [diary.id]);
    story.diaryTiles.push(diary.id);
  } else if (portable) {
    message = "可以选择拿走板块，或将它留在原处。";
  } else {
    message = "当前条件不足，板块保持面朝下。";
  }

  // 可携带板块必须由行动者明确选择拿走或留下，因此暂存待决状态。
  if (portable) {
    story.pendingPeek = {
      playerId,
      shadowId,
      tileIds,
      canTake: true,
      canLeave: true,
      outcome,
      message,
    };
  }

  const result: PeekResultView = {
    shadowId,
    tiles: tiles.map(publicTile),
    outcome,
    canTake: portable,
    canLeave: portable,
    message,
  };
  story.lastPeek[playerId] = result;
  return result;
}

export function resolvePendingPeek(
  story: StoryState,
  playerId: string,
  take: boolean,
): PeekResolution {
  const pending = story.pendingPeek;
  if (!pending || pending.playerId !== playerId) {
    throw new RuleError("NO_PENDING_PEEK", "没有待处理的暗格结果。");
  }
  if (take) {
    // 拿走板块时同步消耗 Empty；同一 Shadow 还有叠放板块时不补空板。
    story.carried[playerId] = [
      ...(story.carried[playerId] ?? []),
      ...pending.tileIds,
    ];
    removeTilesAndReplace(
      story,
      pending.shadowId,
      pending.tileIds,
    );
  }
  story.pendingPeek = null;
  const tiles = pending.tileIds.map(requireTile);
  const result: PeekResultView = {
    ...(story.lastPeek[playerId] ?? {
      shadowId: pending.shadowId,
      tiles: pending.tileIds.map((tileId) =>
        publicTile(requireTile(tileId)),
      ),
      outcome: pending.outcome,
      canTake: false,
      canLeave: false,
      message: "",
    }),
    canTake: false,
    canLeave: false,
    message: take ? "板块已拿走。" : "板块已留在原处并翻回面朝下。",
  };
  story.lastPeek[playerId] = result;
  return {
    killedPlayerId: tiles.some(
      (tile) =>
        tile.category === "hako-onna" || tile.category === "hakobito",
    )
      ? playerId
      : null,
    outcome: pending.outcome,
  };
}

export function pendingPeekView(
  story: StoryState,
  playerId: string,
): PeekResultView | null {
  const pending = story.pendingPeek;
  if (!pending || pending.playerId !== playerId) {
    return null;
  }
  return {
    shadowId: pending.shadowId,
    tiles: pending.tileIds.map((tileId) => publicTile(requireTile(tileId))),
    outcome: pending.outcome,
    canTake: pending.canTake,
    canLeave: pending.canLeave,
    message: pending.message,
  };
}

export function lastPeekView(
  story: StoryState,
  playerId: string,
): PeekResultView | null {
  return story.lastPeek[playerId] ?? null;
}

export function carriedTiles(
  story: StoryState,
  playerId: string,
): StoryTileSnapshot[] {
  return (story.carried[playerId] ?? []).map((tileId) =>
    publicTile(requireTile(tileId)),
  );
}

export function resetPeekState(story: StoryState): void {
  story.pendingPeek = null;
}

export function shadowSlotsForRoom(
  board: BoardState,
  roomId: string,
): ShadowSlot[] {
  return board.shadowSlots.filter((slot) => slot.roomId === roomId);
}

function removeTilesAndReplace(
  story: StoryState,
  shadowId: string,
  removedTileIds: string[],
): void {
  const removed = new Set(removedTileIds);
  const remaining = (story.slots[shadowId] ?? []).filter(
    (tileId) => !removed.has(tileId),
  );
  // 仅在 Shadow 变空时补 Empty；仍有叠放板块则保留原堆叠。
  const emptyTileId = story.emptyTileIds.shift();
  story.slots[shadowId] =
    remaining.length > 0
      ? remaining
      : emptyTileId
        ? [emptyTileId]
        : [];
  story.faceUp[shadowId] = false;
}

function publicTile(tile: StoryTileDefinition): StoryTileSnapshot {
  return {
    id: tile.id,
    category: tile.category,
    displayName: tile.displayName,
    effectText: tile.effectText,
    portable: tile.portable,
  };
}

function requireTile(tileId: string): StoryTileDefinition {
  const tile = ALL_TILES.get(tileId);
  if (!tile) {
    throw new RuleError("UNKNOWN_STORY_TILE", `未知故事板块：${tileId}`);
  }
  return tile;
}

function item(
  id: string,
  displayName: string,
  portable = true,
): StoryTileDefinition {
  return {
    id,
    category: "item",
    displayName,
    effectText: null,
    portable,
  };
}

function weakness(id: string, displayName: string): StoryTileDefinition {
  return {
    id,
    category: "weakness",
    displayName,
    effectText: "不可直接使用；用于推断箱女的真正弱点。",
    portable: true,
  };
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
    throw new RuleError("EMPTY_SELECTION", "无法从空列表中选择暗格。");
  }
  return item;
}
