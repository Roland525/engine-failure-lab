import { chromium } from "playwright";
import fs from "node:fs/promises";
import assert from "node:assert/strict";
const before = process.argv.includes("--before"),
  phase = before ? "before" : "after";
const dir = "artifacts/s85-drive-detail";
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
try {
  await page.goto(process.env.DASHBOARD_URL ?? "http://127.0.0.1:5174/", {
    waitUntil: "domcontentloaded",
  });
  await page.waitForFunction(() => globalThis.auditLab?.scene);
  await page.selectOption("#engine-choice", "bmw-s85");
  await page.waitForFunction(() => auditLab.scene.model.engineId === "bmw-s85");
  await page.evaluate(() => {
    auditLab.paused = true;
    const s = auditLab.scene;
    s.controls.enableDamping = false;
    s.setView("Normal");
    s.selectCylinder(-1);
  });
  await page.waitForTimeout(1200);
  for (const [name, target, position, isolated] of [
    ["assembled-front", [-0.3, 1.65, 0], [-7.5, 2.2, 0.01], false],
    ["drive-close", [-2.1, 1.3, 0], [-5, 1.55, 1.4], true],
    ["vanos-close", [-1.9, 2.12, 0.9], [-3.8, 3.05, 3.4], true],
  ]) {
    await page.evaluate(
      ({ target, position, isolated }) => {
        const s = auditLab.scene;
        s.targetPosition = s.targetLook = undefined;
        if (isolated) {
          // Inspection only: remove the external test-stand radiator/fan from
          // both matched captures. Normal gameplay keeps them assembled.
          s.model.group.traverse((o) => {
            if (/radiator|expansion tank/i.test(o.name)) o.visible = false;
          });
          s.model.fan.visible = false;
        }
        s.controls.target.set(...target);
        s.camera.position.set(...position);
        s.controls.update();
      },
      { target, position, isolated },
    );
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${dir}/${phase}-${name}.png` });
  }
  let animation;
  if (!before)
    animation = await page.evaluate(() => {
      const m = auditLab.scene.model,
        state = structuredClone(auditLab.engine.state);
      const p = m.zones
        .filter((z) => z.mesh.name === "S85 accessory pulley")
        .map((z) => z.mesh);
      const pose = () => p.map((o) => o.quaternion.toArray());
      state.angle = 0.83;
      m.update(state, 0);
      const first = pose();
      state.angle = 2.7;
      m.update(state, 0.1);
      const second = pose();
      state.angle = 0.83;
      m.update(state, 0);
      const rewind = pose();
      m.update(state, 1);
      const pause = pose();
      return { first, second, rewind, pause };
    });
  if (animation) {
    assert.notDeepEqual(animation.first, animation.second);
    assert.deepEqual(animation.first, animation.rewind);
    assert.deepEqual(animation.first, animation.pause);
  }
  assert.deepEqual(errors, []);
  await fs.writeFile(
    `${dir}/${phase}-drive-results.json`,
    JSON.stringify({ errors, animation }, null, 2),
  );
  console.log(
    JSON.stringify({
      phase,
      errors,
      animation: animation
        ? "captured crank / pause / rewind passed"
        : "baseline",
    }),
  );
} finally {
  await browser.close();
}
