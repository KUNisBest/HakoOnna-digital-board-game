import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require(
  "C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1112-737-0_26.1112.737.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/playwright",
);

const base = process.env.HAKO_TEST_CLIENT_URL ?? "http://127.0.0.1:5174";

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
  if (await page.locator(".error-banner").count()) {
    throw new Error(await page.locator(".error-banner").innerText());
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

async function selectTile(panel, name) {
  await panel
    .locator(".free-action-tile")
    .filter({ hasText: name })
    .first()
    .click();
}

async function selectVisitor(panel, name) {
  await panel
    .locator(".free-action-player-grid button")
    .filter({ hasText: name })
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
  const [visitor, other, separated, hako] = await Promise.all(
    contexts.map((context) => context.newPage()),
  );
  const roomCode = await createRoom(visitor, "访客甲");
  await joinRoom(other, roomCode, "访客乙");
  await joinRoom(separated, roomCode, "访客丙");
  await joinRoom(hako, roomCode, "箱女");
  await visitor.getByRole("button", { name: "开始游戏" }).click();
  await visitor.getByText("访客 · 杂音").waitFor();

  await visitor.locator(".noise-card").nth(0).click();
  await visitor.getByRole("button", { name: "翻开" }).click();
  await visitor.locator(".noise-card").nth(1).click();
  await visitor.getByRole("button", { name: "翻开" }).click();
  await visitor.getByText("访客 · 主动作").waitFor();

  const panel = visitor.locator(".free-actions-panel");
  await panel.waitFor();
  const panelText = await panel.innerText();
  if (!panelText.includes("My Dear Mary") || !panelText.includes("The Phone Rings")) {
    throw new Error("Free-action panel did not separate P08 lock and P10 Move-only state.");
  }
  if (await panel.getByRole("button", { name: /Doll Mary/ }).count()) {
    throw new Error("Locked Doll Mary was exposed as a free-action tile.");
  }

  const discardButton = panel.getByRole("button", {
    name: "丢弃到空 Shadow",
  });
  if (await discardButton.isDisabled()) {
    throw new Error(`Discard stayed disabled: ${await panel.innerText()}`);
  }
  await discardButton.click();
  await selectTile(panel, "Combination 5");
  await panel.locator(".free-action-player-grid button").first().click();
  await panel.getByRole("button", { name: "确认面朝下丢弃" }).click();
  const discardResult = await panel.locator(".free-action-result").innerText();
  if (!discardResult.includes("主动作状态没有改变")) {
    throw new Error(`Discard result is unclear: ${discardResult}`);
  }
  if (!(await visitor.getByText("P10：选择向 Living Room 的高亮房间").isVisible())) {
    throw new Error("Free actions consumed or obscured the P10 main-action state.");
  }

  await panel.getByRole("button", { name: "展示板块" }).click();
  await selectTile(panel, "Combination 1");
  await selectVisitor(panel, "访客乙");
  await panel.getByRole("button", { name: "确认展示" }).click();
  await other.locator(".free-known-tiles").getByText("Combination 1").waitFor();
  if (await hako.getByText("Combination 1").count()) {
    throw new Error("Hako Onna received private shown tile content.");
  }
  if (await separated.getByText("Combination 1").count()) {
    throw new Error("A visitor in another room received private shown tile content.");
  }
  if (await other.getByText("Combination 2").count()) {
    throw new Error("An unshown private tile leaked to the same-room visitor.");
  }

  await panel.getByRole("button", { name: "给予板块" }).click();
  await selectTile(panel, "Combination 1");
  await selectVisitor(panel, "访客乙");
  await panel.getByRole("button", { name: "发起给予请求" }).click();
  const incoming = other.locator(".free-action-offers").first();
  await incoming.getByText("Combination 1").waitFor();
  await incoming.getByRole("button", { name: "接受" }).click();
  await other.locator(".carried-panel").getByText("Combination 1").waitFor();

  await panel.getByRole("button", { name: "给予板块" }).click();
  await selectTile(panel, "Combination 2");
  await selectVisitor(panel, "访客乙");
  await panel.getByRole("button", { name: "发起给予请求" }).click();
  await other
    .locator(".free-action-offers")
    .first()
    .getByRole("button", { name: "拒绝" })
    .click();
  await panel
    .locator(".free-action-history")
    .getByText(/Combination 2.*已拒绝/)
    .waitFor();

  await panel.getByRole("button", { name: "给予板块" }).click();
  await selectTile(panel, "Combination 3");
  await selectVisitor(panel, "访客乙");
  await panel.getByRole("button", { name: "发起给予请求" }).click();
  await panel.getByRole("button", { name: "取消请求" }).click();
  await panel
    .locator(".free-action-history")
    .getByText(/Combination 3.*已取消/)
    .waitFor();

  await other.locator(".carried-panel").getByText("Combination 1").waitFor();
  await other.getByRole("button", { name: "给予板块" }).click();
  const otherPanel = other.locator(".free-actions-panel");
  await selectTile(otherPanel, "Combination 1");
  await selectVisitor(otherPanel, "访客甲");
  await otherPanel.getByRole("button", { name: "发起给予请求" }).click();
  await visitor.reload();
  await visitor.waitForLoadState("networkidle");
  await visitor
    .locator(".free-action-offers")
    .getByText("Combination 1")
    .waitFor();
  await visitor
    .locator(".free-action-offers")
    .getByRole("button", { name: "接受" })
    .click();
  await visitor.locator(".carried-panel").getByText("Combination 1").waitFor();

  await assertNoOverflow(visitor, "390x844");
  await visitor.screenshot({
    path: path.join(os.tmpdir(), "free-actions-390x844.png"),
    fullPage: true,
  });
  await visitor.setViewportSize({ width: 844, height: 390 });
  await visitor.waitForTimeout(250);
  await assertNoOverflow(visitor, "844x390");
  await visitor.screenshot({
    path: path.join(os.tmpdir(), "free-actions-844x390.png"),
    fullPage: true,
  });

  if (await hako.locator(".free-known-tiles").count()) {
    throw new Error("Hako Onna received private knowledge tiles.");
  }
  if (await separated.locator(".free-known-tiles").count()) {
    throw new Error("A visitor in another room received private knowledge tiles.");
  }
  if (await hako.getByText("Combination 5").count()) {
    throw new Error("Hako Onna received a private unshown tile name.");
  }

  console.log("Free-action browser acceptance passed");
} finally {
  await browser.close();
}
