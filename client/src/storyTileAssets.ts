import backImageUrl from "../../assets/story-tiles/exports/story-tile-back.png";
import combination01Url from "../../assets/story-tiles/exports/ST-COMBINATION-01-front.png";
import combination02Url from "../../assets/story-tiles/exports/ST-COMBINATION-02-front.png";
import combination03Url from "../../assets/story-tiles/exports/ST-COMBINATION-03-front.png";
import combination04Url from "../../assets/story-tiles/exports/ST-COMBINATION-04-front.png";
import combination05Url from "../../assets/story-tiles/exports/ST-COMBINATION-05-front.png";
import combination06Url from "../../assets/story-tiles/exports/ST-COMBINATION-06-front.png";
import diary01Url from "../../assets/story-tiles/exports/ST-DIARY-01-front.png";
import diary02Url from "../../assets/story-tiles/exports/ST-DIARY-02-front.png";
import diary03Url from "../../assets/story-tiles/exports/ST-DIARY-03-front.png";
import diary04Url from "../../assets/story-tiles/exports/ST-DIARY-04-front.png";
import diary05Url from "../../assets/story-tiles/exports/ST-DIARY-05-front.png";
import diary06Url from "../../assets/story-tiles/exports/ST-DIARY-06-front.png";
import diary07Url from "../../assets/story-tiles/exports/ST-DIARY-07-front.png";
import diary08Url from "../../assets/story-tiles/exports/ST-DIARY-08-front.png";
import diary09Url from "../../assets/story-tiles/exports/ST-DIARY-09-front.png";
import diary10Url from "../../assets/story-tiles/exports/ST-DIARY-10-front.png";
import emptyFrontUrl from "../../assets/story-tiles/exports/ST-EMPTY-01-front.png";
import hakoUrl from "../../assets/story-tiles/exports/ST-HAKO-01-front.png";
import hakobito01Url from "../../assets/story-tiles/exports/ST-HAKOBITO-01-front.png";
import hakobito02Url from "../../assets/story-tiles/exports/ST-HAKOBITO-02-front.png";
import hakobito03Url from "../../assets/story-tiles/exports/ST-HAKOBITO-03-front.png";
import hakobito04Url from "../../assets/story-tiles/exports/ST-HAKOBITO-04-front.png";
import item01Url from "../../assets/story-tiles/exports/ST-ITEM-01-front.png";
import item02Url from "../../assets/story-tiles/exports/ST-ITEM-02-front.png";
import item03Url from "../../assets/story-tiles/exports/ST-ITEM-03-front.png";
import item04Url from "../../assets/story-tiles/exports/ST-ITEM-04-front.png";
import item05Url from "../../assets/story-tiles/exports/ST-ITEM-05-front.png";
import item06Url from "../../assets/story-tiles/exports/ST-ITEM-06-front.png";
import item07Url from "../../assets/story-tiles/exports/ST-ITEM-07-front.png";
import item08Url from "../../assets/story-tiles/exports/ST-ITEM-08-front.png";
import item09Url from "../../assets/story-tiles/exports/ST-ITEM-09-front.png";
import item10Url from "../../assets/story-tiles/exports/ST-ITEM-10-front.png";
import weakness01Url from "../../assets/story-tiles/exports/ST-WEAKNESS-01-front.png";
import weakness02Url from "../../assets/story-tiles/exports/ST-WEAKNESS-02-front.png";
import weakness03Url from "../../assets/story-tiles/exports/ST-WEAKNESS-03-front.png";

import {
  STORY_TILE_ASSET_RECORDS,
  STORY_TILE_BACK_PATH,
  storyTileAssetRecord,
} from "./storyTileAssetCatalog.ts";

const FRONT_URL_BY_REPOSITORY_PATH: Readonly<Record<string, string>> =
  Object.freeze({
    "assets/story-tiles/exports/ST-EMPTY-01-front.png": emptyFrontUrl,
    "assets/story-tiles/exports/ST-DIARY-01-front.png": diary01Url,
    "assets/story-tiles/exports/ST-DIARY-02-front.png": diary02Url,
    "assets/story-tiles/exports/ST-DIARY-03-front.png": diary03Url,
    "assets/story-tiles/exports/ST-DIARY-04-front.png": diary04Url,
    "assets/story-tiles/exports/ST-DIARY-05-front.png": diary05Url,
    "assets/story-tiles/exports/ST-DIARY-06-front.png": diary06Url,
    "assets/story-tiles/exports/ST-DIARY-07-front.png": diary07Url,
    "assets/story-tiles/exports/ST-DIARY-08-front.png": diary08Url,
    "assets/story-tiles/exports/ST-DIARY-09-front.png": diary09Url,
    "assets/story-tiles/exports/ST-DIARY-10-front.png": diary10Url,
    "assets/story-tiles/exports/ST-COMBINATION-01-front.png": combination01Url,
    "assets/story-tiles/exports/ST-COMBINATION-02-front.png": combination02Url,
    "assets/story-tiles/exports/ST-COMBINATION-03-front.png": combination03Url,
    "assets/story-tiles/exports/ST-COMBINATION-04-front.png": combination04Url,
    "assets/story-tiles/exports/ST-COMBINATION-05-front.png": combination05Url,
    "assets/story-tiles/exports/ST-COMBINATION-06-front.png": combination06Url,
    "assets/story-tiles/exports/ST-HAKOBITO-01-front.png": hakobito01Url,
    "assets/story-tiles/exports/ST-HAKOBITO-02-front.png": hakobito02Url,
    "assets/story-tiles/exports/ST-HAKOBITO-03-front.png": hakobito03Url,
    "assets/story-tiles/exports/ST-HAKOBITO-04-front.png": hakobito04Url,
    "assets/story-tiles/exports/ST-ITEM-01-front.png": item01Url,
    "assets/story-tiles/exports/ST-ITEM-02-front.png": item02Url,
    "assets/story-tiles/exports/ST-ITEM-03-front.png": item03Url,
    "assets/story-tiles/exports/ST-ITEM-04-front.png": item04Url,
    "assets/story-tiles/exports/ST-ITEM-05-front.png": item05Url,
    "assets/story-tiles/exports/ST-ITEM-06-front.png": item06Url,
    "assets/story-tiles/exports/ST-ITEM-07-front.png": item07Url,
    "assets/story-tiles/exports/ST-ITEM-08-front.png": item08Url,
    "assets/story-tiles/exports/ST-ITEM-09-front.png": item09Url,
    "assets/story-tiles/exports/ST-ITEM-10-front.png": item10Url,
    "assets/story-tiles/exports/ST-WEAKNESS-01-front.png": weakness01Url,
    "assets/story-tiles/exports/ST-WEAKNESS-02-front.png": weakness02Url,
    "assets/story-tiles/exports/ST-WEAKNESS-03-front.png": weakness03Url,
    "assets/story-tiles/exports/ST-HAKO-01-front.png": hakoUrl,
  });

for (const tile of STORY_TILE_ASSET_RECORDS) {
  if (!FRONT_URL_BY_REPOSITORY_PATH[tile.front]) {
    throw new Error(`故事板块 ${tile.id} 缺少 Vite 正面资源导入。`);
  }
}

if (STORY_TILE_BACK_PATH !== "assets/story-tiles/exports/story-tile-back.png") {
  throw new Error("故事板块统一背面路径与资产目录不一致。");
}

export function storyTileFrontAsset(tileId: string): string | undefined {
  const tile = storyTileAssetRecord(tileId);
  return tile ? FRONT_URL_BY_REPOSITORY_PATH[tile.front] : undefined;
}

export function storyTileBackAsset(): string {
  return backImageUrl;
}
