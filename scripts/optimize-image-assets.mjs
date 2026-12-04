import { createRequire } from "node:module";
import {
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, extname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

import { STORY_TILE_ASSET_RECORDS, STORY_TILE_BACK_PATH } from "../client/src/storyTileAssetCatalog.ts";

const require = createRequire(import.meta.url);
const { chromium } = require(
  "C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1112-737-0_26.1112.737.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/playwright",
);

const projectRoot = fileURLToPath(new URL("../", import.meta.url));
const outputRoot = join(projectRoot, "assets", "optimized");
const generatedSourcePath = join(
  projectRoot,
  "client",
  "src",
  "optimizedImageAssets.generated.ts",
);

const storySources = new Set([
  ...STORY_TILE_ASSET_RECORDS.flatMap((tile) => [
    tile.front,
    tile.preferredFrontPath,
  ]),
  STORY_TILE_BACK_PATH,
]);

const cardSources = readdirSync(join(projectRoot, "assets", "cards", "exports"))
  .filter((name) => /^card-(?:V|P|T)\d{2}-1440x2160\.png$/.test(name))
  .map((name) => `assets/cards/exports/${name}`);
const visitorCardBackSource =
  "assets/cards/exports/card-BACK-VISITOR-ITEM-1440x2160.png";
cardSources.push(visitorCardBackSource);

const tableSources = [
  ...readdirSync(join(projectRoot, "assets", "boards", "exports"))
    .filter((name) => /^B0[1-7]-.+\.png$/.test(name) && !name.includes("-rect"))
    .map((name) => `assets/boards/exports/${name}`),
  ...readdirSync(join(projectRoot, "assets", "markers", "display-base"))
    .filter((name) => /^M0[1-5]-.+\.png$/.test(name))
    .map((name) => `assets/markers/display-base/${name}`),
  "assets/markers/exports/M06-current-player-marker.png",
  "assets/markers/exports/M07-location-status-marker.png",
];

const jobs = [];
for (const source of storySources) {
  const name = basename(source, extname(source));
  jobs.push({
    source,
    output: `assets/optimized/story-tiles/256/${name}.webp`,
    width: 256,
    quality: 0.82,
    group: "story",
  });
  if (source === "assets/story-tiles/display-base/ST-HAKO-01-base.png") {
    jobs.push({
      source,
      output: `assets/optimized/story-tiles/512/${name}.webp`,
      width: 512,
      quality: 0.84,
      group: "story-large",
    });
  }
}
for (const source of cardSources) {
  const name = basename(source, extname(source));
  jobs.push({
    source,
    output: `assets/optimized/cards/${name}.webp`,
    width: 320,
    quality: 0.82,
    group: "card",
  });
}
for (const source of tableSources) {
  const name = basename(source, extname(source));
  jobs.push({
    source,
    output: `assets/optimized/tables/${name}.webp`,
    width: name.startsWith("B") ? 640 : 128,
    quality: 0.84,
    group: "table",
  });
}

await Promise.all(
  new Set(jobs.map((job) => dirname(join(projectRoot, job.output)))).values(),
).then((directories) => {
  for (const directory of directories) {
    mkdirSync(directory, { recursive: true });
  }
});

const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.HAKO_CHROME_EXECUTABLE ??
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
const page = await browser.newPage();
const manifest = [];

try {
  for (const job of jobs) {
    const sourcePath = join(projectRoot, job.source);
    const outputPath = join(projectRoot, job.output);
    const originalBytes = statSync(sourcePath).size;
    const base64 = readFileSync(sourcePath).toString("base64");
    const converted = await page.evaluate(
      async ({ data, width, quality }) => {
        const image = new Image();
        image.src = `data:image/png;base64,${data}`;
        await image.decode();
        const height = Math.max(
          1,
          Math.round((image.naturalHeight / image.naturalWidth) * width),
        );
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext("2d", { alpha: true });
        if (!context) {
          throw new Error("Canvas 2D is unavailable.");
        }
        context.imageSmoothingEnabled = true;
        context.imageSmoothingQuality = "high";
        context.drawImage(image, 0, 0, width, height);
        const blob = await new Promise((resolve) => {
          canvas.toBlob(resolve, "image/webp", quality);
        });
        if (!blob) {
          throw new Error("WebP encoding failed.");
        }
        const bytes = new Uint8Array(await blob.arrayBuffer());
        let binary = "";
        const chunkSize = 0x8000;
        for (let index = 0; index < bytes.length; index += chunkSize) {
          binary += String.fromCharCode(
            ...bytes.subarray(index, index + chunkSize),
          );
        }
        return {
          data: btoa(binary),
          width,
          height,
        };
      },
      {
        data: base64,
        width: job.width,
        quality: job.quality,
      },
    );
    const outputBytes = Buffer.from(converted.data, "base64");
    writeFileSync(outputPath, outputBytes);
    manifest.push({
      source: job.source,
      output: job.output,
      group: job.group,
      width: converted.width,
      height: converted.height,
      originalBytes,
      optimizedBytes: outputBytes.length,
      quality: job.quality,
    });
  }
} finally {
  await browser.close();
}

manifest.sort((left, right) => left.source.localeCompare(right.source));
mkdirSync(outputRoot, { recursive: true });
writeFileSync(
  join(outputRoot, "image-manifest.json"),
  `${JSON.stringify(
    {
      format: "webp",
      assets: manifest,
    },
    null,
    2,
  )}\n`,
  "utf8",
);

const imports = [];
const pathEntries = [];
const storyLargeEntries = [];
const cardEntries = [];
const tableEntries = [];
let importIndex = 0;
for (const asset of manifest) {
  const variable = `asset${importIndex++}`;
  const importPath = relative(
    dirname(generatedSourcePath),
    join(projectRoot, asset.output),
  )
    .replaceAll("\\", "/");
  imports.push(`import ${variable} from "${importPath}";`);
  if (asset.group === "story") {
    pathEntries.push(`  ${JSON.stringify(asset.source)}: ${variable},`);
  } else if (asset.group === "story-large") {
    storyLargeEntries.push(
      `  ${JSON.stringify(asset.source)}: ${variable},`,
    );
  } else if (asset.group === "card") {
    const filename = basename(asset.source);
    const cardId =
      filename.match(/^card-([VPT]\d{2})-/)?.[1] ??
      (filename.includes("BACK-VISITOR-ITEM") ? "BACK" : undefined);
    if (!cardId) {
      throw new Error(`Cannot derive card ID from ${asset.source}`);
    }
    cardEntries.push(`  ${JSON.stringify(cardId)}: ${variable},`);
  } else {
    const assetId = basename(asset.source).match(/^([BM]\d{2})-/)?.[1];
    if (!assetId) {
      throw new Error(`Cannot derive table asset ID from ${asset.source}`);
    }
    tableEntries.push(`  ${JSON.stringify(assetId)}: ${variable},`);
  }
}

writeFileSync(
  generatedSourcePath,
  `${imports.join("\n")}

const IMAGE_URL_BY_SOURCE_256: Readonly<Record<string, string>> =
  Object.freeze({
${pathEntries.join("\n")}
  });

const IMAGE_URL_BY_SOURCE_512: Readonly<Record<string, string>> =
  Object.freeze({
${storyLargeEntries.join("\n")}
  });

const CARD_THUMBNAIL_URLS: Readonly<Record<string, string>> = Object.freeze({
${cardEntries.join("\n")}
});

const TABLE_THUMBNAIL_URLS: Readonly<Record<string, string>> = Object.freeze({
${tableEntries.join("\n")}
});

export function optimizedStoryTileThumbnail(source: string): string | undefined {
  return IMAGE_URL_BY_SOURCE_256[source];
}

export function optimizedStoryTileLargeThumbnail(source: string): string | undefined {
  return IMAGE_URL_BY_SOURCE_512[source] ?? IMAGE_URL_BY_SOURCE_256[source];
}

export function optimizedCardThumbnail(cardId: string): string | undefined {
  return CARD_THUMBNAIL_URLS[cardId];
}

export function optimizedTableThumbnail(assetId: string): string | undefined {
  return TABLE_THUMBNAIL_URLS[assetId];
}
`,
  "utf8",
);

const optimizedTotal = manifest.reduce(
  (sum, asset) => sum + asset.optimizedBytes,
  0,
);
console.log(
  `Generated ${manifest.length} WebP assets (${Math.round(
    optimizedTotal / 1024,
  )} KiB) in assets/optimized.`,
);
