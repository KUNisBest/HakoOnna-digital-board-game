const assert = require("node:assert/strict");
const { chromium } = require(
  process.env.HAKO_PLAYWRIGHT_MODULE ?? "playwright",
);

const APP_URL = process.env.HAKO_APP_URL ?? "http://127.0.0.1:5173";
const mode = process.env.HAKO_STRANGE_MODE ?? "default";
const roomCode = process.env.HAKO_ACCEPTANCE_ROOM ?? "STRCHM";
const chrome =
  "C:/Program Files/Google/Chrome/Application/chrome.exe";

async function openPage(browser, viewport = { width: 1280, height: 900 }) {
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
  await page.goto(APP_URL);
  await page.waitForLoadState("networkidle");
  return { context, page, errors };
}

async function createFourPlayerRoom(browser) {
  const host = await openPage(browser);
  await host.page.locator("#display-name").fill("护符访客");
  await host.page
    .getByRole("button", { name: "创建私人房间" })
    .click();
  await host.page.waitForTimeout(350);
  const guests = [];
  for (const name of ["旁观访客", "第三访客", "箱女"]) {
    const session = await openPage(browser);
    await session.page.locator("#display-name").fill(name);
    await session.page.getByLabel("六位房间码").fill(roomCode);
    await session.page
      .getByRole("button", { name: "加入", exact: true })
      .click();
    await session.page.waitForTimeout(250);
    const guestText = await session.page.locator("body").innerText();
    if (!guestText.includes(roomCode)) {
      throw new Error(
        `${name} did not join ${roomCode}: ${guestText.slice(0, 500)} | HOST: ${
          (await host.page.locator("body").innerText()).slice(0, 500)
        }`,
      );
    }
    guests.push(session);
  }
  const startButton = host.page.getByRole("button", {
    name: "开始游戏",
  });
  if ((await startButton.count()) === 0) {
    throw new Error(
      `Host lobby did not expose start: ${(
        await host.page.locator("body").innerText()
      ).slice(0, 900)}`,
    );
  }
  await startButton.click();
  await host.page.waitForTimeout(750);
  return { host, guests };
}

async function enterMainAction(page) {
  await page
    .locator("button:not([disabled])")
    .filter({ hasText: "NOISE" })
    .first()
    .click();
  await page.getByRole("button", { name: "翻开", exact: true }).click();
  await page.waitForTimeout(450);
}

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: chrome,
  });
  const { host, guests } = await createFourPlayerRoom(browser);
  const hostPage = host.page;
  const secondPage = guests[0].page;
  const hakoPage = guests[2].page;

  await enterMainAction(hostPage);
  assert.match(await hostPage.locator("body").innerText(), /Strange Charm/);
  await hostPage
    .getByRole("button", { name: /左侧 Set Power/ })
    .click();
  await hostPage
    .getByRole("button", { name: "确认移出游戏", exact: true })
    .click();
  await hostPage.waitForTimeout(700);

  const hostText = await hostPage.locator("body").innerText();
  assert.match(hostText, /STRANGE CHARM · PUBLIC RESULT/);
  assert.match(hostText, /Strange Charm/);
  assert.equal(hostText.includes("ST-ITEM-07"), false);
  assert.equal(hostText.includes("P03"), false);
  assert.equal(hostText.includes("P09"), false);
  assert.equal(
    await hostPage
      .getByRole("button", { name: "不中断", exact: true })
      .count(),
    0,
  );
  assert.equal(
    await hostPage
      .getByRole("button", { name: /使用 Open This/ })
      .count(),
    0,
  );
  assert.equal(
    await hostPage
      .getByRole("button", { name: /V11.*Suitcase/ })
      .count(),
    0,
  );

  const secondText = await secondPage.locator("body").innerText();
  assert.match(secondText, /STRANGE CHARM · PUBLIC RESULT/);
  assert.equal(secondText.includes("P03"), false);
  assert.equal(secondText.includes("P09"), false);

  const hakoText = await hakoPage.locator("body").innerText();
  if (mode === "default") {
    assert.match(hakoText, /HAKO ONNA ONLY · 被移出的 Power/);
    assert.match(hakoText, /Locked Door/);
  }
  assert.equal(
    await hakoPage
      .getByRole("button", { name: "不中断", exact: true })
      .count(),
    0,
  );
  assert.equal(
    await hakoPage
      .getByRole("button", { name: /使用 Open This/ })
      .count(),
    0,
  );

  if (mode === "death") {
    assert.match(hostText, /Hakobito/);
    assert.match(hostText, /同房/);
    assert.equal(hostText.includes("HAKO ONNA ONLY · 被移出的 Power"), false);
  } else {
    assert.equal(
      await hostPage
        .getByRole("button", { name: "结束访客回合", exact: true })
        .count(),
      1,
    );
  }

  await hostPage.reload();
  await hostPage.waitForLoadState("networkidle");
  const restoredText = await hostPage.locator("body").innerText();
  assert.match(restoredText, /STRANGE CHARM · PUBLIC RESULT/);
  if (mode === "death") {
    assert.match(restoredText, /Hakobito/);
  } else {
    assert.match(restoredText, /主动作已完成/);
  }

  await hostPage.setViewportSize({ width: 390, height: 844 });
  await hostPage.waitForTimeout(250);
  const portrait = await hostPage.evaluate(() => ({
    innerWidth: window.innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
  }));
  assert.ok(portrait.scrollWidth <= portrait.innerWidth);
  await hostPage.screenshot({
    path:
      mode === "default"
        ? "D:/app/HakoOnna-digital/strange-charm-390x844.png"
        : `D:/app/HakoOnna-digital/strange-charm-${mode}.png`,
    fullPage: true,
  });

  await hostPage.setViewportSize({ width: 844, height: 390 });
  await hostPage.waitForTimeout(250);
  const landscape = await hostPage.evaluate(() => ({
    innerWidth: window.innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
  }));
  assert.ok(landscape.scrollWidth <= landscape.innerWidth);
  await hostPage.screenshot({
    path:
      mode === "default"
        ? "D:/app/HakoOnna-digital/strange-charm-844x390.png"
        : `D:/app/HakoOnna-digital/strange-charm-${mode}-landscape.png`,
    fullPage: true,
  });

  const errors = [
    ...host.errors,
    ...guests.flatMap((guest) => guest.errors),
  ];
  assert.deepEqual(errors, []);
  console.log(
    JSON.stringify(
      {
        mode,
        publicResult: true,
        hakoPrivatePower: mode === "default",
        noInterruptWindow: true,
        reconnect: true,
        portrait,
        landscape,
        consoleErrors: errors.length,
      },
      null,
      2,
    ),
  );
  await browser.close();
})();
