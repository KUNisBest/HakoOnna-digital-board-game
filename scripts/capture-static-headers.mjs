import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const base = process.env.HAKO_TEST_CLIENT_URL ?? "http://127.0.0.1:3118";
const outputDir =
  process.env.HAKO_PERFORMANCE_OUTPUT ??
  join(process.cwd(), "artifacts", "performance", "headers");
mkdirSync(outputDir, { recursive: true });

const distAssets = join(process.cwd(), "client", "dist", "assets");
const assetFiles = readdirSync(distAssets);
const javascript =
  assetFiles.find(
    (name) => name.startsWith("index-") && name.endsWith(".js"),
  ) ?? assetFiles.find((name) => name.endsWith(".js"));
const stylesheet = assetFiles.find((name) => name.endsWith(".css"));
const svg = assetFiles.find((name) => name.endsWith(".svg"));
const webp = assetFiles.find((name) => name.endsWith(".webp"));

async function inspect(path, acceptEncoding = "br, gzip") {
  const response = await fetch(`${base}${path}`, {
    headers: {
      "accept-encoding": acceptEncoding,
    },
  });
  const bytes = new Uint8Array(await response.arrayBuffer());
  return {
    path,
    status: response.status,
    contentType: response.headers.get("content-type"),
    contentEncoding: response.headers.get("content-encoding"),
    cacheControl: response.headers.get("cache-control"),
    vary: response.headers.get("vary"),
    decodedBodyBytes: bytes.byteLength,
  };
}

for (const [name, filename] of Object.entries({
  javascript,
  stylesheet,
  svg,
  webp,
})) {
  if (!filename) {
    throw new Error(`No ${name} asset found in ${distAssets}`);
  }
}

const result = {
  capturedAt: new Date().toISOString(),
  samples: [
    await inspect("/", "identity"),
    await inspect(`/assets/${javascript}`),
    await inspect(`/assets/${stylesheet}`),
    await inspect(`/assets/${svg}`),
    await inspect(`/assets/${webp}`),
  ],
};

writeFileSync(
  join(outputDir, "static-headers.json"),
  `${JSON.stringify(result, null, 2)}\n`,
  "utf8",
);
console.log(JSON.stringify(result, null, 2));
