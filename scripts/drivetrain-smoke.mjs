import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
await fs.mkdir("artifacts/drivetrain-response", { recursive: true });
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } }),
  errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.route("**/src/main.ts*", async (route) => {
  const response = await route.fetch();
  await route.fulfill({
    response,
    body: (await response.text()).replace(
      "new Lab();",
      "globalThis.auditLab = new Lab();",
    ),
  });
});
try {
  await page.goto(process.env.DASHBOARD_URL ?? "http://127.0.0.1:5180/", {
    waitUntil: "networkidle",
  });
  await page.locator('[data-action="settings"]').click();
  await page.locator("#quality").selectOption(".75");
  await page.locator('[data-action="close-modal"]').click();
  await page.evaluate(() => {
    window.shiftSamples = [];
    window.needleFrames = 0;
    window.textFrames = 0;
    const ui = auditLab.ui,
      animate = ui.animateInstruments.bind(ui),
      update = ui.update.bind(ui);
    ui.animateInstruments = (...args) => {
      animate(...args);
      window.needleFrames++;
      const s = auditLab.engine.state;
      window.shiftSamples.push({
        time: s.time,
        rpm: s.rpm,
        speed: s.speedKph,
        gear: s.gear,
        clutch: s.clutch,
        angle: document.querySelector("#tach-needle").getAttribute("transform"),
      });
    };
    ui.update = (...args) => {
      window.textFrames++;
      update(...args);
    };
  });
  const results = [];
  for (const [from, to, rpmPerKph] of [
    [1, 2, 126.298],
    [2, 3, 75.428],
    [3, 4, 50.869],
    [4, 5, 36.836],
  ]) {
    await page.evaluate(
      ({ from, rpmPerKph }) => {
        const l = auditLab;
        l.paused = true;
        l.engine.repair();
        l.engine.configure({ load: 0 });
        l.engine.ignition = true;
        l.engine.throttle = 0.8;
        Object.assign(l.engine.state, {
          status: "RUNNING",
          gear: from,
          rpm: 6000,
          speedKph: 6000 / rpmPerKph,
          automaticClutch: 0,
          clutch: 0,
          throttle: 0.8,
          throttlePlate: 0.64,
          manifoldPressureKpa: 134.4,
          boost: 0.48,
          oilPressure: 3,
          headTemp: 90,
          blockTemp: 85,
          oilTemp: 85,
          coolantTemp: 90,
        });
        l.ui.setThrottle(0.8);
        window.shiftSamples = [];
      },
      { from, rpmPerKph },
    );
    await page.waitForTimeout(150);
    await page.locator(".dials").screenshot({
      path: `artifacts/drivetrain-response/shift-${from}-${to}-before.png`,
    });
    // Queue the real UI selection while the fixture is frozen. Otherwise
    // WebDriver click latency lets the old gear accelerate before measurement,
    // incorrectly counting that pre-shift RPM rise as a shift flare.
    await page.locator(`[data-action="gear"][data-value="${to}"]`).click();
    assert.equal(
      await page.evaluate(() => auditLab.engine.state.pendingGear),
      to,
    );
    await page.evaluate(() => {
      auditLab.paused = false;
      window.shiftStart = auditLab.engine.state.time;
      window.shiftSamples = [];
    });
    await page.waitForFunction(
      (to) =>
        auditLab.engine.state.gear === to &&
        auditLab.engine.state.time - window.shiftStart >= 0.9,
      to,
    );
    await page.evaluate(() => {
      auditLab.paused = true;
    });
    await page.waitForTimeout(100);
    await page.locator(".dials").screenshot({
      path: `artifacts/drivetrain-response/shift-${from}-${to}-after.png`,
    });
    const result = await page.evaluate(() => ({
      state: structuredClone(auditLab.engine.state),
      samples: window.shiftSamples,
      needleFrames: window.needleFrames,
      textFrames: window.textFrames,
    }));
    const ratios = [0, 3.6, 2.15, 1.45, 1.05, 0.82],
      s = result.state;
    const coupled =
      (((s.speedKph / 3.6 / 0.31) * 60) / (Math.PI * 2)) * ratios[to] * 4.1;
    assert(Math.abs(s.rpm - coupled) < 20, `shift ${from}/${to}: slip`);
    assert(
      s.transmission.gears[to - 1] > 0.999,
      `shift ${from}/${to}: artificial damage`,
    );
    const peakSample = result.samples.reduce((peak, sample) =>
      sample.rpm > peak.rpm ? sample : peak,
    );
    if (peakSample.rpm >= 6400) console.error({ from, to, peakSample });
    assert(
      Math.max(...result.samples.map((x) => x.rpm)) < 6400,
      `shift ${from}/${to}: RPM flare`,
    );
    assert(
      result.needleFrames > result.textFrames * 3,
      "Needles must update between slow text updates",
    );
    results.push({
      from,
      to,
      rpm: s.rpm,
      speed: s.speedKph,
      error: s.rpm - coupled,
      samples: result.samples,
    });
  }
  assert.deepEqual(errors, []);
  await fs.writeFile(
    "artifacts/drivetrain-response/browser-verification.json",
    JSON.stringify({ results, errors }, null, 2),
  );
  console.log(
    "Four upshifts checked in the running game; RPM/speed agree, no flare or tooth damage, needles update every frame.",
  );
} finally {
  await browser.close();
}
