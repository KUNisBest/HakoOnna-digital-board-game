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
  displayBase?: {
    path: string;
    outputSize: {
      width: number;
      height: number;
      mode: string;
    };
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

test("M01-M05 use display-base and M06-M07 retain exported markers", () => {
  const manifest = readManifest("assets/markers/marker-assets.json");
  const source = readFileSync(
    fileURLToPath(new URL("./tableAssets.ts", import.meta.url)),
    "utf8",
  );
  const references = new Map([
    ["M01", "doorBarrierUrl"],
    ["M02", "visitorWhiteUrl"],
    ["M03", "visitorYellowUrl"],
    ["M04", "visitorGreenUrl"],
    ["M05", "visitorBlueUrl"],
    ["M06", "currentPlayerMarkerUrl"],
    ["M07", "locationMarkerUrl"],
  ]);
  for (const id of ["M01", "M02", "M03", "M04", "M05"]) {
    const asset = manifest.assets.find((candidate) => candidate.id === id);
    const reference = references.get(id);
    assert.ok(asset?.displayBase, `${id} displayBase is required`);
    assert.ok(reference);
    assert.match(
      source,
      new RegExp(
        `import ${reference} from "\\.\\./\\.\\./${asset.displayBase.path.replaceAll("/", "\\/")}";`,
      ),
    );
    assert.match(source, new RegExp(`src: ${reference},`));
  }
  for (const id of ["M06", "M07"]) {
    const asset = manifest.assets.find((candidate) => candidate.id === id);
    const reference = references.get(id);
    assert.equal(asset?.displayBase, undefined);
    assert.ok(asset);
    assert.ok(reference);
    assert.match(
      source,
      new RegExp(
        `import ${reference} from "\\.\\./\\.\\./${asset.pngPath.replaceAll("/", "\\/")}";`,
      ),
    );
    assert.match(source, new RegExp(`src: ${reference},`));
  }
});

test("display-base markers exist as RGBA with manifest dimensions", () => {
  const manifest = readManifest("assets/markers/marker-assets.json");
  const displayMarkers = manifest.assets.filter(
    (asset) =>
      asset.displayBase && ["M01", "M02", "M03", "M04", "M05"].includes(asset.id),
  );
  assert.equal(displayMarkers.length, 5);
  for (const asset of displayMarkers) {
    assert.equal(asset.displayBase?.outputSize.mode, "RGBA");
    assert.deepEqual(pngSize(asset.displayBase!.path), {
      width: asset.displayBase!.outputSize.width,
      height: asset.displayBase!.outputSize.height,
    });
  }

  const pawns = displayMarkers.filter((asset) => asset.id !== "M01");
  assert.equal(pawns.length, 4);
  assert.equal(new Set(pawns.map((asset) => JSON.stringify(pngSize(asset.displayBase!.path)))).size, 1);
  assert.deepEqual(pngSize(pawns[0]!.displayBase!.path), {
    width: 640,
    height: 840,
  });
});

test("Vite mapping explicitly imports all boards and the selected marker layers", () => {
  const source = readFileSync(
    fileURLToPath(new URL("./tableAssets.ts", import.meta.url)),
    "utf8",
  );
  const imported = new Set(
    [...source.matchAll(
      /from "\.\.\/\.\.\/(assets\/(?:boards|markers)\/(?:exports|display-base)\/[^"]+\.png)"/g,
    )].flatMap((match) => (match[1] ? [match[1]] : [])),
  );
  const expected = new Set([
    ...readManifest("assets/boards/board-assets.json").assets.map((asset) =>
      asset.pngPath,
    ),
    ...readManifest("assets/markers/marker-assets.json").assets.flatMap((asset) =>
      ["M01", "M02", "M03", "M04", "M05"].includes(asset.id) &&
      asset.displayBase
        ? [asset.displayBase.path]
        : [asset.pngPath],
    ),
  ]);

  assert.deepEqual(imported, expected);
  assert.doesNotMatch(source, /\bimport\s*\(/);
  assert.doesNotMatch(source, /import\.meta\.glob/);
  assert.doesNotMatch(source, /\$\{[^}]*\}[^"\n]*\.png/);
});
