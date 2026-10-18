import { chromium } from "playwright";
import fs from "node:fs/promises";
import assert from "node:assert/strict";

const phase = process.argv.includes("--before") ? "before" : "after";
const dir = "artifacts/s85-rear-assembly";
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
  await page.goto(process.env.DASHBOARD_URL ?? "http://127.0.0.1:5195/", {
    waitUntil: "domcontentloaded",
  });
  await page.waitForFunction(() => globalThis.auditLab?.scene);
  await page.selectOption("#engine-choice", "bmw-s85");
  await page.waitForFunction(() => auditLab.scene.model.engineId === "bmw-s85");
  await page.evaluate(() => {
    auditLab.paused = true;
    const s = auditLab.scene,
      m = s.model;
    s.controls.enableDamping = false;
    s.selectCylinder(-1);
    s.setView("Normal");
    s.targetPosition = s.targetLook = undefined;
    s.controls.target.set(1.8, 1.4, 0);
    s.camera.position.set(5.8, 2.8, 2.4);
    s.controls.update();
    const release = m.group.getObjectByName("Clutch release bearing and fork");
    const hidden = [];
    m.gearbox.group.traverse((o) => {
      if (!o.isMesh) return;
      if (
        o.name === "Engine to bellhousing adapter plate" ||
        o.name === "Clutch friction disc" ||
        o.parent === release
      )
        return;
      hidden.push(o);
    });
    for (const o of m.group.children)
      if (
        /radiator|coolant upper radiator hose|coolant lower return|coolant expansion|expansion tank|12V starter battery|starter power cable/i.test(
          o.name,
        ) ||
        o === m.fan ||
        o.userData.electrical
      )
        hidden.push(o);
    hidden.push(s.workshopGroup);
    const render = s.imageRenderer.render;
    s.imageRenderer.render = function (...args) {
      hidden.forEach((o) => (o.visible = false));
      render.apply(this, args);
    };
    const label = document.createElement("div");
    label.id = "rear-audit-label";
    Object.assign(label.style, {
      position: "fixed",
      left: "350px",
      top: "80px",
      color: "white",
      padding: "8px",
      background: "#15202d",
      zIndex: 9999,
    });
    document.body.append(label);
  });
  const snapshots = [];
  for (const clutch of [0, 1, 0.4, 0]) {
    await page.evaluate((clutch) => {
      auditLab.engine.state.clutch = clutch;
      document.querySelector("#rear-audit-label").textContent =
        `INSPECTION: bellhousing / workshop removed; clutch release ${Math.round(clutch * 100)}%`;
    }, clutch);
    await page.waitForTimeout(180);
    const snapshot = await page.evaluate(() => {
      const m = auditLab.scene.model;
      return {
        clutch: auditLab.engine.state.clutch,
        frictionX: m.group.getObjectByName("Clutch friction disc").position.x,
        springAngle: m.group.getObjectByName("S85 clutch diaphragm leaf 1")
          ?.parent.rotation.z,
        pressureX: m.group.getObjectByName("Clutch pressure plate").position.x,
        zones: m.zones.length,
      };
    });
    snapshots.push(snapshot);
    if (phase === "after") {
      if (clutch === 0) assert.ok(snapshot.springAngle > 0.3);
      if (clutch === 1) {
        assert.ok(snapshot.springAngle < 0);
        assert.ok(snapshot.pressureX > 2.26);
      }
      assert.ok(Math.abs(snapshot.frictionX - (2.14 + clutch * 0.006)) < 1e-8);
    }
    await page.screenshot({ path: `${dir}/${phase}-clutch-${clutch}.png` });
  }
  assert.deepEqual(snapshots[0], snapshots.at(-1));
  assert.deepEqual(errors, []);
  await fs.writeFile(
    `${dir}/${phase}-clutch-metrics.json`,
    JSON.stringify({ snapshots, errors }, null, 2),
  );
  console.log(JSON.stringify({ phase, snapshots, errors }));
} finally {
  await browser.close();
}
