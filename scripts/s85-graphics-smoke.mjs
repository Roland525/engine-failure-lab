import { chromium } from "playwright";
import fs from "node:fs/promises";
import assert from "node:assert/strict";
const dir = "artifacts/s85-graphics";
await fs.mkdir(dir, { recursive: true });
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--enable-unsafe-swiftshader", "--disable-audio-output"],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on("pageerror", (e) => {
  errors.push(e.message);
  console.error(e.message);
});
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
  await page.evaluate(() => {
    auditLab.paused = true;
    auditLab.scene.controls.enableDamping = false;
  });
  const pose = async (target, camera) => {
    await page.evaluate(
      ({ target, camera }) => {
        const s = auditLab.scene;
        s.targetPosition = s.targetLook = undefined;
        s.controls.minDistance = 0.2;
        s.controls.target.set(...target);
        s.camera.position.set(...camera);
        s.controls.update();
      },
      { target, camera },
    );
    await page.waitForTimeout(180);
  };
  await pose([4.7, 0.68, 1.8], [7.15, 0.4, 4.5]);
  // Reconstruct the original single skin on the same assembly/camera to isolate
  // the underside regression; this fixture exists only inside the audit page.
  await page.evaluate(() => {
    globalThis.auditSkins = [];
    for (const z of auditLab.scene.model.zones) {
      const g = z.mesh.geometry;
      if (z.zone === "exhaust" && g.type === "TubeGeometry") {
        const p = g.parameters;
        const skin = new g.constructor(
          p.path,
          p.tubularSegments,
          p.radius,
          p.radialSegments,
          p.closed,
        );
        auditSkins.push([z.mesh, g, skin]);
        z.mesh.geometry = skin;
      }
    }
  });
  await page.screenshot({ path: `${dir}/i4-outlet-low-skin-baseline.png` });
  await page.evaluate(() => {
    for (const [mesh, original, skin] of auditSkins) {
      mesh.geometry = original;
      skin.dispose();
    }
    delete globalThis.auditSkins;
  });
  await page.screenshot({ path: `${dir}/i4-outlet-low.png` });
  await pose([4.84, 0.72, 2.3], [4.48, 0.78, 3.35]);
  await page.screenshot({ path: `${dir}/i4-outlet-inside.png` });
  await page.evaluate(async () => {
    const { Engine } = await import("/src/simulation/engine.ts");
    const { engineSetup } = await import("/src/data/engines.ts");
    auditLab.engine = new Engine(engineSetup("bmw-s85"));
    auditLab.scene.update(auditLab.engine.state, 0);
  });
  await page.waitForTimeout(350);
  const assembly = await page.evaluate(() => {
    const m = auditLab.scene.model;
    return {
      engineId: m.engineId,
      pistons: m.pistons.length,
      rods: m.rods.length,
      valves: m.valves.length,
      zones: m.zones.length,
    };
  });
  assert.equal(assembly.engineId, "bmw-s85");
  assert.equal(assembly.pistons, 10);
  assert.equal(assembly.rods, 10);
  assert.equal(assembly.valves, 40);
  await pose([0.4, 1.5, 0], [-6, 4.2, 7.7]);
  await page.screenshot({ path: `${dir}/s85-overview.png` });
  await pose([-0.2, 2.17, 0], [3.6, 5.6, 4.4]);
  await page.screenshot({ path: `${dir}/s85-top.png` });
  await page.evaluate(() => auditLab.scene.setView("X-Ray"));
  await pose([-0.1, 1.55, 0], [3.3, 3.2, 5.8]);
  await page.screenshot({ path: `${dir}/s85-internals.png` });
  await page.evaluate(() => {
    auditLab.engine.state.angle = 2.1;
    auditLab.scene.model.update(auditLab.engine.state);
  });
  await page.screenshot({ path: `${dir}/s85-internals-phase.png` });
  await page.evaluate(() => {
    const s = auditLab.engine.state;
    s.parts = {
      rods: "billet-rods",
      pistons: "coated-pistons",
      pump: "high-flow-pump",
      radiator: "triple-core-radiator",
      springs: "titanium-springs",
      turbo: "stock-turbo",
    };
    auditLab.scene.model.update(s);
  });
  await pose([-0.2, 1.56, 0.65], [1.8, 2.7, 3.4]);
  await page.screenshot({ path: `${dir}/s85-tuning-internals.png` });
  const tuning = await page.evaluate(() => {
    const list = [];
    auditLab.scene.model.group.traverse((o) => {
      if (o.visible && o.userData.tuningPart) list.push(o.userData.tuningPart);
    });
    return [...new Set(list)];
  });
  assert(tuning.includes("coated-pistons"));
  assert(tuning.includes("billet-rods"));
  assert(tuning.includes("titanium-springs"));
  await page.evaluate(() => {
    const s = auditLab.engine.state;
    s.cylinders[8].rod = 0.03;
    s.failure = {
      type: "rod",
      cylinder: 8,
      time: 0,
      rpm: 7200,
      angle: 0,
      chain: [],
      damage: {
        mechanism: "rod-buckle",
        seed: 91,
        azimuth: 1,
        severity: 1,
        valve: 0,
      },
    };
    s.time = 1;
    auditLab.scene.model.update(s);
    auditLab.scene.focusCylinder(8);
  });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${dir}/s85-bank2-rod-damage.png` });
  await page.evaluate(() => {
    delete auditLab.engine.state.failure;
    auditLab.engine.state.cylinders[8].rod = 1;
    auditLab.scene.setView("Normal");
  });
  const resources = [];
  for (let i = 0; i < 6; i++) {
    await page.evaluate(async (i) => {
      const { Engine } = await import("/src/simulation/engine.ts");
      const { engineSetup } = await import("/src/data/engines.ts");
      auditLab.engine = new Engine(engineSetup(i % 2 ? "bmw-s85" : "i4-turbo"));
      auditLab.scene.update(auditLab.engine.state, 0);
    }, i);
    await page.waitForTimeout(100);
    resources.push(
      await page.evaluate(() => {
        const i = auditLab.scene.renderer.info;
        return {
          engine: auditLab.scene.model.engineId,
          geometries: i.memory.geometries,
          textures: i.memory.textures,
          calls: i.render.calls,
          triangles: i.render.triangles,
        };
      }),
    );
  }
  // Same engine after warm-up must not accumulate retired geometry on every swap.
  assert(
    resources[5].geometries <= resources[1].geometries + 8,
    JSON.stringify(resources),
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => auditLab.scene.preset("Overview"));
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${dir}/s85-phone.png` });
  assert.deepEqual(errors, []);
  const result = { assembly, tuning, resources, errors };
  await fs.writeFile(`${dir}/metrics.json`, JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result));
} finally {
  await browser.close();
}
