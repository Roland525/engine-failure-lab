import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? "/usr/bin/chromium",
  args: [
    "--no-sandbox",
    "--enable-unsafe-swiftshader",
    "--use-angle=swiftshader",
    "--disable-dev-shm-usage",
  ],
});
const page = await browser.newPage({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  deviceScaleFactor: 1,
});
page.setDefaultTimeout(60000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});
async function fitsScreen() {
  const size = await page.evaluate(() => ({
    w: innerWidth,
    h: innerHeight,
    sw: document.documentElement.scrollWidth,
    sh: document.documentElement.scrollHeight,
  }));
  assert(size.sw <= size.w + 1, `horizontal overflow ${JSON.stringify(size)}`);
  assert(
    size.sh <= size.h + 1,
    `mobile app should fit the viewport ${JSON.stringify(size)}`,
  );
}
async function reachable(selector, min = 44) {
  const box = await page.locator(selector).boundingBox();
  const viewport = page.viewportSize();
  assert(
    box && box.width >= min && box.height >= min,
    `${selector} should have a ${min}px touch target: ${JSON.stringify(box)}`,
  );
  assert(
    box.y >= 0 &&
      box.y + box.height <= viewport.height &&
      box.x >= 0 &&
      box.x + box.width <= viewport.width + 1,
    `${selector} must stay on screen`,
  );
}
try {
  await page.goto("http://localhost:5173", { waitUntil: "networkidle" });
  await page.locator("[data-action=settings]").click();
  await page.locator("#quality").selectOption("1");
  await page.locator("[data-action=close-modal]").click();
  await fitsScreen();
  console.log("Mobile viewport fits.");
  await reachable("#mobile-start");
  await reachable("#mobile-throttle");
  await page.locator("#mobile-start").tap();
  await page.waitForFunction(
    () => document.querySelector("#status").textContent === "RUNNING",
  );
  await page.locator("#mobile-throttle").evaluate((e) => {
    e.value = "42";
    e.dispatchEvent(new Event("input", { bubbles: true }));
  });
  assert.equal(await page.locator("#throttle").inputValue(), "42");
  await page.locator('[data-jump="controls-section"]').tap();
  await page.waitForFunction(
    () =>
      document.querySelector("#app").dataset.mobileSection ===
      "controls-section",
  );
  await reachable("#starter");
  await reachable("#num-throttle");
  await page.locator("#num-throttle").fill("24");
  await page.locator("#num-throttle").dispatchEvent("change");
  assert.equal(await page.locator("#mobile-throttle").inputValue(), "24");
  await page.locator('[data-jump="setup-section"]').tap();
  await page.locator('[data-setup="lubrication"]').tap();
  await reachable("#num-oil");
  await page.locator("#num-oil").fill("4");
  await page.locator("#num-oil").dispatchEvent("change");
  assert.equal(await page.locator("#oil").inputValue(), "4");
  console.log("Touch start, mirrored throttle and settings passed.");
  await page.screenshot({
    animations: "disabled",
    path: "artifacts/mobile-settings.png",
  });
  await page.locator('[data-jump="telemetry-section"]').tap();
  await page.locator('[data-telemetry="cylinder"]').tap();
  await page.locator('[data-cylinder="2"]').tap();
  await page.locator('[data-action="focus-cylinder"]').tap();
  await page.waitForFunction(
    () =>
      document.querySelector("#app").dataset.mobileSection === "scene-section",
  );
  await page.locator('[data-camera="Overview"]').tap();
  await page.locator('[data-view="Normal"]').tap();
  await page.screenshot({
    animations: "disabled",
    path: "artifacts/mobile-running.png",
  });
  await page.keyboard.press("F3");
  // Debug output is rebuilt every HUD update. Use its command to arrange a failure;
  // the player-facing replay and repair controls are still exercised with taps.
  await page
    .locator('[data-action="force"]')
    .evaluate((button) => button.click());
  await page.locator("#failure-panel").waitFor();
  await page.keyboard.press("F3");
  await page.locator('#failure-panel [data-action="replay"]').tap();
  await page.waitForFunction(
    () => document.querySelector("#status").textContent === "REPLAY",
  );
  assert(await page.locator("#mobile-throttle").isDisabled());
  assert(await page.locator("#mobile-start").isDisabled());
  await page.locator("#mobile-pause").tap();
  await page.waitForFunction(
    () => document.querySelector("#mobile-pause").textContent === "Далее",
  );
  const replayPosition = await page.locator("#replay-scrub").inputValue();
  await page.waitForTimeout(400);
  assert.equal(
    await page.locator("#replay-scrub").inputValue(),
    replayPosition,
  );
  await page.screenshot({
    animations: "disabled",
    path: "artifacts/mobile-replay.png",
  });
  await page.locator('[data-action="failure-close"]').tap();
  await page.waitForFunction(
    () => document.querySelector("#mobile-start").textContent === "Пересобрать",
  );
  await page.locator("#mobile-start").tap();
  await page.waitForFunction(
    () => document.querySelector("#status").textContent === "OFF",
  );
  console.log("Mobile failure report, replay locks/pause and rebuild passed.");
  for (const viewport of [
    { width: 320, height: 568 },
    { width: 430, height: 932 },
    { width: 844, height: 390 },
  ]) {
    console.log(`Checking ${viewport.width} × ${viewport.height}`);
    await page.setViewportSize(viewport);
    await fitsScreen();
    await reachable("#mobile-start");
    await reachable('[data-jump="setup-section"]');
    await page.locator('[data-jump="setup-section"]').tap();
    await page.locator('[data-setup="thermal"]').tap();
    await page.locator('#setup-section [data-action="repair"]').tap();
    await fitsScreen();
    await page.locator('[data-jump="scene-section"]').tap();
    await page.screenshot({
      animations: "disabled",
      path: `artifacts/mobile-touch-${viewport.width}.png`,
    });
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  assert(await page.locator("#setup-section").isVisible());
  assert(await page.locator("#controls-section").isVisible());
  assert(await page.locator("#telemetry-section").isVisible());
  assert(!(await page.locator(".mobile-nav").isVisible()));
  assert(!(await page.locator(".mobile-cockpit").isVisible()));
  assert.deepEqual(errors, []);
  console.log(
    "Mobile smoke passed: touch start, mirrored throttle, tabs, setup, cylinder focus, 320/390/430 portrait, 844 landscape, desktop restoration. No runtime/console errors.",
  );
} catch (error) {
  await page.screenshot({
    animations: "disabled",
    path: "artifacts/mobile-error.png",
  });
  throw error;
} finally {
  await browser.close();
}
