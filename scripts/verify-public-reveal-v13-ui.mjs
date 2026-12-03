import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require(
  "C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1112-737-0_26.1112.737.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/playwright",
);

const base =
  process.env.HAKO_TEST_CLIENT_URL ?? "http://127.0.0.1:5173";
const scenario = process.env.HAKO_REVEAL_SCENARIO ?? "v01";
const roomCode =
  process.env.HAKO_ACCEPTANCE_ROOM ??
  (scenario === "v01"
    ? "ITEM24"
    : scenario === "strange"
      ? "STRCHM"
      : scenario === "v13-nondiary"
        ? "VGLENS"
        : "VGDTH2");

async function openPage(browser, name) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (
      message.type() === "error" &&
      !message.text().startsWith("Failed to load resource:")
    ) {
      errors.push(message.text());
    }
  });
  await page.goto(base);
  await page.waitForLoadState("networkidle");
  return { context, page, name, errors };
}

async function createRoom(session) {
  const { page, name } = session;
  await page.getByLabel("你的称呼").fill(name);
  await page.getByRole("button", { name: "创建私人房间" }).click();
  try {
    await page.getByText("邀请同伴").waitFor({ timeout: 5000 });
  } catch {
    throw new Error(
      `create room failed:\n${await page.locator("body").innerText()}`,
    );
  }
  assert.equal(await page.locator(".room-code").innerText(), roomCode);
}

async function joinRoom(session) {
  const { page, name } = session;
  await page.getByLabel("你的称呼").fill(name);
  await page.getByLabel("六位房间码").fill(roomCode);
  await page.getByRole("button", { name: "加入", exact: true }).click();
  await page.getByText("等待者").waitFor();
}

async function setupFourPlayers(browser) {
  const sessions = await Promise.all([
    openPage(browser, "发起访客"),
    openPage(browser, "第二访客"),
    openPage(browser, "第三访客"),
    openPage(browser, "箱女"),
  ]);
  const [host, second, third, hako] = sessions;
  await createRoom(host);
  await joinRoom(second);
  await joinRoom(third);
  await joinRoom(hako);
  await host.page.getByRole("button", { name: "开始游戏" }).click();
  await host.page.getByText("访客 · 杂音").waitFor({ timeout: 15000 });
  return { sessions, host, second, third, hako };
}

async function enterMainAction(page) {
  await page.locator(".noise-card.face-down").first().click();
  await page.getByRole("button", { name: "翻开", exact: true }).click();
  await page.getByText("访客 · 主动作").waitFor();
}

async function assertPublicReveal(pages) {
  for (const page of pages) {
    const panel = page.locator(".public-enemy-reveal-panel");
    await panel.waitFor();
    await panel
      .getByRole("heading", { name: "箱女公开 ST-HAKO-01" })
      .waitFor();
    const text = await panel.innerText();
    assert.match(text, /1F Hall/);
    assert.match(text, /1f-hall-shadow-/);
  }
}

async function assertNoOverflow(page, label) {
  const metrics = await page.evaluate(() => ({
    innerWidth: window.innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
  }));
  assert.ok(
    metrics.scrollWidth <= metrics.innerWidth + 1,
    `${label} overflowed: ${JSON.stringify(metrics)}`,
  );
  return metrics;
}

async function checkViewports(page, label) {
  const portrait = await assertNoOverflow(page, `${label} 390x844`);
  await page.setViewportSize({ width: 844, height: 390 });
  const landscape = await assertNoOverflow(page, `${label} 844x390`);
  return { portrait, landscape };
}

const browser = await chromium.launch({
  headless: true,
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
});

let sessions = [];
try {
  const setup = await setupFourPlayers(browser);
  sessions = setup.sessions;
  const { host, second, third, hako } = setup;
  const allPages = [host.page, second.page, third.page, hako.page];

  if (scenario === "v01") {
    await enterMainAction(host.page);
    const panel = host.page.locator(".visitor-items-panel");
    await panel
      .locator(".visitor-item-card-option")
      .filter({ hasText: "Smartphone" })
      .click();
    await panel
      .getByRole("button", { name: /左侧 Set Power/ })
      .click();
    await panel.getByRole("button", { name: "声明使用物品" }).click();
    await assertPublicReveal(allPages);
    await host.page.getByText("Hakobito · 你", { exact: true }).waitFor();
  } else if (scenario === "strange") {
    await enterMainAction(host.page);
    await host.page
      .getByRole("button", { name: /左侧 Set Power/ })
      .click();
    await host.page
      .getByRole("button", { name: "确认移出游戏", exact: true })
      .click();
    await assertPublicReveal(allPages);
    await host.page.getByText("Hakobito · 你", { exact: true }).waitFor();
  } else {
    await enterMainAction(host.page);
    await host.page
      .locator("button.map-shadow-marker:not([disabled])")
      .first()
      .click();
    const choice = host.page.locator(".peek-goggles-choice");
    await choice.waitFor();
    await choice
      .getByRole("button", { name: "本次不使用 V13" })
      .click();
    await host.page.getByRole("button", { name: "声明行动" }).click();
    try {
      await hako.page
        .getByRole("button", { name: "不中断", exact: true })
        .click({ timeout: 10000 });
    } catch {
      throw new Error(
        `V13 interrupt window missing:\nHOST:\n${await host.page
          .locator("body")
          .innerText()}\nHAKO:\n${await hako.page
          .locator("body")
          .innerText()}`,
      );
    }
    await host.page
      .getByRole("button", { name: "执行已声明行动" })
      .click();

    if (scenario === "v13-diary") {
      await host.page
        .getByText("Hakobito · 你", { exact: true })
        .waitFor();
      assert.equal(
        await host.page.locator(".infrared-reward-panel").count(),
        0,
      );
      await assertPublicReveal(allPages);
      const text = await host.page.locator(".peek-settlement-summary").innerText();
      assert.match(text, /Diary 已解锁/);
      assert.match(text, /发现敌人/);
    } else {
      await host.page
        .locator(".infrared-status-panel")
        .getByText(/背面朝上/)
        .waitFor();
      for (const page of allPages) {
        await page
          .locator(".infrared-status-panel")
          .getByText(/背面朝上/)
          .waitFor();
      }
      assert.equal(
        await host.page.locator(".infrared-reward-panel").count(),
        0,
      );
    }
  }

  const viewport = await checkViewports(
    scenario === "v13-nondiary" ? second.page : host.page,
    scenario,
  );
  const errors = sessions.flatMap((session) => session.errors);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ scenario, viewport, errors: 0 }, null, 2));
} finally {
  await Promise.all(sessions.map((session) => session.context.close()));
  await browser.close();
}
