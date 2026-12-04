import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require(
  "C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1112-737-0_26.1112.737.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/playwright",
);

const base =
  process.env.HAKO_TEST_CLIENT_URL ?? "http://127.0.0.1:5179";
const screenshotDir =
  process.env.HAKO_PHASE_THREE_SCREENSHOTS ??
  join(process.cwd(), "artifacts", "phase-three");
mkdirSync(screenshotDir, { recursive: true });

async function screenshot(page, name) {
  await page.screenshot({
    path: join(screenshotDir, name),
    fullPage: false,
  });
}

async function createRoom(page, name) {
  await page.goto(base);
  await page.waitForLoadState("networkidle");
  await page.getByLabel("你的称呼").fill(name);
  await page.getByRole("button", { name: "创建私人房间" }).click();
  await page.waitForFunction(
    () =>
      Boolean(document.querySelector(".error-banner")) ||
      document.body.innerText.includes("邀请同伴"),
    undefined,
    { timeout: 15_000 },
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
  await page.getByText("等待者").waitFor();
}

async function assertNoHorizontalOverflow(page, label) {
  const result = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    return {
      overflow: document.documentElement.scrollWidth > width + 1,
      offenders: [...document.querySelectorAll("body *")]
        .filter((element) => {
          const rect = element.getBoundingClientRect();
          return rect.right > width + 1 || rect.left < -1;
        })
        .slice(0, 10)
        .map((element) => ({
          tag: element.tagName,
          className:
            typeof element.className === "string"
              ? element.className
              : "",
          left: Math.round(element.getBoundingClientRect().left),
          right: Math.round(element.getBoundingClientRect().right),
        })),
    };
  });
  if (result.overflow) {
    throw new Error(
      `${label} has horizontal overflow\n${JSON.stringify(result.offenders, null, 2)}`,
    );
  }
}

async function expectInspectDialog(page, expectations) {
  const dialog = page.getByRole("dialog");
  await dialog.waitFor();
  await expectText(dialog, expectations);
  return dialog;
}

async function expectText(locator, expectations) {
  const text = await locator.innerText();
  for (const expectation of expectations) {
    if (
      expectation instanceof RegExp
        ? !expectation.test(text)
        : !text.includes(expectation)
    ) {
      throw new Error(
        `Card inspection is missing ${String(expectation)}:\n${text}`,
      );
    }
  }
}

async function expectChineseInspectCopy(dialog, expectations) {
  await dialog.getByRole("tab", { name: "中文提示" }).click();
  await expectText(dialog, expectations);
}

async function assertVisitorHasNoHakoPrivateUi(page, label) {
  if (
    (await page.locator('[data-testid="hako-diary-archive"]').count()) > 0 ||
    (await page.locator('[data-testid="hako-private-location"]').count()) > 0
  ) {
    throw new Error(`${label} received a Hako private sidebar section.`);
  }
  const text = await page.locator("body").innerText();
  if (
    text.includes("Diary 解锁档案") ||
    text.includes("我的秘密位置") ||
    text.includes("秘密位置 · 仅你可见")
  ) {
    throw new Error(`${label} received Hako private sidebar text.`);
  }
  const hakoImages = await page.locator("img").evaluateAll((images) =>
    images
      .map((image) => image.getAttribute("src") ?? "")
      .filter((src) => src.includes("ST-HAKO-01-base")),
  );
  if (hakoImages.length > 0) {
    throw new Error(
      `${label} received the private Hako location image: ${JSON.stringify(hakoImages)}`,
    );
  }
}

const browser = await chromium.launch({
  headless: true,
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
const errors = [];

try {
  const contexts = await Promise.all(
    Array.from({ length: 3 }, () =>
      browser.newContext({ viewport: { width: 1280, height: 900 } }),
    ),
  );
  const [visitor, other, hako] = await Promise.all(
    contexts.map((context) => context.newPage()),
  );
  for (const page of [visitor, other, hako]) {
    page.on("console", (message) => {
      if (message.type() === "error") {
        errors.push(`${message.text()} (${message.location().url})`);
      }
    });
    page.on("pageerror", (error) => errors.push(error.message));
  }

  const roomCode = await createRoom(visitor, "访客甲");
  await joinRoom(other, roomCode, "访客乙");
  await joinRoom(hako, roomCode, "箱女");
  await visitor.getByRole("button", { name: "开始游戏" }).click();
  await visitor.getByText("访客 · 杂音").waitFor();
  await hako.locator("#game-sidebar").waitFor();
  await visitor.locator("#game-sidebar").waitFor();
  await other.locator("#game-sidebar").waitFor();

  const archive = hako.getByTestId("hako-diary-archive");
  await archive.waitFor();
  if ((await archive.locator(".diary-archive-entry").count()) !== 10) {
    throw new Error("The Hako Diary archive does not contain D01-D10.");
  }
  const archiveText = await archive.innerText();
  if (
    !archiveText.includes("已解锁 2 / 10") ||
    !archiveText.includes("D01") ||
    !archiveText.includes("D10") ||
    !archiveText.includes("P02")
  ) {
    throw new Error(`The Diary archive header or mapping is incomplete:\n${archiveText}`);
  }
  if (
    (await archive.locator(".diary-archive-entry.unlocked").count()) !== 2 ||
    (await archive.locator(".diary-archive-entry.locked").count()) !== 8
  ) {
    throw new Error("Diary locked/unlocked visual states are incorrect.");
  }

  const location = hako.getByTestId("hako-private-location");
  await location.waitFor();
  const locationText = await location.innerText();
  if (
    !locationText.includes("Study") ||
    !locationText.includes("秘密位置 · 仅你可见")
  ) {
    throw new Error(`Hako location card is incomplete:\n${locationText}`);
  }
  const locationImage = location.locator("img");
  const locationSrc = await locationImage.getAttribute("src");
  if (!locationSrc?.includes("ST-HAKO-01-base")) {
    throw new Error(
      `Hako location does not use the approved ST-HAKO-01 base: ${locationSrc}`,
    );
  }

  await location.locator(".hako-secret-location-card").click();
  let dialog = await expectInspectDialog(hako, [
    "ST-HAKO-01",
    "Hako Onna",
    "秘密位置 · 仅你可见",
    "Study",
  ]);
  await dialog.getByRole("button", { name: /关闭/ }).click();

  await archive
    .getByRole("button", { name: /D02.*P02/ })
    .click();
  dialog = await expectInspectDialog(hako, [
    "I Will Reach You",
    "对应 Diary",
    "D02 · 已解锁",
    "官方 Diary 叙事文字待补",
  ]);
  await expectChineseInspectCopy(dialog, [
    "我会找到你",
    "本次移动中，你可以移动两次。",
  ]);
  await dialog.getByRole("button", { name: /关闭/ }).click();

  await archive
    .getByRole("button", { name: /D05.*P05/ })
    .click();
  dialog = await expectInspectDialog(hako, [
    "I'm Behind You",
    "D05 · 未解锁",
    "官方 Diary 叙事文字待补",
  ]);
  await expectChineseInspectCopy(dialog, [
    "我在你身后",
    "与你同房的访客死亡",
  ]);
  await dialog.getByRole("button", { name: /关闭/ }).click();

  await assertVisitorHasNoHakoPrivateUi(visitor, "访客甲");
  await assertVisitorHasNoHakoPrivateUi(other, "访客乙");

  await hako.reload({ waitUntil: "networkidle" });
  await hako.locator("#game-sidebar").waitFor();
  await hako.getByTestId("hako-diary-archive").waitFor();
  if (
    !(await hako.getByTestId("hako-private-location").innerText()).includes(
      "Study",
    )
  ) {
    throw new Error("Hako private information did not survive a page reconnection.");
  }

  await Promise.all([
    hako.setViewportSize({ width: 1280, height: 900 }),
    visitor.setViewportSize({ width: 390, height: 844 }),
    other.setViewportSize({ width: 844, height: 390 }),
  ]);
  await hako.waitForTimeout(500);
  await assertNoHorizontalOverflow(hako, "1280x900 Hako sidebar");
  await assertNoHorizontalOverflow(visitor, "390x844 visitor sidebar");
  await assertNoHorizontalOverflow(other, "844x390 visitor sidebar");
  await screenshot(hako, "phase-three-hako-sidebar-1280x900.png");

  await visitor
    .getByRole("button", { name: "物品与能力", exact: true })
    .click();
  await assertNoHorizontalOverflow(visitor, "390x844 open visitor drawer");
  await assertVisitorHasNoHakoPrivateUi(visitor, "访客甲 open drawer");
  await screenshot(visitor, "phase-three-visitor-390x844.png");

  await other
    .getByRole("button", { name: "物品与能力", exact: true })
    .click();
  await assertNoHorizontalOverflow(other, "844x390 open visitor drawer");
  await assertVisitorHasNoHakoPrivateUi(other, "访客乙 open drawer");
  await screenshot(other, "phase-three-visitor-844x390.png");

  await hako.setViewportSize({ width: 390, height: 844 });
  await hako
    .getByRole("button", { name: "物品与能力", exact: true })
    .click();
  await hako.getByTestId("hako-private-location").scrollIntoViewIfNeeded();
  await assertNoHorizontalOverflow(hako, "390x844 open Hako drawer");
  await screenshot(hako, "phase-three-hako-390x844.png");

  if (errors.length > 0) {
    throw new Error(`browser console errors:\n${errors.join("\n")}`);
  }
  console.log(
    `Phase-three browser acceptance passed; screenshots: ${screenshotDir}`,
  );
} finally {
  await browser.close();
}
