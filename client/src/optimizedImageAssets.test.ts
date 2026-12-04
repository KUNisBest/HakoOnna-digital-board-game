import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";

interface OptimizedAsset {
  source: string;
  output: string;
  group: "story" | "story-large" | "card" | "table";
  width: number;
  height: number;
  originalBytes: number;
  optimizedBytes: number;
}

interface OptimizedManifest {
  assets: OptimizedAsset[];
}

const projectRoot = fileURLToPath(new URL("../..", import.meta.url));
const manifest = JSON.parse(
  readFileSync(
    fileURLToPath(
      new URL(
        "../../assets/optimized/image-manifest.json",
        import.meta.url,
      ),
    ),
    "utf8",
  ),
) as OptimizedManifest;

function source(relativePath: string): string {
  return readFileSync(
    fileURLToPath(new URL(relativePath, import.meta.url)),
    "utf8",
  );
}

test("optimized WebP assets preserve originals and stay below 150 KiB", () => {
  assert.ok(manifest.assets.length >= 90);
  for (const asset of manifest.assets) {
    assert.notEqual(asset.source, asset.output);
    assert.ok(
      existsSync(`${projectRoot}/${asset.source}`),
      `missing original ${asset.source}`,
    );
    const outputPath = `${projectRoot}/${asset.output}`;
    assert.ok(existsSync(outputPath), `missing optimized ${asset.output}`);
    assert.ok(statSync(outputPath).size < 150 * 1024, asset.output);
    const bytes = readFileSync(outputPath);
    assert.equal(bytes.subarray(0, 4).toString("ascii"), "RIFF");
    assert.equal(bytes.subarray(8, 12).toString("ascii"), "WEBP");
  }
});

test("story, card, table, and shared-back thumbnails have explicit mappings", () => {
  const generated = source("./optimizedImageAssets.generated.ts");
  const visitorAssets = source("./visitorItemAssets.ts");
  const storyAssets = source("./storyTileAssets.ts");
  const tableAssets = source("./tableAssets.ts");

  assert.match(generated, /optimizedCardThumbnail/);
  assert.match(generated, /optimizedStoryTileLargeThumbnail/);
  assert.match(generated, /optimizedTableThumbnail/);
  assert.match(
    generated,
    /assets\/optimized\/story-tiles\/256\/STORY-TILE-BACK-OFFICIAL-EYE\.webp/,
  );
  assert.match(
    generated,
    /assets\/optimized\/story-tiles\/512\/ST-HAKO-01-base\.webp/,
  );
  assert.match(visitorAssets, /visitorItemCardThumbnailAsset/);
  assert.match(visitorAssets, /visiblePowerCardThumbnailAsset/);
  assert.match(storyAssets, /storyTileBackThumbnailAsset/);
  assert.match(tableAssets, /visitorPawnThumbnailFor/);
  assert.doesNotMatch(generated, /\bimport\s*\(/);
  assert.doesNotMatch(generated, /import\.meta\.glob/);
});

test("full-resolution card art remains a separate inspect-only mapping", () => {
  const manifestCardSources = new Set(
    manifest.assets
      .filter((asset) => asset.group === "card")
      .map((asset) => asset.source),
  );
  for (const cardId of ["V01", "V03", "V11", "V13", "P01", "P10"]) {
    assert.ok(
      [...manifestCardSources].some((path) =>
        path.includes(`card-${cardId}-1440x2160.png`),
      ),
    );
  }

  const dialog = source("./CardInspectDialog.tsx");
  assert.match(dialog, /loading="eager"/);
  assert.match(dialog, /正在载入放大图/);
  assert.match(dialog, /onError=\{\(\) => setImageFailed\(true\)\}/);
});

test("optimized image failures fall back to the original URL", () => {
  const image = source("./OptimizedImage.tsx");
  assert.match(image, /setOptimizedFailed\(true\)/);
  assert.match(image, /src=\{!optimizedFailed && thumbnailSrc \? thumbnailSrc : src\}/);
});

test("collapsed game art is not mounted and face-down Shadows use only the shared back", () => {
  const app = source("./App.tsx");
  const sidebar = source("./GameSidebar.tsx");
  assert.match(app, /className="table-asset-reference"[\s\S]*\{expanded \? \(/);
  assert.match(sidebar, /hidden=\{!expanded\}[\s\S]*\{expanded \? \(/);
  assert.match(app, /revealedTile\s*\? storyTileFrontAsset\(revealedTile\.id\)\s*: storyTileBackAsset\(\)/);
  assert.match(app, /thumbnailSrc=\{storyTileThumbnailAssetFor\(src\)\}/);
});
