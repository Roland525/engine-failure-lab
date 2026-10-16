import { chromium } from "playwright";
import fs from "node:fs/promises";
import assert from "node:assert/strict";
const dir = "artifacts/audi-graphics",
  url = process.env.DASHBOARD_URL ?? "http://127.0.0.1:5186/";
await fs.mkdir(dir, { recursive: true });
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--enable-unsafe-swiftshader", "--disable-audio-output"],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } }),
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
// The dedicated model can be inspected before root integrates scene selection.
// Only the served module is adapted; no scene source is changed on disk.
await page.route("**/src/graphics/scene.ts*", async (route) => {
  const response = await route.fetch();
  let body = await response.text();
  if (!body.includes("audi-engine-model"))
    body =
      'import {AudiEngineModel} from "/src/graphics/audi-engine-model.ts";\n' +
      body.replaceAll(
        'engineId === "bmw-s85" ? new S85EngineModel() : new EngineModel()',
        'engineId === "audi-ea837" ? new AudiEngineModel() : engineId === "bmw-s85" ? new S85EngineModel() : new EngineModel()',
      );
  await route.fulfill({ response, body });
});
try {
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForFunction(() => globalThis.auditLab?.scene, {
    timeout: 90000,
  });
  await page.evaluate(async () => {
    auditLab.paused = true;
    const { Engine } = await import("/src/simulation/engine.ts"),
      { engineSetup } = await import("/src/data/engines.ts");
    const engine = new Engine(engineSetup("audi-ea837"));
    auditLab.engine = engine;
    auditLab.ui.syncSetup(engine.setup);
    auditLab.scene.update(engine.state, 0);
    auditLab.scene.controls.enableDamping = false;
  });
  const pose = async (target, camera) => {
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
    await page.waitForTimeout(180);
  };
  await pose([0.3, 1.6, 0], [-5.7, 4.5, 6.4]);
  const assembly = await page.evaluate(() => ({
    engine: auditLab.scene.model.engineId,
    pistons: auditLab.scene.model.pistons.length,
    valves: auditLab.scene.model.valves.length,
    rotors: auditLab.scene.model.rotors.length,
    zones: auditLab.scene.model.zones.length,
  }));
  assert.equal(assembly.engine, "audi-ea837");
  assert.equal(assembly.pistons, 6);
  assert.equal(assembly.valves, 24);
  assert.equal(assembly.rotors, 2);
  for (const [name, target, camera] of [
    ["three-quarter", [0.1, 1.6, 0], [-5.7, 4.3, 6.4]],
    ["top", [0.1, 1.8, 0], [-1.8, 8.4, 2.2]],
    ["front", [-0.3, 1.7, 0], [-7.1, 2.5, 0.01]],
  ]) {
    await pose(target, camera);
    await page.screenshot({ path: `${dir}/${name}.png` });
  }
  for (const view of ["X-Ray", "Fluids", "Thermal"]) {
    await page.evaluate((view) => auditLab.scene.setView(view), view);
    await pose([0.15, 1.8, 0], [-3.4, 4.4, 4.8]);
    await page.screenshot({ path: `${dir}/${view}.png` });
  }
  await page.evaluate(() => auditLab.scene.setView("X-Ray"));
  await pose([0.03, 2.68, 0], [-1.15, 4.3, 1.5]);
  await page.screenshot({ path: `${dir}/rotor-closeup.png` });
  const bankHits = [];
  for (const [name, cylinder, target] of [
    ["piston", 1, "piston"],
    ["piston", 4, "piston"],
    ["EA837 forward supercharger drive snout", -1, "supercharger-belt"],
  ]) {
    await page.evaluate(
      async ({ name, cylinder, target }) => {
        const T = await import("/node_modules/.vite/deps/three.js");
        const e = auditLab.engine,
          s = auditLab.scene;
        e.repair();
        auditLab.paused = true;
        s.update(e.state, 0);
        s.setView(target === "piston" ? "X-Ray" : "Normal");
        s.setHammer(true);
        s.hammerEnergy = 200;
        s.targetPosition = s.targetLook = undefined;
        s.model.group.updateMatrixWorld(true);
        const part =
            target === "piston"
              ? s.model.pistons[cylinder]
              : s.model.group.getObjectByName(name),
          bounds = new T.Box3().setFromObject(part),
          center = bounds.getCenter(new T.Vector3());
        s.controls.target.copy(center);
        s.camera.position
          .copy(center)
          .add(
            target === "piston"
              ? new T.Vector3(0.1, 0.9, cylinder < 3 ? 1.8 : -1.8)
              : new T.Vector3(-2.2, 0.6, 0.65),
          );
        s.controls.update();
        globalThis.auditPick = () => {
          const rect = s.renderer.domElement.getBoundingClientRect();
          for (const x of [0.15, 0.35, 0.5, 0.65, 0.85])
            for (const y of [0.2, 0.5, 0.8])
              for (const z of [0.2, 0.5, 0.8]) {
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
                if (
                  strike?.target === target &&
                  (target !== "piston" || strike.cylinder === cylinder)
                ) {
                  auditLab.paused = false;
                  return { x: px, y: py };
                }
              }
          throw Error("No visible target " + target + " " + cylinder);
        };
      },
      { name, cylinder, target },
    );
    await page.waitForTimeout(120);
    const click = await page.evaluate(() => auditPick());
    await page.mouse.click(click.x, click.y);
    await page.waitForTimeout(180);
    const hit = await page.evaluate(() => {
      auditLab.paused = true;
      return auditLab.engine.state.impacts?.at(-1);
    });
    assert.equal(hit?.target, target);
    if (target === "piston") assert.equal(hit.cylinder, cylinder);
    await page.waitForFunction(
      (mesh) => auditLab.scene.model.impacts.owned.has(mesh),
      hit.mesh,
      { timeout: 15000 },
    );
    bankHits.push({
      target: hit.target,
      cylinder: hit.cylinder,
      mesh: hit.mesh,
    });
    await page.screenshot({ path: `${dir}/hammer-${target}-${cylinder}.png` });
  }
  const scenarios = await page.evaluate(async () => {
    const { superchargerDrive } =
        await import("/src/simulation/supercharger.ts"),
      { Engine } = await import("/src/simulation/engine.ts"),
      { engineSetup } = await import("/src/data/engines.ts");
    const beltDrive = superchargerDrive(auditLab.engine.state);
    if (!(beltDrive < 1)) throw Error("Belt hit failed to reduce real drive");
    auditLab.engine.repair();
    const repairedDrive = superchargerDrive(auditLab.engine.state);
    const s = auditLab.engine.state;
    s.time = 1;
    s.oilPressure = 4;
    s.oilLevel = 8.1;
    s.rpm = 2000;
    s.oilLeakTime = 0.2;
    s.oilSpilled = 0.3;
    s.oilSpray = 0.8;
    s.cylinders[4].rod = 0.01;
    s.failure = {
      type: "rod",
      cylinder: 4,
      time: 0.2,
      rpm: 6500,
      cause: "browser fixture",
      chain: [],
      damage: {
        mechanism: "rod-fracture",
        seed: 31,
        azimuth: 0,
        severity: 1,
        valve: 0,
        breach: true,
      },
    };
    auditLab.scene.setView("Fluids");
    auditLab.scene.update(s, 0);
    const spill = {
      puddle: auditLab.scene.model.oilSystem.puddle.visible,
      origin: auditLab.scene.model.oilSystem.puddle.position.toArray(),
      jets: auditLab.scene.model.oilSystem.jets.visible,
    };
    const captured = structuredClone(s);
    s.time = 0;
    delete s.failure;
    s.cylinders[4].rod = 1;
    s.oilSpilled = 0;
    s.oilSpray = 0;
    auditLab.scene.update(s, 0);
    const rewind = !auditLab.scene.model.oilSystem.puddle.visible;
    auditLab.scene.update(captured, 0);
    return { beltDrive, repairedDrive, spill, rewind };
  });
  assert.equal(scenarios.repairedDrive, 1);
  assert(
    scenarios.spill.puddle &&
      scenarios.spill.jets &&
      scenarios.spill.origin[2] < 0 &&
      scenarios.rewind,
  );
  await pose([0.15, 1.8, 0], [-3.4, 4.4, 4.8]);
  await page.screenshot({ path: `${dir}/bank2-rupture-fluids.png` });
  await page.evaluate(() => {
    auditLab.engine.repair();
    auditLab.engine.state.parts = {
      ...auditLab.engine.setup.parts,
      pistons: "coated-pistons",
      rods: "billet-rods",
      springs: "titanium-springs",
    };
    auditLab.scene.setView("X-Ray");
    auditLab.scene.update(auditLab.engine.state, 0);
  });
  await page.screenshot({ path: `${dir}/tuning-internals.png` });
  await page.evaluate(() => auditLab.scene.setView("Normal"));
  const resources = [];
  for (const id of [
    "i4-turbo",
    "bmw-s85",
    "audi-ea837",
    "i4-turbo",
    "bmw-s85",
    "audi-ea837",
  ]) {
    await page.evaluate(async (id) => {
      const { Engine } = await import("/src/simulation/engine.ts"),
        { engineSetup } = await import("/src/data/engines.ts");
      auditLab.engine = new Engine(engineSetup(id));
      auditLab.scene.update(auditLab.engine.state, 0);
    }, id);
    await page.waitForTimeout(150);
    resources.push(
      await page.evaluate(() => ({
        engine: auditLab.scene.model.engineId,
        ...auditLab.scene.renderer.info.memory,
        calls: auditLab.scene.renderer.info.render.calls,
        triangles: auditLab.scene.renderer.info.render.triangles,
      })),
    );
  }
  assert(
    resources[5].geometries <= resources[2].geometries + 8,
    JSON.stringify(resources),
  );
  await page.evaluate(() => auditLab.scene.setView("Normal"));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => auditLab.scene.preset("Overview"));
  await page.waitForTimeout(1000);
  await page.screenshot({ path: `${dir}/phone.png` });
  assert.deepEqual(errors, []);
  await fs.writeFile(
    `${dir}/metrics.json`,
    JSON.stringify(
      { assembly, bankHits, scenarios, resources, errors },
      null,
      2,
    ),
  );
  console.log(
    JSON.stringify({ assembly, bankHits, scenarios, resources, errors }),
  );
} finally {
  await browser.close();
}
