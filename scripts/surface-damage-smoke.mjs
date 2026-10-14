import { chromium } from "playwright";
import fs from "node:fs/promises";
import assert from "node:assert/strict";
// Development-only capture: the shipped coordinator is exposed by response interception.
await fs.mkdir("artifacts/surface-damage", { recursive: true });
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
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
await page.goto(process.env.DASHBOARD_URL ?? "http://127.0.0.1:5183/", {
  waitUntil: "networkidle",
});
const results = [];
for (const [name, target, energy, count] of [
  ["sheet-bowl", "oil", 60, 1],
  ["sheet-tear", "oil", 150, 2],
  ["casting-chip", "block", 150, 2],
  ["radiator-crush", "coolant", 100, 2],
]) {
  const setup = await page.evaluate(
    async ({ target }) => {
      const l = auditLab,
        s = l.scene;
      l.paused = true;
      l.engine.repair();
      s.model.update(l.engine.state, 0);
      s.targetPosition = s.targetLook = undefined;
      s.controls.minDistance = 0.5;
      const zone =
        target === "coolant"
          ? s.model.zones.find(
              (z) => z.mesh.name === "Deformable radiator fin pack",
            )
          : s.model.zones.find((z) => z.zone === target && !z.detail);
      const mesh = zone.mesh;
      mesh.geometry.computeBoundingBox();
      const box = mesh.geometry.boundingBox;
      const p = box.getCenter(s.controls.target.clone());
      p.z = box.max.z;
      if (target === "block") {
        p.x = 0.45;
        p.y = box.min.y + 0.26;
      }
      if (target === "oil") {
        p.y = box.min.y + 0.15;
      }
      if (target === "coolant") {
        p.x = box.min.x;
        p.y = 1.68;
        p.z = 0;
      }
      let normal = target === "coolant" ? [-1, 0, 0] : [0, 0, 1];
      if (target === "oil") {
        const T = await import("/node_modules/three/build/three.module.js");
        const probe = new T.Mesh(
          mesh.geometry,
          new T.MeshBasicMaterial({ side: T.DoubleSide }),
        );
        const contact = new T.Raycaster(
          p.clone().add({ x: 0, y: 0, z: 0.6 }),
          new T.Vector3(0, 0, -1),
        ).intersectObject(probe)[0];
        if (!contact) throw Error("No sump source wall");
        p.copy(contact.point);
        normal = contact.face.normal.toArray();
        probe.material.dispose();
      }
      const local = p.toArray(),
        world = mesh.localToWorld(p.clone());
      s.controls.target.copy(world);
      const d =
        target === "coolant"
          ? { x: -0.95, y: 0.12, z: 0.2 }
          : target === "oil"
            ? { x: 0.26, y: 0.36, z: 0.85 }
            : { x: 0.45, y: 0.12, z: 0.8 };
      s.camera.position.copy(world).add(d);
      s.controls.update();
      s.renderer.setPixelRatio(1.5);
      s.resize();
      return {
        mesh: mesh.userData.impactMesh,
        point: local,
        target,
        cylinder: 0,
        normal,
        material: target === "block" ? "cast" : "thin",
        thickness: target === "block" ? 5 : target === "coolant" ? 0.8 : 1.2,
      };
    },
    { target },
  );
  await page.waitForTimeout(200);
  await page.screenshot({
    path: `artifacts/surface-damage/${name}-healthy.png`,
  });
  const metrics = await page.evaluate(
    ({ setup, energy, count }) => {
      const l = auditLab,
        t = performance.now();
      for (let i = 0; i < count; i++) l.engine.strike({ ...setup, energy });
      l.scene.update(l.engine.state, 0);
      const mesh = l.scene.model.zones[setup.mesh].mesh;
      return {
        buildMs: performance.now() - t,
        vertices: mesh.geometry.getAttribute("position").count,
        impacts: l.engine.state.impacts,
        render: l.scene.renderer.info.render,
        memory: l.scene.renderer.info.memory,
      };
    },
    { setup, energy, count },
  );
  await page.waitForTimeout(300);
  await page.screenshot({
    path: `artifacts/surface-damage/${name}-damaged.png`,
  });
  results.push({ name, ...metrics });
}
await fs.writeFile(
  "artifacts/surface-damage/verification.json",
  JSON.stringify({ results, errors }, null, 2),
);
console.log(
  JSON.stringify({
    results: results.map(({ name, buildMs, vertices }) => ({
      name,
      buildMs,
      vertices,
    })),
    errors,
  }),
);
await browser.close();
assert.deepEqual(errors, []);
