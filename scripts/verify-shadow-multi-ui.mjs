import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require(
  "C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1112-737-0_26.1112.737.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/playwright",
);

const base =
  process.env.HAKO_TEST_CLIENT_URL ?? "http://127.0.0.1:5173";
const scenario = process.env.HAKO_MULTI_SCENARIO ?? "safe-chain";
const roomCode = {
  death: "DETH24",
  win: "WIN224",
  "wrong-safe": "WRNG24",
}[scenario] ?? "MULT24";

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
  await page.getByLabel("你的称呼").fill("多板块访客");
  await page.getByRole("button", { name: "创建私人房间" }).click();
  try {
    await page.getByText("邀请同伴").waitFor({ timeout: 10000 });
  } catch {
    throw new Error(`Could not create room:\n${await page.locator("body").innerText()}`);
  }
  assert.equal(await page.locator(".room-code").innerText(), roomCode);
}

async function joinRoom(page, name) {
  await page.getByLabel("你的称呼").fill(name);
  await page.getByLabel("六位房间码").fill(roomCode);
  await page.getByRole("button", { name: "加入", exact: true }).click();
  await page.getByText("等待者").waitFor();
}

async function enterMainAction(page) {
  await page.locator(".noise-card.face-down").first().click();
  await page.getByRole("button", { name: "翻开", exact: true }).click();
  await page.getByText("访客 · 主动作").waitFor();
}

async function declarePeek(page, hako, useV13) {
  await page.locator("button.map-shadow-marker:not([disabled])").first().click();
  if (useV13) {
    const choice = page.locator(".peek-goggles-choice");
    await choice.waitFor();
    await choice.getByRole("button", { name: "本次不使用 V13" }).click();
    await choice.getByRole(
      "button",
      { name: "已选择：使用并翻为背面" },
    ).waitFor();
  }
  await page.getByRole("button", { name: "声明行动" }).click();
  try {
    await hako.getByRole("button", { name: "不中断", exact: true }).click();
  } catch {
    throw new Error(`Could not close interrupt window:\n${await hako.locator("body").innerText()}`);
  }
  await page.getByRole("button", { name: "执行已声明行动" }).click();
}

async function assertNoOverflow(page, label) {
  const metrics = await page.evaluate(() => ({
    innerWidth: window.innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
    bodyScrollWidth: document.body.scrollWidth,
  }));
  assert.ok(
    metrics.scrollWidth <= metrics.innerWidth + 1,
    `${label}: ${JSON.stringify(metrics)}`,
  );
  assert.ok(
    metrics.bodyScrollWidth <= metrics.innerWidth + 1,
    `${label}: ${JSON.stringify(metrics)}`,
  );
  return metrics;
}

async function assertPrivateForOthers(pages) {
  for (const page of pages) {
    assert.equal(await page.locator(".peek-result").count(), 0);
    assert.equal(await page.locator(".infrared-reward-panel").count(), 0);
  }
}

async function runSafeChain(host, hako, otherPages) {
  await enterMainAction(host);
  await declarePeek(host, hako, true);
  await host.locator(".safe-attempt").waitFor();
  const summary = await host.locator(".peek-settlement-summary").innerText();
  assert.match(summary, /Diary 已解锁/);
  assert.match(summary, /发现 Safe/);
  assert.match(summary, /Portable 组/);
  await assertPrivateForOthers(otherPages);

  await host.reload();
  await host.waitForLoadState("networkidle");
  const safe = host.locator(".safe-attempt");
  await safe.waitFor();
  for (const [index, value] of ["1", "2", "3"].entries()) {
    await safe.locator("input").nth(index).fill(value);
  }
  await safe.getByRole("button", { name: "尝试打开" }).click();

  const reward = host.locator(".infrared-reward-panel");
  await reward.waitFor();
  assert.match(await reward.innerText(), /Portable/);
  await reward
    .locator(".infrared-reward-grid button")
    .filter({ hasText: "V01" })
    .click();
  await reward.getByRole("button", { name: "取得所选卡" }).click();
  await reward.waitFor({ state: "detached" });

  let portable = host.locator(".peek-result.pending");
  await portable.waitFor();
  assert.ok(
    (await portable.locator(".peek-actions button").allInnerTexts()).some(
      (text) => text.includes("拿走整组 2 张便携板块"),
    ),
  );
  assert.ok(
    (await portable.locator(".peek-actions button").allInnerTexts()).some(
      (text) => text.includes("全部 2 张留在原处"),
    ),
  );
  await host.reload();
  await host.waitForLoadState("networkidle");
  portable = host.locator(".peek-result.pending");
  await portable.waitFor();
  assert.ok(
    (await portable.locator(".peek-actions button").allInnerTexts()).some(
      (text) => text.includes("拿走整组 2 张便携板块"),
    ),
  );
  await assertPrivateForOthers(otherPages);
  const portrait = await assertNoOverflow(host, "safe-chain 390x844");
  await host.setViewportSize({ width: 844, height: 390 });
  const landscape = await assertNoOverflow(host, "safe-chain 844x390");
  return { safeReconnect: true, portableReconnect: true, portrait, landscape };
}

async function runWrongSafe(host, hako, otherPages) {
  await enterMainAction(host);
  await declarePeek(host, hako, false);
  const safe = host.locator(".safe-attempt");
  await safe.waitFor();
  for (const [index, value] of ["1", "2", "4"].entries()) {
    await safe.locator("input").nth(index).fill(value);
  }
  await safe.getByRole("button", { name: "尝试打开" }).click();
  await safe.waitFor({ state: "detached" });
  assert.equal(await host.locator(".peek-result.pending").count(), 0);
  assert.match(await host.locator(".peek-result").innerText(), /本回合立即结束/);
  await assertPrivateForOthers(otherPages);
  const portrait = await assertNoOverflow(host, "wrong-safe 390x844");
  await host.setViewportSize({ width: 844, height: 390 });
  const landscape = await assertNoOverflow(host, "wrong-safe 844x390");
  return { portableRetained: true, portrait, landscape };
}

async function runDeath(host, hako, otherPages) {
  await enterMainAction(host);
  await declarePeek(host, hako, false);
  await host.getByText("Hakobito · 你", { exact: true }).waitFor();
  const body = await host.locator("body").innerText();
  assert.match(body, /Diary Page 6/);
  assert.match(body, /发现敌人/);
  await assertPrivateForOthers(otherPages);
  const portrait = await assertNoOverflow(host, "death 390x844");
  await host.setViewportSize({ width: 844, height: 390 });
  const landscape = await assertNoOverflow(host, "death 844x390");
  return { diaryAndEnemy: true, portrait, landscape };
}

async function runWin(host, hako, otherPages) {
  await enterMainAction(host);
  await declarePeek(host, hako, false);
  await host.getByText("访客获胜", { exact: true }).waitFor();
  assert.match(await host.locator("body").innerText(), /Secret Exit/);
  await assertPrivateForOthers(otherPages);
  const portrait = await assertNoOverflow(host, "win 390x844");
  await host.setViewportSize({ width: 844, height: 390 });
  const landscape = await assertNoOverflow(host, "win 844x390");
  return { victoryPriority: true, portrait, landscape };
}

const browser = await chromium.launch({
  headless: true,
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
const sessions = await Promise.all(
  Array.from({ length: 4 }, () => openPage(browser)),
);
try {
  const [hostSession, secondSession, thirdSession, hakoSession] = sessions;
  const host = hostSession.page;
  const second = secondSession.page;
  const third = thirdSession.page;
  const hako = hakoSession.page;
  await createRoom(host);
  await joinRoom(second, "第二名访客");
  await joinRoom(third, "第三名访客");
  await joinRoom(hako, "箱女");
  await host.getByRole("button", { name: "开始游戏" }).click();
  await host.getByText("访客 · 杂音").waitFor();

  const otherPages = [second, third, hako];
  const result =
    scenario === "safe-chain"
      ? await runSafeChain(host, hako, otherPages)
      : scenario === "wrong-safe"
        ? await runWrongSafe(host, hako, otherPages)
        : scenario === "death"
          ? await runDeath(host, hako, otherPages)
          : await runWin(host, hako, otherPages);
  const errors = sessions.flatMap((session) => session.errors);
  assert.deepEqual(errors, []);
  console.log(
    JSON.stringify(
      {
        scenario,
        thirdPartyPrivacy: true,
        ...result,
      },
      null,
      2,
    ),
  );
} finally {
  await Promise.all(sessions.map((session) => session.context.close()));
  await browser.close();
}
