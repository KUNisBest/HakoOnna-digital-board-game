const assert = require("node:assert/strict");
const { chromium } = require("playwright");

const APP_URL = "http://127.0.0.1:5173";
const mode = process.env.HAKO_V11_BROWSER_CASE ?? "death";
const roomCode = mode === "p07" ? "VXPQ73" : "VXDST2";
const chrome =
  "C:/Program Files/Google/Chrome/Application/chrome.exe";

async function openPage(browser) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
  });
  const page = await context.newPage();
  await page.goto(APP_URL);
  await page.waitForLoadState("networkidle");
  return page;
}

async function startRoom(browser) {
  const host = await openPage(browser);
  await host.locator("#display-name").fill("边缘访客");
  await host.getByRole("button", { name: "创建私人房间" }).click();
  await host.waitForTimeout(300);
  const guests = [];
  for (const name of ["访客乙", "访客丙", "箱女"]) {
    const page = await openPage(browser);
    await page.locator("#display-name").fill(name);
    await page.getByLabel("六位房间码").fill(roomCode);
    await page.getByRole("button", { name: "加入", exact: true }).click();
    await page.waitForTimeout(250);
    guests.push(page);
  }
  await host.getByRole("button", { name: "开始游戏" }).click();
  await host.waitForTimeout(700);
  await host
    .locator("button:not([disabled])")
    .filter({ hasText: "NOISE" })
    .first()
    .click();
  await host.getByRole("button", { name: "翻开", exact: true }).click();
  await host.waitForTimeout(450);
  await host.getByRole("button", { name: /V11.*Suitcase/ }).click();
  await host
    .getByRole("button", { name: "声明使用物品", exact: true })
    .click();
  await host.waitForTimeout(600);
  return { host, guests };
}

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: chrome,
  });
  const { host, guests } = await startRoom(browser);
  const hako = guests[2];

  if (mode === "death") {
    assert.match(await host.locator("body").innerText(), /Hakobito/);
    assert.equal(
      await hako.locator("button.map-shadow-marker.suitcase").count(),
      0,
    );
    assert.equal(
      await hako.getByRole("button", { name: "不中断", exact: true }).count(),
      0,
    );
    await host.screenshot({
      path: "D:/app/HakoOnna-digital/v11-same-room-death.png",
      fullPage: true,
    });
  } else {
    await hako
      .getByRole("button", { name: "使用 I Want Her", exact: true })
      .click();
    await hako.getByRole("dialog", { name: "I Want Her 抢取方式" }).waitFor();
    assert.match(await hako.locator("body").innerText(), /V11\s*Suitcase/);
    await hako
      .getByRole("button", { name: "确认使用 I Want Her", exact: true })
      .click();
    await hako.waitForTimeout(600);
    assert.equal(
      await hako.locator("button.map-shadow-marker.suitcase").count(),
      0,
    );
    assert.match(await host.locator("body").innerText(), /原行动取消|原声明行动不会继续/);
    await hako.screenshot({
      path: "D:/app/HakoOnna-digital/v11-p07-cancelled.png",
      fullPage: true,
    });
  }

  console.log(
    JSON.stringify({
      mode,
      death: mode === "death",
      p07Cancelled: mode === "p07",
      noSuitcaseShadow: true,
    }),
  );
  await browser.close();
})();
