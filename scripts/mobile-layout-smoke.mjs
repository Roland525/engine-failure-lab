import assert from "node:assert/strict";
import { chromium } from "playwright";
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: [
    "--no-sandbox",
    "--enable-unsafe-swiftshader",
    "--use-angle=swiftshader",
    "--disable-dev-shm-usage",
  ],
});
const page = await browser.newPage({
  viewport: { width: 320, height: 568 },
  hasTouch: true,
});
page.setDefaultTimeout(60000);
try {
  await page.goto("http://localhost:5173", { waitUntil: "networkidle" });
  await page.locator('[data-action="continue"]').tap();
  await page.locator('[data-jump="setup-section"]').tap();
  await page.locator('#setup-section [data-action="repair"]').tap();
  await page.locator('[data-jump="scene-section"]').tap();
  const toast = await page.locator("#toast").boundingBox();
  const cockpit = await page.locator(".mobile-cockpit").boundingBox();
  assert(
    toast.y + toast.height <= cockpit.y,
    "Notifications must leave all scene controls uncovered",
  );
  const heading = await page.locator("h1").boundingBox();
  const modes = await page.locator(".view-tabs").boundingBox();
  assert(
    heading.y + heading.height <= modes.y,
    "Scene heading must not overlap display modes",
  );
  await page.screenshot({
    animations: "disabled",
    path: "artifacts/mobile-320.png",
  });
  await page.setViewportSize({ width: 844, height: 390 });
  const buttons = await page
    .locator(".mobile-nav button")
    .evaluateAll((nodes) =>
      nodes.map((n) => {
        const r = n.getBoundingClientRect();
        return { x: r.x, width: r.width };
      }),
    );
  assert(
    buttons.every((b) => b.width >= 190),
    "Landscape tabs must use the full navigation width",
  );
  await page.screenshot({
    animations: "disabled",
    path: "artifacts/mobile-844.png",
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('[data-view="Normal"]').tap();
  assert.equal(
    await page.locator(".view-tabs .active").getAttribute("data-view"),
    "Normal",
  );
  await page.screenshot({
    animations: "disabled",
    path: "artifacts/mobile-scene.png",
  });
  console.log(
    "Mobile layout passed: notifications, compact heading, equal landscape tabs, active view and screenshots.",
  );
} finally {
  await browser.close();
}
