import { chromium } from "playwright";
import fs from "node:fs/promises";
import assert from "node:assert/strict";
const dir = "artifacts/s85-close-catalysts";
await fs.mkdir(dir, { recursive: true });
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--enable-unsafe-swiftshader", "--disable-audio-output"],
});
const page = await browser.newPage({ viewport: { width: 1600, height: 1100 } }),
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
  await page.goto(process.env.DASHBOARD_URL ?? "http://127.0.0.1:5195/", {
    waitUntil: "domcontentloaded",
  });
  await page.waitForFunction(() => globalThis.auditLab?.scene);
  await page.selectOption("#engine-choice", "bmw-s85");
  await page.waitForFunction(() => auditLab.scene.model.engineId === "bmw-s85");
  const hits = [];
  for (const bank of [1, 2]) {
    await page.evaluate(async (bank) => {
      const T = await import("/node_modules/.vite/deps/three.js");
      const s = auditLab.scene,
        m = s.model;
      auditLab.paused = true;
      s.controls.enableDamping = false;
      s.controls.minDistance = 0.2;
      s.targetPosition = s.targetLook = undefined;
      s.selectCylinder(-1);
      s.setView("Normal");
      s.setHammer(true);
      s.hammerEnergy = 80;
      m.group.updateMatrixWorld(true);
      const cat = m.group.getObjectByName(
        `S85 near-engine catalyst bank ${bank}`,
      );
      const centre = cat.localToWorld(new T.Vector3(0, 0.43, 0));
      s.controls.target.copy(centre);
      s.camera.position
        .copy(centre)
        .add(new T.Vector3(0.85, 0.9, bank === 1 ? 1.7 : -1.7));
      s.controls.update();
      globalThis.catalystPick = () => {
        const rect = s.renderer.domElement.getBoundingClientRect();
        for (let i = 0; i < 24; i++)
          for (const u of [0.31, 0.43, 0.55]) {
            const p = cat
              .localToWorld(
                new T.Vector3(
                  0.224 * Math.cos((i * Math.PI) / 12),
                  u,
                  0.224 * Math.sin((i * Math.PI) / 12),
                ),
              )
              .project(s.camera);
            const x = rect.left + ((p.x + 1) * rect.width) / 2,
              y = rect.top + ((1 - p.y) * rect.height) / 2;
            if (y < 210 || y > 850) continue;
            const hit = s.pickSurface(x, y),
              strike = hit && s.strikeFromHit(hit);
            if (
              strike &&
              new RegExp(
                `S85 (near-engine catalyst|vented catalyst shield) bank ${bank}$`,
              ).test(m.zones[strike.mesh]?.mesh.name)
            ) {
              auditLab.paused = false;
              return { x, y };
            }
          }
        throw Error(`No visible catalyst surface bank${bank}`);
      };
    }, bank);
    await page.waitForTimeout(180);
    await page.screenshot({
      path: `${dir}/after-catalyst-bank${bank}-close.png`,
    });
    const click = await page.evaluate(() => catalystPick());
    await page.mouse.click(click.x, click.y);
    await page.waitForTimeout(150);
    const hit = await page.evaluate(() => {
      auditLab.paused = true;
      return auditLab.engine.state.impacts?.at(-1);
    });
    assert.equal(hit?.target, "exhaust");
    await page.waitForFunction(
      (id) => auditLab.scene.model.impacts.owned.has(id),
      hit.mesh,
      { timeout: 15000 },
    );
    await page.screenshot({
      path: `${dir}/after-catalyst-bank${bank}-hammer.png`,
    });
    hits.push({ bank, mesh: hit.mesh, target: hit.target });
  }
  const rewind = await page.evaluate(() => {
    auditLab.engine.state.impacts = [];
    auditLab.scene.model.update(auditLab.engine.state, 0);
    auditLab.scene.setHammer(false);
    return auditLab.scene.model.impacts.owned.size;
  });
  assert.equal(rewind, 0);
  await page.screenshot({ path: `${dir}/after-catalyst-rewind.png` });
  await page.evaluate(() => auditLab.scene.setView("X-Ray"));
  await page.waitForTimeout(180);
  await page.screenshot({ path: `${dir}/after-catalyst-foil-xray.png` });
  assert.deepEqual(errors, []);
  const result = { hits, rewindOwnedGeometry: rewind, errors };
  await fs.writeFile(
    `${dir}/catalyst-operation.json`,
    JSON.stringify(result, null, 2),
  );
  console.log(JSON.stringify(result));
} finally {
  await browser.close();
}
