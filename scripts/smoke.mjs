import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { chromium } from "playwright";

const url = process.env.DASHBOARD_URL ?? "http://localhost:5173/";
const dir = "artifacts/smoke";
await fs.mkdir(dir, { recursive: true });
const browser = await chromium.launch({
  ...(process.env.CHROMIUM_PATH
    ? { executablePath: process.env.CHROMIUM_PATH }
    : process.platform === "win32"
      ? { channel: "chrome" }
      : {}),
  headless: true,
  args: [
    "--no-sandbox",
    "--enable-unsafe-swiftshader",
    "--use-angle=swiftshader",
    "--disable-dev-shm-usage",
    "--disable-audio-output",
  ],
});
const page = await browser.newPage({
  viewport: { width: 1440, height: 960 },
  deviceScaleFactor: 1,
});
page.setDefaultTimeout(30000);
const result = {
  url,
  passed: false,
  scope: "UI and simulation smoke only; no factory geometry or recorded-audio authenticity claim.",
  engines: [],
  captures: {},
  errors: [],
};
page.on("pageerror", (error) => result.errors.push(error.message));
page.on("console", (message) => {
  if (message.type() === "error") result.errors.push(message.text());
});
// Expose the existing instance in this test response only. Production has no
// audit API; all operating inputs below use the UI, with no state fixtures.
await page.route("**/src/main.ts*", async (route) => {
  const response = await route.fetch();
  const source = await response.text();
  assert(source.includes("new Lab();"), "Development entry point changed");
  await route.fulfill({
    response,
    body: source.replace("new Lab();", "globalThis.auditLab = new Lab();"),
  });
});
const read = () =>
  page.evaluate(() => {
    const lab = globalThis.auditLab;
    const state = lab.engine.state;
    return {
      engineId: state.engineId,
      status: state.status,
      time: state.time,
      rpm: state.rpm,
      throttle: state.throttle,
      paused: lab.paused,
      starter: lab.engine.starter,
      view: lab.scene.model.view,
    };
  });
const capture = async (name) => {
  const layout = await page.evaluate(() => ({
    width: innerWidth,
    height: innerHeight,
    scrollWidth: Math.max(
      document.documentElement.scrollWidth,
      document.body.scrollWidth,
    ),
    scene: (() => {
      const rect = document.querySelector("#scene canvas").getBoundingClientRect();
      return { width: rect.width, height: rect.height };
    })(),
  }));
  result.captures[name] = layout;
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await page.screenshot({ path: `${dir}/${name}.png`, fullPage: true });
  assert(layout.scrollWidth <= layout.width + 1, `${name}: horizontal overflow`);
  assert(layout.scene.width > 0 && layout.scene.height > 0, `${name}: empty scene`);
  return layout;
};
try {
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => globalThis.auditLab?.scene);
  await page.locator("#scene canvas").waitFor();
  await page.locator('[data-action="settings"]').click();
  await page.locator("#drawer").waitFor({ state: "visible" });
  await page.locator("#quality").selectOption(".75");
  await page.locator("#volume").fill("0");
  await page.locator("#volume").dispatchEvent("input");
  assert.equal(await page.locator("#quality").inputValue(), ".75");
  assert.equal(await page.locator("#volume").inputValue(), "0");
  await page.locator('[data-action="close-modal"]').click();
  await page.locator("#drawer").waitFor({ state: "hidden" });
  result.settings = { quality: ".75", volume: "0" };

  for (const engineId of ["i4-turbo", "bmw-s85", "audi-ea837"]) {
    console.log(`Smoke: ${engineId}`);
    const metrics = { engineId, layouts: {} };
    result.engines.push(metrics);
    await page.setViewportSize({ width: 1440, height: 960 });
    await page.locator("#engine-choice").selectOption(engineId);
    await page.waitForFunction(
      (id) => globalThis.auditLab.engine.state.engineId === id,
      engineId,
    );
    await page.locator('.cockpit-actions [data-action="repair"]').click();
    await page.waitForFunction(() => globalThis.auditLab.engine.state.status === "OFF");
    const starter = page.locator("#starter");
    await starter.scrollIntoViewIfNeeded();
    const box = await starter.boundingBox();
    assert(box, "START control has no bounds");
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    try {
      await page.waitForFunction(() => globalThis.auditLab.engine.starter);
      await page.waitForFunction(() => globalThis.auditLab.engine.state.status === "RUNNING");
    } finally {
      await page.mouse.up();
    }
    await page.waitForFunction(() => !globalThis.auditLab.engine.starter);
    metrics.started = await read();
    await page.locator("#throttle").fill("40");
    await page.locator("#throttle").dispatchEvent("input");
    await page.waitForFunction(() => {
      const state = globalThis.auditLab.engine.state;
      return state.status === "RUNNING" && state.rpm > 2000 && state.throttle > 0.3;
    });
    metrics.throttle = await read();

    await page.locator("#pause").click();
    await page.waitForFunction(() => globalThis.auditLab.paused);
    metrics.paused = await read();
    await page.waitForTimeout(350);
    const frozen = await read();
    assert.equal(frozen.time, metrics.paused.time, "Pause must freeze simulation time");
    assert.equal(frozen.rpm, metrics.paused.rpm, "Pause must freeze RPM");
    for (const view of ["Normal", "X-Ray", "Thermal"]) {
      const button = page.locator(`[data-view="${view}"]`);
      await button.click();
      assert.equal(await button.getAttribute("aria-pressed"), "true");
      assert.equal((await read()).view, view);
      // Let the renderer draw the selected view before saving evidence.
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      metrics.layouts[view] = await capture(`${engineId}-${view.toLowerCase()}-desktop`);
    }
    await page.locator('[data-view="Normal"]').click();
    await page.locator("#pause").click();
    await page.waitForFunction(
      (time) => !globalThis.auditLab.paused && globalThis.auditLab.engine.state.time > time,
      frozen.time,
    );
    metrics.resumed = await read();
    await page.locator('.cockpit-actions [data-action="repair"]').click();
    await page.waitForFunction(() => {
      const lab = globalThis.auditLab;
      return lab.engine.state.status === "OFF" && lab.engine.state.rpm === 0 && !lab.paused;
    });
    metrics.repaired = await read();
    assert.equal(metrics.repaired.throttle, 0, "Repair must clear throttle");
    await page.setViewportSize({ width: 390, height: 844 });
    metrics.layouts.mobile = await capture(`${engineId}-mobile-390`);
    await page.setViewportSize({ width: 1440, height: 960 });
    metrics.layouts.desktopRestored = await capture(`${engineId}-desktop-restored`);
  }
  assert.deepEqual(result.errors, [], "Browser runtime errors");
  result.passed = true;
  console.log(`Browser smoke passed: three engines, START hold, throttle, pause/resume, repair, three views, settings and 390px layout. Evidence: ${dir}`);
} catch (error) {
  result.failure = error instanceof Error ? error.stack : String(error);
  await page.screenshot({ path: `${dir}/error.png`, fullPage: true }).catch(() => {});
  throw error;
} finally {
  try {
    await fs.writeFile(`${dir}/metrics.json`, JSON.stringify(result, null, 2));
  } finally {
    await browser.close();
  }
}
