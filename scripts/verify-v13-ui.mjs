import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require(
  "C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1112-737-0_26.1112.737.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/playwright",
);

const base =
  process.env.HAKO_TEST_CLIENT_URL ?? "http://127.0.0.1:5173";
const scenario = process.env.HAKO_V13_SCENARIO ?? "diary";
const roomCode =
  scenario === "p07"
    ? "VGPQ73"
    : scenario === "death"
      ? "VGDTH2"
      : scenario === "empty"
        ? "VGEMPT"
        : scenario === "nondiary"
          ? "VGLENS"
          : "VGBOX2";

async function openPage(browser) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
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

async function createRoom(page, name) {
  await page.getByLabel("你的称呼").fill(name);
  await page.getByRole("button", { name: "创建私人房间" }).click();
  try {
    await page.getByText("邀请同伴").waitFor({ timeout: 10000 });
  } catch {
    throw new Error(
      `Could not create V13 room:\n${await page.locator("body").innerText()}`,
    );
  }
  assert.equal(await page.locator(".room-code").innerText(), roomCode);
}

async function joinRoom(page, name) {
  await page.getByLabel("你的称呼").fill(name);
  await page.getByLabel("六位房间码").fill(roomCode);
  await page
    .getByRole("button", { name: "加入", exact: true })
    .click();
  await page.getByText("等待者").waitFor();
}

async function setupFourPlayers(browser) {
  const sessions = await Promise.all(
    Array.from({ length: 4 }, () => openPage(browser)),
  );
  const [host, second, third, hako] = sessions;
  await createRoom(host.page, "眼镜访客");
  await joinRoom(second.page, "第二名访客");
  await joinRoom(third.page, "第三名访客");
  await joinRoom(hako.page, "箱女");
  await host.page.getByRole("button", { name: "开始游戏" }).click();
  try {
    await host.page.getByText("访客 · 杂音").waitFor({ timeout: 10000 });
  } catch {
    throw new Error(
      `Could not start V13 fixture:\n${await host.page.locator("body").innerText()}`,
    );
  }
  return { sessions, host: host.page, second: second.page, third: third.page, hako: hako.page };
}

async function enterMainAction(page) {
  await page.locator(".noise-card.face-down").first().click();
  await page.getByRole("button", { name: "翻开", exact: true }).click();
  await page.getByText("访客 · 主动作").waitFor();
}

async function selectPeekAndGoggles(page) {
  await page.locator("button.map-shadow-marker:not([disabled])").first().click();
  const choice = page.locator(".peek-goggles-choice");
  await choice.waitFor();
  await choice
    .getByRole("button", { name: "本次不使用 V13" })
    .click();
  await choice
    .getByRole("button", { name: /已选择：使用并翻为背面/ })
    .waitFor();
  await page.getByRole("button", { name: "声明行动" }).click();
}

async function declineInterrupt(hako) {
  await hako.getByRole("button", { name: "不中断", exact: true }).click();
}

async function resolveDeclared(page) {
  await page.getByRole("button", { name: "执行已声明行动" }).click();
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

async function assertPublicFacedown(pages) {
  for (const page of pages) {
    const panel = page.locator(".infrared-status-panel");
    await panel.waitFor();
    await panel.getByText(/背面朝上/).waitFor();
  }
}

const browser = await chromium.launch({
  headless: true,
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
});

try {
  const { sessions, host, second, third, hako } =
    await setupFourPlayers(browser);

  if (scenario === "p07") {
    await enterMainAction(host);
    await selectPeekAndGoggles(host);
    await hako
      .getByRole("button", { name: "使用 I Want Her" })
      .click();
    const sheet = hako.getByRole("dialog", {
      name: "I Want Her 抢取方式",
    });
    await sheet
      .locator(".p07-card-options button")
      .filter({ hasText: "V13" })
      .click();
    await sheet
      .getByRole("button", { name: "确认使用 I Want Her" })
      .click();
    await host.locator(".p07-result-panel").waitFor();
    assert.equal(await host.locator(".infrared-reward-panel").count(), 0);
    const hakoStatus = hako.locator(".infrared-status-panel");
    await hakoStatus.getByText(/箱女 · 正面朝上/).waitFor();
    await hakoStatus.getByText(/STOLEN ITEMS/).waitFor();
    await host.locator(".infrared-status-panel").getByText(/箱女 · 正面朝上/).waitFor();
    assert.equal(await second.locator(".infrared-status-panel").count(), 0);
    assert.equal(await third.locator(".infrared-status-panel").count(), 0);
    assert.equal(
      (await host.locator("body").innerText()).includes("Diary Page 3"),
      false,
    );
    const portrait = await assertNoOverflow(host, "V13 P07 390x844");
    await host.setViewportSize({ width: 844, height: 390 });
    const landscape = await assertNoOverflow(host, "V13 P07 844x390");
    console.log(
      JSON.stringify({ scenario, portrait, landscape }, null, 2),
    );
  } else if (scenario === "death") {
    await enterMainAction(host);
    await selectPeekAndGoggles(host);
    await declineInterrupt(hako);
    await resolveDeclared(host);
    await host.getByText("Hakobito · 你", { exact: true }).waitFor();
    assert.equal(await host.locator(".infrared-reward-panel").count(), 0);
    assert.equal(await host.locator(".infrared-status-panel").count(), 0);
    const settlement = await host
      .locator(".peek-settlement-summary")
      .innerText();
    assert.match(settlement, /Diary 已解锁/);
    assert.match(settlement, /发现敌人/);
    const portrait = await assertNoOverflow(host, "V13 death 390x844");
    await host.setViewportSize({ width: 844, height: 390 });
    const landscape = await assertNoOverflow(host, "V13 death 844x390");
    console.log(
      JSON.stringify({ scenario, portrait, landscape }, null, 2),
    );
  } else {
    await enterMainAction(host);
    await selectPeekAndGoggles(host);
    await declineInterrupt(hako);
    await resolveDeclared(host);
    await assertPublicFacedown([host, second, third, hako]);

    if (scenario === "diary") {
      const reward = host.locator(".infrared-reward-panel");
      await reward.waitFor();
      await reward
        .locator(".infrared-reward-grid button")
        .filter({ hasText: "V01" })
        .click();
      await reward.getByRole("button", { name: "取得所选卡" }).click();
      await reward.waitFor({ state: "detached" });
      for (const page of [second, third, hako]) {
        assert.equal(await page.locator(".infrared-reward-panel").count(), 0);
        const html = await page.content();
        assert.equal(html.includes("V04"), false);
      }
      await host.reload();
      await host.waitForLoadState("networkidle");
      await host.locator(".infrared-status-panel").getByText(/背面朝上/).waitFor();
      assert.equal(await host.locator(".infrared-reward-panel").count(), 0);
      await host.screenshot({
        path: "D:/app/HakoOnna-digital/v13-390x844.png",
        fullPage: true,
      });
      const portrait = await assertNoOverflow(host, "V13 diary 390x844");
      await host.setViewportSize({ width: 844, height: 390 });
      const landscape = await assertNoOverflow(host, "V13 diary 844x390");
      await host.screenshot({
        path: "D:/app/HakoOnna-digital/v13-844x390.png",
        fullPage: true,
      });
      console.log(
        JSON.stringify(
          {
            scenario,
            publicFacedown: true,
            rewardPrivate: true,
            reconnect: true,
            portrait,
            landscape,
          },
          null,
          2,
        ),
      );
    } else {
      assert.equal(await host.locator(".infrared-reward-panel").count(), 0);
      const portrait = await assertNoOverflow(
        host,
        `V13 ${scenario} 390x844`,
      );
      await host.setViewportSize({ width: 844, height: 390 });
      const landscape = await assertNoOverflow(
        host,
        `V13 ${scenario} 844x390`,
      );
      console.log(
        JSON.stringify(
          {
            scenario,
            noReward: true,
            publicFacedown: true,
            portrait,
            landscape,
          },
          null,
          2,
        ),
      );
    }
  }

  const allErrors = sessions.flatMap((session) => session.errors);
  assert.deepEqual(allErrors, []);
  await Promise.all(
    sessions.map((session) => session.context.close()),
  );
} finally {
  await browser.close();
}
