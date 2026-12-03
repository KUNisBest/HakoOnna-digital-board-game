import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";

interface UiManifestAsset {
  id: string;
  pngPath: string;
  png: {
    width: number;
    height: number;
    bitDepth: number;
    colorType: number;
  };
}

interface UiManifest {
  assetCount: number;
  assets: UiManifestAsset[];
}

const manifest = JSON.parse(
  readFileSync(
    fileURLToPath(
      new URL("../../assets/ui/ui-assets.json", import.meta.url),
    ),
    "utf8",
  ),
) as UiManifest;

function readSource(relativePath: string) {
  return readFileSync(
    fileURLToPath(new URL(relativePath, import.meta.url)),
    "utf8",
  );
}

function pngInfo(assetPath: string) {
  const bytes = readFileSync(
    fileURLToPath(new URL(`../../${assetPath}`, import.meta.url)),
  );
  assert.equal(bytes.subarray(1, 4).toString("ascii"), "PNG");
  return {
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
    bitDepth: bytes[24],
    colorType: bytes[25],
  };
}

test("all 27 UI asset IDs have explicit Vite URLs", () => {
  assert.equal(manifest.assetCount, 27);
  assert.equal(manifest.assets.length, 27);
  assert.equal(new Set(manifest.assets.map((asset) => asset.id)).size, 27);

  const source = readSource("./uiAssets.ts");
  const importedPaths = new Set(
    [...source.matchAll(
      /import \w+ from "\.\.\/\.\.\/(assets\/ui\/exports\/[^"]+\.png)";/g,
    )].flatMap((match) => (match[1] ? [match[1]] : [])),
  );
  const declaredPaths = new Set(
    [...source.matchAll(
      /"assets\/ui\/exports\/[^"]+\.png"/g,
    )].map((match) => match[0].slice(1, -1)),
  );
  const expectedPaths = new Set(
    manifest.assets.map((asset) => asset.pngPath),
  );

  assert.deepEqual(importedPaths, expectedPaths);
  assert.deepEqual(declaredPaths, expectedPaths);
  assert.doesNotMatch(source, /\bimport\s*\(/);
  assert.doesNotMatch(source, /import\.meta\.glob/);
  assert.doesNotMatch(source, /\$\{[^}]*\}[^"\n]*\.png/);
});

test("every UI PNG exists as transparent RGBA at manifest dimensions", () => {
  for (const asset of manifest.assets) {
    const info = pngInfo(asset.pngPath);
    assert.deepEqual(
      {
        width: info.width,
        height: info.height,
        bitDepth: info.bitDepth,
        colorType: info.colorType,
      },
      {
        width: asset.png.width,
        height: asset.png.height,
        bitDepth: asset.png.bitDepth,
        colorType: asset.png.colorType,
      },
      asset.id,
    );
    assert.equal(info.colorType, 6, `${asset.id} must be RGBA`);
  }
});

test("UiIcon is decorative by default and retains accessible non-decorative labels", () => {
  const source = readSource("./UiIcon.tsx");
  assert.match(source, /decorative\s*=\s*true/);
  assert.match(source, /alt=\{decorative \? "" : uiAssetLabel\(id\)\}/);
  assert.match(source, /aria-hidden=\{decorative \? "true" : undefined\}/);
});

test("P10 and P08 helper mappings cover all declared states", () => {
  const source = readSource("./uiAssets.ts");
  for (const assetId of [
    "status-p10-inactive",
    "status-p10-active",
    "status-p10-complete",
    "status-p10-already-reached",
    "status-p08-bound",
    "status-p08-mary-stolen",
    "status-p08-recipient-dead",
    "status-p08-returned-to-hako-hand",
  ]) {
    assert.match(source, new RegExp(`"${assetId}"`));
  }
});
