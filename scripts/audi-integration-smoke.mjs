import { chromium } from "playwright";
import fs from "node:fs/promises";
import assert from "node:assert/strict";

const output = "artifacts/audi-integration";
await fs.mkdir(output, { recursive: true });
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--enable-unsafe-swiftshader", "--disable-audio-output"],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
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
try {
  await page.goto(process.env.DASHBOARD_URL ?? "http://127.0.0.1:5174/", {
    waitUntil: "domcontentloaded",
    timeout: 90000,
  });
  await page.waitForFunction(() => globalThis.auditLab?.scene);
  await page.selectOption("#engine-choice", "audi-ea837");
  await page.locator("#engine-choice").blur();
  await page.waitForFunction(
    () => auditLab.scene.model.engineId === "audi-ea837",
  );
  const selection = await page.evaluate(() => ({
    cylinders: auditLab.engine.state.cylinders.length,
    oil: auditLab.engine.setup.oil,
    model: auditLab.scene.model.engineId,
    pistons: auditLab.scene.model.pistons.length,
    valves: auditLab.scene.model.valves.length,
    cylinderLabels: document.getElementById("cylinder-tabs").textContent,
    turboDisabled: document.getElementById("part-turbo").disabled,
    specification: document.getElementById("engine-specification").textContent,
  }));
  assert.equal(selection.cylinders, 6);
  assert.equal(selection.pistons, 6);
  assert.equal(selection.valves, 24);
  assert.equal(selection.oil, 8.1);
  assert.equal(selection.turboDisabled, true);
  assert.match(selection.cylinderLabels, /A1.*A2.*A3.*B1.*B2.*B3/);
  await page.screenshot({ path: `${output}/desktop.png` });
  await page.keyboard.down("KeyS");
  await page.waitForFunction(
    () => auditLab.engine.state.status === "RUNNING",
    null,
    { timeout: 30000 },
  );
  await page.keyboard.up("KeyS");
  await page.locator("#throttle").evaluate((input) => {
    input.value = "65";
  });
  await page.locator("#throttle").dispatchEvent("input");
  await page.waitForFunction(() => auditLab.engine.state.rpm > 2500, null, {
    timeout: 30000,
  });
  const loaded = await page.evaluate(() => ({
    rpm: auditLab.engine.state.rpm,
    rotor: auditLab.engine.state.superchargerRpm,
    boost: auditLab.engine.state.boost,
    bypass: auditLab.engine.state.superchargerBypass,
  }));
  assert.ok(Math.abs(loaded.rotor / loaded.rpm - 2.5) < 0.03);
  assert.ok(loaded.boost >= 0 && loaded.boost <= 0.81);
  await page.locator("#throttle").evaluate((input) => {
    input.value = "0";
  });
  await page.locator("#throttle").dispatchEvent("input");
  await page.waitForTimeout(180);
  const coast = await page.evaluate(() => ({
    rpm: auditLab.engine.state.rpm,
    rotor: auditLab.engine.state.superchargerRpm,
    status: auditLab.engine.state.status,
  }));
  assert.equal(coast.status, "RUNNING");
  assert.ok(Math.abs(coast.rotor / coast.rpm - 2.5) < 0.03);
  await page.evaluate(() => {
    auditLab.paused = true;
    auditLab.scene.setView("X-Ray");
  });
  await page.screenshot({ path: `${output}/cutaway.png` });
  await page.evaluate(() => {
    auditLab.scene.setView("Normal");
    auditLab.scene.preset("Overview");
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${output}/phone.png` });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
  // The engine choice must persist across a fresh application, not just a live rig swap.
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForFunction(
    () => globalThis.auditLab?.scene.model.engineId === "audi-ea837",
  );
  assert.equal(await page.locator("#engine-choice").inputValue(), "audi-ea837");
  for (const id of ["bmw-s85", "i4-turbo", "audi-ea837"]) {
    await page.selectOption("#engine-choice", id);
    await page.waitForFunction(
      (id) => auditLab.scene.model.engineId === id,
      id,
    );
  }
  assert.deepEqual(errors, []);
  const result = { selection, loaded, coast, errors };
  await fs.writeFile(`${output}/result.json`, JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result));
} finally {
  await browser.close();
}
