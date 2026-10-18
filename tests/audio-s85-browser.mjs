import { chromium } from "playwright";
import { build } from "esbuild";
import fs from "node:fs/promises";

const origin = process.env.AUDIO_ORIGIN ?? "http://127.0.0.1:5176";
const browser = await chromium.launch({
  ...(process.env.CHROMIUM_PATH
    ? { executablePath: process.env.CHROMIUM_PATH }
    : { channel: "chrome" }),
  headless: true,
  args: ["--no-sandbox", "--disable-audio-output"],
});
const page = await browser.newPage();
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
try {
  const compiled = await build({
    entryPoints: ["src/audio/engine-audio.ts"],
    bundle: true,
    write: false,
    target: "es2022",
    format: "esm",
    minify: true,
  });
  await page.route(`${origin}/s85-audio-module.js`, (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: compiled.outputFiles[0].text,
    }),
  );
  await page.route(`${origin}/s85-audio-check`, (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><title>S85 worklet verification</title>",
    }),
  );
  await page.goto(`${origin}/s85-audio-check`);
  const results = await page.evaluate(async () => {
    const { EngineSynth, engineWorkletSource } =
      await import("/s85-audio-module.js");
    const base = {
      engineId: "bmw-s85",
      rpm: 3000,
      throttle: 0.7,
      status: "RUNNING",
      boost: 0,
      wear: 0,
      knock: 0,
      dry: 0,
      limiter: false,
      combustionCut: false,
      volume: 1,
      audible: true,
      impact: 0,
      blowoff: 0,
      spray: 0,
      load: 0.55,
      cylinderPower: Array(10).fill(1),
      cylinderCompression: Array(10).fill(1),
    };
    const scenarios = [
      [
        "i4-3000",
        {
          ...base,
          engineId: "i4-turbo",
          cylinderPower: Array(4).fill(1),
          cylinderCompression: Array(4).fill(1),
        },
      ],
      ["s85-3000", base],
      ["s85-8250", { ...base, rpm: 8250, throttle: 1, load: 1 }],
      ["s85-recorded-handoff", { ...base, recordedTone: 1 }],
      [
        "s85-overrun",
        {
          ...base,
          throttle: 0,
          combustionCut: true,
          overrun: true,
          cylinderPower: Array(10).fill(0),
        },
      ],
      ["s85-dent", { ...base, exhaustRestriction: 0.45 }],
      ["s85-hole", { ...base, exhaustRestriction: 0.45, exhaustLeak: 0.6 }],
      ["s85-afterfire", { ...base, rpm: 0, status: "OFF", afterfire: 1 }],
      [
        "s85-hammer-steel",
        {
          ...base,
          rpm: 0,
          status: "OFF",
          damageEvents: [{ kind: "hammer-steel", strength: 1 }],
        },
      ],
    ];
    const results = [];
    for (const [name, frame] of scenarios) {
      const context = new OfflineAudioContext(2, 96000, 48000);
      const url = URL.createObjectURL(
        new Blob([engineWorkletSource()], {
          type: "application/javascript",
        }),
      );
      await context.audioWorklet.addModule(url);
      URL.revokeObjectURL(url);
      const node = new AudioWorkletNode(context, "inline-four-engine", {
        outputChannelCount: [2],
        processorOptions: { frame },
      });
      node.connect(context.destination);
      const started = performance.now(),
        buffer = await context.startRendering();
      const renderMs = performance.now() - started;
      const synth = new EngineSynth(48000),
        left = new Float32Array(96000),
        right = new Float32Array(96000);
      synth.setFrame(frame);
      synth.render(left, right);
      let sum = 0,
        peak = 0,
        maxDifference = 0;
      const actual = buffer.getChannelData(0),
        other = buffer.getChannelData(1);
      for (let i = 0; i < actual.length; i++) {
        if (!Number.isFinite(actual[i]) || !Number.isFinite(other[i]))
          throw new Error(`${name}: nonfinite PCM`);
        maxDifference = Math.max(
          maxDifference,
          Math.abs(actual[i] - left[i]),
          Math.abs(other[i] - right[i]),
        );
        peak = Math.max(peak, Math.abs(actual[i]), Math.abs(other[i]));
        sum += actual[i] ** 2;
        if (
          frame.rpm === 0 &&
          i >= 14400 &&
          (actual[i] !== 0 || other[i] !== 0)
        )
          throw new Error(`${name}: tail persists past 300ms`);
      }
      if (maxDifference !== 0)
        throw new Error(`${name}: worklet mismatch ${maxDifference}`);
      if (peak >= 0.87)
        throw new Error(`${name}: insufficient headroom ${peak}`);
      if (sum === 0) throw new Error(`${name}: silent PCM`);
      results.push({
        name,
        rms: Math.sqrt(sum / actual.length),
        peak,
        maxDifference,
        renderMs,
      });
    }
    return results;
  });
  if (errors.length) throw new Error(errors.join("\n"));
  await fs.mkdir("artifacts/audio-s85", { recursive: true });
  await fs.writeFile(
    "artifacts/audio-s85/worklet-metrics.json",
    JSON.stringify(results, null, 2),
  );
  console.log(JSON.stringify(results, null, 2));
  console.log(
    "S85 browser audio passed: minified serialized worklet matches fallback bit-for-bit; all voices finite, bounded, and stopped tails silent.",
  );
} finally {
  await browser.close();
}
