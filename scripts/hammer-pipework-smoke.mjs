import { chromium } from "playwright";
import fs from "node:fs/promises";
import assert from "node:assert/strict";
const phase = process.argv.includes("--before") ? "before" : "after";
const dir = "artifacts/hammer-pipework";
await fs.mkdir(dir, { recursive: true });
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--enable-unsafe-swiftshader", "--disable-audio-output"],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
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
  await page.goto(process.env.DASHBOARD_URL || "http://127.0.0.1:5174/", {
    waitUntil: "networkidle",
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
        s.controls.minDistance = 0.3;
        s.controls.target.set(...target);
        s.camera.position.set(...camera);
        s.controls.update();
      },
      { target, camera },
    );
    await page.waitForTimeout(250);
  };
  await page.screenshot({ path: `${dir}/${phase}-overview.png` });
  for (const [name, target, camera] of [
    ["turbo", [2.15, 2, 1], [3.6, 2.8, 3.5]],
    ["intake", [0.3, 2.1, -0.8], [2.2, 3.3, -4.8]],
    ["outlet", [4.1, 0.75, 1.7], [6.5, 2.3, 4.4]],
    ["cover", [0, 2.9, 0], [2.5, 4.7, 3.2]],
  ]) {
    await pose(target, camera);
    await page.screenshot({ path: `${dir}/${phase}-${name}.png` });
  }
  await page.evaluate(() => {
    const e = auditLab.engine;
    e.ignition = true;
    e.throttle = 0.3;
    Object.assign(e.state, {
      status: "RUNNING",
      rpm: 3000,
      coolantTemp: 110,
      headTemp: 140,
    });
    for (let i = 0; i < 120; i++) e.step(1 / 120);
    auditLab.scene.model.update(e.state);
  });
  await pose([-2.4, 1.7, 0], [-0.9, 2.4, 2.6]);
  const fan1 = await page.evaluate(() => auditLab.scene.model.fan.rotation.x);
  await page.screenshot({ path: `${dir}/${phase}-fan-a.png` });
  await page.evaluate(() => {
    for (let i = 0; i < 7; i++) auditLab.engine.step(1 / 120);
    auditLab.scene.model.update(auditLab.engine.state);
  });
  await page.waitForTimeout(100);
  const fan2 = await page.evaluate(() => auditLab.scene.model.fan.rotation.x);
  await page.screenshot({ path: `${dir}/${phase}-fan-b.png` });
  assert(Math.abs(fan2 - fan1) > 0.1);
  // A damaged gasket fixture uses the real scenario/simulation, then captures its rendered plume.
  await page.evaluate(async () => {
    const { experiments } = await import("/src/game/experiments.ts");
    const e = auditLab.engine;
    e.configure(experiments.wetGasket.patch);
    e.ignition = true;
    e.throttle = 0.35;
    Object.assign(e.state, {
      status: "RUNNING",
      rpm: 4000,
      headTemp: 100,
      coolantTemp: 100,
    });
    for (let i = 0; i < 5 * 120; i++) e.step(1 / 120);
  });
  await pose([4.4, 1.1, 2.8], [7, 2.8, 5.8]);
  await page.screenshot({ path: `${dir}/${phase}-steam.png` });
  if (phase === "after") {
    const results = [];
    for (const [name, target, offset, strikes] of [
      ["Closed starter motor housing", "starter", [0.8, 0.45, 1.4], 3],
      ["12V starter battery", "battery", [0.7, 0.4, 1.4], 1],
      ["Aluminum radiator", "coolant", [-1.4, 0.3, 0.3], 1],
      ["Seven swept radiator fan blades", "fan", [1.4, 0.6, 2.8], 1],
      ["Intake plenum", "intake", [0.4, 0.5, -1.7], 2],
      ["Hot turbine scroll housing", "turbo", [0.9, 0.5, 1.6], 2],
      ["Water-jacket block casting", "block", [-0.4, 0.3, 2.2], 2],
      ["Open exhaust tailpipe", "exhaust", [0.9, 0.5, 1.7], 2],
    ]) {
      await page.evaluate(
        async ({ name, target, offset }) => {
          const T = await import("/node_modules/.vite/deps/three.js");
          const { defaultSetup } = await import("/src/data/catalog.ts");
          const l = auditLab,
            e = l.engine,
            s = l.scene;
          e.configure(defaultSetup);
          e.repair();
          l.paused = true;
          l.ui.el("failure-panel").hidden = true;
          s.setView("Normal");
          s.setHammer(true);
          s.hammerEnergy = 200;
          const part = s.model.group.getObjectByName(name);
          s.model.group.updateMatrixWorld(true);
          const bounds = new T.Box3().setFromObject(part),
            center = bounds.getCenter(new T.Vector3());
          s.controls.target.copy(center);
          s.camera.position.copy(center).add(new T.Vector3(...offset));
          s.targetPosition = s.targetLook = undefined;
          s.controls.update();
          globalThis.pickHammerTarget = () => {
            const rect = s.renderer.domElement.getBoundingClientRect();
            for (const x of [0.2, 0.5, 0.8])
              for (const y of [0.15, 0.3, 0.45, 0.6, 0.75, 0.9])
                for (const z of [0.15, 0.3, 0.45, 0.6, 0.75, 0.9]) {
                  const p = new T.Vector3().lerpVectors(
                    bounds.min,
                    bounds.max,
                    0,
                  );
                  p.set(
                    T.MathUtils.lerp(bounds.min.x, bounds.max.x, x),
                    T.MathUtils.lerp(bounds.min.y, bounds.max.y, y),
                    T.MathUtils.lerp(bounds.min.z, bounds.max.z, z),
                  ).project(s.camera);
                  const sx = rect.left + ((p.x + 1) * rect.width) / 2,
                    sy = rect.top + ((1 - p.y) * rect.height) / 2;
                  if (sy < 210 || sy > 700 || sx < 325 || sx > 1090) continue;
                  const picked = s.pickSurface(sx, sy);
                  const strike = picked && s.strikeFromHit(picked);
                  if (strike?.target === target) {
                    l.paused = false;
                    return { x: sx, y: sy };
                  }
                }
            throw Error(`No visible hammer surface for ${name}/${target}`);
          };
        },
        { name, target, offset },
      );
      for (let i = 0; i < strikes; i++) {
        const click = await page.evaluate(() => pickHammerTarget());
        await page.mouse.click(click.x, click.y);
        await page.waitForTimeout(35);
      }
      const state = await page.evaluate(() => {
        const l = auditLab;
        l.paused = true;
        const hit = l.engine.state.impacts?.at(-1);
        const original = l.scene.update.bind(l.scene);
        globalThis.restoreAuditUpdate = () => {
          l.scene.update = original;
        };
        l.scene.hammerAge = 0.025;
        if (hit) l.engine.state.time = hit.time + 0.06;
        l.scene.update = (s) => original(s, 0);
        return { hit, voltage: l.engine.state.batteryVoltage };
      });
      assert.equal(state.hit?.target, target, `Actual pointer hit ${name}`);
      await page.waitForFunction(
        (id) => auditLab.scene.model.impacts.owned.has(id),
        state.hit.mesh,
        { timeout: 15000 },
      );
      await page.screenshot({ path: `${dir}/after-hit-${target}.png` });
      results.push({
        name,
        target,
        crack: state.hit.crack,
        depth: state.hit.depth,
      });
      if (target === "exhaust") {
        const leak = await page.evaluate(async () => {
          const { experiments } = await import("/src/game/experiments.ts");
          const l = auditLab,
            e = l.engine;
          e.configure(experiments.wetGasket.patch);
          e.ignition = true;
          e.throttle = 0.35;
          Object.assign(e.state, {
            status: "RUNNING",
            rpm: 4000,
            headTemp: 95,
            oilTemp: 85,
          });
          for (let j = 0; j < 360; j++) e.step(1 / 120);
          l.scene.update(e.state, 0);
          const mouth = l.scene.model.group.getObjectByName(
            "Recorded exhaust rupture mouth",
          );
          return {
            fraction: e.state.exhaust.outletFraction,
            mouth: !!mouth,
            visible:
              mouth?.children[0]?.children.filter((o) => o.visible).length ?? 0,
          };
        });
        assert(
          leak.fraction < 1 && leak.mouth && leak.visible > 0,
          "Actual exhaust split renders gas at the rupture",
        );
        await page.screenshot({ path: `${dir}/after-exhaust-rupture.png` });
        results.push({ leak });
      }
      await page.evaluate(() => restoreAuditUpdate());
    }
    console.log(JSON.stringify({ hits: results }));
    await page.evaluate(async () => {
      const { experiments } = await import("/src/game/experiments.ts");
      const { defaultSetup } = await import("/src/data/catalog.ts");
      const e = auditLab.engine;
      e.configure(defaultSetup);
      e.repair();
      e.configure(experiments.liftPops.patch);
      auditLab.ui.el("failure-panel").hidden = true;
      e.ignition = true;
      e.throttle = 0.6;
      Object.assign(e.state, {
        status: "RUNNING",
        rpm: 4500,
        exhaustGasTemp: 800,
        exhaustTemp: 700,
        headTemp: 90,
        oilTemp: 85,
      });
      for (let i = 0; i < 360; i++) e.step(1 / 120);
      e.throttle=0;
      const initialEvents=e.state.exhaust.afterfireSequence;
      for (let i = 0; i < 600; i++) {
        const count = e.state.exhaust.afterfireSequence;
        e.step(1 / 120);
        if (e.state.exhaust.afterfireSequence > count) {
          for (let j = 0; j < 4; j++) e.step(1 / 120);
          break;
        }
      }
      if (e.state.exhaust.afterfireSequence === 0)
        throw Error("No actual warm lift-off afterfire");
      console.log({initialEvents,events:e.state.exhaust.afterfireSequence});
      auditLab.scene.setHammer(false);
      if (auditLab.scene.hammer.visible) throw Error("Disabled hammer remains visible");
    });
    await pose([4.7, 0.85, 2.5], [6.6, 1.8, 4.3]);
    await page.screenshot({ path: `${dir}/after-afterfire.png` });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => auditLab.scene.preset("Overview"));
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${dir}/${phase}-phone.png` });
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ phase, fan1, fan2, errors }));
} finally {
  await browser.close();
}
