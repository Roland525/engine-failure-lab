import { chromium } from "playwright";
import fs from "node:fs/promises";
import assert from "node:assert/strict";
const phase = process.argv.includes("--before") ? "before" : "after";
await fs.mkdir("artifacts/gear-coupling", { recursive: true });
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--enable-unsafe-swiftshader", "--disable-audio-output"],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } }),
  errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.route("**/src/main.ts*", async (route) => {
  const r = await route.fetch();
  await route.fulfill({
    response: r,
    body: (await r.text()).replace(
      "new Lab();",
      "globalThis.auditLab=new Lab();",
    ),
  });
});
try {
  await page.goto(process.env.DASHBOARD_URL || "http://127.0.0.1:5174/", {
    waitUntil: "networkidle",
  });
  await page.evaluate(() => {
    const l = auditLab;
    l.paused = true;
    l.engine.ignition = true;
    l.engine.throttle = 1;
    Object.assign(l.engine.state, {
      status: "RUNNING",
      gear: 4,
      rpm: 6100,
      speedKph: 6100 / 36.83666828014028,
      time: 2,
      runStartTime: 0,
      clutch: 0,
      automaticClutch: 0,
      coolantTemp: 90,
      oilTemp: 85,
      blockTemp: 85,
      headTemp: 90,
    });
    l.ui.update(l.engine.state, l.engine.events, l.save, true, false, false);
  });
  await page.locator('[data-action="gear"][data-value="5"]').click();
  const shift = await page.evaluate(() => {
    const e = auditLab.engine;
    for (let i = 0; i < 120 * 2; i++) e.step(1 / 120);
    return { gear: e.state.gear, rpm: e.state.rpm, speed: e.state.speedKph };
  });
  assert.equal(shift.gear, 5);
  assert.ok(Math.abs(shift.rpm - shift.speed * 28.7676837997286) < 0.01);
  const acceleration = await page.evaluate(() => {
    const l = auditLab,
      e = l.engine,
      from = { rpm: e.state.rpm, speed: e.state.speedKph };
    for (let i = 0; i < 120 * 4; i++) e.step(1 / 120);
    l.ui.update(e.state, e.events, l.save, true, false, false);
    l.ui.animateInstruments(e.state, 1, false, true);
    return {
      from,
      to: { rpm: e.state.rpm, speed: e.state.speedKph },
      label: document.querySelector("#shift-feedback").textContent,
    };
  });
  assert.ok(acceleration.to.speed > acceleration.from.speed);
  assert.ok(acceleration.to.rpm > acceleration.from.rpm);
  await page.waitForTimeout(250);
  await page.screenshot({ path: `artifacts/gear-coupling/${phase}-fifth.png` });
  const slip = await page.evaluate(() => {
    const l = auditLab,
      e = l.engine;
    e.configure({ clutchRating: 30 });
    e.ignition = true;
    e.throttle = 1;
    Object.assign(e.state, {
      status: "RUNNING",
      gear: 5,
      rpm: 6500,
      speedKph: 100,
      time: 2,
      runStartTime: 0,
      clutch: 0,
      automaticClutch: 0,
      coolantTemp: 90,
      oilTemp: 85,
      headTemp: 90,
      blockTemp: 85,
    });
    for (let i = 0; i < 120; i++) e.step(1 / 120);
    l.ui.update(e.state, e.events, l.save, true, false, false);
    return {
      rpm: e.state.rpm,
      speed: e.state.speedKph,
      warnings: e.state.warnings,
      label: document.querySelector("#shift-feedback").textContent,
    };
  });
  if (phase === "after") {
    assert.ok(slip.warnings.includes("CLUTCH SLIP"));
    assert.ok(slip.label.includes("буксует"));
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(250);
  await page.screenshot({
    path: `artifacts/gear-coupling/${phase}-mobile-slip.png`,
  });
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ phase, shift, acceleration, slip, errors }));
  await fs.writeFile(
    `artifacts/gear-coupling/${phase}.json`,
    JSON.stringify({ shift, acceleration, slip, errors }, null, 2),
  );
} finally {
  await browser.close();
}
