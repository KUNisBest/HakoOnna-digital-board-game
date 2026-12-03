import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require(
  "C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1112-737-0_26.1112.737.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/playwright",
);

const base =
  process.env.HAKO_TEST_CLIENT_URL ?? "http://127.0.0.1:5176";
const screenshotDir = process.env.HAKO_PHASE_ONE_SCREENSHOTS ?? "";
if (screenshotDir) {
  mkdirSync(screenshotDir, { recursive: true });
}

async function screenshot(page, name) {
  if (screenshotDir) {
    await page.screenshot({
      path: join(screenshotDir, name),
      fullPage: false,
    });
  }
}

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
  const result = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const offenders = [...document.querySelectorAll("body *")]
      .filter((element) => {
        const rect = element.getBoundingClientRect();
        return rect.right > width + 1 || rect.left < -1;
      })
      .slice(0, 12)
      .map((element) => {
        const rect = element.getBoundingClientRect();
        return {
          tag: element.tagName,
          className: element.className,
          left: Math.round(rect.left),
          right: Math.round(rect.right),
        };
      });
    return {
      overflow:
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth + 1,
      offenders,
    };
  });
  if (result.overflow) {
    throw new Error(
      `${label} has horizontal overflow\n${JSON.stringify(result.offenders, null, 2)}`,
    );
  }
}

async function assertFocus(page, selector, label) {
  const matches = await page.evaluate(
    (target) => document.activeElement?.matches(target) === true,
    selector,
  );
  if (!matches) {
    throw new Error(`${label} did not return focus to ${selector}`);
  }
}

async function advanceVisitorTurn(page) {
  await page.getByText("访客 · 杂音").waitFor();
  const card = page.locator(".noise-card.face-down").first();
  await card.click();
  await page.getByRole("button", { name: "翻开", exact: true }).click();
  await page.getByText("访客 · 主动作").waitFor();
  await page
    .getByRole("button", { name: "结束访客回合", exact: true })
    .click();
}

const browser = await chromium.launch({
  headless: true,
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
});

const errors = [];

try {
  const contexts = await Promise.all(
    Array.from({ length: 4 }, () =>
      browser.newContext({ viewport: { width: 1280, height: 900 } }),
    ),
  );
  const [first, second, third, hako] = await Promise.all(
    contexts.map((context) => context.newPage()),
  );
  for (const page of [first, second, third, hako]) {
    page.on("console", (message) => {
      if (message.type() === "error") {
        errors.push(`${message.text()} (${message.location().url})`);
      }
    });
    page.on("pageerror", (error) => errors.push(error.message));
  }

  const roomCode = await createRoom(first, "访客甲");
  await joinRoom(second, roomCode, "访客乙");
  await joinRoom(third, roomCode, "访客丙");
  await joinRoom(hako, roomCode, "箱女");
  await first.getByRole("button", { name: "开始游戏" }).click();
  await first.getByText("访客 · 杂音").waitFor();

  const sidebar = first.locator("#game-sidebar");
  await sidebar.waitFor();
  const sidebarText = await sidebar.innerText();
  const orderedLabels = [
    "身份与当前房间",
    "自己持有的 Visitor Item",
    "自己携带的故事板块",
    "当前可执行的物品与故事板块动作",
    "公开 Visitor Item 卡",
  ];
  let previous = -1;
  for (const label of orderedLabels) {
    const position = sidebarText.indexOf(label);
    if (position <= previous) {
      throw new Error(`sidebar order mismatch at ${label}`);
    }
    previous = position;
  }
  if ((await first.locator(".table-stage .public-visitor-section").count()) !== 0) {
    throw new Error("public Visitor Items remain in the center column");
  }
  if (
    (await first.locator(".table-stage .visitor-items-panel").count()) !== 0
  ) {
    throw new Error("Visitor Item actions remain in the center column");
  }
  await screenshot(first, "visitor-sidebar-1280.png");

  const disclosure = sidebar.getByRole("button", {
    name: /收起公开 Visitor Item 卡/,
  });
  if ((await disclosure.getAttribute("aria-expanded")) !== "true") {
    throw new Error("public Visitor Items are not expanded by default");
  }
  await disclosure.click();
  if (
    (await sidebar
      .getByRole("button", { name: /展开公开 Visitor Item 卡/ })
      .getAttribute("aria-expanded")) !== "false"
  ) {
    throw new Error("public Visitor Items did not collapse");
  }
  await sidebar
    .getByRole("button", { name: /展开公开 Visitor Item 卡/ })
    .click();

  const vButton = sidebar
    .locator(".sidebar-card-button")
    .filter({ hasText: "Letter from the Black Dream" })
    .first();
  await vButton.click();
  await first.getByRole("dialog").waitFor();
  const vDialog = await first.getByRole("dialog").innerText();
  if (
    !vDialog.includes("ENGLISH") ||
    !vDialog.includes("Take out the")
  ) {
    throw new Error("Visitor Item dialog did not open in English first");
  }
  await screenshot(first, "visitor-item-dialog-1280.png");
  await first.getByRole("tab", { name: "中文提示" }).click();
  if (!(await first.getByRole("dialog").innerText()).includes("非官方译文")) {
    throw new Error("Visitor Item dialog lacks the unofficial notice");
  }
  await first.keyboard.press("Escape");
  await assertFocus(first, ".sidebar-card-button", "Visitor Item dialog");

  const storyButton = sidebar
    .locator(".story-sidebar-card")
    .filter({ hasText: "Combination 1" });
  await storyButton.click();
  const storyDialog = await first.getByRole("dialog").innerText();
  if (!storyDialog.includes("官方资料待补")) {
    throw new Error("Story tile dialog lacks pending source state");
  }
  await first.keyboard.press("Escape");

  await first.locator(".noise-card.face-down").first().click();
  await first.getByRole("button", { name: "翻开", exact: true }).click();
  await first.getByText("访客 · 主动作").waitFor();
  const actionPanel = sidebar.locator(".visitor-items-panel");
  await actionPanel.waitFor();
  await actionPanel
    .locator(".visitor-item-card-option")
    .filter({ hasText: "Smartphone" })
    .locator(".visitor-item-card-art")
    .click();
  await first
    .getByRole("dialog")
    .getByRole("button", { name: "选择使用" })
    .click();
  await actionPanel
    .locator(".visitor-item-target-grid button")
    .filter({ hasText: "左侧 Set Power" })
    .click();
  await actionPanel.getByRole("button", { name: "声明使用物品" }).click();
  await hako.getByRole("button", { name: "不中断", exact: true }).click();
  await first
    .getByRole("button", { name: "执行已声明行动" })
    .click();
  await sidebar.locator(".visitor-item-viewed-power").click();
  const powerDialog = await first.getByRole("dialog").innerText();
  if (
    !powerDialog.includes("Locked Door") ||
    !powerDialog.includes("You may not activate")
  ) {
    throw new Error(
      `Visitor Power inspection did not show expected English card: ${powerDialog.slice(0, 800)}`,
    );
  }
  await first.getByRole("tab", { name: "中文提示" }).click();
  if (!(await first.getByRole("dialog").innerText()).includes("上锁的门")) {
    throw new Error("Visitor Power dialog lacks Chinese hint");
  }
  await first.keyboard.press("Escape");
  await first
    .getByRole("button", { name: "结束访客回合", exact: true })
    .click();

  for (let turn = 0; turn < 4; turn += 1) {
    const hakoStatus = await hako.locator(".turn-heading").innerText();
    if (hakoStatus.includes("箱女回合")) {
      break;
    }
    let currentPage = null;
    for (const page of [first, second, third]) {
      const heading = await page.locator(".turn-heading").innerText();
      if (
        heading.includes("轮到你") &&
        heading.includes("访客 · 杂音")
      ) {
        currentPage = page;
        break;
      }
    }
    if (!currentPage) {
      await hako.waitForTimeout(300);
      continue;
    }
    await advanceVisitorTurn(currentPage);
  }
  await hako.waitForTimeout(1200);
  const hakoHeading = await hako.locator(".turn-heading").innerText();
  if (!hakoHeading.includes("箱女回合")) {
    throw new Error(
      `expected Hako turn, received: ${hakoHeading}\nlog:\n${await hako.locator(".log-panel").innerText()}`,
    );
  }

  const hakoSidebar = hako.locator("#game-sidebar");
  const hakoText = await hakoSidebar.innerText();
  const hakoLabels = [
    "真实弱点",
    "左侧 Set Power 槽",
    "右侧 Set Power 槽",
    "手牌中的 Power",
    "公开 Visitor Item 卡",
  ];
  previous = -1;
  for (const label of hakoLabels) {
    const position = hakoText.indexOf(label);
    if (position <= previous) {
      throw new Error(`Hako sidebar order mismatch at ${label}`);
    }
    previous = position;
  }
  await hakoSidebar
    .getByRole("button", { name: /查看 Power Locked Door/ })
    .click();
  const hakoPowerDialog = await hako.getByRole("dialog").innerText();
  if (!hakoPowerDialog.includes("官方文本")) {
    throw new Error("Hako Power dialog lacks source status");
  }
  await screenshot(hako, "hako-power-dialog-1280.png");
  await hako.keyboard.press("Escape");
  const hakoDisclosure = hakoSidebar.getByRole("button", {
    name: /收起公开 Visitor Item 卡/,
  });
  if ((await hakoDisclosure.getAttribute("aria-expanded")) !== "true") {
    throw new Error("Hako public Visitor Items are not expanded by default");
  }
  await screenshot(hako, "hako-sidebar-1280.png");
  await hakoDisclosure.click();

  await first.setViewportSize({ width: 390, height: 844 });
  const toggle = first.getByRole("button", {
    name: "物品与能力",
    exact: true,
  });
  await toggle.waitFor();
  await toggle.click();
  if (!(await first.locator("#game-sidebar").isVisible())) {
    throw new Error("390x844 drawer did not open");
  }
  await first.waitForTimeout(260);
  await assertNoOverflow(first, "390x844 drawer");
  await screenshot(first, "visitor-drawer-390x844.png");
  await first.keyboard.press("Escape");
  await assertFocus(first, ".game-sidebar-toggle", "390x844 drawer");

  await first.setViewportSize({ width: 844, height: 390 });
  await toggle.waitFor();
  await toggle.click();
  if (!(await first.locator("#game-sidebar").isVisible())) {
    throw new Error("844x390 drawer did not open");
  }
  await first.waitForTimeout(260);
  await assertNoOverflow(first, "844x390 drawer");
  await screenshot(first, "visitor-drawer-844x390.png");
  await first.locator(".game-sidebar-close").click();
  await assertFocus(first, ".game-sidebar-toggle", "844x390 drawer");

  if (errors.length > 0) {
    throw new Error(`browser console errors:\n${errors.join("\n")}`);
  }
  console.log("Phase-one sidebar and inspection browser acceptance passed.");
} finally {
  await browser.close();
}
