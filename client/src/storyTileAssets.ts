import backImageUrl from "../../assets/story-tiles/exports/STORY-TILE-BACK-OFFICIAL-EYE.png";
import {
  STORY_TILE_FRONT_URL_BY_PATH,
  storyTileThumbnailForFullUrl,
} from "./storyTileDisplayAssets.ts";
import {
  optimizedStoryTileLargeThumbnail,
  optimizedStoryTileThumbnail,
} from "./optimizedImageAssets.generated.ts";

import {
  STORY_TILE_ASSET_RECORDS,
  STORY_TILE_BACK_PATH,
  storyTileAssetRecord,
} from "./storyTileAssetCatalog.ts";

for (const tile of STORY_TILE_ASSET_RECORDS) {
  if (!STORY_TILE_FRONT_URL_BY_PATH[tile.preferredFrontPath]) {
    throw new Error(`故事板块 ${tile.id} 缺少优先正面资源导入。`);
  }
}

if (
  STORY_TILE_BACK_PATH !==
  "assets/story-tiles/exports/STORY-TILE-BACK-OFFICIAL-EYE.png"
) {
  throw new Error("故事板块统一背面路径与资产目录不一致。");
}

export function storyTileFrontAsset(tileId: string): string | undefined {
  const tile = storyTileAssetRecord(tileId);
  return tile
    ? STORY_TILE_FRONT_URL_BY_PATH[tile.preferredFrontPath]
    : undefined;
}

export function storyTileBackAsset(): string {
  return backImageUrl;
}

export function storyTileThumbnailAsset(tileId: string): string | undefined {
  const tile = storyTileAssetRecord(tileId);
  return tile
    ? optimizedStoryTileThumbnail(tile.preferredFrontPath)
    : undefined;
}

export function storyTileLargeThumbnailAsset(
  tileId: string,
): string | undefined {
  const tile = storyTileAssetRecord(tileId);
  return tile
    ? optimizedStoryTileLargeThumbnail(tile.preferredFrontPath)
    : undefined;
}

export function storyTileBackThumbnailAsset(): string | undefined {
  return optimizedStoryTileThumbnail(STORY_TILE_BACK_PATH);
}

export function storyTileThumbnailAssetFor(
  fullUrl: string | undefined,
): string | undefined {
  return fullUrl === backImageUrl
    ? storyTileBackThumbnailAsset()
    : storyTileThumbnailForFullUrl(fullUrl);
}
