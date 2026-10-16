import { chromium } from "playwright";
import fs from "node:fs/promises";
import assert from "node:assert/strict";
const phase = process.argv.includes("--before") ? "before" : "after";
const dir = process.env.CAPTURE_DIR ?? "artifacts/s85-casting";
await fs.mkdir(dir, { recursive: true });
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--enable-unsafe-swiftshader", "--disable-audio-output"],
});
const page = await browser.newPage({
  viewport: { width: 1440, height: 1000 },
  deviceScaleFactor: 1,
});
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
  await page.goto(process.env.DASHBOARD_URL ?? "http://127.0.0.1:5174/", {
    waitUntil: "domcontentloaded",
  });
  await page.waitForFunction(() => globalThis.auditLab?.scene);
  await page.selectOption("#engine-choice", "bmw-s85");
  await page.waitForFunction(() => auditLab.scene.model.engineId === "bmw-s85");
  await page.evaluate(() => {
    const s = auditLab.scene;
    auditLab.paused = true;
    s.controls.enableDamping = false;
    s.selectCylinder(-1);
    s.setView("Normal");
  });
  await page.waitForTimeout(1500);
  for (const [name, target, position] of [
    ["side", [0, 1.7, 0], [-0.25, 1.65, 6]],
    ["lower-case", [-0.1, 1.1, 0], [-2.8, 0.53, 4.6]],
    ["front", [-0.3, 1.65, 0], [-7.5, 2.2, 0.01]],
    ["three-quarter", [0, 1.8, 0], [-4.7, 3.9, 5.6]],
    ["top", [0, 2.1, 0], [-1.5, 6.4, 1.8]],
  ]) {
    await page.evaluate(
      ({ target, position }) => {
        const s = auditLab.scene;
        s.targetPosition = s.targetLook = undefined;
        s.controls.target.set(...target);
        s.camera.position.set(...position);
        s.controls.update();
      },
      { target, position },
    );
    await page.waitForTimeout(150);
    await page.screenshot({ path: `${dir}/${phase}-${name}.png` });
  }
  await page.evaluate(() => auditLab.scene.setView("X-Ray"));
  await page.screenshot({ path: `${dir}/${phase}-cutaway.png` });
  await page.evaluate(() => {
    auditLab.scene.setView("Normal");
    auditLab.scene.preset("Overview");
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${dir}/${phase}-phone.png` });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
  const metrics = await page.evaluate(() => {
    const s = auditLab.scene;
    return { memory: s.renderer.info.memory, render: s.renderer.info.render };
  });
  assert.deepEqual(errors, []);
  await fs.writeFile(
    `${dir}/${phase}-metrics.json`,
    JSON.stringify({ metrics, errors }, null, 2),
  );
  console.log(JSON.stringify({ phase, metrics, errors }));
} finally {
  await browser.close();
}
