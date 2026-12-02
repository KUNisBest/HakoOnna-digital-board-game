import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require(
  "C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1112-737-0_26.1112.737.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/playwright",
);

const mode = process.env.HAKO_V456_SCENARIO ?? "camera";
const roomCode =
  mode === "flashlight"
    ? "FLASHL"
    : mode === "crowbar"
      ? "CROWB4"
      : "CAMERA";
const base =
  process.env.HAKO_TEST_CLIENT_URL ?? "http://127.0.0.1:5173";

async function openPage(browser, viewport = { width: 390, height: 844 }) {
  const context = await browser.newContext({ viewport });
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
  await page.getByLabel("你的称呼").fill("私人房规访客");
  await page.getByRole("button", { name: "创建私人房间" }).click();
  await page.getByText("邀请同伴").waitFor();
  assert.equal(await page.locator(".room-code").innerText(), roomCode);
}

async function joinRoom(page, name) {
  await page.getByLabel("你的称呼").fill(name);
  await page.getByLabel("六位房间码").fill(roomCode);
  await page.getByRole("button", { name: "加入", exact: true }).click();
  await page.getByText("等待者").waitFor();
}

async function setupFourPlayers(browser) {
  const sessions = await Promise.all(
    Array.from({ length: 4 }, () => openPage(browser)),
  );
  const [host, second, third, hako] = sessions;
  await createRoom(host.page);
  await joinRoom(second.page, "第二名访客");
  await joinRoom(third.page, "第三名访客");
  await joinRoom(hako.page, "箱女");
  await host.page.getByRole("button", { name: "开始游戏" }).click();
  await host.page.getByText("访客 · 杂音").waitFor();
  return {
    sessions,
    host: host.page,
    second: second.page,
    third: third.page,
    hako: hako.page,
  };
}

async function enterMainAction(page) {
  await page.locator(".noise-card.face-down").first().click();
  await page.getByRole("button", { name: "翻开", exact: true }).click();
  await page.getByText("访客 · 主动作").waitFor();
}

async function selectCard(page, pattern) {
  const card = page
    .locator(".visitor-item-card-option")
    .filter({ hasText: pattern });
  await card.click();
}

async function declareAndResolve(host, hako) {
  await host
    .getByRole("button", { name: "声明使用物品" })
    .click();
  await hako.getByRole("button", { name: "不中断", exact: true }).click();
  await host.getByRole("button", { name: "执行已声明行动" }).click();
}

async function assertNoOverflow(page, label) {
  const metrics = await page.evaluate(() => ({
    innerWidth: window.innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
  }));
  assert.ok(
    metrics.scrollWidth <= metrics.innerWidth + 1,
    `${label} overflowed: ${JSON.stringify(metrics)}`,
  );
  return metrics;
}

async function assertNoBrokenImages(page) {
  const broken = await page.locator("img").evaluateAll((images) =>
    images
      .filter((image) => image.complete && image.naturalWidth === 0)
      .map((image) => image.getAttribute("src")),
  );
  assert.deepEqual(broken, []);
}

const browser = await chromium.launch({
  headless: true,
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
});

try {
  const { sessions, host, second, third, hako } =
    await setupFourPlayers(browser);

  await enterMainAction(host);
  assert.equal(
    await host.getByText("私人房规 · v0.1").count(),
    3,
  );
  await host.getByText("Camera / 相机").first().waitFor();
  await host.getByText("Flashlight / 手电筒").first().waitFor();
  await host.getByText("Crowbar / 撬棍").first().waitFor();
  await assertNoBrokenImages(host);

  if (mode === "camera") {
    await selectCard(host, "Camera / 相机");
    await host
      .locator(".visitor-item-room-grid button")
      .filter({ hasText: "Basement" })
      .click();
    await declareAndResolve(host, hako);
    await host.getByText("有 Diary").waitFor();
    for (const page of [second, third, hako]) {
      assert.equal((await page.content()).includes("有 Diary"), false);
      assert.equal((await page.content()).includes("ST-DIARY-09"), false);
    }
    await host.reload();
    await host.waitForLoadState("networkidle");
    await host.getByText("有 Diary").waitFor();
  } else if (mode === "flashlight") {
    await selectCard(host, "Flashlight / 手电筒");
    await host
      .locator(".visitor-item-target-grid button")
      .first()
      .click();
    await declareAndResolve(host, hako);
    await host.getByText("发现敌人 · 你不会死亡").waitFor();
    await host.getByText("Diary Page 3").waitFor();
    await host.getByText("Hakobito Color Slot 02").waitFor();
    assert.equal(await host.getByText("Hakobito · 你").count(), 0);
    for (const page of [second, third, hako]) {
      assert.equal(
        (await page.content()).includes("Hakobito Color Slot 02"),
        false,
      );
      assert.equal((await page.content()).includes("Diary Page 3"), false);
    }
    await host.reload();
    await host.waitForLoadState("networkidle");
    await host.getByText("发现敌人 · 你不会死亡").waitFor();
  } else {
    await selectCard(host, "Crowbar / 撬棍");
    await declareAndResolve(host, hako);
    await host.getByText("已移除 Door Barrier").waitFor();
    assert.equal(
      (await hako.locator("body").innerText()).includes("Door Barrier ·"),
      false,
    );
    await host.reload();
    await host.waitForLoadState("networkidle");
    await host.getByText("已移除 Door Barrier").waitFor();
  }

  const portrait = await assertNoOverflow(
    host,
    `${mode} 390x844`,
  );
  await host.screenshot({
    path: `D:/app/HakoOnna-digital/v04-v06-${mode}-390x844.png`,
    fullPage: true,
  });
  await host.setViewportSize({ width: 844, height: 390 });
  const landscape = await assertNoOverflow(
    host,
    `${mode} 844x390`,
  );
  await host.screenshot({
    path: `D:/app/HakoOnna-digital/v04-v06-${mode}-844x390.png`,
    fullPage: true,
  });
  await host.setViewportSize({ width: 1280, height: 900 });
  const desktop = await assertNoOverflow(host, `${mode} desktop`);

  const browserErrors = sessions.flatMap((session) => session.errors);
  assert.deepEqual(browserErrors, []);
  console.log(
    JSON.stringify(
      {
        mode,
        privateResult: true,
        reconnect: true,
        portrait,
        landscape,
        desktop,
      },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}
