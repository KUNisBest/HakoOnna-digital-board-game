import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require(
  "C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1112-737-0_26.1112.737.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/playwright",
);

const base = "http://127.0.0.1:5173";

async function createRoom(page, name) {
  await page.goto(base);
  await page.waitForLoadState("networkidle");
  await page.getByLabel("你的称呼").fill(name);
  await page.getByRole("button", { name: "创建私人房间" }).click();
  await page.waitForFunction(
    () =>
      Boolean(document.querySelector(".error-banner")) ||
      document.body.innerText.includes("邀请同伴"),
  );
  if ((await page.locator(".error-banner").count()) > 0) {
    throw new Error(
      `Create room failed: ${await page.locator(".error-banner").innerText()}`,
    );
  }
  await page.getByText("邀请同伴").waitFor();
  return page.locator(".room-code").innerText();
}

async function joinRoom(page, roomCode, name) {
  await page.goto(base);
  await page.waitForLoadState("networkidle");
  await page.getByLabel("你的称呼").fill(name);
  await page.getByLabel("六位房间码").fill(roomCode);
  await page.getByRole("button", { name: "加入", exact: true }).click();
  await page.waitForFunction(
    () =>
      Boolean(document.querySelector(".error-banner")) ||
      document.body.innerText.includes("等待者"),
  );
  if ((await page.locator(".error-banner").count()) > 0) {
    throw new Error(
      `Join room failed: ${await page.locator(".error-banner").innerText()}`,
    );
  }
  await page.getByText("等待者").waitFor();
}

async function noHorizontalOverflow(page) {
  return page.evaluate(
    () =>
      document.documentElement.scrollWidth <=
      document.documentElement.clientWidth + 1,
  );
}

const browser = await chromium.launch({
  headless: true,
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
});

try {
  const contexts = await Promise.all(
    Array.from({ length: 3 }, () =>
      browser.newContext({ viewport: { width: 390, height: 844 } }),
    ),
  );
  const [visitor, other, hako] = await Promise.all(
    contexts.map((context) => context.newPage()),
  );
  const roomCode = await createRoom(visitor, "访客甲");
  await joinRoom(other, roomCode, "访客乙");
  await joinRoom(hako, roomCode, "箱女");
  await visitor.getByRole("button", { name: "开始游戏" }).click();
  await visitor.getByText("访客 · 杂音").waitFor();

  if (!(await visitor.getByText("Doll Mary").isVisible())) {
    throw new Error("P08 fixture did not expose Doll Mary to its holder.");
  }
  await visitor.locator(".noise-card").nth(0).click();
  await visitor.getByRole("button", { name: "翻开" }).click();
  await visitor.getByText("访客 · 主动作").waitFor();
  await visitor.locator(".map-room-zone.move-target").first().click();
  await visitor.getByRole("button", { name: "声明行动" }).click();

  await hako.getByRole("button", { name: "使用 My Dear Mary" }).waitFor();
  await hako.getByRole("button", { name: "使用 My Dear Mary" }).click();
  await visitor.locator(".p08-binding-panel").waitFor();
  const initialProgress = await visitor.locator(".p08-progress").innerText();
  if (!/1\s*\/\s*2/.test(initialProgress)) {
    throw new Error(`Expected P08 1/2 progress, received: ${initialProgress}`);
  }
  if (
    !(await visitor
      .getByText("My Dear Mary 锁定 · 不可主动转交", { exact: true })
      .isVisible())
  ) {
    throw new Error("Doll Mary did not show the P08 transfer lock.");
  }
  if ((await visitor.getByRole("button", { name: "声明行动" }).count()) > 0) {
    throw new Error("Visitor could declare a main action after only one of two noise successes.");
  }
  if (!(await noHorizontalOverflow(visitor))) {
    throw new Error("390x844 P08 noise state overflowed horizontally.");
  }

  await visitor.reload();
  await visitor.waitForLoadState("networkidle");
  await visitor.locator(".p08-binding-panel").waitFor();
  const restoredProgress = await visitor.locator(".p08-progress").innerText();
  if (!/1\s*\/\s*2/.test(restoredProgress)) {
    throw new Error(`P08 progress did not survive reload: ${restoredProgress}`);
  }

  await visitor.locator(".noise-card").nth(1).click();
  await visitor.getByRole("button", { name: "翻开" }).click();
  await visitor.getByText("访客 · 主动作").waitFor();
  const completedProgress = await visitor.locator(".p08-progress").innerText();
  if (!/2\s*\/\s*2/.test(completedProgress)) {
    throw new Error(`Expected P08 2/2 progress, received: ${completedProgress}`);
  }
  if (
    !(await visitor
      .getByRole("button", { name: "结束访客回合" })
      .isVisible())
  ) {
    throw new Error("Main action controls did not unlock after two successes.");
  }
  if ((await other.locator(".hako-console").count()) !== 0) {
    throw new Error("Another visitor received the Hako private console.");
  }
  if ((await other.locator(".carried-panel").count()) !== 0) {
    throw new Error("Another visitor received private Mary ownership.");
  }

  const outputDir = os.tmpdir();
  await visitor.setViewportSize({ width: 844, height: 390 });
  await visitor.waitForTimeout(200);
  if (!(await noHorizontalOverflow(visitor))) {
    throw new Error("844x390 P08 view overflowed horizontally.");
  }
  await visitor.screenshot({
    path: path.join(outputDir, "p08-844x390.png"),
    fullPage: true,
  });
  await visitor.setViewportSize({ width: 390, height: 844 });
  await visitor.waitForTimeout(200);
  if (!(await noHorizontalOverflow(visitor))) {
    throw new Error("390x844 P08 view overflowed horizontally.");
  }
  await visitor.screenshot({
    path: path.join(outputDir, "p08-390x844.png"),
    fullPage: true,
  });

  console.log("P08 browser acceptance passed");
} finally {
  await browser.close();
}
