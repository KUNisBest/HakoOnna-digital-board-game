import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require(
  "C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1112-737-0_26.1112.737.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/playwright",
);

const base = process.env.HAKO_CLIENT_URL ?? "http://127.0.0.1:5173";
const outputDir = os.tmpdir();
const scenario = process.env.HAKO_BOUNDARY_SCENARIO ?? "all";

async function waitForLobbyOrError(page) {
  await page.waitForFunction(
    () =>
      Boolean(document.querySelector(".error-banner")) ||
      document.body.innerText.includes("邀请同伴") ||
      document.body.innerText.includes("等待者"),
  );
  if ((await page.locator(".error-banner").count()) > 0) {
    throw new Error(await page.locator(".error-banner").innerText());
  }
}

async function createRoom(page, name) {
  await page.goto(base);
  await page.waitForLoadState("networkidle");
  await page.getByLabel("你的称呼").fill(name);
  await page.getByRole("button", { name: "创建私人房间" }).click();
  await waitForLobbyOrError(page);
  await page.getByText("邀请同伴").waitFor();
  return page.locator(".room-code").innerText();
}

async function joinRoom(page, roomCode, name) {
  await page.goto(base);
  await page.waitForLoadState("networkidle");
  await page.getByLabel("你的称呼").fill(name);
  await page.getByLabel("六位房间码").fill(roomCode);
  await page.getByRole("button", { name: "加入", exact: true }).click();
  await waitForLobbyOrError(page);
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

async function captureBothOrientations(page, label) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(150);
  await assertNoOverflow(page, `${label} 390x844`);
  await page.screenshot({
    path: path.join(outputDir, `${label}-390x844.png`),
    fullPage: true,
  });
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(150);
  await assertNoOverflow(page, `${label} 844x390`);
  await page.screenshot({
    path: path.join(outputDir, `${label}-844x390.png`),
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(100);
}

async function startGame(browser, suffix) {
  const contexts = await Promise.all(
    Array.from({ length: 3 }, () =>
      browser.newContext({ viewport: { width: 390, height: 844 } }),
    ),
  );
  const [visitor, other, hako] = await Promise.all(
    contexts.map((context) => context.newPage()),
  );
  const roomCode = await createRoom(visitor, `访客甲${suffix}`);
  await joinRoom(other, roomCode, `访客乙${suffix}`);
  await joinRoom(hako, roomCode, `箱女${suffix}`);
  await visitor.getByRole("button", { name: "开始游戏" }).click();
  for (let round = 0; round < 2; round += 1) {
    let chose = false;
    for (const page of [visitor, other]) {
      const confirm = page.getByRole("button", { name: "确认选择" });
      if ((await confirm.count()) === 0 || !(await confirm.isVisible())) {
        continue;
      }
      await page.locator(".visitor-item-setup-grid button").first().click();
      await confirm.click();
      chose = true;
      await page.waitForTimeout(100);
    }
    if (!chose) {
      break;
    }
  }
  try {
    await visitor.getByText("访客 · 杂音").waitFor();
  } catch (error) {
    console.error(await visitor.locator("body").innerText());
    throw error;
  }
  return { contexts, visitor, other, hako };
}

async function closeGame(game) {
  await Promise.all(game.contexts.map((context) => context.close()));
}

async function enterMainAction(page, cardIndex = 0) {
  await page.locator(".noise-card").nth(cardIndex).click();
  await page.getByRole("button", { name: "翻开" }).click();
  await page.getByText("访客 · 主动作").waitFor();
}

async function declareMove(page) {
  await page.locator(".map-room-zone.move-target").first().click();
  await page.getByRole("button", { name: "声明行动" }).click();
}

const browser = await chromium.launch({
  headless: true,
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
});

try {
  if (scenario === "all" || scenario === "p10-arrival") {
    const game = await startGame(browser, "-到达");
    const { visitor, other, hako } = game;
    await enterMainAction(visitor);
    await declareMove(visitor);
    await hako
      .getByRole("button", { name: "使用 The Phone Rings" })
      .click();
    await visitor.locator(".p10-status-panel.status-complete").waitFor();
    const text = await visitor.locator(".p10-status-panel").innerText();
    if (!text.includes("激活时已有人到达 Living Room")) {
      throw new Error(`P10 activation-time text missing: ${text}`);
    }
    await visitor.reload();
    await visitor.waitForLoadState("networkidle");
    await visitor.locator(".p10-status-panel.status-complete").waitFor();
    const restored = await visitor.locator(".p10-status-panel").innerText();
    if (!restored.includes("激活时已有人到达 Living Room")) {
      throw new Error(`P10 activation-time state did not restore: ${restored}`);
    }
    const shadow = visitor.locator(".map-shadow-marker.selectable").first();
    await shadow.waitFor();
    await shadow.click();
    await visitor.getByRole("button", { name: "声明行动" }).click();
    await visitor
      .getByRole("heading", { name: "等待箱女决定是否中断" })
      .waitFor();
    if ((await other.locator(".hako-console").count()) > 0) {
      throw new Error("Other visitor received Hako private controls.");
    }
    await captureBothOrientations(visitor, "p10-already-arrived");
    await closeGame(game);
  }

  for (const [order, label] of [
    ["p10-first", "p10-then-p06"],
    ["p06-first", "p06-then-p10"],
  ].filter(
    ([, label]) => scenario === "all" || scenario === label,
  )) {
    const game = await startGame(browser, `-${label}`);
    const { visitor, other, hako } = game;
    await enterMainAction(visitor);
    await declareMove(visitor);
    if (order === "p10-first") {
      await hako
        .getByRole("button", { name: "使用 The Phone Rings" })
        .click();
      await hako.getByRole("button", { name: "使用 Open This" }).click();
    } else {
      await hako.getByRole("button", { name: "使用 Open This" }).click();
      await hako
        .getByRole("button", { name: "使用 The Phone Rings" })
        .click();
    }
    await visitor
      .getByRole("heading", { name: "你的行动被 Open This 中断" })
      .waitFor();
    const chain = await visitor.getByLabel("P10 中断链").innerText();
    const first = chain.indexOf(
      order === "p10-first" ? "The Phone Rings" : "Open This",
    );
    const second = chain.indexOf(
      order === "p10-first" ? "Open This" : "The Phone Rings",
    );
    if (first < 0 || second < first) {
      throw new Error(`${label} chain order is wrong: ${chain}`);
    }
    try {
      await visitor.locator(".map-shadow-marker.selectable").first().click();
    } catch (error) {
      console.error(await visitor.locator("body").innerText());
      throw error;
    }
    await visitor.getByRole("button", { name: "执行强制 Peek" }).click();
    await visitor.locator(".peek-result").waitFor();
    await visitor.getByRole("button", { name: "结束访客回合" }).click();
    await other.getByText("访客 · 杂音").waitFor();
    await enterMainAction(other, 1);
    await other.locator(".p10-status-panel.status-active").waitFor();
    if ((await other.getByRole("button", { name: "使用危险物品" }).count()) > 0) {
      throw new Error(`${label} left Use Item enabled for the next visitor.`);
    }
    await captureBothOrientations(other, label);
    await closeGame(game);
  }

  if (scenario === "all" || scenario === "p08-stolen") {
    const game = await startGame(browser, "-抢Mary");
    const { visitor, hako } = game;
    await enterMainAction(visitor);
    await declareMove(visitor);
    await hako.getByRole("button", { name: "使用 My Dear Mary" }).click();
    if ((await hako.getByRole("button", { name: "结束中断链" }).count()) > 0) {
      await hako.getByRole("button", { name: "结束中断链" }).click();
    }
    await visitor.getByText("访客 · 杂音").waitFor();
    await visitor.locator(".noise-card").nth(1).click();
    await visitor.getByRole("button", { name: "翻开" }).click();
    await visitor.getByText("访客 · 主动作").waitFor();
    await declareMove(visitor);
    await hako.getByRole("button", { name: "使用 I Want Her" }).click();
    await hako.getByRole("dialog").waitFor();
    await hako
      .getByRole("button", { name: "随机抽取一张故事板块" })
      .click();
    await hako
      .getByRole("button", { name: "确认使用 I Want Her" })
      .click();
    await visitor.locator(".p08-binding-panel").waitFor();
    const stolen = await visitor.locator(".p08-binding-panel").innerText();
    if (
      !stolen.includes("Mary 已被抢走") ||
      !stolen.includes("仍绑定原访客") ||
      !stolen.includes("2 / 2")
    ) {
      throw new Error(`P08 stolen state is incomplete: ${stolen}`);
    }
    await visitor.reload();
    await visitor.waitForLoadState("networkidle");
    await visitor.locator(".p08-binding-panel").waitFor();
    const restored = await visitor.locator(".p08-binding-panel").innerText();
    if (!restored.includes("Mary 已被抢走") || !restored.includes("2 / 2")) {
      throw new Error(`P08 stolen state did not restore: ${restored}`);
    }
    await captureBothOrientations(visitor, "p08-mary-stolen");
    await closeGame(game);
  }

  if (scenario === "all" || scenario === "p08-death") {
    const game = await startGame(browser, "-P08死亡");
    const { visitor, hako } = game;
    await enterMainAction(visitor);
    await declareMove(visitor);
    await hako.getByRole("button", { name: "使用 My Dear Mary" }).click();
    await visitor.getByText("访客 · 杂音").waitFor();
    await visitor.locator(".noise-card").nth(1).click();
    await visitor.getByRole("button", { name: "翻开" }).click();
    await visitor.getByText("访客 · 主动作").waitFor();
    await visitor.locator(".map-shadow-marker.selectable").first().click();
    await visitor.getByRole("button", { name: "声明行动" }).click();
    await hako.getByRole("button", { name: "不中断" }).click();
    await visitor.getByRole("button", { name: "执行已声明行动" }).click();
    await visitor.locator(".p08-result-panel").waitFor();
    if ((await visitor.locator(".p08-binding-panel").count()) > 0) {
      console.error(await visitor.locator("body").innerText());
      throw new Error("P08 binding remained visible after recipient death.");
    }
    const lastResult = await visitor.locator(".p08-result-panel").innerText();
    if (!lastResult.includes("收到 P08")) {
      throw new Error(`P08 public history was not retained: ${lastResult}`);
    }
    await visitor.reload();
    await visitor.waitForLoadState("networkidle");
    await visitor.locator(".p08-result-panel").waitFor();
    if ((await visitor.locator(".p08-binding-panel").count()) > 0) {
      throw new Error("P08 binding returned after reload.");
    }
    await captureBothOrientations(visitor, "p08-recipient-death");
    await closeGame(game);
  }

  console.log("Power boundary browser acceptance passed");
} finally {
  await browser.close();
}
