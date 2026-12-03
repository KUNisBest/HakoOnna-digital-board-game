import assert from "node:assert/strict";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require(
  "C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1112-737-0_26.1112.737.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/playwright",
);

const base =
  process.env.HAKO_TEST_CLIENT_URL ?? "http://127.0.0.1:5173";
const scenario = process.env.HAKO_REPLACEMENT_SCENARIO ?? "mixed";
let roomCode = null;

if (!["mixed", "exhausted", "safe-chain", "v10"].includes(scenario)) {
  throw new Error(`Unknown replacement scenario: ${scenario}`);
}

async function openPage(browser) {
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
  return { context, page, errors };
}

async function createRoom(page) {
  await page.getByLabel("你的称呼").fill("补位访客");
  await page.getByRole("button", { name: "创建私人房间" }).click();
  try {
    await page.getByText("邀请同伴").waitFor();
  } catch {
    throw new Error(
      `Could not create replacement room:\n${await page.locator("body").innerText()}`,
    );
  }
  roomCode = await page.locator(".room-code").innerText();
}

async function joinRoom(page, name) {
  await page.getByLabel("你的称呼").fill(name);
  await page.getByLabel("六位房间码").fill(roomCode);
  await page.getByRole("button", { name: "加入", exact: true }).click();
  await page.getByText("等待者").waitFor();
}

async function enterMainAction(page, successfulNoiseSteps = 1) {
  await page.getByText("访客 · 杂音").waitFor();
  for (let step = 0; step < successfulNoiseSteps; step += 1) {
    await page.locator(".noise-card.face-down").first().click();
    await page.getByRole("button", { name: "翻开", exact: true }).click();
    if (step < successfulNoiseSteps - 1) {
      await page.waitForTimeout(800);
    }
  }
  await page.getByText("访客 · 主动作").waitFor();
}

async function declarePeek(page, hako, useV13 = false) {
  await page.locator("button.map-shadow-marker:not([disabled])").first().click();
  if (useV13) {
    const choice = page.locator(".peek-goggles-choice");
    await choice.waitFor();
    await choice.getByRole("button", { name: "本次不使用 V13" }).click();
    await choice
      .getByRole("button", { name: "已选择：使用并翻为背面" })
      .waitFor();
  }
  await page.getByRole("button", { name: "声明行动" }).click();
  await hako.getByRole("button", { name: "不中断", exact: true }).click();
  await page.getByRole("button", { name: "执行已声明行动" }).click();
}

async function chooseReplacement(page, label) {
  const panel = page.locator(".replacement-panel");
  await panel.waitFor();
  await panel
    .locator(".replacement-choice-grid > button")
    .filter({ hasText: label })
    .click();
}

async function confirmReplacement(page) {
  await page
    .locator(".replacement-panel")
    .getByRole("button", { name: "确认本次补位" })
    .click();
}

async function assertNoOverflow(page, label) {
  const metrics = await page.evaluate(() => ({
    innerWidth: window.innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
    bodyScrollWidth: document.body.scrollWidth,
  }));
  assert.ok(metrics.scrollWidth <= metrics.innerWidth + 1, label);
  assert.ok(metrics.bodyScrollWidth <= metrics.innerWidth + 1, label);
  return metrics;
}

async function assertThirdPartyPrivacy(pages, expectedStep) {
  for (const page of pages) {
    assert.equal(await page.locator(".replacement-panel").count(), 0);
    const status = page.locator(".replacement-status-panel");
    await status.waitFor();
    const text = await status.innerText();
    assert.match(text, new RegExp(`补位 ${expectedStep} /`));
    const html = await page.locator("body").innerHTML();
    assert.equal(html.includes("ST-ITEM-08"), false);
    assert.equal(html.includes("ST-DIARY-01"), false);
    assert.equal(html.includes("replacement-own-grid"), false);
  }
}

async function runMixed(first, hako, others) {
  await enterMainAction(first);
  await declarePeek(first, hako);
  const portable = first.locator(".peek-result.pending");
  await portable.waitFor();
  await portable
    .getByRole("button", { name: "拿走整组 2 张便携板块" })
    .click();

  let panel = first.locator(".replacement-panel");
  await panel.waitFor();
  assert.match(await panel.innerText(), /补位 1 \/ 3/);
  await assertThirdPartyPrivacy(others, 1);

  await chooseReplacement(first, "使用 Empty 补位");
  await confirmReplacement(first);
  await first.reload();
  await first.waitForLoadState("networkidle");
  panel = first.locator(".replacement-panel");
  await panel.waitFor();
  assert.match(await panel.innerText(), /补位 2 \/ 3/);
  await assertNoOverflow(first, "mixed replacement panel 390x844");
  await first.screenshot({
    path: path.join(os.tmpdir(), "replacement-panel-mixed-390x844.png"),
    fullPage: true,
  });
  await first.setViewportSize({ width: 844, height: 390 });
  await assertNoOverflow(first, "mixed replacement panel 844x390");
  await first.screenshot({
    path: path.join(os.tmpdir(), "replacement-panel-mixed-844x390.png"),
    fullPage: true,
  });
  await first.setViewportSize({ width: 390, height: 844 });

  await chooseReplacement(first, "使用我的板块补位");
  const ownGrid = panel.locator(".replacement-own-grid");
  await ownGrid.waitFor();
  const ownText = await ownGrid.innerText();
  assert.match(ownText, /Wooden Stake/);
  assert.equal(ownText.includes("Doll Mary"), false);
  assert.equal(ownText.includes("COMBINATION-01"), false);
  await ownGrid
    .getByRole("button")
    .filter({ hasText: "Wooden Stake" })
    .click();
  await confirmReplacement(first);
  await panel.getByText(/补位 3 \/ 3/).waitFor();

  await chooseReplacement(first, "不补位");
  await confirmReplacement(first);
  await panel.waitFor({ state: "detached" });
  assert.equal(await first.locator(".replacement-panel").count(), 0);
}

async function runExhausted(first, hako, others) {
  await enterMainAction(first, 2);
  await declarePeek(first, hako);
  const panel = first.locator(".replacement-panel");
  try {
    await panel.waitFor();
  } catch {
    throw new Error(
      `Exhausted replacement panel missing:\n${await first.locator("body").innerText()}`,
    );
  }
  const emptyButton = panel
    .locator(".replacement-choice-grid > button")
    .filter({ hasText: "使用 Empty 补位" });
  assert.equal(await emptyButton.isDisabled(), true);
  assert.match(await panel.innerText(), /Empty 补给已耗尽/);
  await assertThirdPartyPrivacy(others, 1);
  await chooseReplacement(first, "使用我的板块补位");
  const ownText = await panel.locator(".replacement-own-grid").innerText();
  assert.match(ownText, /Wooden Stake/);
  assert.equal(ownText.includes("Doll Mary"), false);
  await panel
    .locator(".replacement-own-grid")
    .getByRole("button")
    .filter({ hasText: "Wooden Stake" })
    .click();
  await confirmReplacement(first);
  await panel.waitFor({ state: "detached" });
}

async function runSafeChain(first, hako, others) {
  await enterMainAction(first);
  await declarePeek(first, hako, true);
  const safe = first.locator(".safe-attempt");
  await safe.waitFor();
  for (const [index, value] of ["1", "2", "3"].entries()) {
    await safe.locator("input").nth(index).fill(value);
  }
  await safe.getByRole("button", { name: "尝试打开" }).click();
  const reward = first.locator(".infrared-reward-panel");
  await reward.waitFor();
  await reward
    .locator(".infrared-reward-grid button")
    .filter({ hasText: "V01" })
    .click();
  await reward.getByRole("button", { name: "取得所选卡" }).click();
  const portable = first.locator(".peek-result.pending");
  await portable.waitFor();
  await portable
    .getByRole("button", { name: "拿走整组 2 张便携板块" })
    .click();
  const panel = first.locator(".replacement-panel");
  await panel.waitFor();
  assert.match(await panel.innerText(), /补位 1 \/ 3/);
  await assertThirdPartyPrivacy(others, 1);
  await chooseReplacement(first, "使用 Empty 补位");
  await confirmReplacement(first);
  await panel.getByText(/补位 2 \/ 3/).waitFor();
  await chooseReplacement(first, "使用我的板块补位");
  await panel
    .locator(".replacement-own-grid")
    .getByRole("button")
    .filter({ hasText: "Wooden Stake" })
    .click();
  await confirmReplacement(first);
  await panel.getByText(/补位 3 \/ 3/).waitFor();
  await chooseReplacement(first, "不补位");
  await confirmReplacement(first);
  await panel.waitFor({ state: "detached" });
}

async function runV10(first, hako, others) {
  await enterMainAction(first);
  const items = first.locator(".visitor-items-panel");
  await items.waitFor();
  await items
    .locator(".visitor-item-card-option")
    .filter({ hasText: "Ventriloquist Doll" })
    .click();
  await items
    .locator(".visitor-item-room-grid")
    .getByRole("button", { name: /Living Room/ })
    .click();
  await items.getByRole("button", { name: "声明使用物品" }).click();
  await hako.getByRole("button", { name: "不中断", exact: true }).click();
  await first.getByRole("button", { name: "执行已声明行动" }).click();
  const panel = first.locator(".replacement-panel");
  await panel.waitFor();
  assert.match(await panel.innerText(), /补位 1 \/ 2/);
  await assertThirdPartyPrivacy(
    others.filter((page) => page !== hako),
    1,
  );
  await chooseReplacement(first, "使用 Empty 补位");
  await confirmReplacement(first);
  await panel.getByText(/补位 2 \/ 2/).waitFor();
  await chooseReplacement(first, "不补位");
  await confirmReplacement(first);
  await panel.waitFor({ state: "detached" });
  await hako.locator(".v10-inspection").waitFor();
}

const browser = await chromium.launch({
  headless: true,
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
const sessions = await Promise.all(
  Array.from({ length: 4 }, () => openPage(browser)),
);

try {
  const [firstSession, secondSession, thirdSession, hakoSession] = sessions;
  const [first, second, third, hako] = sessions.map(
    (session) => session.page,
  );
  await createRoom(first);
  await joinRoom(second, "第二名访客");
  await joinRoom(third, "第三名访客");
  await joinRoom(hako, "箱女");
  await first.getByRole("button", { name: "开始游戏" }).click();
  await first.getByText("访客 · 杂音").waitFor();
  const others = [second, third, hako];

  if (scenario === "mixed") {
    await runMixed(first, hako, others);
  } else if (scenario === "exhausted") {
    await runExhausted(first, hako, others);
  } else if (scenario === "safe-chain") {
    await runSafeChain(first, hako, others);
  } else {
    await runV10(first, hako, others);
  }

  const portrait = await assertNoOverflow(first, `${scenario} 390x844`);
  await first.screenshot({
    path: path.join(os.tmpdir(), `replacement-${scenario}-390x844.png`),
    fullPage: true,
  });
  await first.setViewportSize({ width: 844, height: 390 });
  const landscape = await assertNoOverflow(first, `${scenario} 844x390`);
  await first.screenshot({
    path: path.join(os.tmpdir(), `replacement-${scenario}-844x390.png`),
    fullPage: true,
  });

  assert.deepEqual(
    sessions.flatMap((session) => session.errors),
    [],
  );
  console.log(
    JSON.stringify(
      {
        scenario,
        thirdPartyPrivacy: true,
        reconnect: scenario === "mixed",
        portrait,
        landscape,
      },
      null,
      2,
    ),
  );
} finally {
  await Promise.all(sessions.map((session) => session.context.close()));
  await browser.close();
}
