import { chromium } from "playwright";
import fs from "node:fs/promises";
import assert from "node:assert/strict";

const dir = "artifacts/s85-full-remaster/operation";
await fs.mkdir(dir, { recursive: true });
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--enable-unsafe-swiftshader", "--disable-audio-output"],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } }),
  errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.route("**/src/main.ts*", async (route) => {
  const response = await route.fetch();
  await route.fulfill({
    response,
    body: (await response.text()).replace(
      "new Lab();",
      "globalThis.auditLab=new Lab();",
    ),
  });
});
const read = () =>
  page.evaluate(() => ({
    rpm: auditLab.engine.state.rpm,
    status: auditLab.engine.state.status,
    throttle: auditLab.engine.state.throttle,
    gear: auditLab.engine.state.gear,
    audioRpm: auditLab.audio.frame?.rpm,
    audioEngine: auditLab.audio.frame?.engineId,
    boost: auditLab.engine.state.boost,
    fuelCut: auditLab.engine.state.fuelCut,
    angle: auditLab.scene.model.crank.rotation.x,
    lever: auditLab.scene.model.group
      .getObjectByName("S85 throttle linkage ball 1")
      ?.getWorldPosition(auditLab.scene.camera.position.clone())
      .toArray(),
  }));
try {
  await page.goto(process.env.DASHBOARD_URL ?? "http://127.0.0.1:5195/", {
    waitUntil: "domcontentloaded",
  });
  await page.waitForFunction(() => globalThis.auditLab?.scene);
  await page.selectOption("#engine-choice", "bmw-s85");
  // A warmed bench fixture avoids conflating a geometry/audio-control check
  // with a cold high-RPM abuse experiment. Operating inputs below use the UI.
  await page.evaluate(() => {
    const s = auditLab.engine.state;
    s.oilTemp = s.coolantTemp = s.headTemp = s.blockTemp = 95;
  });
  const button = await page.locator("#starter").boundingBox();
  await page.mouse.move(
    button.x + button.width / 2,
    button.y + button.height / 2,
  );
  await page.mouse.down();
  await page.waitForFunction(() => auditLab.engine.state.status === "RUNNING", {
    timeout: 20000,
  });
  await page.mouse.up();
  await page.waitForTimeout(1000);
  const idle = await read();
  assert(idle.rpm > 600 && idle.rpm < 1600);
  assert.equal(idle.boost, 0);
  await page.screenshot({ path: `${dir}/idle.png` });
  await page.locator("#throttle").fill("100");
  await page.locator("#throttle").dispatchEvent("input");
  await page.waitForFunction(
    () => {
      const s = auditLab.engine.state;
      return s.rpm > 8200 && s.fuelCut;
    },
    {
      timeout: 20000,
    },
  );
  const redline = await read();
  assert(redline.rpm < 8600);
  assert(redline.fuelCut);
  assert.equal(redline.audioEngine, "bmw-s85");
  assert(Math.abs(redline.rpm - redline.audioRpm) < 1e-6);
  assert.notDeepEqual(redline.lever, idle.lever);
  assert.notEqual(redline.angle, idle.angle);
  await page.screenshot({ path: `${dir}/redline.png` });
  await page.locator("#throttle").fill("0");
  await page.locator("#throttle").dispatchEvent("input");
  await page.waitForFunction(() => auditLab.engine.state.rpm < 5000, {
    timeout: 20000,
  });
  const coast = await read();
  assert(coast.rpm < redline.rpm);
  await page.screenshot({ path: `${dir}/coast.png` });
  await page.locator("#throttle").blur();
  await page.keyboard.press("e");
  await page.waitForFunction(() => auditLab.engine.state.gear === 1, {
    timeout: 10000,
  });
  await page.keyboard.press("e");
  await page.waitForFunction(() => auditLab.engine.state.gear === 2, {
    timeout: 10000,
  });
  const second = await read();
  await page.locator('[data-action="repair"]:visible').first().click();
  await page.waitForFunction(() => auditLab.engine.state.status === "OFF");
  assert.deepEqual(errors, []);
  const result = { idle, redline, coast, second, errors };
  await fs.writeFile(`${dir}/metrics.json`, JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result));
} finally {
  await browser.close();
}
