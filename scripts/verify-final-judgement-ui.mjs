import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require(
  "C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1112-737-0_26.1112.737.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/playwright",
);

const base =
  process.env.HAKO_TEST_CLIENT_URL ?? "http://127.0.0.1:5177";

async function openPage(browser, storageState) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    ...(storageState ? { storageState } : {}),
  });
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

async function createRoom(page, name) {
  await page.getByLabel("你的称呼").fill(name);
  await page.getByRole("button", { name: "创建私人房间" }).click();
  await page.getByText("邀请同伴").waitFor();
  return (await page.locator(".room-code").innerText()).trim();
}

async function joinRoom(page, roomCode, name) {
  await page.getByLabel("你的称呼").fill(name);
  await page.getByLabel("六位房间码").fill(roomCode);
  await page.getByRole("button", { name: "加入", exact: true }).click();
  await page.getByText("等待者").waitFor();
}

async function setupRoom(browser, playerCount = 4) {
  const sessions = await Promise.all(
    Array.from({ length: playerCount }, () => openPage(browser)),
  );
  const [host] = sessions;
  const names = ["访客甲", "访客乙", "访客丙", "箱女"];
  const roomCode = await createRoom(host.page, names[0]);
  for (let index = 1; index < sessions.length; index += 1) {
    await joinRoom(
      sessions[index].page,
      roomCode,
      names[index] ?? `玩家${index + 1}`,
    );
  }
  await host.page.getByRole("button", { name: "开始游戏" }).click();
  return {
    roomCode,
    sessions,
    host: host.page,
    second: sessions[1]?.page,
    third: sessions[2]?.page,
    hako: sessions.at(-1)?.page,
  };
}

async function closeScenario(scenario) {
  for (const session of scenario.sessions) {
    await session.context.close();
  }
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

async function assertViewports(page, label) {
  const portrait = await assertNoOverflow(page, `${label} 390x844`);
  await page.setViewportSize({ width: 844, height: 390 });
  const landscape = await assertNoOverflow(page, `${label} 844x390`);
  await page.setViewportSize({ width: 390, height: 844 });
  return { portrait, landscape };
}

async function enterMainAction(page) {
  await page.locator(".noise-card.face-down").first().click();
  await page.getByRole("button", { name: "翻开", exact: true }).click();
  await page.getByText("访客 · 主动作").waitFor();
}

async function flipNoise(page) {
  await page.locator(".noise-card.face-down").first().click();
  await page.getByRole("button", { name: "翻开", exact: true }).click();
}

async function performMove(hako, visitor) {
  await visitor.locator(".map-room-zone.move-target").first().click();
  await visitor.getByRole("button", { name: "声明行动" }).click();
  await hako.getByRole("button", { name: "不中断", exact: true }).click();
  await visitor.getByRole("button", { name: "执行已声明行动" }).click();
}

async function startSurrender(host) {
  await host.getByRole("button", { name: "放弃本局" }).click();
  await host
    .getByText("只有全部存活访客同意后，箱女才会获胜。")
    .waitFor();
  await host.getByRole("button", { name: "确认发起" }).click();
  await host.getByText("一致放弃请求", { exact: true }).waitFor();
}

const expectedReasons = [
  ["visitors-escaped", "访客打开 Secret Exit，成功逃脱。"],
  ["hako-onna-defeated", "访客用真实弱点对应的危险物品击败了箱女。"],
  ["hako-onna-given-rest", "访客以 Doll Mary 与 Bones 让箱女安息。"],
  ["all-visitors-dead", "所有访客均已死亡，箱女获胜。"],
  [
    "visitors-no-longer-can-win",
    "箱子已经不可能被击败、访客无法逃脱且无法让箱女安息，箱女获胜。",
  ],
  ["visitors-surrendered", "全部存活访客一致放弃，箱女获胜。"],
];

const browser = await chromium.launch({
  headless: true,
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
});

try {
  {
    const scenario = await setupRoom(browser);
    try {
      await scenario.host.getByText("访客 · 杂音").waitFor();
      await flipNoise(scenario.host);
      assert.equal(await scenario.host.locator(".outcome-banner").count(), 0);
      const viewports = await assertViewports(
        scenario.host,
        "single permanent route missing",
      );
      console.log("one-route", viewports);
      assert.deepEqual(
        scenario.sessions.flatMap((session) => session.errors),
        [],
      );
    } finally {
      await closeScenario(scenario);
    }
  }

  {
    const scenario = await setupRoom(browser);
    try {
      await scenario.host.getByText("访客 · 杂音").waitFor();
      await flipNoise(scenario.host);
      const banner = scenario.host.locator(".outcome-banner");
      await banner
        .getByText(
          "箱子已经不可能被击败、访客无法逃脱且无法让箱女安息，箱女获胜。",
        )
        .waitFor();
      const viewports = await assertViewports(
        scenario.host,
        "inevitable game over",
      );
      await scenario.host.screenshot({
        path: "D:/app/HakoOnna-digital/final-inevitable-390x844.png",
        fullPage: true,
      });
      console.log("all-routes", viewports);
    } finally {
      await closeScenario(scenario);
    }
  }

  {
    const scenario = await setupRoom(browser);
    try {
      await scenario.host.getByText("访客 · 杂音").waitFor();
      await startSurrender(scenario.host);
      await scenario.host
        .getByRole("button", { name: "取消整个请求" })
        .waitFor();
      await scenario.host
        .getByRole("button", { name: "撤回同意" })
        .waitFor();
      await scenario.hako.locator(".surrender-panel").waitFor();
      assert.equal(
        await scenario.hako
          .locator(".surrender-panel")
          .getByRole("button")
          .count(),
        0,
      );
      const pendingViewports = await assertViewports(
        scenario.host,
        "pending surrender",
      );
      await scenario.host.screenshot({
        path: "D:/app/HakoOnna-digital/final-surrender-390x844.png",
        fullPage: true,
      });

      // Pending surrender does not block the current visitor's normal action.
      await enterMainAction(scenario.host);
      await performMove(scenario.hako, scenario.host);
      await scenario.host
        .locator(".surrender-panel")
        .getByText("一致放弃请求", { exact: true })
        .waitFor();
      await scenario.second
        .getByRole("button", { name: "同意放弃" })
        .click();
      await sceneThreeApproval(scenario);
      await scenario.host
        .locator(".outcome-banner")
        .getByText("全部存活访客一致放弃，箱女获胜。")
        .waitFor();
      assert.equal(
        await scenario.host.locator(".surrender-panel").count(),
        0,
      );
      const body = await scenario.host.locator("body").innerText();
      assert.equal(body.includes("escapePossible"), false);
      assert.equal(body.includes("defeatPossible"), false);
      assert.equal(body.includes("giveRestPossible"), false);
      await scenario.host.setViewportSize({ width: 844, height: 390 });
      await assertNoOverflow(scenario.host, "surrendered 844x390");
      await scenario.host.screenshot({
        path: "D:/app/HakoOnna-digital/final-surrender-844x390.png",
        fullPage: true,
      });
      console.log("surrender", pendingViewports);
      assert.deepEqual(
        scenario.sessions.flatMap((session) => session.errors),
        [],
      );
    } finally {
      await closeScenario(scenario);
    }
  }

  {
    const scenario = await setupRoom(browser);
    try {
      await scenario.host.getByText("访客 · 杂音").waitFor();
      await startSurrender(scenario.host);
      await scenario.second
        .getByRole("button", { name: "同意放弃" })
        .click();
      await scenario.host
        .getByRole("button", { name: "取消整个请求" })
        .click();
      await scenario.host
        .locator(".surrender-panel.pending")
        .waitFor({ state: "detached" });
      await scenario.host
        .getByRole("button", { name: "放弃本局" })
        .waitFor();
      assert.equal(await scenario.host.locator(".outcome-banner").count(), 0);
      await enterMainAction(scenario.host);
      console.log("cancel", "still playing");
    } finally {
      await closeScenario(scenario);
    }
  }

  {
    const scenario = await setupRoom(browser);
    let restoredContext = null;
    try {
      await scenario.host.getByText("访客 · 杂音").waitFor();
      await startSurrender(scenario.host);
      const storageState = await scenario.sessions[1].context.storageState();
      await scenario.sessions[1].context.close();
      await scenario.host
        .getByText("等待重连确认", { exact: true })
        .waitFor();
      assert.equal(
        await scenario.host.locator(".surrender-panel").count(),
        1,
      );
      restoredContext = await browser.newContext({
        viewport: { width: 390, height: 844 },
        storageState,
      });
      const restoredPage = await restoredContext.newPage();
      await restoredPage.goto(base);
      await restoredPage.waitForLoadState("networkidle");
      await restoredPage
        .getByRole("button", { name: "同意放弃" })
        .click();
      await scenario.host
        .locator(".surrender-panel")
        .getByText("已同意", { exact: true })
        .nth(1)
        .waitFor();
      await scenario.host
        .getByRole("button", { name: "取消整个请求" })
        .click();
      console.log("disconnect-reconnect", "pending preserved");
    } finally {
      await restoredContext?.close();
      await closeScenario(scenario);
    }
  }

  for (const [scenarioName, expectedText] of expectedReasons) {
    const scenario = await setupRoom(browser, 3);
    try {
      const banner = scenario.host.locator(".outcome-banner");
      await banner.waitFor();
      await banner.getByText(expectedText, { exact: true }).waitFor();
      const title = await banner.locator("h2").innerText();
      assert.match(title, /箱女获胜|访客获胜/);
      const viewports = await assertViewports(
        scenario.host,
        `end reason ${scenarioName}`,
      );
      await scenario.host.screenshot({
        path: `D:/app/HakoOnna-digital/final-end-${scenarioName}-844x390.png`,
        fullPage: true,
      });
      console.log("end-reason", scenarioName, viewports);
      assert.deepEqual(
        scenario.sessions.flatMap((session) => session.errors),
        [],
      );
    } finally {
      await closeScenario(scenario);
    }
  }
} finally {
  await browser.close();
}

async function sceneThreeApproval(scenario) {
  await scenario.third.getByRole("button", { name: "同意放弃" }).click();
}
