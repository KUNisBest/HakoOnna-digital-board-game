import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require(
  "C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1112-737-0_26.1112.737.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/playwright",
);

const base =
  process.env.HAKO_TEST_CLIENT_URL ?? "http://127.0.0.1:5177";
const scenario = process.env.HAKO_V10_SCENARIO ?? "mary";
const roomCode =
  scenario === "death"
    ? "VTENDS"
    : scenario === "p07"
      ? "VTENPW"
      : "VTENDO";

async function createRoom(page, name) {
  await page.goto(base);
  await page.waitForLoadState("networkidle");
  await page.getByLabel("你的称呼").fill(name);
  await page.getByRole("button", { name: "创建私人房间" }).click();
  await page.getByText("邀请同伴").waitFor();
  const code = await page.locator(".room-code").innerText();
  if (code !== roomCode) {
    throw new Error(`Unexpected fixture room code: ${code}`);
  }
}

async function joinRoom(page, name) {
  await page.goto(base);
  await page.waitForLoadState("networkidle");
  await page.getByLabel("你的称呼").fill(name);
  await page.getByLabel("六位房间码").fill(roomCode);
  await page.getByRole("button", { name: "加入", exact: true }).click();
  await page.getByText("等待者").waitFor();
}

async function assertNoOverflow(page, label) {
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth >
      document.documentElement.clientWidth + 1,
  );
  if (overflow) {
    throw new Error(`${label} has horizontal overflow`);
  }
}

async function enterMainAction(page) {
  await page.getByText("访客 · 杂音").waitFor();
  const card = page.locator(".noise-card.face-down").first();
  await card.click();
  await page.getByRole("button", { name: "翻开", exact: true }).click();
  await page.getByText("访客 · 主动作").waitFor();
}

async function declareV10(page, expectInterrupt = true) {
  const panel = page.locator(".visitor-items-panel");
  await panel.waitFor();
  await panel
    .locator(".visitor-item-card-option")
    .filter({ hasText: "Ventriloquist Doll" })
    .click();
  const rooms = panel.locator(".visitor-item-room-grid");
  await rooms.getByRole("button", { name: /Living Room/ }).click();
  await panel.getByRole("button", { name: "声明使用物品" }).click();
  if (expectInterrupt) {
    await page
      .getByRole("heading", { name: "等待箱女决定是否中断" })
      .waitFor();
  }
}

async function setupFourPlayers(browser) {
  const contexts = await Promise.all(
    Array.from({ length: 4 }, () =>
      browser.newContext({ viewport: { width: 390, height: 844 } }),
    ),
  );
  const [first, second, third, hako] = await Promise.all(
    contexts.map((context) => context.newPage()),
  );
  await createRoom(first, "腹语者");
  await joinRoom(second, "第二名访客");
  await joinRoom(third, "第三名访客");
  await joinRoom(hako, "箱女");
  await first.getByRole("button", { name: "开始游戏" }).click();
  return { contexts, first, second, third, hako };
}

const browser = await chromium.launch({
  headless: true,
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
});

try {
  if (scenario === "death") {
    const { contexts, first, hako } = await setupFourPlayers(browser);
    await enterMainAction(first);
    await declareV10(first, false);
    await first.getByText("Hakobito · 你", { exact: true }).waitFor();
    if ((await first.locator(".v10-public-result").count()) !== 0) {
      throw new Error("Same-room V10 death published a false item result.");
    }
    if ((await hako.locator(".v10-inspection").count()) !== 0) {
      throw new Error("Same-room V10 death created a room inspection.");
    }
    const text = await first.locator("body").innerText();
    if (text.includes("I am Mary!")) {
      throw new Error("Same-room V10 death leaked the Mary announcement.");
    }
    await assertNoOverflow(first, "V10 death 390x844");
    await first.setViewportSize({ width: 844, height: 390 });
    await assertNoOverflow(first, "V10 death 844x390");
    await Promise.all(contexts.map((context) => context.close()));
  } else if (scenario === "p07") {
    const { contexts, first, hako } = await setupFourPlayers(browser);
    await enterMainAction(first);
    await declareV10(first);
    await hako.getByRole("button", { name: "使用 I Want Her" }).click();
    const p07 = hako.getByRole("dialog", {
      name: "I Want Her 抢取方式",
    });
    await p07
      .locator(".p07-card-options button")
      .filter({ hasText: "Ventriloquist Doll" })
      .click();
    const confirmP07 = p07.getByRole("button", {
      name: "确认使用 I Want Her",
    });
    await confirmP07.click();
    await first.locator(".p07-result-panel").waitFor();
    if ((await first.locator(".v10-public-result").count()) !== 0) {
      throw new Error("P07-cancelled V10 still published a result.");
    }
    if ((await hako.locator(".v10-inspection").count()) !== 0) {
      throw new Error("P07-cancelled V10 still created an inspection.");
    }
    const actorHtml = await first.content();
    if (actorHtml.includes("Doll Mary") || actorHtml.includes("Diary Page 3")) {
      throw new Error("P07-cancelled V10 leaked room contents.");
    }
    await assertNoOverflow(first, "V10 P07 390x844");
    await first.setViewportSize({ width: 844, height: 390 });
    await assertNoOverflow(first, "V10 P07 844x390");
    await Promise.all(contexts.map((context) => context.close()));
  } else {
    const { contexts, first, second, third, hako } =
      await setupFourPlayers(browser);

    await enterMainAction(first);
    await declareV10(first);
    await hako.getByRole("button", { name: "不中断", exact: true }).click();
    await first.getByRole("button", { name: "执行已声明行动" }).click();

    await first
      .locator(".v10-public-result")
      .getByText("I am Mary!", { exact: true })
      .waitFor();
    await first
      .locator(".v10-public-result")
      .getByText("Page 3 · Page 4", { exact: true })
      .waitFor();

    const inspection = hako.locator(".v10-inspection");
    await inspection.waitFor();
    await inspection.getByText("Doll Mary", { exact: true }).waitFor();
    await inspection.getByText("Diary Page 3", { exact: true }).waitFor();
    await inspection.getByText("Fire Extinguisher", { exact: true }).waitFor();
    await inspection.getByText(/ST-HAKO-01/).waitFor();
    await inspection.getByText("I am Mary!", { exact: true }).waitFor();

    for (const [page, label] of [
      [first, "actor"],
      [second, "second visitor"],
      [third, "third visitor"],
    ]) {
      if ((await page.locator(".v10-inspection").count()) !== 0) {
        throw new Error(`V10 inspection leaked to ${label}.`);
      }
      const html = await page.content();
      if (html.includes("ST-ITEM-05") || html.includes("ST-ITEM-08")) {
        throw new Error(`V10 hidden tile ID leaked to ${label}.`);
      }
    }

    await hako.reload();
    await hako
      .locator(".v10-inspection")
      .getByText("Doll Mary", { exact: true })
      .waitFor({ timeout: 15000 });
    await first.reload();
    await first
      .locator(".v10-public-result")
      .getByText("I am Mary!", { exact: true })
      .waitFor({ timeout: 15000 });

    await assertNoOverflow(hako, "V10 Hako 390x844");
    await assertNoOverflow(first, "V10 result 390x844");
    await hako.screenshot({
      path: path.join(os.tmpdir(), "v10-hako-390x844.png"),
      fullPage: true,
    });
    await first.screenshot({
      path: path.join(os.tmpdir(), "v10-public-390x844.png"),
      fullPage: true,
    });

    await hako.setViewportSize({ width: 844, height: 390 });
    await first.setViewportSize({ width: 844, height: 390 });
    await assertNoOverflow(hako, "V10 Hako 844x390");
    await assertNoOverflow(first, "V10 result 844x390");
    await hako.screenshot({
      path: path.join(os.tmpdir(), "v10-hako-844x390.png"),
      fullPage: true,
    });
    await first.screenshot({
      path: path.join(os.tmpdir(), "v10-public-844x390.png"),
      fullPage: true,
    });
    await Promise.all(contexts.map((context) => context.close()));
  }
  console.log(`V10 ${scenario} browser acceptance passed.`);
} finally {
  await browser.close();
}
