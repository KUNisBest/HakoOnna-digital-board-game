import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require(
  "C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1112-737-0_26.1112.737.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/playwright",
);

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

async function createRoom(page, mode) {
  await page.getByLabel("你的称呼").fill(`Danger-${mode}`);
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

async function createScenario(browser, mode) {
  const sessions = await Promise.all(
    Array.from({ length: 3 }, () => openPage(browser)),
  );
  const [host, second, hako] = sessions;
  const roomCode = await createRoom(host.page, mode);
  await joinRoom(second.page, roomCode, "第二名访客");
  await joinRoom(hako.page, roomCode, "箱女");
  await host.page.getByRole("button", { name: "开始游戏" }).click();
  if (mode === "hako-end") {
    await hako.page.locator(".hako-console").waitFor();
  } else {
    await host.page.getByText("访客 · 杂音").waitFor();
  }
  return {
    roomCode,
    sessions,
    host: host.page,
    second: second.page,
    hako: hako.page,
  };
}

async function enterMainAction(page) {
  await page.locator(".noise-card.face-down").first().click();
  await page.getByRole("button", { name: "翻开", exact: true }).click();
  await page.getByText("访客 · 主动作").waitFor();
}

async function declareDangerous(page, itemName) {
  const itemButton = page
    .locator(".carried-panel button")
    .filter({ hasText: itemName })
    .first();
  if ((await itemButton.count()) === 0) {
    throw new Error(
      `Missing carried item ${itemName}. Body:\n${await page
        .locator("body")
        .innerText()}`,
    );
  }
  await itemButton.click();
  await page.locator(".dangerous-use-sheet").waitFor();
  await page.locator(".dangerous-target-list button").first().click();
  await page.getByRole("button", { name: "加入行动声明" }).click();
  await page.getByRole("button", { name: "声明行动" }).click();
}

async function declineInterrupt(hako) {
  await hako.getByRole("button", { name: "不中断", exact: true }).click();
}

async function resolveDeclared(host) {
  await host
    .getByRole("button", { name: "执行已声明行动" })
    .click();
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
}

async function closeScenario(scenario) {
  for (const session of scenario.sessions) {
    await session.context.close();
  }
}

async function runOutcome(browser, mode, itemName, outcomeClass) {
  const scenario = await createScenario(browser, mode);
  try {
    await enterMainAction(scenario.host);
    await declareDangerous(scenario.host, itemName);
    await declineInterrupt(scenario.hako);
    await resolveDeclared(scenario.host);
    const result = scenario.host.locator(".item-use-result").last();
    try {
      await result.waitFor({ timeout: 5_000 });
    } catch {
      throw new Error(
        `Missing dangerous result for ${mode}. Body:\n${await scenario.host
          .locator("body")
          .innerText()}`,
      );
    }
    assert.equal(
      (await result.getAttribute("class"))?.includes(outcomeClass),
      true,
      `Unexpected result class for ${mode}: ${await result.getAttribute("class")}`,
    );
    await assertNoOverflow(scenario.host, `${mode} 390x844`);
    await scenario.host.setViewportSize({ width: 844, height: 390 });
    await assertNoOverflow(scenario.host, `${mode} 844x390`);
    await scenario.host.screenshot({
      path: `D:/app/HakoOnna-digital/dangerous-${mode}-844x390.png`,
      fullPage: true,
    });
    assert.deepEqual(
      scenario.sessions.flatMap((session) => session.errors),
      [],
    );
  } finally {
    await closeScenario(scenario);
  }
}

const browser = await chromium.launch({
  headless: true,
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
const only = process.env.HAKO_DANGER_ONLY?.trim() ?? "";
const wants = (mode) => !only || only === mode;

try {
  if (wants("single")) {
    await runOutcome(
      browser,
      "single",
      "Wooden Stake",
      "outcome-hakobito-removed",
    );
  }
  if (wants("multiple")) {
    await runOutcome(
      browser,
      "multiple",
      "Wooden Stake",
      "outcome-hakobito-removed",
    );
  }
  if (wants("mixed-wrong")) {
    await runOutcome(
      browser,
      "mixed-wrong",
      "Rusty Chain",
      "outcome-wrong-weakness",
    );
  }
  if (wants("mixed-correct")) {
    await runOutcome(
      browser,
      "mixed-correct",
      "Rusty Chain",
      "outcome-hako-defeated",
    );
  }
  if (wants("same-room")) {
    await runOutcome(
      browser,
      "same-room",
      "Rusty Chain",
      "outcome-wrong-weakness",
    );
  }

  if (wants("empty")) {
    const empty = await createScenario(browser, "empty");
    try {
    await enterMainAction(empty.host);
    await empty.host
      .locator(".carried-panel button")
      .filter({ hasText: "Wooden Stake" })
      .first()
      .click();
    await empty.host.locator(".dangerous-use-sheet").waitFor();
    await empty.host
      .getByText("当前房间没有可作为目标的有板块 Shadow。")
      .waitFor();
    assert.equal(
      await empty.host
        .getByRole("button", { name: "加入行动声明" })
        .isDisabled(),
      true,
    );
    await assertNoOverflow(empty.host, "empty 390x844");
    await empty.host.setViewportSize({ width: 844, height: 390 });
    await assertNoOverflow(empty.host, "empty 844x390");
    } finally {
      await closeScenario(empty);
    }
  }

  if (wants("p06")) {
    const p06 = await createScenario(browser, "p06");
    try {
    await enterMainAction(p06.host);
    await declareDangerous(p06.host, "Wooden Stake");
    await p06.hako
      .getByRole("button", { name: "使用 Open This" })
      .click();
    await p06.host
      .getByRole("heading", { name: "你的行动被 Open This 中断" })
      .waitFor();
    await p06.host
      .locator(".carried-panel")
      .getByText("Wooden Stake")
      .waitFor();
    } finally {
      await closeScenario(p06);
    }
  }

  if (wants("p07")) {
    const p07 = await createScenario(browser, "p07");
    try {
    await enterMainAction(p07.host);
    await declareDangerous(p07.host, "Wooden Stake");
    await p07.hako
      .getByRole("button", { name: "使用 I Want Her" })
      .click();
    await p07.hako
      .getByRole("button", { name: /随机抽取一张故事板块/ })
      .click();
    await p07.hako
      .getByRole("button", { name: "确认使用 I Want Her" })
      .click();
    await p07.hako
      .getByLabel("Stolen Items")
      .getByText("故事板块 · Wooden Stake")
      .waitFor();
    assert.equal(
      await p07.host
        .locator(".carried-panel")
        .getByText("Wooden Stake")
        .count(),
      0,
    );
    } finally {
      await closeScenario(p07);
    }
  }

  if (wants("eliminated")) {
    const eliminated = await createScenario(browser, "eliminated");
    try {
    await eliminated.host.reload();
    await eliminated.host.waitForLoadState("networkidle");
    try {
      await eliminated.host
        .getByRole("heading", {
          name: "你的 Hakobito 已被危险物品消除",
        })
        .waitFor({ timeout: 5_000 });
    } catch {
      throw new Error(
        `Eliminated panel missing. Body:\n${await eliminated.host
          .locator("body")
          .innerText()}`,
      );
    }
    assert.equal(
      await eliminated.host
        .locator(".hakobito-eliminated-panel")
        .count(),
      1,
    );
    assert.equal(
      await eliminated.host.getByText("本轮无可用动作").count(),
      1,
    );
    assert.equal(
      await eliminated.host
        .getByRole("button", { name: /预览移动|确认移动|本轮不移动/ })
        .count(),
      0,
    );
    await assertNoOverflow(eliminated.host, "eliminated 390x844");
    await eliminated.host.screenshot({
      path: "D:/app/HakoOnna-digital/dangerous-eliminated-390x844.png",
      fullPage: true,
    });
    await eliminated.host.setViewportSize({ width: 844, height: 390 });
    await assertNoOverflow(eliminated.host, "eliminated 844x390");
    await eliminated.host.screenshot({
      path: "D:/app/HakoOnna-digital/dangerous-eliminated-844x390.png",
      fullPage: true,
    });
    } finally {
      await closeScenario(eliminated);
    }
  }

  if (wants("hako-end")) {
    const hakoEnd = await createScenario(browser, "hako-end");
    try {
      const endButton = hakoEnd.hako.getByRole("button", {
        name: "结束箱女回合并重置杂音",
      });
      await endButton.waitFor();
      assert.equal(await endButton.isDisabled(), false);
      await endButton.click();
      try {
        await endButton.waitFor({ state: "detached", timeout: 5_000 });
      } catch {
        throw new Error(
          `Hako end did not complete. Body:\n${await hakoEnd.hako
            .locator("body")
            .innerText()}`,
        );
      }
      assert.equal(
        await hakoEnd.hako
          .getByText("你的 Hakobito 已被危险物品消除")
          .count(),
        0,
      );
      await hakoEnd.host.reload();
      await hakoEnd.host.waitForLoadState("networkidle");
      await hakoEnd.host
        .getByRole("heading", {
          name: "你的 Hakobito 已被危险物品消除",
        })
        .waitFor();
    } finally {
      await closeScenario(hakoEnd);
    }
  }

  console.log(
    JSON.stringify(
      {
        scenarios: [
          "single",
          "multiple",
          "mixed-wrong",
          "mixed-correct",
          "empty",
          "same-room",
          "p06",
          "p07",
          "eliminated",
          "hako-end",
        ].filter(wants),
        viewports: ["390x844", "844x390"],
        result: "passed",
      },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}
