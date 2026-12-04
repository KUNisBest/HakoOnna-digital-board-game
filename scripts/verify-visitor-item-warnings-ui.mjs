import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require(
  "C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1112-737-0_26.1112.737.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/playwright",
);

const base =
  process.env.HAKO_TEST_CLIENT_URL ?? "http://127.0.0.1:5177";
const roomCode = process.env.HAKO_ACCEPTANCE_ROOM ?? "ITEM24";
const screenshotDir =
  process.env.HAKO_VISITOR_WARNING_SCREENSHOTS ??
  "D:/app/HakoOnna-digital/artifacts/visitor-item-warnings";
const scenario =
  process.env.HAKO_VISITOR_WARNING_SCENARIO ?? "playing";
mkdirSync(screenshotDir, { recursive: true });

const SAME_ROOM_WARNING_EN =
  "IF THE HAKO ONNA IS IN YOUR ROOM, YOU DIE. THE ITEM DOES NOT RESOLVE.";
const SAME_ROOM_WARNING_ZH =
  "如果箱女与你同房，你会死亡；物品效果不会结算。";
const V13_WARNING_EN =
  "IF THE HAKO ONNA IS IN YOUR ROOM AND THE CHOSEN SHADOW CONTAINS A DIARY, YOU DIE. INFRARED GOGGLES DOES NOT RESOLVE.";
const V13_WARNING_ZH =
  "如果箱女与你同房，且你选择查看的暗格包含 Diary，你会死亡；红外护目镜效果不会结算。";

async function assertNoOverflow(page, label) {
  const metrics = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const offenders = [...document.querySelectorAll("body *")]
      .filter((element) => {
        const rect = element.getBoundingClientRect();
        return rect.right > width + 1 || rect.left < -1;
      })
      .slice(0, 8)
      .map((element) => ({
        tag: element.tagName,
        className:
          typeof element.className === "string" ? element.className : "",
        left: Math.round(element.getBoundingClientRect().left),
        right: Math.round(element.getBoundingClientRect().right),
      }));
    return {
      viewportWidth: document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth,
      offenders,
    };
  });

  assert.ok(
    metrics.scrollWidth <= metrics.viewportWidth + 1,
    `${label} has horizontal overflow: ${JSON.stringify(metrics)}`,
  );
}

async function assertWarningStyle(page, expectedText, label) {
  const warning = page.locator(".visitor-item-inspect-warning");
  await warning.waitFor();
  assert.equal((await warning.innerText()).trim(), expectedText);

  const metrics = await warning.evaluate((element) => {
    const style = getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    return {
      borderStyle: style.borderTopStyle,
      borderColor: style.borderTopColor,
      backgroundColor: style.backgroundColor,
      color: style.color,
      width: Math.round(rect.width),
      right: Math.round(rect.right),
      clientWidth: element.clientWidth,
      scrollWidth: element.scrollWidth,
      height: Math.round(rect.height),
      top: Math.round(rect.top),
      bottom: Math.round(rect.bottom),
      fontSize: Number.parseFloat(style.fontSize),
      lineHeight: Number.parseFloat(style.lineHeight),
      viewportHeight: window.innerHeight,
      viewportWidth: document.documentElement.clientWidth,
    };
  });

  assert.notEqual(metrics.borderStyle, "none", `${label} border`);
  assert.notEqual(metrics.borderColor, "rgba(0, 0, 0, 0)", `${label} border color`);
  assert.notEqual(metrics.backgroundColor, "rgba(0, 0, 0, 0)", `${label} background`);
  assert.ok(metrics.right <= metrics.viewportWidth + 1, `${label} right edge`);
  assert.ok(
    metrics.top >= -1 && metrics.bottom <= metrics.viewportHeight + 1,
    `${label} warning is not fully visible: ${JSON.stringify(metrics)}`,
  );
  assert.ok(
    metrics.scrollWidth <= metrics.clientWidth + 1,
    `${label} warning content overflows its own box`,
  );
  assert.ok(
    metrics.height > metrics.fontSize * 1.8,
    `${label} did not wrap into multiple text lines: ${JSON.stringify(metrics)}`,
  );
  await assertNoOverflow(page, label);
}

async function screenshot(page, name) {
  await page.screenshot({
    path: join(screenshotDir, name),
    fullPage: false,
  });
}

async function openPage(browser) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") {
      errors.push(message.text());
    }
  });
  page.on("response", (response) => {
    if (
      response.status() >= 400 &&
      !response.url().endsWith("/favicon.ico")
    ) {
      errors.push(`${response.status()} ${response.url()}`);
    }
  });
  await page.goto(base);
  await page.waitForLoadState("networkidle");
  return { context, page, errors };
}

async function joinRoom(page, name) {
  await page.getByLabel("你的称呼").fill(name);
  await page.getByLabel("六位房间码").fill(roomCode);
  await page
    .getByRole("button", { name: "加入", exact: true })
    .click();
  await page.getByText("等待者").waitFor();
}

async function inspectInitialCard(page, label, fileBase) {
  await page.getByRole("button", { name: label }).click();
  const dialog = page.getByRole("dialog");
  await dialog.waitFor();
  assert.match(await dialog.innerText(), /私?人?房规|官方/);
  await assertWarningStyle(
    page,
    SAME_ROOM_WARNING_EN,
    `${fileBase} English`,
  );
  await screenshot(page, `${fileBase}-en-390x844.png`);

  await dialog.getByRole("tab", { name: "中文提示" }).click();
  await assertWarningStyle(
    page,
    SAME_ROOM_WARNING_ZH,
    `${fileBase} Chinese`,
  );
  await screenshot(page, `${fileBase}-zh-390x844.png`);
  return dialog;
}

const browser = await chromium.launch({
  headless: true,
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
});

try {
  const sessions = await Promise.all(
    Array.from({ length: 3 }, () => openPage(browser)),
  );
  const [host, second, hako] = sessions;

  await host.page.getByLabel("你的称呼").fill("警告验收访客");
  await host.page
    .getByRole("button", { name: "创建私人房间" })
    .click();
  try {
    await host.page
      .getByText("邀请同伴")
      .waitFor({ timeout: 15000 });
  } catch {
    throw new Error(
      `Could not create warning acceptance room:\n${await host.page.locator("body").innerText()}\nErrors:\n${host.errors.join("\n")}`,
    );
  }
  assert.equal(await host.page.locator(".room-code").innerText(), roomCode);
  await joinRoom(second.page, "第二名访客");
  await joinRoom(hako.page, "箱女");

  await host.page
    .getByRole("button", { name: "开始游戏" })
    .click();
  if (scenario === "setup") {
    await host.page
      .getByText("VISITOR ITEMS · PUBLIC SELECTION")
      .waitFor();

    const smartphoneDialog = await inspectInitialCard(
      host.page,
      "查看 Visitor Item 候选 Smartphone",
      "initial-v01",
    );
    await smartphoneDialog
      .getByRole("button", { name: /关闭 Visitor Item 检视/ })
      .click();

    const cameraDialog = await inspectInitialCard(
      host.page,
      "查看 Visitor Item 候选 Camera",
      "initial-v04",
    );
    const cameraText = await cameraDialog.innerText();
    assert.match(cameraText, /私人房规/);
    assert.match(cameraText, /v0\.1/);
    await cameraDialog
      .getByRole("button", { name: /关闭 Visitor Item 检视/ })
      .click();
  } else {
    await host.page.getByText("访客 · 杂音").waitFor({
      timeout: 15000,
    });
    const ownerPage = host.page;
    const ownSection = ownerPage.locator("#game-sidebar");
    if (!(await ownSection.isVisible())) {
      await ownerPage
        .getByRole("button", { name: "物品与能力", exact: true })
        .click();
      await ownSection.waitFor({ state: "visible" });
    }
    await ownSection
      .locator(".sidebar-section")
      .filter({ hasText: "自己持有的 Visitor Item" })
      .first()
      .locator(".sidebar-card-button")
      .filter({ hasText: "Infrared Goggles" })
      .click();
    const ownV13 = ownerPage.getByRole("dialog");
    await assertWarningStyle(
      ownerPage,
      V13_WARNING_EN,
      "owned V13 English",
    );
    assert.doesNotMatch(
      await ownV13.innerText(),
      new RegExp(SAME_ROOM_WARNING_EN),
    );
    await screenshot(ownerPage, "owned-v13-en-390x844.png");
    await ownV13.getByRole("tab", { name: "中文提示" }).click();
    await assertWarningStyle(
      ownerPage,
      V13_WARNING_ZH,
      "owned V13 Chinese",
    );
    await screenshot(ownerPage, "owned-v13-zh-390x844.png");
    await ownV13
      .getByRole("button", { name: /关闭 Visitor Item 检视/ })
      .click();

    await ownerPage
      .locator(".public-visitor-card")
      .filter({ hasText: "V13" })
      .click();
    const publicV13 = ownerPage.getByRole("dialog");
    await assertWarningStyle(
      ownerPage,
      V13_WARNING_EN,
      "public V13 English",
    );
    assert.match(
      await publicV13.innerText(),
      /CHOSEN SHADOW CONTAINS A DIARY/,
    );
    await screenshot(ownerPage, "public-v13-en-390x844.png");
  }

  const allErrors = sessions.flatMap((session) => session.errors);
  assert.deepEqual(allErrors, []);

  console.log(
    JSON.stringify(
      {
        scenario,
        viewport: "390x844",
        cards:
          scenario === "setup"
            ? ["V01", "V04"]
            : ["V13"],
        languages: ["en", "zh"],
        entries:
          scenario === "setup"
            ? ["initial-candidate"]
            : ["owned-sidebar", "public-ownership"],
        consoleErrors: allErrors.length,
        screenshots: screenshotDir,
      },
      null,
      2,
    ),
  );

  await Promise.all(
    sessions.map((session) => session.context.close()),
  );
} finally {
  await browser.close();
}
