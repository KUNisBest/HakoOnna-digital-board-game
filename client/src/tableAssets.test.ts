import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";

interface ManifestAsset {
  id: string;
  svgPath: string;
  pngPath: string;
  canvas: {
    export?: { width: number; height: number };
    exportWidth?: number;
    exportHeight?: number;
  };
}

interface AssetManifest {
  assets: ManifestAsset[];
}

function readManifest(relativePath: string): AssetManifest {
  return JSON.parse(
    readFileSync(
      fileURLToPath(new URL(`../../${relativePath}`, import.meta.url)),
      "utf8",
    ),
  ) as AssetManifest;
}

function pngSize(relativePath: string) {
  const bytes = readFileSync(
    fileURLToPath(new URL(`../../${relativePath}`, import.meta.url)),
  );
  assert.equal(bytes.subarray(1, 4).toString("ascii"), "PNG");
  assert.equal(bytes[25], 6, `${relativePath} must be RGBA`);
  return {
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
  };
}

test("all seven board assets are unique and match exported PNG dimensions", () => {
  const manifest = readManifest("assets/boards/board-assets.json");
  assert.equal(manifest.assets.length, 7);
  assert.equal(new Set(manifest.assets.map((asset) => asset.id)).size, 7);

  for (const asset of manifest.assets) {
    assert.ok(asset.canvas.export);
    assert.deepEqual(pngSize(asset.pngPath), asset.canvas.export);
  }
});

test("all seven marker assets are unique and match exported PNG dimensions", () => {
  const manifest = readManifest("assets/markers/marker-assets.json");
  assert.equal(manifest.assets.length, 7);
  assert.equal(new Set(manifest.assets.map((asset) => asset.id)).size, 7);

  for (const asset of manifest.assets) {
    assert.equal(asset.canvas.exportWidth !== undefined, true);
    assert.deepEqual(pngSize(asset.pngPath), {
      width: asset.canvas.exportWidth,
      height: asset.canvas.exportHeight,
    });
  }
});

test("Vite mapping explicitly imports every board and marker PNG", () => {
  const source = readFileSync(
    fileURLToPath(new URL("./tableAssets.ts", import.meta.url)),
    "utf8",
  );
  const imported = new Set(
    [...source.matchAll(/from "\.\.\/\.\.\/assets\/(boards|markers)\/exports\/([^"]+\.png)"/g)].map(
      (match) => `${match[1]}/exports/${match[2]}`,
    ),
  );
  const expected = new Set([
    ...readManifest("assets/boards/board-assets.json").assets.map((asset) =>
      asset.pngPath.replace("assets/", ""),
    ),
    ...readManifest("assets/markers/marker-assets.json").assets.map((asset) =>
      asset.pngPath.replace("assets/", ""),
    ),
  ]);

  assert.deepEqual(imported, expected);
});
