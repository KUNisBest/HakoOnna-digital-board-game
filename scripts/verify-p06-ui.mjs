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
  const pages = await Promise.all(contexts.map((context) => context.newPage()));
  const [first, second, hako] = pages;

  const roomCode = await createRoom(first, "访客甲");
  await joinRoom(second, roomCode, "访客乙");
  await joinRoom(hako, roomCode, "箱女");

  await first.getByRole("button", { name: "开始游戏" }).click();
  await first.getByText("访客 · 杂音").waitFor();
  await second.getByText("访客 · 杂音").waitFor();

  const passSequence = [
    [first, 5],
    [second, 4],
    [first, 3],
    [second, 2],
    [first, 1],
  ];
  for (const [page, position] of passSequence) {
    await page.locator(".noise-card").nth(position).click();
    await page.getByRole("button", { name: "取走并跳过" }).click();
  }

  await hako.getByRole("button", { name: "跳过 Scream" }).click();
  await hako.getByRole("button", { name: "设置到左槽" }).click();
  await hako.getByRole("button", { name: "进入 Move" }).click();
  await hako.getByRole("button", { name: "完成移动阶段" }).click();
  await hako
    .getByRole("button", { name: "结束箱女回合并重置杂音" })
    .click();

  await second.getByText("访客 · 杂音").waitFor();
  await second.locator(".noise-card").first().click();
  await second.getByRole("button", { name: "翻开" }).click();
  await second.getByText("访客 · 主动作").waitFor();
  await second.locator(".map-room-zone.move-target").first().click();
  await second.getByRole("button", { name: "声明行动" }).click();

  await hako.getByRole("button", { name: "不中断" }).waitFor();
  if (!(await hako.getByRole("button", { name: "使用 Open This" }).isVisible())) {
    throw new Error("Hako acceptance panel did not expose Open This.");
  }
  if (
    !(
      await second
        .getByRole("heading", { name: "等待箱女决定是否中断" })
        .isVisible()
    )
  ) {
    throw new Error("Visitor did not see the public interrupt wait state.");
  }
  if (!(await noHorizontalOverflow(first))) {
    throw new Error("390x844 declaration view overflowed horizontally.");
  }

  await hako.getByRole("button", { name: "不中断" }).click();
  await second.getByRole("button", { name: "执行已声明行动" }).click();
  await second.getByRole("button", { name: "结束访客回合" }).click();

  await first.getByText("访客 · 杂音").waitFor();
  await first.locator(".noise-card").nth(1).click();
  await first.getByRole("button", { name: "翻开" }).click();
  await first.getByText("访客 · 主动作").waitFor();
  await first.locator(".map-shadow-marker.selectable").first().click();
  await first.getByRole("button", { name: "声明行动" }).click();

  await hako.getByRole("button", { name: "使用 Open This" }).click();
  await first
    .getByRole("heading", { name: "你的行动被 Open This 中断" })
    .waitFor();
  await first.reload();
  await first.waitForLoadState("networkidle");
  await first
    .getByRole("heading", { name: "你的行动被 Open This 中断" })
    .waitFor();
  await first.locator(".map-shadow-marker.selectable").first().click();
  await first.getByRole("button", { name: "执行强制 Peek" }).click();
  await first.locator(".peek-result").waitFor();
  if (!(await first.getByText("Diary Page 6").isVisible())) {
    throw new Error("Interrupted visitor did not receive the private Peek result.");
  }
  if ((await second.locator(".peek-result").count()) !== 0) {
    throw new Error("Another visitor received the forced Peek result.");
  }
  if ((await hako.locator(".peek-result").count()) !== 0) {
    throw new Error("Hako Onna received the forced Peek result.");
  }
  if (!(await noHorizontalOverflow(first))) {
    throw new Error("390x844 forced Peek view overflowed horizontally.");
  }

  const outputDir = os.tmpdir();
  await first.setViewportSize({ width: 844, height: 390 });
  await first.waitForTimeout(200);
  if (!(await noHorizontalOverflow(first))) {
    throw new Error("844x390 forced Peek view overflowed horizontally.");
  }
  await first.screenshot({
    path: path.join(outputDir, "p06-844x390.png"),
    fullPage: true,
  });
  await first.setViewportSize({ width: 390, height: 844 });
  await first.waitForTimeout(200);
  if (!(await noHorizontalOverflow(first))) {
    throw new Error("390x844 restored view overflowed horizontally.");
  }
  await first.screenshot({
    path: path.join(outputDir, "p06-390x844.png"),
    fullPage: true,
  });

  console.log("P06 browser acceptance passed");
} finally {
  await browser.close();
}
