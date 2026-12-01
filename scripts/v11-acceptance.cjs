const assert = require("node:assert/strict");
const { chromium } = require("playwright");

const APP_URL = "http://127.0.0.1:5173";
const ROOM_CODE = "VXBOX2";
const CHROME =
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
  page.on("response", (response) => {
    if (
      response.status() >= 400 &&
      !response.url().endsWith("/favicon.ico")
    ) {
      errors.push(`${response.status()} ${response.url()}`);
    }
  });
  await page.goto(APP_URL);
  await page.waitForLoadState("networkidle");
  return { context, page, errors };
}

async function createFourPlayerRoom(browser) {
  const hostSession = await openPage(browser);
  await hostSession.page.locator("#display-name").fill("访客甲");
  await hostSession.page
    .getByRole("button", { name: "创建私人房间" })
    .click();
  await hostSession.page.waitForTimeout(400);

  const guests = [];
  for (const name of ["访客乙", "访客丙", "箱女"]) {
    const session = await openPage(browser);
    await session.page.locator("#display-name").fill(name);
    await session.page.getByLabel("六位房间码").fill(ROOM_CODE);
    await session.page.getByRole("button", { name: "加入", exact: true }).click();
    await session.page.waitForTimeout(250);
    guests.push(session);
  }
  await hostSession.page
    .getByRole("button", { name: "开始游戏" })
    .click();
  await hostSession.page.waitForTimeout(800);
  return { host: hostSession, guests };
}

async function flipNoise(page) {
  const card = page
    .locator("button:not([disabled])")
    .filter({ hasText: "NOISE" })
    .first();
  await card.click();
  await page.getByRole("button", { name: "翻开", exact: true }).click();
  await page.waitForTimeout(500);
}

async function declineInterrupt(hako) {
  await hako.getByRole("button", { name: "不中断", exact: true }).click();
  await hako.waitForTimeout(350);
}

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: CHROME,
  });
  const { host, guests } = await createFourPlayerRoom(browser);
  const hostPage = host.page;
  const secondPage = guests[0].page;
  const thirdPage = guests[1].page;
  const hakoPage = guests[2].page;

  await flipNoise(hostPage);
  assert.match(await hostPage.locator("body").innerText(), /V11.*Suitcase/s);
  await hostPage.getByRole("button", { name: /V11.*Suitcase/ }).click();
  await hostPage
    .getByRole("button", { name: "声明使用物品", exact: true })
    .click();
  await hostPage.waitForTimeout(450);
  assert.match(await hostPage.locator("body").innerText(), /声明使用 Suitcase/);
  await declineInterrupt(hakoPage);
  await hostPage
    .getByRole("button", { name: "执行已声明行动", exact: true })
    .click();
  await hostPage.waitForTimeout(700);

  for (const page of [hostPage, secondPage, hakoPage]) {
    assert.equal(
      await page.locator("button.map-shadow-marker.suitcase").count(),
      1,
    );
  }
  assert.equal(await hostPage.locator(".suitcase-public-state").count(), 1);
  assert.equal(await secondPage.locator(".suitcase-public-state").count(), 1);
  const publicText = await secondPage.locator("body").innerText();
  assert.match(publicText, /Suitcase/);
  assert.match(publicText, /额外 Shadow/);
  assert.equal(publicText.includes("ST-EMPTY-"), false);
  assert.equal((await hostPage.locator("body").innerText()).includes("ST-EMPTY-"), false);
  assert.equal(
    await hostPage.getByRole("button", { name: /V11.*Suitcase/ }).count(),
    0,
  );
  await hostPage.screenshot({
    path: "D:/app/HakoOnna-digital/v11-accepted-desktop.png",
    fullPage: true,
  });

  await hostPage
    .getByRole("button", { name: "结束访客回合", exact: true })
    .click();
  await hostPage.waitForTimeout(450);
  await flipNoise(secondPage);
  await secondPage.locator("button.map-shadow-marker.suitcase").click();
  await secondPage.getByRole("button", { name: "声明行动", exact: true }).click();
  await secondPage.waitForTimeout(350);
  await declineInterrupt(hakoPage);
  await secondPage
    .getByRole("button", { name: "执行已声明行动", exact: true })
    .click();
  await secondPage.waitForTimeout(600);
  assert.equal(
    await secondPage.locator("button.map-shadow-marker.suitcase").count(),
    1,
  );

  await secondPage.reload();
  await secondPage.waitForLoadState("networkidle");
  assert.equal(
    await secondPage.locator("button.map-shadow-marker.suitcase").count(),
    1,
  );
  assert.equal(await secondPage.locator(".suitcase-public-state").count(), 1);

  await secondPage.setViewportSize({ width: 390, height: 844 });
  await secondPage
    .getByRole("button", { name: "结束访客回合", exact: true })
    .click();
  await secondPage.waitForTimeout(350);
  await thirdPage.setViewportSize({ width: 390, height: 844 });
  await flipNoise(thirdPage);
  await secondPage.waitForTimeout(250);
  const portrait = await thirdPage.evaluate(() => ({
    innerWidth: window.innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
  }));
  assert.ok(portrait.scrollWidth <= portrait.innerWidth);
  await thirdPage.locator("button.map-shadow-marker.suitcase").click();
  await thirdPage.screenshot({
    path: "D:/app/HakoOnna-digital/v11-mobile-390x844.png",
    fullPage: true,
  });

  await thirdPage.setViewportSize({ width: 844, height: 390 });
  await thirdPage.waitForTimeout(250);
  const landscape = await thirdPage.evaluate(() => ({
    innerWidth: window.innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
  }));
  assert.ok(landscape.scrollWidth <= landscape.innerWidth);
  await thirdPage.locator("button.map-shadow-marker.suitcase").click();
  await thirdPage.screenshot({
    path: "D:/app/HakoOnna-digital/v11-mobile-844x390.png",
    fullPage: true,
  });

  const allErrors = [...host.errors, ...guests.flatMap((guest) => guest.errors)];
  assert.deepEqual(allErrors, []);
  console.log(
    JSON.stringify(
      {
        suitcasePublic: true,
        visitorPeek: true,
        reconnect: true,
        portrait,
        landscape,
        consoleErrors: allErrors.length,
      },
      null,
      2,
    ),
  );
  await browser.close();
})();
