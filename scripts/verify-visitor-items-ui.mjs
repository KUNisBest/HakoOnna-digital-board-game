import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require(
  "C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1112-737-0_26.1112.737.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/playwright",
);

const base =
  process.env.HAKO_TEST_CLIENT_URL ?? "http://127.0.0.1:5175";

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

async function enterMainAction(page, position) {
  await page.locator(".noise-card").nth(position).click();
  await page.getByRole("button", { name: "翻开", exact: true }).click();
  await page.getByText("访客 · 主动作").waitFor();
}

async function declareAndContinue(visitor, hako, cardName) {
  const panel = visitor.locator(".visitor-items-panel");
  await panel
    .locator(".visitor-item-card-option")
    .filter({ hasText: cardName })
    .click();
  await panel.getByRole("button", { name: "声明使用物品" }).click();
  await hako.getByRole("button", { name: "不中断", exact: true }).click();
  await visitor
    .getByRole("button", { name: "执行已声明行动" })
    .click();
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

  await enterMainAction(first, 0);
  let panel = first.locator(".visitor-items-panel");
  await panel
    .locator(".visitor-item-card-option")
    .filter({ hasText: "Smartphone" })
    .click();
  await panel
    .getByRole("button", { name: /不透明手牌位置 1/ })
    .click();
  await panel.getByRole("button", { name: "声明使用物品" }).click();
  await hako.getByRole("button", { name: "不中断", exact: true }).click();
  await first
    .getByRole("button", { name: "执行已声明行动" })
    .click();
  await first.locator(".visitor-item-viewed-power").waitFor();
  const viewedPower = await first.locator(".visitor-item-viewed-power").innerText();
  if (!viewedPower.includes("I Will Reach You")) {
    throw new Error(`Smartphone did not expose the selected hand Power: ${viewedPower}`);
  }
  if (
    (await hako.locator(".visitor-item-result").count()) !== 0 ||
    (await second.locator(".visitor-item-result").count()) !== 0
  ) {
    throw new Error("Smartphone result leaked to another player.");
  }
  await first
    .getByRole("button", { name: "结束访客回合", exact: true })
    .click();

  await second.getByText("访客 · 杂音").waitFor();
  await enterMainAction(second, 1);
  panel = second.locator(".visitor-items-panel");
  await panel
    .locator(".visitor-item-card-option")
    .filter({ hasText: "Dowsing Rod" })
    .click();
  await panel.getByRole("button", { name: "声明使用物品" }).click();
  await hako.getByRole("button", { name: "不中断", exact: true }).click();
  await second
    .getByRole("button", { name: "执行已声明行动" })
    .click();
  await hako.locator(".visitor-item-question").waitFor();
  if (
    (await first.locator(".visitor-item-question").count()) !== 0 ||
    (await third.locator(".visitor-item-question").count()) !== 0
  ) {
    throw new Error("Private Dowsing Rod question leaked to another player.");
  }
  await hako.reload();
  await hako.locator(".visitor-item-question").waitFor({
    state: "visible",
    timeout: 15000,
  });
  const questionText = await hako.locator(".visitor-item-question").innerText();
  if (!questionText.includes("On which floor are you located?")) {
    throw new Error("Dowsing Rod question did not restore after reconnect.");
  }
  await hako
    .locator(".visitor-item-answer-grid")
    .getByRole("button", { name: /2nd floor/ })
    .click();
  await second.locator(".visitor-item-answer").waitFor();
  const floorAnswer = await second.locator(".visitor-item-answer").innerText();
  if (floorAnswer !== "2nd floor") {
    throw new Error(`Dowsing Rod answer mismatch: ${floorAnswer}`);
  }
  if ((await hako.locator(".visitor-item-result").count()) !== 0) {
    throw new Error("Dowsing Rod answer result leaked back to Hako.");
  }
  await second
    .getByRole("button", { name: "结束访客回合", exact: true })
    .click();

  await third.getByText("访客 · 杂音").waitFor();
  await enterMainAction(third, 2);
  panel = third.locator(".visitor-items-panel");
  await panel
    .locator(".visitor-item-card-option")
    .filter({ hasText: "Ouija Board" })
    .click();
  await panel
    .locator(".visitor-item-room-grid button")
    .filter({ hasText: "Living Room" })
    .click();
  await panel.getByRole("button", { name: "声明使用物品" }).click();
  await hako.getByRole("button", { name: "使用 I Want Her" }).click();
  await hako.getByRole("button", { name: "确认使用 I Want Her" }).click();
  await hako.locator(".stolen-items-panel").getByText(/Ouija Board/).waitFor();
  if (
    (await third.locator(".visitor-item-result").count()) !== 0 ||
    (await third.locator(".visitor-item-question").count()) !== 0
  ) {
    throw new Error("P07 did not cancel the declared Ouija Board effect.");
  }
  if (
    (await second.locator(".stolen-items-panel").count()) !== 0 ||
    (await first.locator(".stolen-items-panel").count()) !== 0
  ) {
    throw new Error("P07 STOLEN ITEMS leaked to another visitor.");
  }

  await first.setViewportSize({ width: 390, height: 844 });
  await assertNoOverflow(first, "visitor items 390x844");
  await first.setViewportSize({ width: 844, height: 390 });
  await assertNoOverflow(first, "visitor items 844x390");

  console.log("Visitor Item browser acceptance passed.");
} finally {
  await browser.close();
}
