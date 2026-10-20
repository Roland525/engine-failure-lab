import { chromium } from "playwright";
import fs from "node:fs/promises";
import assert from "node:assert/strict";

const baseline = process.argv.includes("--baseline");
const phase = baseline ? "before" : "after";
await fs.mkdir("artifacts/surface-realism", { recursive: true });
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--enable-unsafe-swiftshader", "--disable-audio-output"],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [],
  metrics = [];
page.on("pageerror", (e) => errors.push(e.message));
try {
  await page.goto(process.env.DASHBOARD_URL ?? "http://127.0.0.1:5180/", {
    waitUntil: "networkidle",
  });
  await page.locator('[data-action="settings"]').click();
  await page.locator("#quality").selectOption(".75");
  await page.locator('[data-action="close-modal"]').click();
  for (const [width, height] of [
    [1440, 900],
    [1366, 768],
    [1024, 768],
    [768, 1024],
    [390, 844],
    [320, 667],
    [844, 390],
    [720, 400],
    [667, 375],
    [640, 360],
  ]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(150);
    const result = await page.evaluate(() => {
      const scene = document.querySelector("#scene").getBoundingClientRect();
      const deck = document.querySelector(".cockpit").getBoundingClientRect();
      const controls = [
        "#starter",
        "#stop",
        "#gas-hold",
        "#brake-hold",
        "#pause",
        ".viewbar",
      ];
      const problems = [];
      for (const selector of controls) {
        const rect = document.querySelector(selector).getBoundingClientRect();
        if (rect.width < 32 || rect.height < 32)
          problems.push(`${selector} too small`);
        if (
          rect.left < -1 ||
          rect.right > innerWidth + 1 ||
          rect.top < 0 ||
          rect.bottom > innerHeight + 1
        )
          problems.push(`${selector} outside screen`);
      }
      for (const el of document.querySelectorAll(".gear-gate, .gear-neutral")) {
        const r = el.getBoundingClientRect();
        if (r.width < 28 || r.height < 28)
          problems.push("Gear target too small");
      }
      if (document.documentElement.scrollWidth > innerWidth)
        problems.push("Horizontal overflow");
      if (scene.bottom > deck.top + 1) problems.push("Deck covers scene");
      const cluster = document
        .querySelector(".instrument-cluster")
        .getBoundingClientRect();
      let clusterOcclusion = 0;
      for (const sel of [".viewbar", ".camera-tools", ".impact-tools"]) {
        const r = document.querySelector(sel).getBoundingClientRect();
        const w = Math.max(
          0,
          Math.min(r.right, cluster.right) - Math.max(r.left, cluster.left),
        );
        const h = Math.max(
          0,
          Math.min(r.bottom, cluster.bottom) - Math.max(r.top, cluster.top),
        );
        clusterOcclusion += w * h;
      }
      const insideViewport = (rect) =>
        rect.left >= 0 &&
        rect.right <= innerWidth &&
        rect.top >= 0 &&
        rect.bottom <= innerHeight;
      const overlays = (() => {
        const warn = document.querySelector("#warning");
        const fail = document.querySelector("#failure-panel");
        warn.hidden = false;
        fail.hidden = false;
        const warningRect = warn.getBoundingClientRect();
        const failureRect = fail.getBoundingClientRect();
        const failureStyle = getComputedStyle(fail);
        const measured = {
          warningInside: insideViewport(warningRect),
          failureInside: insideViewport(failureRect),
          failureOverflowY: failureStyle.overflowY,
          failureScrollHeight: fail.scrollHeight,
          failureClientHeight: fail.clientHeight,
        };
        warn.hidden = true;
        fail.hidden = true;
        return measured;
      })();
      return {
        width: innerWidth,
        height: innerHeight,
        sceneHeight: scene.height,
        fraction: scene.height / innerHeight,
        deckHeight: deck.height,
        clusterOcclusion,
        overlays,
        problems,
      };
    });
    metrics.push(result);
    await page.screenshot({
      path: `artifacts/surface-realism/${phase}-ui-${width}.png`,
    });
    if (!baseline) {
      assert.deepEqual(result.problems, [], `${width}x${height}`);
      if (width === 1440)
        assert(
          result.fraction >= 0.7,
          `Scene must get70%: ${JSON.stringify(result)}`,
        );
      if (width <= 390)
        assert(
          result.sceneHeight >= 280,
          `Phone scene too short: ${result.sceneHeight}`,
        );
      if (width === 667 || width === 640 || width === 720) {
        assert(
          result.fraction >= 0.4,
          `Engine view share must reach 40% at ${width}x${height}: ${(result.fraction * 100).toFixed(1)}%`,
        );
        assert(
          result.clusterOcclusion === 0,
          `Toolbar/instrument-cluster overlap at ${width}x${height}: ${result.clusterOcclusion}px²`,
        );
        assert(
          result.overlays.warningInside,
          `#warning leaves the viewport at ${width}x${height}`,
        );
        assert(
          result.overlays.failureInside,
          `#failure-panel leaves the viewport at ${width}x${height}`,
        );
        assert(
          result.overlays.failureOverflowY === "auto" &&
            result.overlays.failureScrollHeight >=
              result.overlays.failureClientHeight,
          `#failure-panel sheet is not scrollable at ${width}x${height} (overflow-y: ${result.overlays.failureOverflowY}, scrollHeight ${result.overlays.failureScrollHeight} vs clientHeight ${result.overlays.failureClientHeight})`,
        );
      }
    }
    for (const action of ["diagnostics", "conditions", "tuning", "settings"]) {
      await page.locator(`[data-action="${action}"]`).first().click();
      assert(await page.locator("#drawer").isVisible());
      await page.locator('[data-action="close-modal"]').click();
      assert(await page.locator("#drawer").isHidden());
    }
  }
  if (!baseline) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.keyboard.down("KeyS");
    await page.waitForFunction(
      () =>
        document.querySelector("#status").textContent === "Двигатель работает",
    );
    await page.keyboard.up("KeyS");
    await page.locator("#throttle").fill("35");
    await page.waitForFunction(
      () =>
        Number(document.querySelector("#rpm").textContent.replace(/\D/g, "")) >
        2000,
    );
    await page.locator('[data-action="gear"][data-value="1"]').click();
    await page.waitForFunction(
      () => document.querySelector("#dashboard-gear").textContent === "1",
    );
    for (const view of ["X-Ray", "Thermal", "Normal"])
      await page.locator(`[data-view="${view}"]`).click();
    await page.locator("#pause").click();
    await page.locator('.cockpit-actions [data-action="repair"]').click();
    await page.waitForFunction(
      () =>
        Number(
          document.querySelector("#rpm").textContent.replace(/\D/g, ""),
        ) === 0,
    );
  }
  assert.deepEqual(errors, []);
  await fs.writeFile(
    `artifacts/surface-realism/${phase}-ui.json`,
    JSON.stringify(metrics, null, 2),
  );
  console.log(
    `${phase}: cockpit controls/drawers verified; scene fractions ${metrics.map((r) => `${r.width}:${(r.fraction * 100).toFixed(1)}%`).join(", ")}`,
  );
} finally {
  await browser.close();
}
