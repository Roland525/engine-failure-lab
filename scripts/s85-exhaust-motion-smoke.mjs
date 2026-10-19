import { chromium } from "playwright";
import fs from "node:fs/promises";
import assert from "node:assert/strict";
const dir = "artifacts/s85-exhaust-motion";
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
  await page.goto(process.env.DASHBOARD_URL ?? "http://127.0.0.1:5195/");
  await page.waitForFunction(() => globalThis.auditLab?.scene);
  await page.selectOption("#engine-choice", "bmw-s85");
  const motion = await page.evaluate(async () => {
    const T = await import("/node_modules/.vite/deps/three.js"),
      lab = auditLab,
      m = lab.scene.model;
    lab.paused = true;
    const s = structuredClone(lab.engine.state);
    s.cylinders.forEach((c) => (c.combustion = 1));
    let gap = 0;
    for (const rpm of [780, 8250, 0])
      for (let step = 0; step <= 40; step++) {
        m.update({ ...s, rpm, angle: (step * Math.PI) / 10 }, 0);
        m.group.updateMatrixWorld(true);
        for (const bank of [1, 2]) {
          const cat = m.group.getObjectByName(
              `S85 near-engine catalyst bank ${bank}`,
            ),
            pipe = m.group.getObjectByName(
              `S85 bank ${bank} five-into-one collector`,
            );
          for (const [u, key] of [
            [0.04, "inlet"],
            [0.84, "outlet"],
          ])
            gap = Math.max(
              gap,
              cat
                .localToWorld(new T.Vector3(0, u, 0))
                .distanceTo(
                  pipe.localToWorld(new T.Vector3(...cat.userData[key])),
                ),
            );
        }
      }
    return { maxJointGap: gap, zones: m.zones.length };
  });
  assert(motion.maxJointGap < 1e-6);
  const hits = [];
  for (const [slug, name, target, offset] of [
    [
      "bank1",
      "S85 bank 1 five-into-one collector",
      [3.2, 0.94, 1.25],
      [0, 0.9, 1.8],
    ],
    [
      "bank2",
      "S85 bank 2 five-into-one collector",
      [3.1, 0.55, -1.45],
      [0.5, 0.2, -1.8],
    ],
    [
      "merge",
      "S85 bench two-inlet exhaust merge",
      [3.45, 0.82, 1.18],
      [0.6, 1, 1.5],
    ],
    [
      "bellows",
      "Downpipe into supported silencer",
      [3.54, 0.72, 1.18],
      [0.3, 0.8, 1.3],
    ],
  ]) {
    await page.evaluate(
      ({ name, target, offset }) => {
        const s = auditLab.scene;
        auditLab.paused = true;
        s.controls.enableDamping = false;
        s.controls.minDistance = 0.2;
        s.targetPosition = s.targetLook = undefined;
        s.controls.target.set(...target);
        s.camera.position.set(...target.map((v, i) => v + offset[i]));
        s.controls.update();
        s.setHammer(true);
        s.hammerEnergy = 60;
        s.model.group.updateMatrixWorld(true);
        globalThis.pipePick = () => {
          const mesh = s.model.group.getObjectByName(name),
            rect = s.renderer.domElement.getBoundingClientRect(),
            positions = mesh.geometry.attributes.position;
          const p = s.camera.position.clone();
          for (let i = 0; i < positions.count; i += 3) {
            mesh.getVertexPosition(i, p);
            mesh.localToWorld(p).project(s.camera);
            const x = rect.left + ((p.x + 1) * rect.width) / 2,
              y = rect.top + ((1 - p.y) * rect.height) / 2;
            if (x < 350 || x > 1450 || y < 220 || y > 800) continue;
            const hit = s.pickSurface(x, y),
              strike = hit && s.strikeFromHit(hit);
            if (strike && s.model.zones[strike.mesh]?.mesh === mesh)
              return { x, y, id: strike.mesh };
          }
          throw Error(`No exposed pick on ${name}`);
        };
      },
      { name, target, offset },
    );
    await page.waitForTimeout(150);
    await page.screenshot({ path: `${dir}/after-${slug}-close.png` });
    const pick = await page.evaluate(() => pipePick());
    await page.evaluate(() => (auditLab.paused = false));
    await page.mouse.click(pick.x, pick.y);
    await page.waitForFunction(
      (id) => auditLab.scene.model.impacts.owned.has(id),
      pick.id,
      { timeout: 20000 },
    );
    const hit = await page.evaluate(() => {
      auditLab.paused = true;
      return auditLab.engine.state.impacts.at(-1);
    });
    assert.equal(hit.mesh, pick.id);
    assert.equal(hit.target, "exhaust");
    await page.screenshot({ path: `${dir}/after-${slug}-dent.png` });
    hits.push({ slug, id: hit.mesh, target: hit.target });
  }
  const restored = await page.evaluate(() => {
    const m = auditLab.scene.model;
    auditLab.engine.state.impacts = [];
    m.update(auditLab.engine.state, 0);
    auditLab.scene.setHammer(false);
    return m.impacts.owned.size;
  });
  assert.equal(restored, 0);
  assert.deepEqual(errors, []);
  const result = { motion, hits, rewindOwnedGeometry: restored, errors };
  await fs.writeFile(
    `${dir}/motion-operation.json`,
    JSON.stringify(result, null, 2),
  );
  console.log(JSON.stringify(result));
} finally {
  await browser.close();
}
