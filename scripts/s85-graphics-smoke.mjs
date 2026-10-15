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
  const bankHits = [];
  for (const cylinder of [1, 8]) {
    await page.evaluate(async (cylinder) => {
      const T = await import("/node_modules/.vite/deps/three.js");
      const e = auditLab.engine,
        s = auditLab.scene;
      e.repair();
      auditLab.paused = true;
      s.setView("X-Ray");
      s.setHammer(true);
      s.hammerEnergy = 100;
      s.targetPosition = s.targetLook = undefined;
      s.model.group.updateMatrixWorld(true);
      const part = s.model.pistons[cylinder],
        bounds = new T.Box3().setFromObject(part),
        center = bounds.getCenter(new T.Vector3());
      s.controls.target.copy(center);
      s.camera.position
        .copy(center)
        .add(new T.Vector3(0.1, 0.9, cylinder < 5 ? 1.8 : -1.8));
      s.controls.update();
      globalThis.auditPick = () => {
        const rect = s.renderer.domElement.getBoundingClientRect();
        for (const x of [0.25, 0.5, 0.75])
          for (const y of [0.25, 0.5, 0.75])
            for (const z of [0.25, 0.5, 0.75]) {
              const p = new T.Vector3(
                T.MathUtils.lerp(bounds.min.x, bounds.max.x, x),
                T.MathUtils.lerp(bounds.min.y, bounds.max.y, y),
                T.MathUtils.lerp(bounds.min.z, bounds.max.z, z),
              ).project(s.camera);
              const px = rect.left + ((p.x + 1) * rect.width) / 2,
                py = rect.top + ((1 - p.y) * rect.height) / 2;
              if (py < 200 || py > 700) continue;
              const hit = s.pickSurface(px, py),
                strike = hit && s.strikeFromHit(hit);
              if (strike?.target === "piston" && strike.cylinder === cylinder) {
                auditLab.paused = false;
                return { x: px, y: py };
              }
            }
        throw Error(`No visible piston in bank ${cylinder < 5 ? 1 : 2}`);
      };
    }, cylinder);
    await page.waitForTimeout(100);
    const click = await page.evaluate(() => auditPick());
    await page.mouse.click(click.x, click.y);
    await page.waitForTimeout(150);
    const hit = await page.evaluate(() => {
      auditLab.paused = true;
      return auditLab.engine.state.impacts?.at(-1);
    });
    assert.equal(hit?.cylinder, cylinder);
    assert.equal(hit?.target, "piston");
    await page.waitForFunction(
      (mesh) => auditLab.scene.model.impacts.owned.has(mesh),
      hit.mesh,
      { timeout: 15000 },
    );
    await page.screenshot({
      path: `${dir}/s85-bank${cylinder < 5 ? 1 : 2}-hammer-piston.png`,
    });
    bankHits.push({
      cylinder: hit.cylinder,
      target: hit.target,
      mesh: hit.mesh,
    });
  }
  await page.evaluate(() => {
    auditLab.scene.setHammer(false);
    auditLab.scene.selectCylinder(-1);
    auditLab.scene.setView("Normal");
  });
  const exhaustChecks = [];
  for (const scenario of ["wetGasket", "liftPops"]) {
    const composition = await page.evaluate(async (scenario) => {
      const { Engine } = await import("/src/simulation/engine.ts"),
        { engineSetup } = await import("/src/data/engines.ts"),
        { experiments } = await import("/src/game/experiments.ts");
      const e = (auditLab.engine = new Engine({
        ...engineSetup("bmw-s85"),
        ...experiments[scenario].patch,
      }));
      e.ignition = true;
      e.throttle = 0.6;
      Object.assign(e.state, {
        status: "RUNNING",
        rpm: 4500,
        exhaustGasTemp: 800,
        exhaustTemp: 700,
        headTemp: 90,
        oilTemp: 85,
        coolantTemp: 95,
      });
      for (let i = 0; i < 360; i++) e.step(1 / 120);
      if (scenario === "liftPops") {
        e.throttle = 0;
        const initial = e.state.exhaust.afterfireSequence;
        for (let i = 0; i < 600; i++) {
          e.step(1 / 120);
          if (e.state.exhaust.afterfireSequence > initial) {
            for (let j = 0; j < 4; j++) e.step(1 / 120);
            break;
          }
        }
        if (e.state.exhaust.afterfireSequence === initial)
          throw Error("S85 has no real lift-off afterfire");
      }
      auditLab.scene.update(e.state, 0);
      return structuredClone(e.state.exhaust);
    }, scenario);
    await pose([4.5, 0.95, 2.65], [6.5, 1.8, 4.8]);
    await page.screenshot({ path: `${dir}/s85-${scenario}.png` });
    exhaustChecks.push({ scenario, composition });
    if (scenario === "wetGasket") assert(composition.steam > 0.02);
  }
  const rupture = await page.evaluate(async () => {
    const { Engine } = await import("/src/simulation/engine.ts"),
      { engineSetup } = await import("/src/data/engines.ts");
    const e = (auditLab.engine = new Engine(engineSetup("bmw-s85")));
    e.state.rpm = 7200;
    e.state.oilPressure = 4.5;
    e.fail("rod", 8, undefined, true);
    for (let i = 0; i < 48; i++) e.step(1 / 120);
    auditLab.scene.selectCylinder(-1);
    auditLab.scene.setView("Normal");
    auditLab.scene.update(e.state, 0);
    return {
      spill: e.state.oilSpilled,
      spray: e.state.oilSpray,
      puddle: auditLab.scene.model.oilSystem.puddle.visible,
      origin: auditLab.scene.model.oilSystem.puddle.position.toArray(),
    };
  });
  assert(rupture.spill > 0 && rupture.spray > 0 && rupture.puddle);
  assert(rupture.origin[2] < 0);
  await pose([0.58, 1.08, -0.79], [2.2, 1.4, -3.5]);
  await page.screenshot({ path: `${dir}/s85-bank2-casting-rupture-oil.png` });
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
  const result = {
    assembly,
    tuning,
    bankHits,
    exhaustChecks,
    resources,
    rupture,
    errors,
  };
  await fs.writeFile(`${dir}/metrics.json`, JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result));
} finally {
  await browser.close();
}
