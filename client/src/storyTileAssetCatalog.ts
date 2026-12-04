import type { StoryTileCategory } from "@hako/shared";

import rawAssets from "../../assets/story-tiles/story-tile-assets.json" with {
  type: "json",
};

export type StoryTileVerification = "confirmed" | "pending" | "conflict";

export interface StoryTileAssetRecord {
  id: string;
  category: StoryTileCategory;
  officialNumber: number | null;
  displayName: string;
  front: string;
  back: string;
  displayBasePath: string | null;
  preferredFrontPath: string;
  verification: StoryTileVerification;
  source: string;
  notes: string;
}

interface RawStoryTileAssetRecord {
  id: string;
  category: string;
  officialNumber: number | null;
  displayName: string;
  front: string;
  back: string;
  displayBase?: {
    path: string;
  };
  verification: string;
  source: string;
  notes: string;
}

export const STORY_TILE_CATEGORY_COUNTS = Object.freeze({
  empty: 24,
  diary: 10,
  combination: 6,
  hakobito: 4,
  item: 10,
  weakness: 3,
  "hako-onna": 1,
} satisfies Record<StoryTileCategory, number>);

export const STORY_TILE_LEGACY_BACK_PATH: string =
  "assets/story-tiles/exports/story-tile-back.png";
export const STORY_TILE_BACK_PATH =
  "assets/story-tiles/exports/STORY-TILE-BACK-OFFICIAL-EYE.png";
export const STORY_TILE_EMPTY_PROVISIONAL_FRONT_PATH =
  "assets/story-tiles/exports/ST-EMPTY-01-front.png";
export const STORY_TILE_EMPTY_DISPLAY_BASE_PATH =
  "assets/story-tiles/display-base/ST-EMPTY-01-base.png";
export const STORY_TILE_HAKOBITO_COLOR_MAPPING =
  rawAssets.specification.hakobitoColorMapping;

export const STORY_TILE_ASSET_RECORDS: readonly StoryTileAssetRecord[] =
  Object.freeze(
    (rawAssets.assets as RawStoryTileAssetRecord[]).map((tile) => {
      const displayBasePath = tile.displayBase?.path ?? null;
      return {
        id: tile.id,
        category: tile.category as StoryTileCategory,
        officialNumber: tile.officialNumber,
        displayName: tile.displayName,
        front: tile.front,
        back: STORY_TILE_BACK_PATH,
        displayBasePath,
        preferredFrontPath: displayBasePath ?? tile.front,
        verification: tile.verification as StoryTileVerification,
        source: tile.source,
        notes: tile.notes,
      };
    }),
  );

assertStoryTileCatalog(STORY_TILE_ASSET_RECORDS);

const recordsById = new Map(
  STORY_TILE_ASSET_RECORDS.map((tile) => [tile.id, tile] as const),
);

export function storyTileAssetRecord(
  tileId: string,
): StoryTileAssetRecord | undefined {
  return recordsById.get(tileId);
}

export function storyTileFrontPath(tileId: string): string | undefined {
  return storyTileAssetRecord(tileId)?.preferredFrontPath;
}

export function expectedStoryTileIds(): string[] {
  const numbered = (
    prefix: string,
    count: number,
  ): string[] =>
    Array.from(
      { length: count },
      (_, index) => `${prefix}-${String(index + 1).padStart(2, "0")}`,
    );

  return [
    ...numbered("ST-EMPTY", STORY_TILE_CATEGORY_COUNTS.empty),
    ...numbered("ST-DIARY", STORY_TILE_CATEGORY_COUNTS.diary),
    ...numbered(
      "ST-COMBINATION",
      STORY_TILE_CATEGORY_COUNTS.combination,
    ),
    ...numbered(
      "ST-HAKOBITO",
      STORY_TILE_CATEGORY_COUNTS.hakobito,
    ),
    ...numbered("ST-ITEM", STORY_TILE_CATEGORY_COUNTS.item),
    ...numbered("ST-WEAKNESS", STORY_TILE_CATEGORY_COUNTS.weakness),
    "ST-HAKO-01",
  ];
}

function assertStoryTileCatalog(tiles: readonly StoryTileAssetRecord[]): void {
  if (tiles.length !== 58) {
    throw new Error(`故事板块资产目录应为 58 个 ID，实际为 ${tiles.length}。`);
  }

  const ids = new Set<string>();
  const fronts = new Set<string>();
  const preferredFronts = new Set<string>();
  const displayBases = new Set<string>();
  const backs = new Set<string>();
  const categoryCounts = new Map<StoryTileCategory, number>();

  for (const tile of tiles) {
    if (ids.has(tile.id)) {
      throw new Error(`故事板块资产目录包含重复 ID：${tile.id}。`);
    }
    if (
      !tile.front ||
      !tile.back ||
      !tile.preferredFrontPath ||
      (tile.displayBasePath !== null && !tile.displayBasePath)
    ) {
      throw new Error(`故事板块 ${tile.id} 缺少正面、背面或显示底片路径。`);
    }
    ids.add(tile.id);
    fronts.add(tile.front);
    preferredFronts.add(tile.preferredFrontPath);
    backs.add(tile.back);
    if (tile.displayBasePath) {
      displayBases.add(tile.displayBasePath);
    }
    categoryCounts.set(
      tile.category,
      (categoryCounts.get(tile.category) ?? 0) + 1,
    );
    if (tile.verification !== "pending") {
      throw new Error(
        `故事板块 ${tile.id} 仍须保持 provisional/pending，不能提升验证状态。`,
      );
    }
  }

  if (fronts.size !== 35 || preferredFronts.size !== 35) {
    throw new Error(
      `故事板块 provisional 与显示正面都应为 35，实际为 ${fronts.size}/${preferredFronts.size}。`,
    );
  }
  if (displayBases.size !== 19) {
    throw new Error(
      `故事板块唯一 display-base 数量应为 19，实际为 ${displayBases.size}。`,
    );
  }
  if (
    backs.size !== 1 ||
    !backs.has(STORY_TILE_BACK_PATH) ||
    STORY_TILE_LEGACY_BACK_PATH === STORY_TILE_BACK_PATH
  ) {
    throw new Error("58 个故事板块 ID 必须共用同一张背面。");
  }

  for (const [category, expected] of Object.entries(
    STORY_TILE_CATEGORY_COUNTS,
  )) {
    const actual = categoryCounts.get(category as StoryTileCategory) ?? 0;
    if (actual !== expected) {
      throw new Error(
        `故事板块类别 ${category} 数量应为 ${expected}，实际为 ${actual}。`,
      );
    }
  }

  const emptyFronts = new Set(
    tiles
      .filter((tile) => tile.category === "empty")
      .map((tile) => tile.preferredFrontPath),
  );
  if (
    emptyFronts.size !== 1 ||
    !emptyFronts.has(STORY_TILE_EMPTY_DISPLAY_BASE_PATH)
  ) {
    throw new Error("24 个 Empty 板块必须复用 ST-EMPTY-01 display-base。");
  }

  for (const tile of tiles) {
    if (
      tile.category === "empty" ||
      tile.category === "hakobito" ||
      tile.category === "item" ||
      tile.category === "weakness" ||
      tile.category === "hako-onna"
    ) {
      if (!tile.displayBasePath) {
        throw new Error(`故事板块 ${tile.id} 缺少已处理的 display-base。`);
      }
    }
    if (
      (tile.category === "diary" ||
        tile.category === "combination") &&
      (tile.displayBasePath !== null ||
        tile.preferredFrontPath !== tile.front)
    ) {
      throw new Error(`故事板块 ${tile.id} 必须继续使用 provisional 正面。`);
    }
  }

  const expectedIds = new Set(expectedStoryTileIds());
  for (const id of expectedIds) {
    if (!ids.has(id)) {
      throw new Error(`故事板块资产目录缺少稳定 ID：${id}。`);
    }
  }
  for (const id of ids) {
    if (!expectedIds.has(id)) {
      throw new Error(`故事板块资产目录包含未知稳定 ID：${id}。`);
    }
  }
}
