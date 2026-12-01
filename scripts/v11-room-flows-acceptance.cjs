const assert = require("node:assert/strict");
const { chromium } = require("playwright");

const APP_URL = "http://127.0.0.1:5173";
const mode = process.env.HAKO_V11_ROOM_CASE ?? "free";
const roomCode = mode === "p04" ? "VXPQ74" : "VXFR34";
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

async function flipNoise(page, index) {
  await page.locator(".noise-card").nth(index).click();
  await page.getByRole("button", { name: "翻开", exact: true }).click();
  await page.waitForTimeout(350);
}

async function startRoom(browser) {
  const host = await openPage(browser);
  await host.locator("#display-name").fill("房间流访客");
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
  return { host, guests };
}

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: chrome,
  });
  const { host, guests } = await startRoom(browser);

  if (mode === "free") {
    await flipNoise(host, 0);
    const panel = host.locator(".free-actions-panel");
    await panel.waitFor();
    await panel
      .getByRole("button", { name: "丢弃到空 Shadow", exact: true })
      .click();
    await panel
      .locator(".free-action-tile")
      .filter({ hasText: "Combination 1" })
      .click();
    await panel
      .locator(".free-action-choice")
      .filter({ hasText: "INSIDE THE SUITCASE" })
      .click();
    await panel
      .getByRole("button", { name: "确认面朝下丢弃", exact: true })
      .click();
    await panel.locator(".free-action-result").waitFor();
    assert.match(await panel.locator(".free-action-result").innerText(), /主动作/);
    await host.screenshot({
      path: "D:/app/HakoOnna-digital/v11-free-discard.png",
      fullPage: true,
    });
  } else {
    const passSequence = [
      [host, 0],
      [guests[0], 1],
      [guests[1], 2],
      [host, 3],
      [guests[0], 4],
    ];
    for (const [page, position] of passSequence) {
      await page.locator(".noise-card").nth(position).click();
      await page.getByRole("button", { name: "取走并跳过", exact: true }).click();
      await page.waitForTimeout(350);
    }
    const hako = guests[2];
    await hako.getByRole("button", { name: "跳过 Scream", exact: true }).click();
    await hako
      .getByRole("button", { name: "设置到左槽", exact: true })
      .click();
    await hako.getByRole("button", { name: "激活 Power", exact: true }).click();
    const p04 = hako.locator(".p04-panel");
    await p04.waitFor();
    await p04
      .getByRole("button")
      .filter({ hasText: "1F Hall" })
      .click();
    await p04.getByText("INSIDE THE SUITCASE").waitFor();
    assert.equal(await guests[0].locator(".p04-panel").count(), 0);
    assert.equal(await guests[1].locator(".p04-panel").count(), 0);
    await hako.screenshot({
      path: "D:/app/HakoOnna-digital/v11-p04-preview.png",
      fullPage: true,
    });
  }

  console.log(JSON.stringify({ mode, passed: true }));
  await browser.close();
})();
