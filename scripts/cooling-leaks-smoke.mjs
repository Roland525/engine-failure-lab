import { chromium } from "playwright";
import fs from "node:fs/promises";
import assert from "node:assert/strict";
const phase = process.argv.includes("--before") ? "before" : "after";
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--enable-unsafe-swiftshader", "--disable-audio-output"],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } }),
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
const dir = "artifacts/cooling-leaks";
await fs.mkdir(dir, { recursive: true });
try {
  await page.goto(process.env.DASHBOARD_URL || "http://127.0.0.1:5173/", {
    waitUntil: "networkidle",
  });
  const leak = await page.evaluate(() => {
    const l = auditLab,
      e = l.engine,
      s = l.scene;
    l.paused = true;
    const sump = s.model.group.getObjectByName("Wet sump oil pan");
    sump.geometry.computeBoundingBox();
    const box = sump.geometry.boundingBox;
    const hit = {
      mesh: sump.userData.impactMesh,
      target: "oil",
      cylinder: -1,
      energy: 150,
      material: "thin",
      thickness: 1.2,
      point: [box.max.x * 0.7, (box.min.y + box.max.y) * 0.5, box.max.z],
      normal: [0, 0, 1],
    };
    e.strike(hit);
    for (let i = 0; i < 15 * 120; i++) e.step(1 / 120);
    s.targetPosition = s.targetLook = undefined;
    s.controls.minDistance = 0.3;
    s.controls.target.set(0.7, 0.75, 0.6);
    s.camera.position.set(2.2, 1.9, 4.6);
    s.controls.update();
    return { spilled: e.state.oilSpilled, hit: e.state.impacts.at(-1) };
  });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${dir}/${phase}-leak.png` });
  const pools = await page.evaluate(() =>
    auditLab.scene.model.impactLeaks.group.children
      .filter((o) => o.name.startsWith("Impact landing puddle") && o.visible)
      .map((o) => ({ name: o.name, position: o.position.toArray() })),
  );
  if (phase === "after") {
    assert(pools.length === 1);
    assert(
      Math.abs(pools[0].position[0]) > 0.3,
      "Pool is under the off-center rupture",
    );
    assert.equal(
      await page.evaluate(() => auditLab.scene.model.oilSystem.puddle.visible),
      false,
    );
  }
  const fan = await page.evaluate(() => {
    const l = auditLab,
      e = l.engine,
      s = l.scene;
    e.repair();
    e.ignition = true;
    e.throttle = 0.3;
    Object.assign(e.state, {
      status: "RUNNING",
      rpm: 3000,
      coolantTemp: 110,
      headTemp: 150,
    });
    for (let i = 0; i < 120; i++) e.step(1 / 120);
    s.targetPosition = s.targetLook = undefined;
    s.controls.target.set(-2.4, 1.7, 0);
    s.camera.position.set(-0.9, 2.5, 3.2);
    s.controls.update();
    s.model.update(e.state);
    const before = s.model.fan.rotation.x;
    for (let i = 0; i < 12; i++) e.step(1 / 120);
    s.model.update(e.state);
    return {
      before,
      after: s.model.fan.rotation.x,
      speed: e.state.fanRotorSpeed,
      recorded: e.state.fanAngle,
    };
  });
  assert(Math.abs(fan.after - fan.before) > 0.01 && fan.speed > 0.4);
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${dir}/${phase}-fan.png` });
  if (phase === "after") {
    await page.locator('[data-action="diagnostics"]').click();
    assert(
      (await page.locator("#cooling-reading").textContent()).includes(
        "вращается",
      ),
    );
    await page.screenshot({ path: `${dir}/after-diagnostics.png` });
    await page.locator('[data-action="camera"][data-value="Cooling"]').click();
    assert.equal(await page.locator("#drawer").isVisible(), false);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${dir}/after-phone.png` });
  }
  assert.deepEqual(errors, []);
  await fs.writeFile(
    `${dir}/${phase}.json`,
    JSON.stringify({ leak, pools, fan, errors }, null, 2),
  );
  console.log(
    JSON.stringify({ phase, spilled: leak.spilled, pools, fan, errors }),
  );
} finally {
  await browser.close();
}
