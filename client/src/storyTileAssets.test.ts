import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";

import {
  expectedStoryTileIds,
  STORY_TILE_ASSET_RECORDS,
  STORY_TILE_BACK_PATH,
  STORY_TILE_CATEGORY_COUNTS,
  STORY_TILE_EMPTY_FRONT_PATH,
  STORY_TILE_HAKOBITO_COLOR_MAPPING,
  storyTileAssetRecord,
} from "./storyTileAssetCatalog.ts";

const projectRoot = fileURLToPath(new URL("../..", import.meta.url));

test("story tile catalog closes all 58 stable IDs and category counts", () => {
  const ids = STORY_TILE_ASSET_RECORDS.map((tile) => tile.id);

  assert.equal(ids.length, 58);
  assert.equal(new Set(ids).size, 58);
  assert.deepEqual(
    new Set(ids),
    new Set(expectedStoryTileIds()),
  );

  for (const [category, expected] of Object.entries(
    STORY_TILE_CATEGORY_COUNTS,
  )) {
    assert.equal(
      STORY_TILE_ASSET_RECORDS.filter(
        (tile) => tile.category === category,
      ).length,
      expected,
    );
  }
});

test("all 24 Empty IDs share the prototype front and all IDs share one back", () => {
  const emptyTiles = STORY_TILE_ASSET_RECORDS.filter(
    (tile) => tile.category === "empty",
  );
  assert.equal(emptyTiles.length, 24);
  assert.deepEqual(
    new Set(emptyTiles.map((tile) => tile.front)),
    new Set([STORY_TILE_EMPTY_FRONT_PATH]),
  );
  assert.ok(
    STORY_TILE_ASSET_RECORDS.every(
      (tile) => tile.back === STORY_TILE_BACK_PATH,
    ),
  );
  assert.equal(
    new Set(STORY_TILE_ASSET_RECORDS.map((tile) => tile.back)).size,
    1,
  );
});

test("the catalog exposes exactly 35 front images and every file exists as 1:1 PNG", () => {
  const frontPaths = [
    ...new Set(STORY_TILE_ASSET_RECORDS.map((tile) => tile.front)),
  ];
  assert.equal(frontPaths.length, 35);

  for (const assetPath of [...frontPaths, STORY_TILE_BACK_PATH]) {
    const bytes = readFileSync(
      fileURLToPath(new URL(`../../${assetPath}`, import.meta.url)),
    );
    assert.equal(bytes.subarray(1, 4).toString("ascii"), "PNG");
    assert.equal(bytes.readUInt32BE(16), 1440, assetPath);
    assert.equal(bytes.readUInt32BE(20), 1440, assetPath);
  }
});

test("Vite mapping explicitly imports every unique tile image", () => {
  const source = readFileSync(
    fileURLToPath(new URL("./storyTileAssets.ts", import.meta.url)),
    "utf8",
  );
  const importedFiles = new Set(
    [...source.matchAll(
      /from "\.\.\/\.\.\/assets\/story-tiles\/exports\/([^"]+\.png)"/g,
    )].flatMap((match) => (match[1] ? [match[1]] : [])),
  );
  const expectedFiles = new Set(
    [
      ...STORY_TILE_ASSET_RECORDS.map((tile) =>
        tile.front.split("/").at(-1),
      ),
      STORY_TILE_BACK_PATH.split("/").at(-1),
    ].filter((name): name is string => Boolean(name)),
  );

  assert.deepEqual(importedFiles, expectedFiles);
});

test("unknown IDs have no front fallback and provisional art stays pending", () => {
  assert.equal(storyTileAssetRecord("ST-UNKNOWN-01"), undefined);
  assert.equal(STORY_TILE_HAKOBITO_COLOR_MAPPING, "pending");
  assert.ok(
    STORY_TILE_ASSET_RECORDS.every(
      (tile) => tile.verification === "pending",
    ),
  );
});

test("catalog asset paths resolve inside this project", () => {
  assert.match(
    projectRoot.replaceAll("\\", "/"),
    /\/HakoOnna-digital\/$/,
  );
  assert.ok(STORY_TILE_BACK_PATH.startsWith("assets/story-tiles/exports/"));
  assert.ok(STORY_TILE_EMPTY_FRONT_PATH.startsWith("assets/story-tiles/exports/"));
});
