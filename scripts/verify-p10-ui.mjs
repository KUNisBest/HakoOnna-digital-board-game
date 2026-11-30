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
  if (await page.locator(".error-banner").count()) {
    throw new Error(await page.locator(".error-banner").innerText());
  }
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
  await assertNoOverflow(visitor, "initial 390x844");

  await visitor.locator(".noise-card").nth(0).click();
  await visitor.getByRole("button", { name: "翻开" }).click();
  await visitor.getByText("访客 · 主动作").waitFor();

  const livingTarget = visitor
    .locator(".map-room-zone.move-target")
    .filter({ hasText: "Living Room" });
  await livingTarget.waitFor();
  await livingTarget.first().click();
  await visitor.getByRole("button", { name: "声明行动" }).click();

  await hako
    .getByRole("button", { name: "使用 The Phone Rings" })
    .click();
  const p10Chain = hako.getByLabel("P10 中断链");
  await p10Chain.waitFor();
  const chainText = await p10Chain.innerText();
  if (!chainText.includes("The Phone Rings")) {
    throw new Error(`Missing P10 chain entry: ${chainText}`);
  }

  await hako.getByRole("button", { name: "使用 I Want Her" }).click();
  await hako.getByRole("dialog").waitFor();
  await hako.locator(".p07-card-options button").first().click();
  await hako
    .getByRole("button", { name: "确认使用 I Want Her" })
    .click();

  await visitor
    .locator(".p10-status-panel.status-active")
    .waitFor();
  const p10Panel = await visitor.locator(".p10-status-panel").innerText();
  if (!p10Panel.includes("Living Room")) {
    throw new Error("P10 banner does not identify Living Room");
  }
  if (await visitor.locator(".map-shadow-marker.selectable").count()) {
    throw new Error(
      "P10 left a Peek target selectable before main action",
    );
  }
  if (await visitor.getByRole("button", { name: "使用危险物品" }).count()) {
    throw new Error("P10 still exposed Use Item");
  }
  if (await other.locator(".hako-console").count()) {
    throw new Error("Other visitor received Hako console");
  }

  await visitor.reload();
  await visitor.waitForLoadState("networkidle");
  await visitor.locator(".p10-status-panel.status-active").waitFor();
  const restored = await visitor.locator(".p10-status-panel").innerText();
  if (!restored.includes("USED") || !restored.includes("Living Room")) {
    throw new Error(`P10 reconnect state is incomplete: ${restored}`);
  }
  if (!(await visitor.getByLabel("P10 中断链").count())) {
    throw new Error("Interrupt chain did not survive reconnect");
  }

  const replannedTarget = visitor
    .locator(".map-room-zone.move-target")
    .filter({ hasText: "Living Room" });
  await replannedTarget.first().click();
  await visitor.getByRole("button", { name: "声明行动" }).click();
  await hako.getByRole("button", { name: "不中断", exact: true }).click();
  await visitor
    .getByRole("button", { name: "执行已声明行动" })
    .click();

  await visitor.locator(".p10-status-panel.status-complete").waitFor();
  const completed = await visitor.locator(".p10-status-panel").innerText();
  if (!completed.includes("访客甲到达 Living Room")) {
    throw new Error(
      `P10 completion identity is not public: ${completed}`,
    );
  }
  await assertNoOverflow(visitor, "completed 390x844");
  await visitor.screenshot({
    path: path.join(os.tmpdir(), "p10-390x844.png"),
    fullPage: true,
  });

  await visitor.setViewportSize({ width: 844, height: 390 });
  await visitor.waitForTimeout(250);
  await assertNoOverflow(visitor, "844x390");
  await visitor.screenshot({
    path: path.join(os.tmpdir(), "p10-844x390.png"),
    fullPage: true,
  });

  console.log("P10 browser acceptance passed");
} finally {
  await browser.close();
}
