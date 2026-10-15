import { chromium } from "playwright";
import fs from "node:fs/promises";
import assert from "node:assert/strict";
const phase = process.argv.includes("--before") ? "before" : "after";
const dir = "artifacts/exhaust";
await fs.mkdir(dir, { recursive: true });
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--enable-unsafe-swiftshader", "--disable-audio-output"],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.addInitScript(() => {
  const Context = window.AudioContext,
    Worklet = window.AudioWorkletNode;
  window.exhaustAudio = { frames: [], errors: [] };
  window.AudioContext = class extends Context {
    constructor(...args) {
      super(...args);
      window.exhaustAudio.context = this;
    }
  };
  window.AudioWorkletNode = class extends Worklet {
    constructor(context, name, ...args) {
      super(context, name, ...args);
      if (name !== "inline-four-engine") return;
      window.exhaustAudio.node = this;
      this.onprocessorerror = () =>
        window.exhaustAudio.errors.push("processor error");
      const send = this.port.postMessage.bind(this.port);
      this.port.postMessage = (frame) => {
        window.exhaustAudio.frames.push(frame);
        send(frame);
      };
    }
  };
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
const cases = [
  { id: "coldVapor", patch: { ambient: 5 }, cold: true },
  { id: "richSmoke", patch: { afr: 10.3 } },
  { id: "wetGasket", patch: { gasketCondition: 0.1 } },
  { id: "oilTurbo", patch: { turboOilLeak: 0.9 } },
  { id: "wornPistons", patch: { pistonCondition: 0.3 } },
  { id: "lateIgnition", patch: { ignitionTiming: -6 } },
  { id: "hotMisfire", patch: { spark: 65, afr: 11.5 } },
  {
    id: "liftPops",
    patch: { ignitionTiming: -8, overrunFuel: true, afr: 11.8 },
  },
];
const results = [];
try {
  await page.goto(process.env.DASHBOARD_URL || "http://127.0.0.1:5173/", {
    waitUntil: "networkidle",
  });
  await page.screenshot({ path: `${dir}/${phase}-overview.png` });
  if (phase === "after") {
    await page.locator('[data-action="conditions"]').click();
    await page.locator("#conditions-experiments > summary").click();
    await page.locator("#experiments-exhaust > summary").click();
    assert.equal(
      await page
        .locator('#experiments-exhaust [data-action="experiment"]')
        .count(),
      8,
    );
    await page.screenshot({ path: `${dir}/after-menu.png` });
    await page.locator('[data-action="close-modal"]').click();
  }
  for (const c of cases) {
    if (phase === "after") {
      await page.locator('[data-action="conditions"]').click();
      await page
        .locator(`[data-action="experiment"][data-value="${c.id}"]`)
        .click();
      await page.locator('[data-action="close-modal"]').click();
    }
    const result = await page.evaluate((c) => {
      const l = auditLab,
        e = l.engine,
        scene = l.scene;
      l.paused = true;
      e.configure(c.patch);
      e.repair();
      e.ignition = true;
      e.throttle = c.id === "lateIgnition" ? 0.25 : 0.65;
      Object.assign(e.state, {
        status: "RUNNING",
        rpm: 4500,
        exhaustTemp: c.cold ? 10 : 450,
        exhaustGasTemp: c.cold ? 20 : 750,
        oilTemp: 85,
        headTemp: 95,
      });
      const startOil = e.state.oilLevel,
        startCoolant = e.state.coolantLevel;
      for (let i = 0; i < (c.cold ? 0.35 : 8) * 120; i++) e.step(1 / 120);
      if (c.id === "liftPops" || c.id === "lateIgnition") {
        if (c.id === "liftPops") e.throttle = 0;
        const seq = e.state.exhaust?.afterfireSequence;
        for (let i = 0; i < 5 * 120; i++) {
          e.step(1 / 120);
          if (e.state.exhaust?.afterfireSequence > seq) {
            for (let j = 0; j < 4; j++) e.step(1 / 120);
            break;
          }
        }
      }
      scene.setView("Normal");
      l.ui.setView("Normal");
      scene.targetPosition = scene.targetLook = undefined;
      scene.controls.minDistance = 0.3;
      scene.camera.position.set(6.4, 2.3, 4.8);
      scene.controls.target.set(4.1, 0.85, 1.8);
      scene.controls.update();
      l.ui.el("failure-panel").hidden = true;
      return {
        id: c.id,
        rpm: e.state.rpm,
        status: e.state.status,
        setup: structuredClone(e.setup),
        state: structuredClone(e.state.exhaust),
        oilLoss: startOil - e.state.oilLevel,
        coolantLoss: startCoolant - e.state.coolantLevel,
      };
    }, c);
    await page.waitForTimeout(150);
    console.log(
      JSON.stringify({
        id: result.id,
        rpm: result.rpm,
        status: result.status,
        exhaust: result.state,
      }),
    );
    await page.screenshot({ path: `${dir}/${phase}-${c.id}.png` });
    if (phase === "after") {
      for (const [key, value] of Object.entries(c.patch))
        assert.equal(result.setup[key], value);
      assert(result.state);
      if (c.id === "wetGasket")
        assert(result.state.steam > 0.1 && result.coolantLoss > 0);
      if (["oilTurbo", "wornPistons"].includes(c.id))
        assert(result.state.oil > 0.1 && result.oilLoss > 0);
      if (c.id === "richSmoke") assert(result.state.soot > 0.1);
      if (c.id === "coldVapor")
        assert(result.state.condensation > 0 && result.coolantLoss === 0);
      if (["lateIgnition", "hotMisfire", "liftPops"].includes(c.id))
        assert(result.state.afterfireSequence > 0);
    }
    results.push(result);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${dir}/${phase}-phone.png` });
  if (phase === "after") {
    await page.locator('[data-action="conditions"]').click();
    await page
      .locator('[data-action="experiment"][data-value="lateIgnition"]')
      .click();
    await page.locator('[data-action="close-modal"]').click();
    await page.keyboard.down("KeyS");
    await page.waitForFunction(
      () => auditLab.engine.state.status === "RUNNING",
    );
    await page.keyboard.up("KeyS");
    await page.evaluate(() => {
      const e = auditLab.engine;
      e.state.rpm = 4500;
      e.state.exhaustGasTemp = 750;
      e.state.exhaustTemp = 450;
      e.throttle = 0.25;
      exhaustAudio.frames = [];
    });
    await page.waitForFunction(
      () => exhaustAudio.frames.some((f) => f.afterfire > 0),
      null,
      { timeout: 8000 },
    );
    const audio = await page.evaluate(async () => {
      const a = exhaustAudio,
        analyser = a.context.createAnalyser();
      analyser.fftSize = 2048;
      a.node.connect(analyser);
      await new Promise((resolve) => setTimeout(resolve, 150));
      const samples = new Float32Array(2048);
      analyser.getFloatTimeDomainData(samples);
      return {
        pops: a.frames.filter((f) => f.afterfire > 0).length,
        finite: samples.every(Number.isFinite),
        peak: Math.max(...samples.map(Math.abs)),
        errors: a.errors,
      };
    });
    assert(audio.pops > 0 && audio.finite && audio.peak > 0.001);
    assert.deepEqual(audio.errors, []);
    results.push({ audio });
  }
  assert.deepEqual(errors, []);
  await fs.writeFile(
    `${dir}/${phase}.json`,
    JSON.stringify({ results, errors }, null, 2),
  );
  console.log(
    JSON.stringify({
      phase,
      cases: results
        .filter((r) => r.id)
        .map((r) => ({ id: r.id, state: r.state })),
      audio: results.at(-1).audio,
      errors,
    }),
  );
} finally {
  await browser.close();
}
