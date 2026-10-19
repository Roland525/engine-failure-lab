import { chromium } from "playwright";
import fs from "node:fs/promises";
import assert from "node:assert/strict";
const dir = "artifacts/s85-ignition-covers";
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
  await page.goto(process.env.DASHBOARD_URL ?? "http://127.0.0.1:5195/");
  await page.waitForFunction(() => globalThis.auditLab?.scene);
  await page.selectOption("#engine-choice", "bmw-s85");
  await page.waitForFunction(
    () =>
      auditLab.engine.state.engineId === "bmw-s85" &&
      auditLab.engine.state.cylinders.length === 10,
  );
  await page.waitForTimeout(250);
  await page.click('[data-action="tool"][data-value="hammer"]');
  const hits = [];
  for (const bank of [1, 2]) {
    await page.evaluate(async (bank) => {
      const T = await import("/node_modules/.vite/deps/three.js"),
        s = auditLab.scene;
      auditLab.paused = true;
      s.controls.enableDamping = false;
      s.controls.minDistance = 0.2;
      s.targetPosition = s.targetLook = undefined;
      s.setView("Normal");
      s.setHammer(true);
      s.hammerEnergy = 60;
      const mesh = s.model.group.getObjectByName(
        `S85 moulded ignition cover bank ${bank}`,
      );
      s.model.group.updateMatrixWorld(true);
      const centre = mesh.localToWorld(new T.Vector3(-0.25, 1.84, 0));
      s.controls.target.copy(centre);
      s.camera.position
        .copy(centre)
        .add(new T.Vector3(0.2, 0.7, bank === 1 ? 2.8 : -2.8));
      s.controls.update();
      globalThis.coverPick = () => {
        const rect = s.renderer.domElement.getBoundingClientRect(),
          p = new T.Vector3();
        for (let i = 0; i < mesh.geometry.attributes.position.count; i += 7) {
          mesh.getVertexPosition(i, p);
          mesh.localToWorld(p).project(s.camera);
          const x = rect.left + ((p.x + 1) * rect.width) / 2,
            y = rect.top + ((1 - p.y) * rect.height) / 2;
          if (x < 400 || x > 1400 || y < 250 || y > 790) continue;
          const hit = s.pickSurface(x, y),
            strike = hit && s.strikeFromHit(hit);
          // Keep the click inside the rendered surface. A boundary vertex can
          // raycast to the coil below after subpixel rounding by the mouse API.
          const interior = [
            [-5, 0],
            [5, 0],
            [0, -5],
            [0, 5],
          ].every(([dx, dy]) => {
            const neighbor = s.pickSurface(x + dx, y + dy);
            return (
              neighbor &&
              s.model.zones[s.strikeFromHit(neighbor)?.mesh]?.mesh === mesh
            );
          });
          if (strike && s.model.zones[strike.mesh]?.mesh === mesh && interior)
            return { x, y, id: strike.mesh };
        }
        throw Error(`No visible ignition cover bank${bank}`);
      };
    }, bank);
    await page.waitForTimeout(150);
    await page.screenshot({ path: `${dir}/after-bank${bank}-close.png` });
    const pick = await page.evaluate(() => coverPick());
    await page.evaluate(() => (auditLab.paused = false));
    await page.mouse.click(pick.x, pick.y);
    await page
      .waitForFunction(
        (id) => auditLab.scene.model.impacts.owned.has(id),
        pick.id,
        { timeout: 20000 },
      )
      .catch(async (error) => {
        console.log(
          JSON.stringify(
            await page.evaluate(
              (pick) => ({
                pick,
                paused: auditLab.paused,
                hammer: auditLab.scene.hammerMode,
                element: document
                  .elementFromPoint(pick.x, pick.y)
                  ?.outerHTML.slice(0, 300),
                impacts: auditLab.engine.state.impacts,
                owned: [...auditLab.scene.model.impacts.owned.keys()],
                current: (() => {
                  const s = auditLab.scene,
                    h = s.pickSurface(pick.x, pick.y);
                  return h && s.strikeFromHit(h);
                })(),
              }),
              pick,
            ),
          ),
        );
        await page.screenshot({ path: `${dir}/failed-strike.png` });
        throw error;
      });
    const hit = await page.evaluate(() => {
      auditLab.paused = true;
      return auditLab.engine.state.impacts.at(-1);
    });
    assert.equal(hit.mesh, pick.id);
    assert.equal(hit.target, "head");
    assert.equal(hit.material, "plastic");
    await page.screenshot({ path: `${dir}/after-bank${bank}-dent.png` });
    hits.push({
      bank,
      id: hit.mesh,
      target: hit.target,
      material: hit.material,
    });
  }
  const rewind = await page.evaluate(() => {
    const s = auditLab.scene;
    s.setHammer(false);
    auditLab.engine.state.impacts = [];
    s.model.update(auditLab.engine.state, 0);
    s.setView("X-Ray");
    if (
      [1, 2].some(
        (bank) =>
          s.model.group.getObjectByName(
            `S85 moulded ignition cover bank ${bank}`,
          ).visible,
      )
    )
      throw Error("Cover remains in X-Ray");
    return s.model.impacts.owned.size;
  });
  assert.equal(rewind, 0);
  await page.screenshot({ path: `${dir}/after-xray-wiring.png` });
  await page.evaluate(() => {
    const s = auditLab.scene;
    s.setView("Normal");
    s.model.setExploded(true);
    s.model.update(auditLab.engine.state, 1);
  });
  await page.waitForTimeout(120);
  await page.screenshot({ path: `${dir}/after-exploded.png` });
  assert.deepEqual(errors, []);
  const result = { hits, rewindOwnedGeometry: rewind, errors };
  await fs.writeFile(
    `${dir}/cover-operation.json`,
    JSON.stringify(result, null, 2),
  );
  console.log(JSON.stringify(result));
} finally {
  await browser.close();
}
