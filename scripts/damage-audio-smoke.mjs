import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: [
    "--disable-audio-output",
    "--enable-unsafe-swiftshader",
    "--autoplay-policy=no-user-gesture-required",
  ],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.addInitScript(() => {
  const Context = window.AudioContext,
    Worklet = window.AudioWorkletNode;
  window.__damageAudio = {
    events: [],
    errors: [],
    context: undefined,
    node: undefined,
  };
  window.AudioContext = class extends Context {
    constructor(...args) {
      super(...args);
      window.__damageAudio.context = this;
    }
  };
  window.AudioWorkletNode = class extends Worklet {
    constructor(...args) {
      super(...args);
      window.__damageAudio.node = this;
      this.onprocessorerror = () =>
        window.__damageAudio.errors.push("processor error");
      const send = this.port.postMessage.bind(this.port);
      this.port.postMessage = (frame) => {
        window.__damageAudio.events.push(...(frame.damageEvents ?? []));
        window.__damageAudio.frame = frame;
        send(frame);
      };
    }
  };
});
async function rms() {
  return page.evaluate(() => {
    const audio = window.__damageAudio;
    if (!audio.analyser) {
      audio.analyser = audio.context.createAnalyser();
      audio.analyser.fftSize = 2048;
      audio.node.connect(audio.analyser);
    }
    const samples = new Float32Array(2048);
    audio.analyser.getFloatTimeDomainData(samples);
    return Math.sqrt(samples.reduce((s, n) => s + n * n, 0) / samples.length);
  });
}
try {
  await page.goto(process.env.DASHBOARD_URL ?? "http://127.0.0.1:5173", {
    waitUntil: "networkidle",
  });
  await page.keyboard.down("KeyS");
  await page.waitForTimeout(1400);
  await page.keyboard.up("KeyS");
  await page.waitForFunction(
    () => window.__damageAudio.frame?.status === "RUNNING",
  );
  await rms();
  await page.waitForTimeout(150);
  assert(
    (await rms()) > 0.003,
    "Actual shipped engine worklet must produce PCM",
  );
  await page.locator('[data-action="conditions"]').click();
  await page
    .locator("#conditions-content summary")
    .filter({ hasText: "Неисправности" })
    .click();
  await page.locator("#faults-gearbox > summary").click();
  await page.locator("#gearCondition").fill("0.05");
  await page.locator("#gearCondition").dispatchEvent("change");
  await page.waitForFunction(() =>
    window.__damageAudio.events.some((e) => e.kind === "gear"),
  );
  await page.locator('[data-action="close-modal"]').click();
  await page.locator('[data-action="conditions"]').click();
  await page.locator("#conditions-experiments > summary").click();
  await page.locator("#experiments-gearbox > summary").click();
  await page
    .locator('[data-action="experiment"][data-value="gearboxBroken"]')
    .click();
  await page.locator('[data-action="close-modal"]').click();
  await page.locator('[data-action="gear"][data-value="1"]').click();
  await page.waitForFunction(() =>
    window.__damageAudio.events.some((e) => e.kind === "selector"),
  );
  await page.waitForTimeout(700);
  assert.equal(
    await rms(),
    0,
    "Rejected stationary shift must settle to silence",
  );
  await page.locator('[data-action="tool"][data-value="hammer"]').click();
  const rect = await page.locator("#scene").boundingBox();
  let hit;
  for (let y = 0.5; y < 0.7 && !hit; y += 0.04) {
    for (let x = 0.2; x < 0.8; x += 0.04) {
      await page.mouse.move(rect.x + x * rect.width, rect.y + y * rect.height);
      if (
        (await page.locator("#impact-target").textContent()).includes(
          "Блок цилиндров",
        )
      ) {
        hit = { x: rect.x + x * rect.width, y: rect.y + y * rect.height };
        break;
      }
    }
  }
  assert(hit, "Block must be hittable");
  await page.mouse.click(hit.x, hit.y);
  await page.waitForFunction(() =>
    window.__damageAudio.events.some((e) => e.kind === "hammer-cast"),
  );
  await page.waitForTimeout(700);
  assert.equal(
    await rms(),
    0,
    "Stopped hammer transient must settle to silence",
  );
  await page.locator("#pause").click();
  await page.waitForTimeout(400);
  assert.equal(await rms(), 0, "Pause must stay silent");
  const result = await page.evaluate(() => ({
    events: window.__damageAudio.events.map((e) => e.kind),
    errors: window.__damageAudio.errors,
    node: window.__damageAudio.node.constructor.name,
  }));
  assert.deepEqual(result.errors, []);
  assert.deepEqual(errors, []);
  console.log("Shipped damage audio passed:", JSON.stringify(result));
} finally {
  await browser.close();
}
