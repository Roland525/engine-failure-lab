import { chromium } from "playwright";
import fs from "node:fs/promises";
import assert from "node:assert/strict";
const phase = process.argv.includes("--before") ? "before" : "after",
  dir = "artifacts/s85-detail";
await fs.mkdir(dir, { recursive: true });
const browser = await chromium.launch({
    channel: "chrome",
    headless: true,
    args: ["--enable-unsafe-swiftshader", "--disable-audio-output"],
  }),
  page = await browser.newPage({ viewport: { width: 1440, height: 900 } }),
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
  await page.goto(process.env.DASHBOARD_URL ?? "http://127.0.0.1:5186/", {
    waitUntil: "domcontentloaded",
    timeout: 90000,
  });
  await page.waitForFunction(() => globalThis.auditLab?.scene, {
    timeout: 90000,
  });
  await page.evaluate(async () => {
    auditLab.paused = true;
    const { Engine } = await import("/src/simulation/engine.ts"),
      { engineSetup } = await import("/src/data/engines.ts");
    auditLab.engine = new Engine(engineSetup("bmw-s85"));
    auditLab.ui.syncSetup(auditLab.engine.setup);
    auditLab.scene.update(auditLab.engine.state, 0);
    auditLab.scene.controls.enableDamping = false;
    auditLab.scene.selectCylinder(-1);
    auditLab.scene.setView("Normal");
  });
  for (const [name, target, camera] of [
    ["three-quarter", [0, 1.8, 0], [-6.4, 4.2, 6.5]],
    ["front", [-0.3, 1.65, 0], [-8.1, 2.1, 0.01]],
    ["top", [-0.05, 2.15, 0], [-1.8, 8.1, 2.3]],
  ]) {
    await page.evaluate(
      ({ target, camera }) => {
        const s = auditLab.scene;
        s.targetPosition = s.targetLook = undefined;
        s.controls.target.set(...target);
        s.camera.position.set(...camera);
        s.controls.update();
      },
      { target, camera },
    );
    await page.screenshot({ path: `${dir}/${phase}-${name}.png` });
  }
  // A second, explicitly isolated view lets the factory front photograph be
  // compared without the test stand's radiator obscuring the accessory drive.
  await page.evaluate(() => {
    const s = auditLab.scene;
    globalThis.referenceHidden = s.model.group.children
      .filter((o) => o !== s.model.powertrain)
      .map((o) => [o, o.visible]);
    referenceHidden.push(
      [s.model.gearbox.group, s.model.gearbox.group.visible],
      [s.workshopGroup, s.workshopGroup.visible],
    );
    for (const [o] of referenceHidden) o.visible = false;
  });
  for (const [name, target, camera] of [
    ["engine-front", [-0.2, 1.65, 0], [-7.1, 1.9, 0.01]],
    ["engine-three-quarter", [-0.2, 1.8, 0], [-5.4, 4.2, 5.5]],
    ["engine-close", [-0.2, 1.85, 0.5], [-3.6, 3.4, 4.1]],
    ["head-close", [-0.1, 1.95, 1.1], [-2.7, 2.6, 3.8]],
  ]) {
    await page.evaluate(
      ({ target, camera }) => {
        const s = auditLab.scene;
        s.targetPosition = s.targetLook = undefined;
        s.controls.target.set(...target);
        s.camera.position.set(...camera);
        s.controls.update();
      },
      { target, camera },
    );
    await page.screenshot({ path: `${dir}/${phase}-${name}.png` });
  }
  await page.evaluate(() => {
    for (const [o, visible] of referenceHidden) o.visible = visible;
    delete globalThis.referenceHidden;
  });
  const metrics = await page.evaluate(() => {
    const scene = auditLab.scene,
      geometry = new Set();
    let meshes = 0,
      triangles = 0,
      casters = 0;
    scene.model.group.traverse((o) => {
      if (!o.isMesh) return;
      meshes++;
      geometry.add(o.geometry);
      triangles +=
        ((o.geometry.index?.count ?? o.geometry.attributes.position.count) /
          3) *
        (o.isInstancedMesh ? o.count : 1);
      if (o.castShadow) casters++;
    });
    return {
      meshes,
      geometries: geometry.size,
      triangles,
      casters,
      memory: scene.renderer.info.memory,
      render: scene.renderer.info.render,
    };
  });
  await fs.writeFile(
    `${dir}/${phase}-metrics.json`,
    JSON.stringify(metrics, null, 2),
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => auditLab.scene.preset("Overview"));
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${dir}/${phase}-phone.png` });
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ phase, errors, metrics }));
} finally {
  await browser.close();
}
