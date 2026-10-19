import { chromium } from "playwright";
import fs from "node:fs/promises";
import assert from "node:assert/strict";

const phase = process.argv.includes("--before") ? "before" : "after";
const dir = process.env.CAPTURE_DIR ?? "artifacts/s85-full-remaster";
await fs.mkdir(dir, { recursive: true });
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--enable-unsafe-swiftshader", "--disable-audio-output"],
});
const page = await browser.newPage({ viewport: { width: 1600, height: 1100 } });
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
  await page.goto(process.env.DASHBOARD_URL ?? "http://127.0.0.1:5195/", {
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
  const views = [
    ["front", [-0.3, 1.65, 0], [-7.5, 2.1, 0.001]],
    ["rear", [0, 1.7, 0], [7.4, 2.2, 0.001]],
    ["left", [-0.2, 1.7, 0], [-0.2, 2.0, 6.2]],
    // Stay in front of the workshop wall at z=-5; the old complete right
    // view captured its opaque back face instead of the engine.
    ["right", [-0.2, 1.7, 0], [-0.2, 2.0, -4.6]],
    ["top", [-0.2, 1.8, 0], [-0.2, 8, 0.001]],
    ["three-quarter", [-0.3, 1.8, 0], [-4.9, 4.5, 5.7]],
  ];
  const capture = async (prefix) => {
    for (const [name, target, position] of views) {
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
      await page.waitForTimeout(100);
      await page.screenshot({ path: `${dir}/${phase}-${prefix}${name}.png` });
    }
  };
  await capture("");
  await page.evaluate(() => {
    const s = auditLab.scene,
      m = s.model;
    globalThis.hiddenForInspection = m.group.children
      .filter(
        (o) =>
          /radiator|coolant upper radiator hose|coolant lower return|coolant expansion|expansion tank|12V starter battery|starter power cable/i.test(
            o.name,
          ) ||
          o === m.fan ||
          o.userData.electrical,
      )
      .map((o) => [o, o.visible]);
    hiddenForInspection.push(
      [m.gearbox.group, m.gearbox.group.visible],
      [s.workshopGroup, s.workshopGroup.visible],
    );
    globalThis.preInspectionRender = s.imageRenderer.render;
    s.imageRenderer.render = function (...args) {
      hiddenForInspection.forEach(([o]) => (o.visible = false));
      preInspectionRender.apply(this, args);
    };
  });
  // Explicit isolation only: no engine geometry is hidden to conceal defects.
  await capture("isolated-");
  await page.evaluate(() => {
    const m = auditLab.scene.model;
    const lids = m.cover.children.filter((o) =>
      /intake air collector$|air collector emblem$|S85 detail collector|central clamshell seam/.test(
        o.name,
      ),
    );
    globalThis.inspectionLids = lids.map((o) => [o, o.visible]);
    hiddenForInspection.push(...inspectionLids);
  });
  for (const throttle of [0, 1]) {
    await page.evaluate((throttle) => {
      auditLab.engine.state.throttle = throttle;
      const s = auditLab.scene;
      s.targetPosition = s.targetLook = undefined;
      s.controls.target.set(-0.3, 2.1, 0);
      s.camera.position.set(-2.6, 5.5, 2.6);
      s.controls.update();
    }, throttle);
    await page.waitForTimeout(120);
    await page.screenshot({
      path: `${dir}/${phase}-collectors-removed-throttle-${throttle}.png`,
    });
  }
  await page.evaluate(() => {
    auditLab.engine.state.throttle = 0;
    hiddenForInspection.splice(
      hiddenForInspection.length - inspectionLids.length,
    );
    inspectionLids.forEach(([o, v]) => (o.visible = v));
    delete globalThis.inspectionLids;
  });
  await page.evaluate(() => {
    auditLab.scene.imageRenderer.render = preInspectionRender;
    delete globalThis.preInspectionRender;
    hiddenForInspection.forEach(([o, v]) => (o.visible = v));
    delete globalThis.hiddenForInspection;
    auditLab.scene.setView("X-Ray");
  });
  await page.screenshot({ path: `${dir}/${phase}-cutaway.png` });
  await page.evaluate(() => {
    auditLab.scene.setView("Normal");
    auditLab.scene.preset("Engine");
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${dir}/${phase}-phone.png` });
  const metrics = await page.evaluate(() => ({
    memory: auditLab.scene.renderer.info.memory,
    render: auditLab.scene.renderer.info.render,
    overflow: document.documentElement.scrollWidth > innerWidth + 1,
  }));
  assert.equal(metrics.overflow, false);
  assert.deepEqual(errors, []);
  await fs.writeFile(
    `${dir}/${phase}-metrics.json`,
    JSON.stringify({ metrics, errors }, null, 2),
  );
  console.log(JSON.stringify({ phase, metrics, errors }));
} finally {
  await browser.close();
}
