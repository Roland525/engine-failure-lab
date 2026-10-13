import { chromium } from "playwright";
import fs from "node:fs/promises";
import assert from "node:assert/strict";

const phase = process.argv.includes("--baseline") ? "before" : "after";
const out = `artifacts/visual-fidelity/${phase}`;
await fs.mkdir(out, { recursive: true });
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--enable-unsafe-swiftshader", "--disable-audio-output"],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});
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
  await page.evaluate(() => {
    auditLab.paused = true;
    auditLab.scene.renderer.setPixelRatio(1);
    auditLab.scene.resize();
  });
  await page.screenshot({ path: `${out}/overview.png` });
  for (const [name, position, target] of [
    ["engine", [-1.8, 3.65, 4.8], [0, 2.1, 0]],
    ["intake", [0, 3.6, -4.5], [0, 2.1, -0.7]],
    ["turbo", [3.6, 2.9, 3.8], [2.15, 1.95, 0.9]],
    ["gearbox", [5.6, 2.9, 3.6], [3.3, 1.05, -0.25]],
  ]) {
    await page.evaluate(
      ({ position, target }) => {
        const scene = auditLab.scene;
        scene.targetPosition = scene.targetLook = undefined;
        scene.camera.position.set(...position);
        scene.controls.target.set(...target);
        scene.controls.update();
      },
      { position, target },
    );
    await page.waitForTimeout(250);
    await page.locator("#scene").screenshot({ path: `${out}/${name}.png` });
  }
  for (const view of ["X-Ray", "Thermal", "Normal"]) {
    await page.locator(`[data-view="${view}"]`).click();
    await page.waitForTimeout(250);
    const diagnostic = await page.evaluate(() => {
      const scene = auditLab.scene;
      return {
        view: scene.model.view,
        target: scene.renderer.getRenderTarget() === null,
        override: scene.scene.overrideMaterial === null,
        aspect: scene.camera.aspect,
        matrix: Array.from(scene.camera.projectionMatrix.elements),
      };
    });
    assert.equal(diagnostic.view, view);
    assert(diagnostic.target && diagnostic.override);
    assert(diagnostic.matrix.every(Number.isFinite));
    await page.locator("#scene").screenshot({ path: `${out}/${view}.png` });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => auditLab.scene.preset("Overview"));
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/phone.png` });
  const metrics = await page.evaluate(() => {
    const scene = auditLab.scene;
    return {
      geometries: scene.renderer.info.memory.geometries,
      textures: scene.renderer.info.memory.textures,
      render: scene.renderer.info.render,
      canvas: {
        width: scene.renderer.domElement.width,
        height: scene.renderer.domElement.height,
      },
    };
  });
  assert(metrics.canvas.width > 0 && metrics.canvas.height > 0);
  assert.deepEqual(errors, []);
  await fs.writeFile(
    `${out}/verification.json`,
    JSON.stringify({ phase, metrics, errors }, null, 2),
  );
  console.log(
    `${phase}: detailed engine/intake/turbo/gearbox, diagnostics, phone; no render errors.`,
  );
} catch (error) {
  console.error({ errors });
  await page.screenshot({ path: `${out}/error.png` }).catch(() => {});
  throw error;
} finally {
  await browser.close();
}
