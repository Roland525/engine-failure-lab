import { chromium } from "playwright";
import fs from "node:fs/promises";
import assert from "node:assert/strict";
const phase = process.argv.includes("--before") ? "before" : "after";
const directory = "artifacts/engine-remaster";
await fs.mkdir(directory, { recursive: true });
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
  const metrics = [];
  for (const id of ["bmw-s85", "audi-ea837"]) {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.selectOption("#engine-choice", id);
    await page.waitForFunction(
      (id) => auditLab.scene.model.engineId === id,
      id,
    );
    await page.evaluate(() => {
      auditLab.paused = true;
      auditLab.scene.controls.enableDamping = false;
    });
    await page.waitForTimeout(1500);
    if (phase === "after") {
      await page.waitForFunction(() => auditLab.scene.model.zones
        .flatMap(z => [z.mesh.material.map, z.mesh.material.normalMap, z.mesh.material.roughnessMap])
        .filter(t => t?.name.startsWith("ambientCG:"))
        .every(t => t.image?.naturalWidth > 0));
      const surfaces = await page.evaluate(() => auditLab.scene.model.zones
        .map(z => z.mesh.material.normalMap).filter(t => t?.name.startsWith("ambientCG:"))
        .map(t => ({ name: t.name, width: t.image.naturalWidth })));
      assert.ok(surfaces.some(t => t.name.includes("Plastic012A")));
      assert.ok(surfaces.every(t => t.width === 1024));
    }
    for (const [name, target, camera] of [
      ["assembly", [0.4, 1.7, 0], [-5.2, 4, 6.2]],
      ["close", [0, 2, 0.3], [-3.4, 3.6, 4.1]],
      ["top", [0, 1.9, 0], [-1.1, 7, 1.6]],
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
      await page.waitForTimeout(200);
      await page.screenshot({
        path: `${directory}/${phase}-${id}-${name}.png`,
      });
    }
    await page.evaluate(() => auditLab.scene.setView("X-Ray"));
    await page.screenshot({ path: `${directory}/${phase}-${id}-cutaway.png` });
    await page.evaluate(() => {
      auditLab.scene.setView("Normal");
      auditLab.scene.preset("Overview");
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${directory}/${phase}-${id}-phone.png` });
    metrics.push(
      await page.evaluate(() => {
        const s = auditLab.scene;
        return {
          engine: s.model.engineId,
          memory: { ...s.renderer.info.memory },
          render: { ...s.renderer.info.render },
          maps: [
            ...new Set(
              s.model.zones
                .map((z) => z.mesh.material.normalMap?.name)
                .filter(Boolean),
            ),
          ],
        };
      }),
    );
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
  }
  assert.deepEqual(errors, []);
  await fs.writeFile(
    `${directory}/${phase}-metrics.json`,
    JSON.stringify({ metrics, errors }, null, 2),
  );
  console.log(JSON.stringify({ phase, metrics, errors }));
} finally {
  await browser.close();
}
