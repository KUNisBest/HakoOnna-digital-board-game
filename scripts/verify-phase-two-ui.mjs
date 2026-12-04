import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require(
  "C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1112-737-0_26.1112.737.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/playwright",
);

const base =
  process.env.HAKO_TEST_CLIENT_URL ?? "http://127.0.0.1:5178";
const screenshotDir =
  process.env.HAKO_PHASE_TWO_SCREENSHOTS ??
  join(process.cwd(), "artifacts", "phase-two");
mkdirSync(screenshotDir, { recursive: true });

async function screenshot(page, name) {
  await page.screenshot({
    path: join(screenshotDir, name),
    fullPage: false,
  });
}

async function createRoom(page, name) {
  await page.goto(base);
  await page.waitForLoadState("networkidle");
  await page.getByLabel("你的称呼").fill(name);
  await page.getByRole("button", { name: "创建私人房间" }).click();
  await page.waitForFunction(
    () =>
      Boolean(document.querySelector(".error-banner")) ||
      document.body.innerText.includes("邀请同伴"),
    undefined,
    { timeout: 15_000 },
  );
  if ((await page.locator(".error-banner").count()) > 0) {
    throw new Error(
      `Create room failed: ${await page.locator(".error-banner").innerText()}`,
    );
  }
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

async function assertNoHorizontalOverflow(page, label) {
  const result = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    return {
      overflow:
        document.documentElement.scrollWidth > width + 1,
      offenders: [...document.querySelectorAll("body *")]
        .filter((element) => {
          const rect = element.getBoundingClientRect();
          return rect.right > width + 1 || rect.left < -1;
        })
        .slice(0, 10)
        .map((element) => ({
          tag: element.tagName,
          className:
            typeof element.className === "string"
              ? element.className
              : "",
          left: Math.round(element.getBoundingClientRect().left),
          right: Math.round(element.getBoundingClientRect().right),
        })),
    };
  });
  if (result.overflow) {
    throw new Error(
      `${label} has horizontal overflow\n${JSON.stringify(result.offenders, null, 2)}`,
    );
  }
}

async function assertEyeBackFillsMarker(page, label) {
  const result = await page.evaluate(() => {
    const images = [...document.querySelectorAll(".map-shadow-back-image")];
    return images.map((image) => {
      const parent = image.parentElement?.getBoundingClientRect();
      const rect = image.getBoundingClientRect();
      const style = getComputedStyle(image);
      return {
        src: image.getAttribute("src"),
        naturalWidth: image.naturalWidth,
        naturalHeight: image.naturalHeight,
        objectFit: style.objectFit,
        widthGap: parent ? parent.width - rect.width : 999,
        heightGap: parent ? parent.height - rect.height : 999,
      };
    });
  });
  if (result.length === 0) {
    throw new Error(`${label} did not render any face-down Shadow`);
  }
  for (const image of result) {
    if (
      !image.src?.includes("STORY-TILE-BACK-OFFICIAL-EYE") ||
      image.naturalWidth !== 1440 ||
      image.naturalHeight !== 1440 ||
      image.objectFit !== "cover" ||
      image.widthGap > 2 ||
      image.heightGap > 2
    ) {
      throw new Error(
        `${label} eye back did not fill its marker: ${JSON.stringify(image)}`,
      );
    }
  }
}

const browser = await chromium.launch({
  headless: true,
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
const errors = [];

try {
  const contexts = await Promise.all(
    Array.from({ length: 3 }, () =>
      browser.newContext({ viewport: { width: 1280, height: 900 } }),
    ),
  );
  const [visitor, other, hako] = await Promise.all(
    contexts.map((context) => context.newPage()),
  );
  for (const page of [visitor, other, hako]) {
    page.on("console", (message) => {
      if (message.type() === "error") {
        errors.push(`${message.text()} (${message.location().url})`);
      }
    });
    page.on("pageerror", (error) => errors.push(error.message));
  }

  const roomCode = await createRoom(visitor, "访客甲");
  await joinRoom(other, roomCode, "访客乙");
  await joinRoom(hako, roomCode, "箱女");
  await visitor.getByRole("button", { name: "开始游戏" }).click();
  await visitor.getByText("访客 · 杂音").waitFor();

  await visitor.locator(".noise-card.face-down").first().click();
  await visitor.getByRole("button", { name: "翻开", exact: true }).click();
  await visitor.getByText("访客 · 主动作").waitFor();
  await visitor.locator(".map-room-zone.move-target").first().click();
  await visitor.getByRole("button", { name: "声明行动" }).click();

  await visitor
    .getByRole("heading", { name: "声明行动尚未结算" })
    .waitFor();
  if (
    (await visitor.getByText("等待箱女决定是否中断").count()) > 0 ||
    (await hako.getByRole("button", { name: "不中断", exact: true }).count()) >
      0
  ) {
    throw new Error("A no-interrupt declaration still opened a visible window.");
  }
  if (
    !(await visitor
      .getByRole("button", { name: "执行已声明行动" })
      .isVisible())
  ) {
    throw new Error("The auto-skipped action did not expose resolve.");
  }
  if (
    !(await visitor
      .locator(".log-panel")
      .innerText()).includes("没有适用于当前行动的中断 Power")
  ) {
    throw new Error("The auto-skip log entry is missing.");
  }
  await assertNoHorizontalOverflow(visitor, "1280x900 auto-skip");
  await screenshot(visitor, "phase-two-auto-skip-1280x900.png");

  await visitor
    .getByRole("button", { name: "执行已声明行动" })
    .click();
  await visitor
    .getByRole("button", { name: "结束访客回合", exact: true })
    .click();
  await other.getByText("访客 · 杂音").waitFor();
  await other.locator(".noise-card.face-down").first().click();
  await other.getByRole("button", { name: "翻开", exact: true }).click();
  await other.getByText("访客 · 主动作").waitFor();
  await other
    .getByRole("button", { name: "结束访客回合", exact: true })
    .click();

  await visitor.getByText("访客 · 杂音").waitFor();
  await visitor.locator(".noise-card.face-down").first().click();
  await visitor.getByRole("button", { name: "翻开", exact: true }).click();
  await visitor.waitForFunction(
    () =>
      document.body.innerText.includes("箱女回合") ||
      document.body.innerText.includes("访客 · 主动作"),
  );
  if (
    (await visitor.locator(".turn-heading").innerText()).includes(
      "访客 · 主动作",
    )
  ) {
    await visitor
      .getByRole("button", { name: "结束访客回合", exact: true })
      .click();
  }
  await hako.getByText("箱女回合").waitFor();
  const screamButton = hako.getByRole("button", {
    name: "Scream 并抽 Power",
  });
  if ((await screamButton.count()) === 0) {
    await screenshot(hako, "phase-two-pre-scream-debug.png");
    throw new Error(
      `Scream control is missing:\n${await hako.locator(".table-stage").innerText()}`,
    );
  }
  await screamButton.click();
  const banners = await Promise.all(
    [visitor, other, hako].map((page) =>
      page.locator(".scream-event-banner").innerText(),
    ),
  );
  if (
    banners.some(
      (banner) =>
        !banner.includes("SCREAM") ||
        !banner.includes("2F Hall") ||
        !banner.includes("箱女发出了声音"),
    ) ||
    new Set(banners).size !== 1
  ) {
    throw new Error(`Scream banners differ: ${JSON.stringify(banners)}`);
  }
  for (const page of [visitor, other, hako]) {
    await page
      .locator('.scream-event-banner[role="status"]')
      .waitFor();
    if (
      await page
        .locator(".scream-event-banner")
        .evaluate((element) =>
          /Shadow|hakoShadowId|LOCATION/.test(
            element.getAttribute("aria-label") ?? "",
          ),
        )
    ) {
      throw new Error("Scream banner exposed a private target.");
    }
    await page.locator(".map-room-zone.scream-room").waitFor();
    const highlightedRoom = await page
      .locator(".map-room-zone.scream-room")
      .innerText();
    if (!highlightedRoom.includes("2F Hall")) {
      throw new Error("Scream map highlight named the wrong room.");
    }
    await assertEyeBackFillsMarker(page, "1280x900 Scream");
  }
  if (
    (await visitor.locator(".hako-console").count()) > 0 ||
    (await other.locator(".hako-console").count()) > 0
  ) {
    throw new Error("A visitor received Hako's private console.");
  }

  await visitor.emulateMedia({ reducedMotion: "reduce" });
  const reducedAnimation = await visitor
    .locator(".scream-event-banner")
    .evaluate((element) => getComputedStyle(element).animationDuration);
  if (
    !["0.01ms", "0s", "1e-05s"].includes(reducedAnimation)
  ) {
    throw new Error(
      `Scream animation ignored reduced motion: ${reducedAnimation}`,
    );
  }
  await visitor.emulateMedia({ reducedMotion: "no-preference" });

  await Promise.all([
    hako.setViewportSize({ width: 1280, height: 900 }),
    visitor.setViewportSize({ width: 390, height: 844 }),
    other.setViewportSize({ width: 844, height: 390 }),
  ]);
  await hako.waitForTimeout(700);
  await assertNoHorizontalOverflow(hako, "1280x900 Scream");
  await assertNoHorizontalOverflow(visitor, "390x844 Scream");
  await assertNoHorizontalOverflow(other, "844x390 Scream");
  await assertEyeBackFillsMarker(visitor, "390x844 Scream");
  await assertEyeBackFillsMarker(other, "844x390 Scream");
  await screenshot(hako, "phase-two-scream-1280x900.png");
  await screenshot(visitor, "phase-two-scream-390x844.png");
  await screenshot(other, "phase-two-scream-844x390.png");
  await hako.locator(".map-board").scrollIntoViewIfNeeded();
  await visitor.locator(".map-board").scrollIntoViewIfNeeded();
  await hako.waitForTimeout(200);
  await screenshot(hako, "phase-two-eye-back-1280x900.png");
  await screenshot(visitor, "phase-two-eye-back-390x844.png");

  if (errors.length > 0) {
    throw new Error(`browser console errors:\n${errors.join("\n")}`);
  }
  console.log(
    `Phase-two browser acceptance passed; screenshots: ${screenshotDir}`,
  );
} finally {
  await browser.close();
}
