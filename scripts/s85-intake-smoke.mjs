import { chromium } from "playwright";
import fs from "node:fs/promises";
import assert from "node:assert/strict";
const before = process.argv.includes("--before"),
  phase = before ? "before" : "after",
  dir = "artifacts/s85-intake-detail";
await fs.mkdir(dir, { recursive: true });
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--enable-unsafe-swiftshader", "--disable-audio-output"],
});
const page = await browser.newPage({ viewport: { width: 1200, height: 850 } }),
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
    auditLab.scene.controls.enableDamping = false;
    auditLab.scene.selectCylinder(-1);
    auditLab.scene.setView("Normal");
  });
  await page.waitForTimeout(1200);
  for (const [name, target, position] of [
    ["intake-cuff", [-1.15, 2.45, 1.2], [-3.1, 3.4, 3.5]],
    ["coil-connectors", [-0.4, 2.17, 1.2], [0.2, 3.1, 3.3]],
    ["throttles-closed", [-0.3, 2.36, 0], [-1.5, 5, 1.4]],
    ["throttles-open", [-0.3, 2.36, 0], [-1.5, 5, 1.4]],
  ]) {
    await page.evaluate(
      ({ name, target, position }) => {
        const s = auditLab.scene,
          m = s.model;
        s.targetPosition = s.targetLook = undefined;
        if (name.startsWith("throttles")) {
          // Inspection only: remove the two collector shells/emblems identically
          // in both captures to see the existing live ten-throttle mechanism.
          m.group.traverse((o) => {
            if (
              /intake air collector$|collector emblem$|central clamshell seam|detail collector bank/.test(
                o.name,
              )
            )
              o.visible = false;
          });
          auditLab.engine.state.throttle = name.endsWith("open") ? 1 : 0;
          m.update(auditLab.engine.state, 0);
        }
        s.controls.target.set(...target);
        s.camera.position.set(...position);
        s.controls.update();
      },
      { name, target, position },
    );
    await page.waitForTimeout(200);
    if (name.startsWith("throttles")) {
      const angles = await page.evaluate(() =>
        auditLab.scene.model.throttles.map((o) => o.rotation.z),
      );
      for (const angle of angles)
        assert.ok(
          Math.abs(angle - (name.endsWith("open") ? Math.PI * 0.46 : 0)) < 1e-6,
        );
    }
    await page.screenshot({
      path: `${dir}/${phase}-${name}.png`,
      timeout: 60000,
    });
  }
  await page.evaluate(() => {
    auditLab.scene.setView("Normal");
    auditLab.scene.preset("Overview");
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${dir}/${phase}-phone.png`, timeout: 60000 });
  const metrics = await page.evaluate(() => ({
    memory: auditLab.scene.renderer.info.memory,
    render: auditLab.scene.renderer.info.render,
    overflow: document.documentElement.scrollWidth > innerWidth + 1,
  }));
  assert.equal(metrics.overflow, false);
  assert.deepEqual(errors, []);
  await fs.writeFile(
    `${dir}/${phase}-intake-results.json`,
    JSON.stringify({ metrics, errors }, null, 2),
  );
  console.log(JSON.stringify({ phase, metrics, errors }));
} finally {
  await browser.close();
}
