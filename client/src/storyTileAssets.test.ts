import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";

import {
  expectedStoryTileIds,
  STORY_TILE_ASSET_RECORDS,
  STORY_TILE_BACK_PATH,
  STORY_TILE_CATEGORY_COUNTS,
  STORY_TILE_EMPTY_DISPLAY_BASE_PATH,
  STORY_TILE_EMPTY_PROVISIONAL_FRONT_PATH,
  STORY_TILE_HAKOBITO_COLOR_MAPPING,
  STORY_TILE_LEGACY_BACK_PATH,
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

function pngInfo(assetPath: string) {
  const bytes = readFileSync(
    fileURLToPath(new URL(`../../${assetPath}`, import.meta.url)),
  );
  assert.equal(bytes.subarray(1, 4).toString("ascii"), "PNG");
  return {
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
    colorType: bytes[25],
  };
}

test("all 24 Empty IDs share the display base and all IDs share one back", () => {
  const emptyTiles = STORY_TILE_ASSET_RECORDS.filter(
    (tile) => tile.category === "empty",
  );
  assert.equal(emptyTiles.length, 24);
  assert.deepEqual(
    new Set(emptyTiles.map((tile) => tile.preferredFrontPath)),
    new Set([STORY_TILE_EMPTY_DISPLAY_BASE_PATH]),
  );
  assert.ok(
    emptyTiles.every(
      (tile) => tile.front === STORY_TILE_EMPTY_PROVISIONAL_FRONT_PATH,
    ),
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
  assert.equal(
    STORY_TILE_BACK_PATH,
    "assets/story-tiles/exports/STORY-TILE-BACK-OFFICIAL-EYE.png",
  );
  assert.notEqual(STORY_TILE_LEGACY_BACK_PATH, STORY_TILE_BACK_PATH);
  assert.equal(pngInfo(STORY_TILE_LEGACY_BACK_PATH).width, 1440);
});

test("the catalog exposes 35 preferred front images and every output is a 1440-square PNG", () => {
  const preferredPaths = [
    ...new Set(
      STORY_TILE_ASSET_RECORDS.map((tile) => tile.preferredFrontPath),
    ),
  ];
  assert.equal(preferredPaths.length, 35);

  const allOutputPaths = new Set([
    ...preferredPaths,
    ...STORY_TILE_ASSET_RECORDS.map((tile) => tile.front),
    STORY_TILE_BACK_PATH,
  ]);
  for (const assetPath of allOutputPaths) {
    const info = pngInfo(assetPath);
    assert.deepEqual(
      { width: info.width, height: info.height },
      { width: 1440, height: 1440 },
      assetPath,
    );
    assert.equal(info.colorType, 6, `${assetPath} must be RGBA`);
  }
});

test("the shared face-down art is the official PDF eye crop and remains distinct from every front", () => {
  const backPaths = new Set(
    STORY_TILE_ASSET_RECORDS.map((tile) => tile.back),
  );
  const frontPaths = new Set(
    STORY_TILE_ASSET_RECORDS.flatMap((tile) => [
      tile.front,
      tile.preferredFrontPath,
    ]),
  );
  assert.deepEqual(backPaths, new Set([STORY_TILE_BACK_PATH]));
  assert.equal(frontPaths.has(STORY_TILE_BACK_PATH), false);

  const backBytes = readFileSync(
    fileURLToPath(new URL(`../../${STORY_TILE_BACK_PATH}`, import.meta.url)),
  );
  const legacyBytes = readFileSync(
    fileURLToPath(
      new URL(`../../${STORY_TILE_LEGACY_BACK_PATH}`, import.meta.url),
    ),
  );
  assert.notDeepEqual(backBytes, legacyBytes);
});

test("19 processed unique fronts resolve to display-base", () => {
  const processed = STORY_TILE_ASSET_RECORDS.filter((tile) =>
    ["empty", "hakobito", "item", "weakness", "hako-onna"].includes(
      tile.category,
    ),
  );
  assert.equal(processed.length, 42);
  assert.ok(
    processed.every(
      (tile) =>
        tile.displayBasePath?.startsWith(
          "assets/story-tiles/display-base/",
        ) && tile.preferredFrontPath === tile.displayBasePath,
    ),
  );
  assert.equal(
    new Set(processed.map((tile) => tile.displayBasePath)).size,
    19,
  );
});

test("Diary and Combination continue to use provisional fronts", () => {
  const fallbackTiles = STORY_TILE_ASSET_RECORDS.filter(
    (tile) =>
      tile.category === "diary" || tile.category === "combination",
  );
  assert.equal(fallbackTiles.length, 16);
  assert.ok(
    fallbackTiles.every(
      (tile) =>
        tile.displayBasePath === null &&
        tile.preferredFrontPath === tile.front &&
        tile.front.startsWith("assets/story-tiles/exports/"),
    ),
  );
});

test("Vite mapping explicitly imports display-base and provisional fallback images", () => {
  const displaySource = readFileSync(
    fileURLToPath(new URL("./storyTileDisplayAssets.ts", import.meta.url)),
    "utf8",
  );
  const storySource = readFileSync(
    fileURLToPath(new URL("./storyTileAssets.ts", import.meta.url)),
    "utf8",
  );
  const combinedSource = `${displaySource}\n${storySource}`;
  const importedFiles = new Set(
    [...combinedSource.matchAll(
      /from "\.\.\/\.\.\/(assets\/story-tiles\/(?:display-base|exports)\/[^"]+\.png)"/g,
    )].flatMap((match) => (match[1] ? [match[1]] : [])),
  );
  const expected = new Set([
    ...STORY_TILE_ASSET_RECORDS.flatMap((tile) =>
      tile.displayBasePath ? [tile.displayBasePath] : [],
    ),
    ...STORY_TILE_ASSET_RECORDS.flatMap((tile) =>
      tile.category === "diary" ||
      tile.category === "combination"
        ? [tile.front]
        : [],
    ),
    STORY_TILE_BACK_PATH,
  ]);

  assert.deepEqual(importedFiles, expected);
  assert.ok(
    [...importedFiles].some((path) => path.startsWith("assets/story-tiles/display-base/")),
  );
  assert.ok(
    [...importedFiles].some((path) => path.startsWith("assets/story-tiles/exports/")),
  );
});

test("asset modules use no runtime dynamic path assembly", () => {
  const sources = [
    readFileSync(
      fileURLToPath(new URL("./storyTileAssets.ts", import.meta.url)),
      "utf8",
    ),
    readFileSync(
      fileURLToPath(
        new URL("./storyTileDisplayAssets.ts", import.meta.url),
      ),
      "utf8",
    ),
  ].join("\n");
  assert.doesNotMatch(sources, /\bimport\s*\(/);
  assert.doesNotMatch(sources, /import\.meta\.glob/);
  assert.doesNotMatch(sources, /\$\{[^}]*\}[^"\n]*\.png/);
});

test("unknown IDs have no fallback and verification stays pending", () => {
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
  assert.ok(
    STORY_TILE_EMPTY_PROVISIONAL_FRONT_PATH.startsWith(
      "assets/story-tiles/exports/",
    ),
  );
  assert.ok(
    STORY_TILE_EMPTY_DISPLAY_BASE_PATH.startsWith(
      "assets/story-tiles/display-base/",
    ),
  );
});
