import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require(
  "C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1112-737-0_26.1112.737.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/playwright",
);

const base =
  process.env.HAKO_TEST_CLIENT_URL ?? "http://127.0.0.1:5185";
const scenario = process.env.HAKO_VISITOR_ITEM_SCENARIO ?? "no-peer";

async function createRoom(page, name) {
  await page.goto(base);
  await page.waitForLoadState("networkidle");
  await page.getByLabel("你的称呼").fill(name);
  await page.getByRole("button", { name: "创建私人房间" }).click();
  await page.getByText("邀请同伴").waitFor();
  return page.locator(".room-code").innerText();
}

async function joinRoom(page, roomCode, name) {
  await page.goto(base);
  await page.waitForLoadState("networkidle");
  await page.getByLabel("你的称呼").fill(name);
  await page.getByLabel("六位房间码").fill(roomCode);
  await page.getByRole("button", { name: "加入", exact: true }).click();
  await page.getByText("等待者").waitFor();
}

async function enterMainAction(page) {
  await page.locator(".noise-card").nth(0).click();
  await page.getByRole("button", { name: "翻开", exact: true }).click();
  await page.getByText("访客 · 主动作").waitFor();
}

const browser = await chromium.launch({
  headless: true,
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
});

try {
  const contexts = await Promise.all(
    Array.from({ length: 4 }, () =>
      browser.newContext({ viewport: { width: 390, height: 844 } }),
    ),
  );
  const [first, second, third, hako] = await Promise.all(
    contexts.map((context) => context.newPage()),
  );
  const roomCode = await createRoom(first, "访客甲");
  await joinRoom(second, roomCode, "访客乙");
  await joinRoom(third, roomCode, "访客丙");
  await joinRoom(hako, roomCode, "箱女");
  await first.getByRole("button", { name: "开始游戏" }).click();
  await first.getByText("访客 · 杂音").waitFor();

  if (scenario === "no-peer") {
    await enterMainAction(first);
    const ouija = first
      .locator(".visitor-item-card-option")
      .filter({ hasText: "Ouija Board" });
    if (!(await ouija.isDisabled())) {
      throw new Error("Ouija Board stayed enabled without a same-room peer.");
    }
    if (!(await ouija.innerText()).includes("至少有一名其他存活访客")) {
      throw new Error("Ouija Board gate did not explain the same-room requirement.");
    }
  } else if (scenario === "same-room") {
    await enterMainAction(first);
    const panel = first.locator(".visitor-items-panel");
    await panel
      .locator(".visitor-item-card-option")
      .filter({ hasText: "Smartphone" })
      .click();
    await panel
      .getByRole("button", { name: /不透明手牌位置 1/ })
      .click();
    await panel.getByRole("button", { name: "声明使用物品" }).click();
    await first
      .locator(".player-row")
      .filter({ hasText: "访客甲" })
      .getByText("Hakobito")
      .waitFor();
    if (
      (await first.locator(".visitor-item-result").count()) !== 0 ||
      (await hako.locator(".visitor-item-question").count()) !== 0
    ) {
      throw new Error("Same-room death leaked an item result or question.");
    }
  } else if (scenario === "no-p09") {
    await enterMainAction(first);
    const panel = first.locator(".visitor-items-panel");
    await panel
      .locator(".visitor-item-card-option")
      .filter({ hasText: "Dowsing Rod" })
      .click();
    await panel.getByRole("button", { name: "声明使用物品" }).click();
    await hako.getByRole("button", { name: "不中断", exact: true }).click();
    await first
      .getByRole("button", { name: "执行已声明行动" })
      .click();
    await hako.locator(".visitor-item-question").waitFor();
    if (
      (await hako.locator(".visitor-item-answer-grid button").count()) !== 1
    ) {
      throw new Error("P09 was not set but Hako received more than one answer.");
    }
    await hako.reload();
    await hako.locator(".visitor-item-question").waitFor();
    if (
      (await hako.locator(".visitor-item-answer-grid button").count()) !== 1
    ) {
      throw new Error("P09-off answer restrictions did not survive reconnect.");
    }
    if ((await second.locator(".visitor-item-question").count()) !== 0) {
      throw new Error("P09-off question leaked to another visitor.");
    }
  } else if (scenario === "interrupt") {
    await enterMainAction(first);
    const panel = first.locator(".visitor-items-panel");
    await panel
      .locator(".visitor-item-card-option")
      .filter({ hasText: "Smartphone" })
      .click();
    await panel
      .getByRole("button", { name: /不透明手牌位置 1/ })
      .click();
    await panel.getByRole("button", { name: "声明使用物品" }).click();
    await hako.getByRole("button", { name: "使用 Open This" }).click();
    await first
      .locator(".visitor-action-panel")
      .getByRole("heading", { name: /Open This/ })
      .waitFor();
    await first.reload();
    await first
      .locator(".visitor-action-panel")
      .getByRole("heading", { name: /Open This/ })
      .waitFor({ timeout: 15000 });
    if (
      (await first.locator(".visitor-item-result").count()) !== 0 ||
      (await first.locator(".visitor-item-question").count()) !== 0
    ) {
      throw new Error("Interrupted Smartphone effect resolved after refresh.");
    }
  } else {
    throw new Error(`Unknown acceptance scenario: ${scenario}`);
  }

  const overflow = await first.evaluate(
    () =>
      document.documentElement.scrollWidth >
      document.documentElement.clientWidth + 1,
  );
  if (overflow) {
    throw new Error(`${scenario} has horizontal overflow at 390x844`);
  }
  console.log(`Visitor Item edge browser acceptance passed: ${scenario}`);
} finally {
  await browser.close();
}
