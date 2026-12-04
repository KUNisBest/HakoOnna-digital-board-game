import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require(
  "C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1112-737-0_26.1112.737.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/playwright",
);

const base =
  process.env.HAKO_TEST_CLIENT_URL ?? "http://127.0.0.1:3118";
const outputDir =
  process.env.HAKO_PERFORMANCE_OUTPUT ??
  join(process.cwd(), "artifacts", "performance", "capture");
const label = process.env.HAKO_PERFORMANCE_LABEL ?? "capture";
const [viewportWidth, viewportHeight] = (
  process.env.HAKO_VIEWPORT ?? "390x844"
)
  .split("x")
  .map(Number);
const viewportLabel = `${viewportWidth}x${viewportHeight}`;
const reducedMotion =
  process.env.HAKO_REDUCED_MOTION === "reduce" ? "reduce" : "no-preference";
mkdirSync(outputDir, { recursive: true });

function byteSummary(value) {
  return {
    bytes: value,
    kib: Math.round((value / 1024) * 10) / 10,
    mib: Math.round((value / 1024 / 1024) * 100) / 100,
  };
}

async function preparePage(page) {
  await page.goto(base, { waitUntil: "load" });
  await page.evaluate(() => performance.setResourceTimingBufferSize(2_000));
  await page.waitForLoadState("networkidle");
}

async function collect(page, phase) {
  return page.evaluate((currentPhase) => {
    const navigation = performance.getEntriesByType("navigation")[0];
    const resources = performance
      .getEntriesByType("resource")
      .map((entry) => ({
        name: entry.name,
        initiatorType: entry.initiatorType,
        startTime: entry.startTime,
        duration: entry.duration,
        transferSize: entry.transferSize,
        encodedBodySize: entry.encodedBodySize,
        decodedBodySize: entry.decodedBodySize,
      }))
      .filter((entry) => entry.decodedBodySize > 0);
    return {
      phase: currentPhase,
      document: {
        domContentLoaded: navigation?.domContentLoadedEventEnd ?? null,
        load: navigation?.loadEventEnd ?? null,
        transferSize: navigation?.transferSize ?? 0,
        encodedBodySize: navigation?.encodedBodySize ?? 0,
        decodedBodySize: navigation?.decodedBodySize ?? 0,
      },
      resources,
    };
  }, phase);
}

function normalizeCapture(capture) {
  const urlCounts = new Map();
  for (const resource of capture.resources) {
    urlCounts.set(resource.name, (urlCounts.get(resource.name) ?? 0) + 1);
  }
  const transferBytes = capture.resources.reduce(
    (sum, resource) => sum + resource.transferSize,
    0,
  );
  const encodedBytes = capture.resources.reduce(
    (sum, resource) => sum + resource.encodedBodySize,
    0,
  );
  const decodedBytes = capture.resources.reduce(
    (sum, resource) => sum + resource.decodedBodySize,
    0,
  );
  const documentTransfer =
    capture.phase === "entry" ? capture.document.transferSize : 0;
  const documentEncoded =
    capture.phase === "entry" ? capture.document.encodedBodySize : 0;
  const documentDecoded =
    capture.phase === "entry" ? capture.document.decodedBodySize : 0;
  return {
    ...capture,
    totals: {
      requests: capture.resources.length,
      transfer: byteSummary(transferBytes + documentTransfer),
      encodedBody: byteSummary(encodedBytes + documentEncoded),
      decodedBody: byteSummary(decodedBytes + documentDecoded),
    },
    duplicates: [...urlCounts]
      .filter(([, count]) => count > 1)
      .map(([url, count]) => ({ url, count })),
    largest: [...capture.resources]
      .sort((left, right) => right.transferSize - left.transferSize)
      .slice(0, 20)
      .map((resource) => ({
        url: resource.name,
        transferSize: byteSummary(resource.transferSize),
        duration: resource.duration,
      })),
    byExtension: Object.fromEntries(
      [
        ...capture.resources.reduce((groups, resource) => {
          const pathname = new URL(resource.name).pathname;
          const filename = pathname.split("/").at(-1) ?? pathname;
          const dot = filename.lastIndexOf(".");
          const extension = dot >= 0 ? filename.slice(dot + 1) : "(none)";
          const current = groups.get(extension) ?? {
            requests: 0,
            transferBytes: 0,
          };
          current.requests += 1;
          current.transferBytes += resource.transferSize;
          groups.set(extension, current);
          return groups;
        }, new Map()),
      ].map(([extension, values]) => [
        extension,
        {
          requests: values.requests,
          transfer: byteSummary(values.transferBytes),
        },
      ]),
    ),
  };
}

async function createRoom(page, name) {
  await page.getByLabel("你的称呼").fill(name);
  await page.getByRole("button", { name: "创建私人房间" }).click();
  await page
    .getByText("邀请同伴")
    .or(page.locator(".error-banner"))
    .first()
    .waitFor({ timeout: 15_000 });
  if ((await page.locator(".error-banner").count()) > 0) {
    throw new Error(
      `Create room failed: ${await page.locator(".error-banner").innerText()}\n` +
        `WebSockets: ${JSON.stringify(websocketUrls)}\n` +
        `Console: ${JSON.stringify(consoleErrors)}`,
    );
  }
  return page.locator(".room-code").innerText();
}

async function joinRoom(page, roomCode, name) {
  await page.getByLabel("你的称呼").fill(name);
  await page.getByLabel("六位房间码").fill(roomCode);
  await page.getByRole("button", { name: "加入", exact: true }).click();
  await page.getByText("等待者").waitFor({ timeout: 15_000 });
}

const browser = await chromium.launch({
  headless: true,
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
const contextOptions = {
  viewport: { width: viewportWidth, height: viewportHeight },
  deviceScaleFactor: 1,
  isMobile: false,
  hasTouch: false,
  reducedMotion,
};
const contexts = await Promise.all(
  Array.from({ length: 3 }, () => browser.newContext(contextOptions)),
);
const pages = await Promise.all(contexts.map((context) => context.newPage()));
const [visitor, other, hako] = pages;
const consoleErrors = [];
const websocketUrls = [];
for (const page of pages) {
  page.on("websocket", (socket) => {
    websocketUrls.push(socket.url());
  });
  page.on("console", (message) => {
    if (message.type() === "error") {
      consoleErrors.push(message.text());
    }
  });
  page.on("pageerror", (error) => consoleErrors.push(error.message));
}

try {
  await Promise.all(pages.map((page) => preparePage(page)));
  const entry = normalizeCapture(await collect(visitor, "entry"));
  await visitor.screenshot({
    path: join(outputDir, `${label}-entry-${viewportLabel}.png`),
  });

  const roomCode = await createRoom(visitor, "性能访客");
  await joinRoom(other, roomCode, "性能访客乙");
  await joinRoom(hako, roomCode, "性能箱女");
  await Promise.all(
    pages.map((page) => page.evaluate(() => performance.clearResourceTimings())),
  );

  await visitor.getByRole("button", { name: "开始游戏" }).click();
  await visitor
    .getByText("访客 · 杂音")
    .waitFor({ timeout: 15_000 });
  await Promise.all(pages.map((page) => page.waitForLoadState("networkidle")));
  await visitor.waitForTimeout(300);

  const visitorGame = normalizeCapture(
    await collect(visitor, "visitor-game-entry"),
  );
  const hakoGame = normalizeCapture(await collect(hako, "hako-game-entry"));
  await visitor.screenshot({
    path: join(outputDir, `${label}-visitor-game-${viewportLabel}.png`),
  });
  await hako.screenshot({
    path: join(outputDir, `${label}-hako-game-${viewportLabel}.png`),
  });

  await Promise.all(
    [visitor, hako].map((page) =>
      page.evaluate(() => performance.clearResourceTimings()),
    ),
  );
  await Promise.all(
    [visitor, hako].map((page) =>
      page.evaluate(() => {
        window.__hakoPerformanceStart = performance.now();
      }),
    ),
  );
  await visitor.locator(".noise-card.face-down").first().click();
  await visitor.getByRole("button", { name: "翻开", exact: true }).click();
  try {
    await visitor
      .locator(".map-board")
      .waitFor({ timeout: 15_000 });
  } catch (error) {
    await visitor.screenshot({
      path: join(outputDir, `${label}-start-failed-${viewportLabel}.png`),
    });
    throw new Error(
      `${error instanceof Error ? error.message : String(error)}\n` +
        `Body: ${await visitor.locator("body").innerText()}\n` +
        `Console: ${JSON.stringify(consoleErrors)}`,
    );
  }
  if ((await visitor.locator(".error-banner").count()) > 0) {
    throw new Error(
      `Start game failed: ${await visitor.locator(".error-banner").innerText()}`,
    );
  }
  await hako.locator(".map-board").waitFor({ timeout: 15_000 });
  const mapDurations = await Promise.all(
    [visitor, hako].map((page) =>
      page.evaluate(
        () => performance.now() - (window.__hakoPerformanceStart ?? 0),
      ),
    ),
  );
  await Promise.all(pages.map((page) => page.waitForLoadState("networkidle")));
  await visitor.waitForTimeout(500);

  const visitorMap = normalizeCapture(
    await collect(visitor, "visitor-map-entry"),
  );
  const hakoMap = normalizeCapture(await collect(hako, "hako-map-entry"));
  await visitor.screenshot({
    path: join(outputDir, `${label}-visitor-map-${viewportLabel}.png`),
  });
  await hako.screenshot({
    path: join(outputDir, `${label}-hako-map-${viewportLabel}.png`),
  });

  const compactLayout = viewportWidth <= 1050;
  const mobileSidebarInitiallyMounted =
    (await visitor.locator("#game-sidebar").count()) > 0;
  if (compactLayout && mobileSidebarInitiallyMounted) {
    throw new Error("Compact game view mounted the closed sidebar.");
  }

  await hako.evaluate(() => performance.clearResourceTimings());
  if (compactLayout) {
    await hako.getByRole("button", { name: "物品与能力" }).click();
  }
  await hako.locator("#game-sidebar").waitFor();
  await hako.waitForLoadState("networkidle");
  await hako.waitForTimeout(300);
  const hakoSidebar = normalizeCapture(
    await collect(hako, "hako-sidebar"),
  );
  await hako.screenshot({
    path: join(outputDir, `${label}-hako-sidebar-${viewportLabel}.png`),
  });

  await Promise.all(
    [visitor, hako].map((page) =>
      page.evaluate(() => performance.clearResourceTimings()),
    ),
  );
  if (compactLayout) {
    await visitor.getByRole("button", { name: "物品与能力" }).click();
  }
  await visitor.locator("#game-sidebar").waitFor();
  await visitor.waitForLoadState("networkidle");
  await visitor.waitForTimeout(300);
  const visitorSidebar = normalizeCapture(
    await collect(visitor, "visitor-sidebar"),
  );
  await visitor.screenshot({
    path: join(outputDir, `${label}-visitor-sidebar-${viewportLabel}.png`),
  });

  const disclosure = visitor.locator(
    ".public-visitor-section .sidebar-disclosure",
  );
  if ((await disclosure.getAttribute("aria-expanded")) === "true") {
    await disclosure.click();
  }
  if (
    (await visitor.locator(
      ".public-visitor-section img",
    ).count()) !== 0
  ) {
    throw new Error("Collapsed public Visitor Items still rendered images.");
  }
  await disclosure.click();
  await visitor.waitForLoadState("networkidle");

  await visitor.evaluate(() => performance.clearResourceTimings());
  await visitor
    .locator("#game-sidebar .sidebar-card-button")
    .first()
    .click();
  const inspectDialog = visitor.getByRole("dialog");
  await inspectDialog.waitFor();
  await inspectDialog.locator("img").waitFor();
  await visitor.waitForFunction(() => {
    const image = document.querySelector(
      '[role="dialog"] .visitor-item-inspect-art img',
    );
    return image instanceof HTMLImageElement && image.complete;
  });
  const cardInspect = normalizeCapture(
    await collect(visitor, "visitor-card-inspect"),
  );
  await visitor.screenshot({
    path: join(outputDir, `${label}-card-inspect-${viewportLabel}.png`),
  });
  await inspectDialog.getByRole("button", { name: /关闭/ }).click();

  if (entry.totals.transfer.kib >= 300) {
    throw new Error(
      `Entry transfer exceeded 300 KiB: ${entry.totals.transfer.kib} KiB`,
    );
  }
  const initialCaptures = [visitorGame, hakoGame, visitorMap, hakoMap];
  const initialFullCardRequests = initialCaptures.flatMap((capture) =>
    capture.resources.filter((resource) =>
      /-1440x2160-[^/]+\.png$/.test(resource.name),
    ),
  );
  if (initialFullCardRequests.length > 0) {
    throw new Error(
      `Full-resolution card art loaded before inspection: ${JSON.stringify(
        initialFullCardRequests.map((resource) => resource.name),
      )}`,
    );
  }
  const backRequests = visitorMap.resources.filter((resource) =>
    resource.name.includes("STORY-TILE-BACK-OFFICIAL-EYE"),
  );
  if (backRequests.length !== 1) {
    throw new Error(
      `Expected one shared face-down back request, got ${backRequests.length}.`,
    );
  }
  const fullInspectRequest = cardInspect.resources.find(
    (resource) =>
      /-1440x2160-[^/]+\.png$/.test(resource.name) &&
      resource.transferSize > 100 * 1024,
  );
  if (!fullInspectRequest) {
    throw new Error(
      "Opening the inspect dialog did not load the full-resolution card.",
    );
  }
  const reducedMotionMatches = await visitor.evaluate(() =>
    matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  if (reducedMotion === "reduce" && !reducedMotionMatches) {
    throw new Error("Reduced-motion browser context was not honored.");
  }

  const overflow = await Promise.all(
    [visitor, hako].map((page) =>
      page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth + 1,
      ),
    ),
  );

  const result = {
    label,
    capturedAt: new Date().toISOString(),
    viewport: contextOptions.viewport,
    reducedMotion,
    compactLayout,
    mobileSidebarInitiallyMounted,
    entry,
    visitorGame: {
      ...visitorGame,
    },
    hakoGame: {
      ...hakoGame,
    },
    visitorMap: {
      ...visitorMap,
      timeToMapMs: Math.round(mapDurations[0] ?? 0),
    },
    hakoMap: {
      ...hakoMap,
      timeToMapMs: Math.round(mapDurations[1] ?? 0),
    },
    hakoSidebar,
    visitorSidebar,
    cardInspect,
    initialFullCardRequests,
    sharedBackRequestCount: backRequests.length,
    reducedMotionMatches,
    horizontalOverflow: {
      visitor: overflow[0],
      hako: overflow[1],
    },
    consoleErrors,
  };
  writeFileSync(
    join(outputDir, `${label}-network.json`),
    `${JSON.stringify(result, null, 2)}\n`,
    "utf8",
  );
  console.log(JSON.stringify(result, null, 2));
} finally {
  await browser.close();
}
