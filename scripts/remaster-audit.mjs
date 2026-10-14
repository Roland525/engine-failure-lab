import { chromium } from "playwright";
import fs from "node:fs/promises";
import assert from "node:assert/strict";
const phase = process.argv.includes("--baseline") ? "before" : "after";
const out = `artifacts/remaster/${phase}`;
await fs.mkdir(out, { recursive: true });
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});
// Bind the shipped coordinator only in this dev-browser response. No production debug global.
await page.route("**/src/main.ts*", async (route) => {
  const response = await route.fetch();
  await route.fulfill({
    response,
    body: (await response.text()).replace(
      "new Lab();",
      "globalThis.auditLab = new Lab();",
    ),
  });
});
try {
  await page.goto(process.env.DASHBOARD_URL ?? "http://127.0.0.1:5180/", {
    waitUntil: "networkidle",
  });
  await page.evaluate(() => {
    auditLab.scene.renderer.setPixelRatio(1.5);
    auditLab.scene.resize();
  });
  await page.screenshot({ path: `${out}/overview.png` });
  for (const [name, position, target] of [
    ["engine", [-2, 3.8, 5], [0, 2, 0]],
    ["turbo", [3.6, 2.9, 3.8], [2.15, 1.95, 0.9]],
    ["compressor", [3.8, 2.8, -1.6], [2.15, 1.95, 0.7]],
    ["radiator", [-5.1, 2.65, 2], [-2.55, 1.7, 0]],
    ["fan", [-0.6, 2.4, 2], [-2.4, 1.69, 0]],
    ["gearbox", [5.6, 2.9, 3.6], [3.3, 1.05, -0.25]],
    ["floor", [-3.5, 1.6, 4.8], [0.5, 0.5, 0]],
    ["intake", [0, 3.5, -4.3], [0, 2.1, -1.1]],
    ["fan-clear", [-1.9, 1.8, 1.1], [-2.38, 1.69, 0]],
    ["exhaust", [3.8, 3.0, 5.4], [2.5, 1.6, 1.15]],
    ["belts", [-4.2, 2.6, 3.8], [-1.91, 1.9, 0]],
  ]) {
    await page.evaluate(
      ({ position, target }) => {
        const s = auditLab.scene;
        s.targetPosition = undefined;
        s.targetLook = undefined;
        s.camera.position.set(...position);
        s.controls.target.set(...target);
        s.controls.update();
      },
      { position, target },
    );
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${out}/${name}.png` });
  }
  await page.locator(".dials").screenshot({ path: `${out}/instruments.png` });
  if (phase === "after") {
    await page.evaluate(() => {
      auditLab.paused = true;
    });
    for (const [rpm, speed] of [
      [0, 0],
      [800, 20],
      [1000, 100],
      [6000, 220],
      [11000, 240],
      [12000, 240],
    ]) {
      await page.evaluate(
        ({ rpm, speed }) =>
          Object.assign(auditLab.engine.state, { rpm, speedKph: speed }),
        { rpm, speed },
      );
      await page.waitForTimeout(150);
      assert.equal(
        (await page.locator("#rpm").textContent()).replace(/\D/g, ""),
        String(rpm),
      );
      assert.equal(
        await page.locator("#vehicle-speed").textContent(),
        String(speed),
      );
      const collisions = await page.evaluate(() => {
        const problems = [];
        for (const svg of document.querySelectorAll(".dial svg")) {
          const readout = svg.querySelector(".dial-readout").getBBox();
          const digital = svg.querySelector(".dial-number").getBBox();
          if (
            digital.x < readout.x ||
            digital.x + digital.width > readout.x + readout.width
          )
            problems.push("digital outside window");
          for (const label of svg.querySelectorAll(
            "text:not([class]):not([id])",
          )) {
            const b = label.getBBox();
            if (
              b.x < readout.x + readout.width &&
              b.x + b.width > readout.x &&
              b.y < readout.y + readout.height &&
              b.y + b.height > readout.y
            )
              problems.push(label.textContent);
          }
        }
        return problems;
      });
      assert.deepEqual(collisions, [], `gauge ${rpm}/${speed}`);
      await page
        .locator(".dials")
        .screenshot({ path: `${out}/gauges-${rpm}-${speed}.png` });
    }
    for (const gear of [0, 1, 2, 3, 4, 5]) {
      await page.evaluate((gear) => {
        auditLab.engine.state.gear = gear;
      }, gear);
      await page.waitForTimeout(850);
      const pose = await page.locator("#lever-shaft").evaluate((line) => ({
        x1: +line.getAttribute("x1"),
        y1: +line.getAttribute("y1"),
        x2: +line.getAttribute("x2"),
        y2: +line.getAttribute("y2"),
      }));
      assert.deepEqual([pose.x1, pose.y1], [60, 55]);
      assert(Math.hypot(pose.x2 - pose.x1, pose.y2 - pose.y1) <= 54);
      await page
        .locator("#shifter-plate")
        .screenshot({ path: `${out}/lever-${gear}.png` });
    }
    // Exercise actual drag gates while paused display values have been reset.
    await page.evaluate(() => {
      auditLab.engine.repair();
      auditLab.paused = false;
    });
    const plate = await page.locator("#shifter-plate").boundingBox();
    await page.locator("#gear-lever").hover();
    await page.mouse.down();
    await page.mouse.move(
      plate.x + (plate.width * 20) / 120,
      plate.y + (plate.height * 55) / 110,
      { steps: 8 },
    );
    await page.mouse.move(
      plate.x + (plate.width * 20) / 120,
      plate.y + (plate.height * 20) / 110,
      { steps: 8 },
    );
    await page.mouse.up();
    await page.waitForFunction(() => auditLab.engine.state.gear === 1);
    await page.evaluate(() => {
      auditLab.engine.repair();
    });
  }
  for (const [name, target, energy] of [
    ["sump", "oil", 150],
    ["casting", "block", 150],
    ["radiator-damage", "coolant", 100],
  ]) {
    await page.evaluate(
      ({ target, energy }) => {
        const l = auditLab;
        l.engine.repair();
        const s = l.scene;
        const z =
          target === "coolant" &&
          s.model.group.getObjectByName("Deformable radiator fin pack")
            ? s.model.zones.find(
                (z) => z.mesh.name === "Deformable radiator fin pack",
              )
            : s.model.zones.find((z) => z.zone === target && !z.detail);
        z.mesh.geometry.computeBoundingBox();
        const box = z.mesh.geometry.boundingBox;
        const p = box.getCenter(s.controls.target.clone());
        p.z = box.max.z;
        if (target === "coolant") {
          p.x = box.min.x;
          p.z = 0;
        }
        const normal = target === "coolant" ? [-1, 0, 0] : [0, 0, 1];
        const hit = {
          mesh: z.mesh.userData.impactMesh,
          target,
          cylinder: 0,
          energy,
          point: p.toArray(),
          normal,
        };
        l.engine.strike(hit);
        l.engine.strike(hit);
        if (target === "coolant") l.engine.state.coolantTemp = 110;
        z.mesh.localToWorld(p);
        s.camera.position
          .copy(p)
          .add(
            target === "coolant"
              ? { x: -2.9, y: 0.6, z: 0.5 }
              : { x: 1.2, y: 1.1, z: 2.6 },
          );
        s.controls.target.copy(p);
        s.controls.update();
      },
      { target, energy },
    );
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${out}/${name}.png` });
  }
  if (phase === "after") {
    await page.evaluate(() => {
      const l = auditLab;
      l.engine.repair();
      l.paused = true;
      l.engine.ignition = true;
      l.engine.throttle = 0.35;
      Object.assign(l.engine.state, {
        status: "RUNNING",
        rpm: 3500,
        coolantTemp: 110,
        headTemp: 110,
      });
      for (let i = 0; i < 240; i++) l.engine.step(1 / 120);
      l.scene.camera.position.set(-0.9, 2.25, -2.2);
      l.scene.controls.target.set(-2.38, 1.69, 0);
      l.scene.controls.update();
    });
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${out}/fan-running-a.png` });
    const first = await page.evaluate(() => ({
      fan: auditLab.engine.state.fanAngle,
      turbo: auditLab.engine.state.turboAngle,
    }));
    await page.evaluate(() => {
      for (let i = 0; i < 24; i++) auditLab.engine.step(1 / 120);
    });
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${out}/fan-running-b.png` });
    const second = await page.evaluate(() => ({
      fan: auditLab.engine.state.fanAngle,
      turbo: auditLab.engine.state.turboAngle,
      renderedFan: auditLab.scene.model.fan.rotation.x,
      renderedTurbo: auditLab.scene.model.turboRotor.rotation.z,
    }));
    assert.notEqual(first.fan, second.fan);
    assert.notEqual(first.turbo, second.turbo);
    assert.equal(second.fan, second.renderedFan);
    assert.equal(second.turbo, second.renderedTurbo);
    await page.evaluate(() => {
      const s = auditLab.scene;
      s.setView("X-Ray");
      s.camera.position.set(3.3, 2.45, -1.1);
      s.controls.target.set(2.15, 1.95, 0.7);
      s.controls.update();
    });
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${out}/rotor-running-a.png` });
    await page.evaluate(() => {
      for (let i = 0; i < 18; i++) auditLab.engine.step(1 / 120);
    });
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${out}/rotor-running-b.png` });
    const coast = await page.evaluate(() => {
      const e = auditLab.engine,
        before = e.state.fanRotorSpeed;
      e.configure({ fan: false });
      for (let i = 0; i < 120; i++) e.step(1 / 120);
      return { before, after: e.state.fanRotorSpeed };
    });
    assert(coast.after > 0 && coast.after < coast.before, "fan coastdown");
    await fs.writeFile(
      `${out}/verification.json`,
      JSON.stringify(
        {
          gauges: "6 pairs, no collisions",
          lever: "N/1-5 and mouse drag",
          rotation: { first, second, coast },
          errors,
        },
        null,
        2,
      ),
    );
  }
  if (errors.length) throw Error(errors.join("\n"));
  console.log(`${phase}: 12 views saved; no runtime errors`);
} finally {
  await browser.close();
}
