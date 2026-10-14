import { chromium } from "playwright";
import fs from "node:fs/promises";
import assert from "node:assert/strict";

const baseline = process.argv.includes("--baseline"),
  phase = baseline ? "before" : "after";
await fs.mkdir("artifacts/audio-response", { recursive: true });
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--enable-unsafe-swiftshader", "--disable-audio-output"],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } }),
  errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.addInitScript(() => {
  const Context = window.AudioContext,
    Node = window.AudioWorkletNode;
  window.responseAudio = { frames: [], errors: [] };
  window.AudioContext = class extends Context {
    constructor(...args) {
      super(...args);
      window.responseAudio.context = this;
    }
  };
  window.AudioWorkletNode = class extends Node {
    constructor(context, name, ...args) {
      super(context, name, ...args);
      if (name !== "inline-four-engine") return;
      window.responseAudio.node = this;
      this.onprocessorerror = () =>
        window.responseAudio.errors.push("processor error");
      const send = this.port.postMessage.bind(this.port);
      this.port.postMessage = (frame) => {
        window.responseAudio.frames.push({ ...frame, wall: performance.now() });
        send(frame);
      };
    }
  };
});
try {
  await page.goto(process.env.DASHBOARD_URL ?? "http://127.0.0.1:5180/", {
    waitUntil: "networkidle",
  });
  await page.locator('[data-action="settings"]').click();
  await page.locator("#quality").selectOption(".75");
  await page.locator('[data-action="close-modal"]').click();
  await page.keyboard.down("KeyS");
  await page.waitForFunction(
    () => window.responseAudio.frames.at(-1)?.status === "RUNNING",
  );
  await page.keyboard.up("KeyS");
  await page.evaluate(async () => {
    const audio = window.responseAudio,
      ctx = audio.context;
    const source = `class Capture extends AudioWorkletProcessor {
      constructor(){super();this.n=0;this.l=new Float32Array(sampleRate*20);this.r=new Float32Array(this.l.length);this.port.onmessage=()=>{this.port.postMessage({l:this.l.slice(0,this.n),r:this.r.slice(0,this.n),rate:sampleRate});};}
      process(input,output){const data=input[0];if(data?.length){const n=Math.min(data[0].length,this.l.length-this.n);this.l.set(data[0].subarray(0,n),this.n);this.r.set((data[1]??data[0]).subarray(0,n),this.n);this.n+=n;}for(const c of output[0])c.fill(0);return true;}}
      registerProcessor('response-capture',Capture);`;
    const url = URL.createObjectURL(
      new Blob([source], { type: "application/javascript" }),
    );
    await ctx.audioWorklet.addModule(url);
    URL.revokeObjectURL(url);
    audio.capture = new AudioWorkletNode(ctx, "response-capture", {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [2],
    });
    audio.node.connect(audio.capture);
    audio.capture.connect(ctx.destination);
    audio.frames = [];
  });
  await page.waitForTimeout(350);
  await page.locator("#throttle").fill("65");
  await page.locator('[data-action="gear"][data-value="1"]').click();
  await page.waitForFunction(
    () => Number(document.querySelector("#vehicle-speed").textContent) > 25,
    null,
    { timeout: 20000 },
  );
  await page.waitForFunction(
    () => window.responseAudio.frames.at(-1)?.rpm > 5000,
    null,
    { timeout: 15000 },
  );
  await page.locator('[data-action="gear"][data-value="2"]').click();
  await page.waitForTimeout(1200);
  await page.locator('[data-action="gear"][data-value="3"]').click();
  await page.waitForTimeout(1000);
  await page.locator("#throttle").fill("0");
  await page.waitForTimeout(1000);
  await page.locator("#pause").click();
  await page.waitForTimeout(400);
  const result = await page.evaluate(async () => {
    const audio = window.responseAudio;
    const pcm = await new Promise((resolve) => {
      audio.capture.port.onmessage = (e) => resolve(e.data);
      audio.capture.port.postMessage("flush");
    });
    const { l, r, rate } = pcm,
      bytes = new ArrayBuffer(44 + l.length * 4),
      v = new DataView(bytes);
    const text = (offset, s) =>
      [...s].forEach((c, i) => v.setUint8(offset + i, c.charCodeAt(0)));
    text(0, "RIFF");
    v.setUint32(4, bytes.byteLength - 8, true);
    text(8, "WAVE");
    text(12, "fmt ");
    v.setUint32(16, 16, true);
    v.setUint16(20, 1, true);
    v.setUint16(22, 2, true);
    v.setUint32(24, rate, true);
    v.setUint32(28, rate * 4, true);
    v.setUint16(32, 4, true);
    v.setUint16(34, 16, true);
    text(36, "data");
    v.setUint32(40, l.length * 4, true);
    let peak = 0,
      energy = 0,
      tail = 0;
    for (let i = 0; i < l.length; i++) {
      peak = Math.max(peak, Math.abs(l[i]), Math.abs(r[i]));
      energy += l[i] * l[i];
      if (i > l.length - rate * 0.15)
        tail = Math.max(tail, Math.abs(l[i]), Math.abs(r[i]));
      v.setInt16(44 + i * 4, Math.round(l[i] * 32767), true);
      v.setInt16(46 + i * 4, Math.round(r[i] * 32767), true);
    }
    let binary = "";
    for (const byte of new Uint8Array(bytes))
      binary += String.fromCharCode(byte);
    return {
      wav: btoa(binary),
      frames: audio.frames,
      errors: audio.errors,
      metrics: {
        seconds: l.length / rate,
        rate,
        peak,
        rms: Math.sqrt(energy / l.length),
        tail,
      },
    };
  });
  assert(result.metrics.rms > 0.005);
  assert(result.metrics.peak < 0.95);
  assert.equal(result.metrics.tail, 0);
  assert.deepEqual(errors, []);
  assert.deepEqual(result.errors, []);
  assert(
    result.frames.filter((f) => f.shift > 0).length >= 2,
    "Two actual shifts must be recorded",
  );
  if (!baseline)
    assert(
      result.frames.some(
        (f) => f.combustionCut && f.cylinderPower.every((power) => power === 0),
      ),
      "Actual cut frame must reach shipped worklet",
    );
  await fs.writeFile(
    `artifacts/audio-response/${phase}-driving.wav`,
    Buffer.from(result.wav, "base64"),
  );
  delete result.wav;
  await fs.writeFile(
    `artifacts/audio-response/${phase}-driving.json`,
    JSON.stringify(result, null, 2),
  );
  console.log(
    `${phase}: real start/acceleration/1→2/2→3/lift/pause PCM captured; ${JSON.stringify(result.metrics)}; no processor errors.`,
  );
} finally {
  await browser.close();
}
