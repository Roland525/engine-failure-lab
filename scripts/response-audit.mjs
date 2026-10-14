import { chromium } from "playwright";
import fs from "node:fs/promises";
import * as T from "three";
const phase = process.argv.includes("--before") ? "before" : "after";
const output = "artifacts/response-polish";
await fs.mkdir(output, { recursive: true });
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--enable-unsafe-swiftshader", "--disable-audio-output"],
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
try {
  await page.goto(process.env.DASHBOARD_URL || "http://127.0.0.1:5173/", {
    waitUntil: "networkidle",
  });
  if (phase === "after") {
    const file = (await fs.readdir("dist/assets")).find(
      (f) => f.startsWith("impact-worker-") && f.endsWith(".js"),
    );
    if (!file) throw new Error("Built damage worker is missing");
    const box = new T.BoxGeometry(1, 1, 1, 8, 8, 8);
    const base = new T.BufferGeometry().copy(box).toJSON();
    box.dispose();
    const count = await page.evaluate(
      ({ file, base }) =>
        new Promise((resolve, reject) => {
          const worker = new Worker(`/dist/assets/${file}`, { type: "module" });
          const timer = setTimeout(() => {
            worker.terminate();
            reject(new Error("Built worker timed out"));
          }, 8000);
          worker.onerror = () => {
            clearTimeout(timer);
            worker.terminate();
            reject(new Error("Built worker failed"));
          };
          worker.onmessage = ({ data }) => {
            clearTimeout(timer);
            worker.terminate();
            resolve(data.geometry.data.attributes.position.array.length / 3);
          };
          worker.postMessage({
            id: 0,
            signature: "built-smoke",
            base,
            grouped: false,
            finPack: false,
            hits: [
              {
                id: 1,
                time: 0,
                mesh: 0,
                target: "oil",
                cylinder: -1,
                point: [0, 0, 0.5],
                normal: [0, 0, 1],
                energy: 60,
                radius: 0.2,
                depth: 0.08,
                crack: false,
              },
            ],
          });
        }),
      { file, base },
    );
    if (count <= 36)
      throw new Error("Built worker did not produce refined geometry");
  }
  await page.screenshot({ path: `${output}/${phase}-desktop.png` });
  await page.keyboard.down("KeyS");
  const started = true;
  await page.waitForFunction(() => auditLab.engine.state.status === "RUNNING");
  await page.keyboard.up("KeyS");
  await page.evaluate(() => {
    auditLab.engine.starter = false;
    auditLab.engine.throttle = 0.8;
  });
  await page.waitForTimeout(2200);
  const audio = await page.evaluate(async () => {
    const l = auditLab,
      ctx = l.audio.context || l.audio.ctx;
    const snapshots = [];
    for (const throttle of [0.8, 0, 0]) {
      l.engine.throttle = throttle;
      await new Promise((r) => setTimeout(r, 450));
      snapshots.push({
        status: l.engine.state.status,
        rpm: l.engine.state.rpm,
        fuelCut: l.engine.state.fuelCut,
        frame: l.audio.frame,
      });
    }
    return snapshots;
  });
  const objects = await page.evaluate(() => {
    const out = [];
    auditLab.scene.model.group.traverse((o) => {
      const c = o.material?.color;
      if (o.visible && c && c.g > c.r * 1.2 && c.g > c.b * 1.2)
        out.push({
          name: o.name,
          type: o.type,
          color: c.getHexString(),
          depthTest: o.material.depthTest,
          pos: o.position.toArray(),
        });
    });
    return out;
  });
  const hammer = await page.evaluate(async () => {
    const l = auditLab;
    l.paused = true;
    l.engine.repair();
    l.scene.model.update(l.engine.state, 0);
    const z = l.scene.model.zones.find((z) => z.zone === "oil" && !z.detail),
      mesh = z.mesh;
    mesh.geometry.computeBoundingBox();
    const b = mesh.geometry.boundingBox,
      p = b.getCenter(mesh.position.clone());
    p.z = b.max.z;
    const times = [];
    for (let i = 0; i < 3; i++) {
      const strike = {
        mesh: mesh.userData.impactMesh,
        target: z.zone,
        cylinder: z.cylinder,
        point: p.toArray(),
        normal: [0, 0, 1],
        direction: [0, 0, -1],
        energy: 70,
      };
      const t = performance.now();
      const accepted = l.engine.strike(strike);
      l.scene.model.update(l.engine.state, 0);
      const ms = performance.now() - t;
      const deadline = performance.now() + 8000;
      while (
        l.scene.model.impacts.pending.size &&
        performance.now() < deadline
      ) {
        await new Promise((r) => setTimeout(r, 16));
        l.scene.model.update(l.engine.state, 0);
      }
      if (l.scene.model.impacts.pending.size)
        throw new Error("Damage worker did not apply the dent");
      times.push({
        accepted,
        ms,
        vertices: mesh.geometry.attributes.position.count,
      });
    }
    const t = performance.now();
    for (let i = 0; i < 5; i++) l.scene.model.update(l.engine.state, 0);
    return { times, unchangedMs: (performance.now() - t) / 5 };
  });
  await page.screenshot({ path: `${output}/${phase}-hammer.png` });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${output}/${phase}-mobile.png` });
  await fs.writeFile(
    `${output}/${phase}.json`,
    JSON.stringify({ started, audio, objects, hammer, errors }, null, 2),
  );
  console.log(
    JSON.stringify({
      audio: audio.map((x) => ({
        status: x.status,
        rpm: Math.round(x.rpm),
        cut: x.fuelCut,
      })),
      hammer,
      errors,
    }),
  );
} finally {
  await browser.close();
}
