import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require(
  "C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1112-737-0_26.1112.737.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/playwright",
);

const base =
  process.env.HAKO_TEST_CLIENT_URL ?? "http://127.0.0.1:5174";
const backendPort = 3101;
const temporary = mkdtempSync(path.join(os.tmpdir(), "hako-replacement-"));
const databasePath = path.join(temporary, "restart.sqlite");
let backend = null;
let roomCode = "";

function startBackend() {
  return spawn(
    process.execPath,
    [path.resolve("D:/app/HakoOnna-digital/scripts/replacement-acceptance-server.ts")],
    {
      env: {
        ...process.env,
        HAKO_REPLACEMENT_SCENARIO: "mixed",
        HAKO_TEST_SERVER_PORT: String(backendPort),
        HAKO_DATABASE_PATH: databasePath,
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
}

async function waitForBackend() {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      const response = await fetch(
        `http://127.0.0.1:${backendPort}/health`,
      );
      if (response.ok) {
        return;
      }
    } catch {
      // 服务正在启动。
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("Replacement restart backend did not become ready.");
}

async function openPage(browser) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  const page = await context.newPage();
  await page.goto(base);
  await page.waitForLoadState("networkidle");
  return { context, page };
}

async function enterMainAction(page) {
  await page.getByText("访客 · 杂音").waitFor();
  await page.locator(".noise-card.face-down").first().click();
  await page.getByRole("button", { name: "翻开", exact: true }).click();
  await page.getByText("访客 · 主动作").waitFor();
}

async function declarePeek(page, hako) {
  await page.locator("button.map-shadow-marker:not([disabled])").first().click();
  await page.getByRole("button", { name: "声明行动" }).click();
  await hako.getByRole("button", { name: "不中断", exact: true }).click();
  await page.getByRole("button", { name: "执行已声明行动" }).click();
}

async function choose(page, label) {
  await page
    .locator(".replacement-choice-grid > button")
    .filter({ hasText: label })
    .click();
}

async function confirm(page) {
  await page
    .locator(".replacement-panel")
    .getByRole("button", { name: "确认本次补位" })
    .click();
}

async function assertNoOverflow(page) {
  const metrics = await page.evaluate(() => ({
    innerWidth: window.innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
    bodyScrollWidth: document.body.scrollWidth,
  }));
  assert.ok(metrics.scrollWidth <= metrics.innerWidth + 1);
  assert.ok(metrics.bodyScrollWidth <= metrics.innerWidth + 1);
}

backend = startBackend();
await waitForBackend();
const browser = await chromium.launch({
  headless: true,
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
const sessions = await Promise.all(
  Array.from({ length: 4 }, () => openPage(browser)),
);

try {
  const [firstPage, secondPage, thirdPage, hakoPage] = sessions.map(
    (session) => session.page,
  );
  await firstPage.getByLabel("你的称呼").fill("重启补位访客");
  await firstPage.getByRole("button", { name: "创建私人房间" }).click();
  await firstPage.getByText("邀请同伴").waitFor();
  roomCode = await firstPage.locator(".room-code").innerText();
  for (const [page, name] of [
    [secondPage, "第二名访客"],
    [thirdPage, "第三名访客"],
    [hakoPage, "箱女"],
  ]) {
    await page.getByLabel("你的称呼").fill(name);
    await page.getByLabel("六位房间码").fill(roomCode);
    await page.getByRole("button", { name: "加入", exact: true }).click();
    await page.getByText("等待者").waitFor();
  }
  await firstPage.getByRole("button", { name: "开始游戏" }).click();
  await enterMainAction(firstPage);
  await declarePeek(firstPage, hakoPage);
  await firstPage
    .locator(".peek-result.pending")
    .getByRole("button", { name: "拿走整组 2 张便携板块" })
    .click();
  await firstPage
    .locator(".replacement-panel")
    .getByText(/补位 1 \/ 3/)
    .waitFor();
  await choose(firstPage, "使用 Empty 补位");
  await confirm(firstPage);
  await firstPage
    .locator(".replacement-panel")
    .getByText(/补位 2 \/ 3/)
    .waitFor();

  backend.kill("SIGTERM");
  await once(backend, "exit");
  backend = startBackend();
  await waitForBackend();

  await firstPage.reload();
  await firstPage.waitForLoadState("networkidle");
  await firstPage
    .locator(".replacement-panel")
    .getByText(/补位 2 \/ 3/)
    .waitFor();
  await choose(firstPage, "使用我的板块补位");
  await firstPage
    .locator(".replacement-own-grid")
    .getByRole("button")
    .filter({ hasText: "Wooden Stake" })
    .click();
  await firstPage
    .locator(".replacement-panel")
    .getByRole("button", { name: "确认本次补位" })
    .click();
  await firstPage
    .locator(".replacement-panel")
    .getByText(/补位 3 \/ 3/)
    .waitFor();
  await choose(firstPage, "不补位");
  await confirm(firstPage);
  await firstPage.locator(".replacement-panel").waitFor({
    state: "detached",
  });

  await assertNoOverflow(firstPage);
  await firstPage.setViewportSize({ width: 844, height: 390 });
  await assertNoOverflow(firstPage);
  console.log(
    JSON.stringify(
      {
        scenario: "mixed-sqlite-restart",
        pendingStepRecovered: 2,
        completedAfterRestart: true,
      },
      null,
      2,
    ),
  );
} finally {
  await Promise.all(sessions.map((session) => session.context.close()));
  await browser.close();
  if (backend && backend.exitCode === null) {
    backend.kill("SIGTERM");
    await once(backend, "exit");
  }
  rmSync(temporary, { recursive: true, force: true });
}
