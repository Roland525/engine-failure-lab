import { chromium } from "playwright";
import fs from "node:fs/promises";
import assert from "node:assert/strict";
const phase = process.argv.includes("--before") ? "before" : "after";
const dir = "artifacts/fault-audit";
await fs.mkdir(dir, { recursive: true });
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--enable-unsafe-swiftshader", "--disable-audio-output"],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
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
try {
  await page.goto(process.env.DASHBOARD_URL || "http://127.0.0.1:5173/", {
    waitUntil: "networkidle",
  });
  await page.keyboard.down("KeyS");
  await page.waitForFunction(() => auditLab.engine.state.status === "RUNNING");
  await page.keyboard.up("KeyS");
  await page.locator("#pause").click();
  await page.evaluate(() => {
    const { engine: e, scene: s } = auditLab;
    e.starter = false;
    e.throttle = 0.5;
    e.state.rpm = 3000;
    for (let i = 0; i < 120; i++) e.step(1 / 120);
    s.targetPosition = undefined;
    s.targetLook = undefined;
    s.camera.position.set(-5, 2.8, -5);
    s.controls.target.set(-1.6, 1.3, -0.7);
    s.controls.update();
  });
  await page.locator('[data-action="tool"][data-value="hammer"]').click();
  await page.locator("#hammer-energy").evaluate((input) => {
    input.value = "200";
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.waitForTimeout(200);
  const contact = await page.evaluate(() => {
    const s = auditLab.scene;
    const mesh = s.model.group.getObjectByName(
      "Alternator slotted cast housing",
    );
    s.model.group.updateMatrixWorld(true);
    const p = mesh.geometry.getAttribute("position"),
      r = s.renderer.domElement.getBoundingClientRect();
    for (let i = 0; i < p.count; i += 3) {
      const v = mesh.position
        .clone()
        .set(p.getX(i), p.getY(i), p.getZ(i))
        .applyMatrix4(mesh.matrixWorld)
        .project(s.camera);
      const x = r.left + ((v.x + 1) * r.width) / 2,
        y = r.top + ((1 - v.y) * r.height) / 2;
      const hit = s.pickSurface(x, y);
      if (
        hit?.object.name.startsWith("Alternator") &&
        hit.object.userData.impactMaterial === "cast"
      )
        return {
          x,
          y,
          name: hit.object.name,
          target: s.strikeFromHit(hit).target,
        };
    }
    throw new Error("No visible alternator housing contact");
  });
  console.log(JSON.stringify({ contact }));
  await page.locator("#pause").click();
  await page.mouse.click(contact.x, contact.y);
  await page.mouse.click(contact.x, contact.y);
  await page.locator("#pause").click();
  const result = await page.evaluate(() => {
    const e = auditLab.engine;
    const before = e.state.batteryCharge;
    for (let i = 0; i < 60 * 120; i++) e.step(1 / 120);
    const s = e.state;
    return {
      before,
      charge: s.batteryCharge,
      voltage: s.batteryVoltage,
      current: s.batteryCurrent,
      output: s.alternatorCurrent,
      status: s.status,
      targets: (s.impacts ?? []).map((i) => i.target),
      warnings: s.warnings,
    };
  });
  await page.evaluate(() => {
    const s = auditLab.scene;
    s.camera.position.set(7.8, 4.8, 8.2);
    s.controls.target.set(1, 1.6, 0);
    s.controls.update();
  });
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${dir}/${phase}-generator-desktop.png` });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(100);
  await page.screenshot({ path: `${dir}/${phase}-generator-phone.png` });
  if (phase === "after") {
    assert.equal(contact.target, "alternator");
    assert.equal(result.targets.length, 2);
    assert(result.targets.every((t) => t === "alternator"));
    assert(
      result.current < 0 &&
        result.voltage < 13 &&
        result.charge < result.before,
    );
    assert(result.voltage < 13 && result.warnings.includes("CHARGING FAULT"));
    assert((await page.locator("#battery-flow").textContent()).includes("−"));
    await page.setViewportSize({ width: 320, height: 667 });
    const fits = await page.locator("#battery-flow").evaluate((el) => {
      const r = el.getBoundingClientRect(),
        parent = el.parentElement.getBoundingClientRect();
      return (
        r.right <= parent.right + 1 && el.scrollWidth <= el.clientWidth + 1
      );
    });
    assert(fits, "Battery readout fits small phone");
    await page.locator('.cockpit-actions [data-action="repair"]').click();
    await page.evaluate(() => {
      const e = auditLab.engine;
      e.ignition = e.starter = true;
      for (let i = 0; i < 3 * 120; i++) e.step(1 / 120);
    });
    assert.equal(
      await page.evaluate(() => auditLab.engine.state.batteryVoltage),
      14.2,
    );
    // The UI switch must independently disable the same physical charging circuit.
    await page.locator('[data-action="conditions"]').click();
    await page.locator("#conditions-faults > summary").click();
    await page.locator("#faults-engine > summary").click();
    await page.locator("#alternator").uncheck();
    await page.locator('[data-action="close-modal"]').click();
    await page.evaluate(() => {
      for (let i = 0; i < 120; i++) auditLab.engine.step(1 / 120);
    });
    assert.equal(
      await page.evaluate(() => auditLab.engine.state.alternatorCurrent),
      0,
    );
  }
  assert.deepEqual(errors, []);
  await fs.writeFile(
    `${dir}/${phase}-generator.json`,
    JSON.stringify({ contact, result, errors }, null, 2),
  );
  console.log(JSON.stringify({ phase, contact, result, errors }));
} finally {
  await browser.close();
}
