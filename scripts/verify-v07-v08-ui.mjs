import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require(
  "C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1112-737-0_26.1112.737.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/playwright",
);

const base =
  process.env.HAKO_TEST_CLIENT_URL ?? "http://127.0.0.1:5176";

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

async function enterMainAction(page) {
  const revealed = await page
    .locator(".noise-card.revealed")
    .count();
  if (revealed > 0) {
    return;
  }
  await page.locator(".noise-card.face-down").first().click();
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
  const roomCode = await createRoom(first, "信使");
  await joinRoom(second, roomCode, "对讲者");
  await joinRoom(third, roomCode, "旁观者");
  await joinRoom(hako, roomCode, "箱女");
  await first.getByRole("button", { name: "开始游戏" }).click();
  await first.getByText("访客 · 杂音").waitFor();
  await enterMainAction(first);

  const walkie = first.locator(".walkie-panel");
  await walkie.waitFor();
  await walkie
    .locator(".walkie-targets button")
    .filter({ hasText: "对讲者" })
    .click();
  await walkie.getByRole("button", { name: "发起 Check In" }).click();
  await second.getByRole("button", { name: "接受并打开私密会话" }).click();
  await first.getByText("私密会话", { exact: true }).waitFor();
  await second.getByText("私密会话", { exact: true }).waitFor();

  if (
    (await hako.locator(".walkie-panel").count()) !== 0 ||
    (await third.locator(".walkie-panel").count()) !== 0
  ) {
    throw new Error("Walkie Check In leaked to a non-participant.");
  }

  const privateText = "I am carrying the black letter.";
  await first.locator("#walkie-message").fill(privateText);
  await first.getByRole("button", { name: "发送私密消息" }).click();
  await second.getByText(privateText, { exact: true }).waitFor();
  const rawDom = await hako.content();
  if (rawDom.includes(privateText)) {
    throw new Error("Walkie message leaked into Hako DOM.");
  }

  await second.reload();
  await second.getByText(privateText, { exact: true }).waitFor({
    timeout: 15000,
  });
  await assertNoOverflow(second, "Walkie reconnect 390x844");

  const visitorItems = first.locator(".visitor-items-panel");
  await visitorItems
    .locator(".visitor-item-card-option")
    .filter({ hasText: "Letter from the Black Dream" })
    .click();
  await visitorItems
    .getByRole("button", { name: "声明使用物品" })
    .click();
  await hako.getByRole("button", { name: "不中断", exact: true }).click();
  await first.getByRole("button", { name: "执行已声明行动" }).click();
  await first
    .locator(".visitor-item-result")
    .getByText(/Time of Despair/)
    .waitFor();
  if ((await hako.locator(".visitor-item-result").count()) !== 0) {
    throw new Error("V07 detailed result leaked to Hako Onna.");
  }

  await first.setViewportSize({ width: 390, height: 844 });
  await assertNoOverflow(first, "V07/V08 390x844");
  await first.screenshot({
    path: path.join(os.tmpdir(), "v07-v08-390x844.png"),
    fullPage: true,
  });
  await first.setViewportSize({ width: 844, height: 390 });
  await assertNoOverflow(first, "V07/V08 844x390");
  await first.screenshot({
    path: path.join(os.tmpdir(), "v07-v08-844x390.png"),
    fullPage: true,
  });

  console.log("V07/V08 browser acceptance passed.");
} finally {
  await browser.close();
}
