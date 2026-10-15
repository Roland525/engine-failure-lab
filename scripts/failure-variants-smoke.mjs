import { chromium } from "playwright";
import fs from "node:fs/promises";
import assert from "node:assert/strict";
const phase = process.argv.includes("--before") ? "before" : "after";
const dir = "artifacts/failure-variants";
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
  const r = await route.fetch();
  await route.fulfill({
    response: r,
    body: (await r.text()).replace(
      "new Lab();",
      "globalThis.auditLab=new Lab();",
    ),
  });
});
const cases = [
  {
    name: "valve-contact-a",
    type: "valve",
    seed: 42,
    rpm: 9500,
    angle: 0.4,
    temp: 130,
  },
  {
    name: "valve-contact-b",
    type: "valve",
    seed: 99,
    rpm: 9800,
    angle: 10,
    temp: 130,
  },
  {
    name: "valve-burn",
    type: "valve",
    seed: 42,
    rpm: 4800,
    angle: 0.4,
    temp: 190,
    exhaustTemp: 1050,
  },
  {
    name: "valve-head-break",
    type: "valve",
    seed: 42,
    rpm: 13500,
    angle: 0.4,
    temp: 130,
  },
  {
    name: "piston-ring-land",
    type: "piston",
    seed: 43,
    rpm: 5000,
    angle: 0.4,
    temp: 130,
    knock: 0.6,
  },
  {
    name: "piston-scuff",
    type: "piston",
    seed: 43,
    rpm: 5000,
    angle: 0.4,
    temp: 235,
  },
  {
    name: "rod-buckle",
    type: "rod",
    seed: 44,
    rpm: 6500,
    angle: 0.4,
    temp: 130,
    knock: 0.7,
  },
  {
    name: "turbo-rub",
    type: "turbo",
    seed: 45,
    rpm: 6000,
    angle: 0.4,
    temp: 130,
    oilPressure: 0.3,
  },
];
try {
  await page.goto(process.env.DASHBOARD_URL || "http://127.0.0.1:5174/", {
    waitUntil: "networkidle",
  });
  const results = [];
  for (const c of cases) {
    const result = await page.evaluate(async (c) => {
      const l = auditLab,
        e = l.engine,
        s = l.scene;
      l.paused = true;
      e.repair();
      e.seed = c.seed;
      e.ignition = true;
      Object.assign(e.state, {
        status: "RUNNING",
        time: 2,
        tick: 240,
        rpm: c.rpm,
        angle: c.angle,
        headTemp: 95,
        oilTemp: 85,
        oilPressure: c.oilPressure ?? 4,
        exhaustTemp: c.exhaustTemp ?? 750,
        turboAngle: c.angle,
      });
      e.state.cylinders.forEach((x) =>
        Object.assign(x, {
          temp: c.temp,
          lubrication: 0.95,
          oilFilm: 0.95,
          knock: c.knock ?? 0,
        }),
      );
      if (c.name === "rod-buckle") {
        e.configure({ afr: 18, boost: 3 });
        e.state.boost = 3;
        e.state.cylinders[0].rod = 0.1;
        e.throttle = 1;
        e.step(1 / 120);
      } else e.forceFailure(c.type);
      const f = structuredClone(e.state.failure);
      e.state.time = f.time + 1;
      e.state.rpm = 0;
      s.model.selectCylinder(-1);
      s.setView("X-Ray");
      s.targetPosition = s.targetLook = undefined;
      s.controls.minDistance = 0.3;
      s.model.update(e.state, 0.5);
      s.model.group.updateMatrixWorld(true);
      const type = c.type;
      const target =
        type === "turbo"
          ? s.model.turboRotor.getWorldPosition(s.controls.target.clone())
          : type === "valve"
            ? s.model.valves[f.damage?.valve ?? 2].getWorldPosition(
                s.controls.target.clone(),
              )
            : type === "rod"
              ? s.model.rods[0].getWorldPosition(s.controls.target.clone())
              : s.model.pistons[0].getWorldPosition(s.controls.target.clone());
      s.controls.target.copy(target);
      s.camera.position.copy(target).add({ x: 0.45, y: 0.45, z: 1.2 });
      s.controls.update();
      l.ui.update(e.state, e.events, l.save, true, true, false);
      l.ui.showFailure(e.state);
      const meshes =
        type === "valve"
          ? s.model.valves.slice(0, 4)
          : type === "piston"
            ? [s.model.pistons[0]]
            : type === "rod"
              ? [s.model.rods[0]]
              : s.model.turboRotor.children.filter((o) => o.geometry);
      const shape = meshes.flatMap((m) =>
        Array.from(m.geometry.attributes.position.array),
      );
      return {
        name: c.name,
        failure: f,
        checksum: shape.reduce((sum, v, i) => sum + v * ((i % 17) + 1), 0),
        shape,
      };
    }, c);
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${dir}/${phase}-${c.name}.png` });
    if (phase === "after") assert.ok(result.failure.damage);
    results.push({ ...result, shape: undefined });
  }
  if (phase === "after")
    assert.notEqual(results[0].checksum, results[1].checksum);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${dir}/${phase}-mobile.png` });
  assert.deepEqual(errors, []);
  await fs.writeFile(
    `${dir}/${phase}.json`,
    JSON.stringify({ results, errors }, null, 2),
  );
  console.log(
    JSON.stringify({
      phase,
      results: results.map((r) => ({
        name: r.name,
        mechanism: r.failure.damage?.mechanism,
        valve: r.failure.damage?.valve,
        checksum: r.checksum,
      })),
      errors,
    }),
  );
} finally {
  await browser.close();
}
