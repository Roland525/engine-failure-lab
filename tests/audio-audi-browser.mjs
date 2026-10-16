// node tests/audio-audi-browser.mjs; uses only procedural audio, no Audi media.
import { chromium } from "playwright";
import { build } from "esbuild";
import fs from "node:fs/promises";

const origin = process.env.AUDIO_ORIGIN ?? "http://127.0.0.1:5176";
const directory = "artifacts/audio-audi";
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--no-sandbox", "--disable-audio-output"],
});
const page = await browser.newPage(),
  errors = [];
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
  await page.route(`${origin}/audi-audio.js`, (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: compiled.outputFiles[0].text,
    }),
  );
  await page.route(`${origin}/audi-audit`, (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><title>Audi procedural audio audit</title>",
    }),
  );
  await page.goto(`${origin}/audi-audit`);
  const results = await page.evaluate(async () => {
    const { EngineSynth, engineWorkletSource } = await import("/audi-audio.js");
    const base = {
      engineId: "audi-ea837",
      rpm: 3000,
      throttle: 0.7,
      load: 0.65,
      status: "RUNNING",
      boost: 0.6,
      wear: 0,
      knock: 0,
      dry: 0,
      limiter: false,
      combustionCut: false,
      volume: 0.65,
      audible: true,
      impact: 0,
      blowoff: 0,
      spray: 0,
      cylinderPower: Array(6).fill(1),
      cylinderCompression: Array(6).fill(1),
      superchargerRpm: 7500,
      superchargerBypass: 0.1,
    };
    const scenarios = [
      [
        "idle",
        {
          ...base,
          rpm: 760,
          throttle: 0.03,
          load: 0.08,
          boost: 0,
          superchargerRpm: 1900,
          superchargerBypass: 1,
        },
      ],
      ["loaded-3000", base],
      [
        "loaded-6500",
        {
          ...base,
          rpm: 6500,
          throttle: 1,
          load: 1,
          boost: 0.8,
          superchargerRpm: 16250,
          superchargerBypass: 0,
        },
      ],
      [
        "fuel-cut-coast",
        {
          ...base,
          rpm: 5000,
          throttle: 0,
          load: 0,
          boost: 0,
          combustionCut: true,
          overrun: true,
          cylinderPower: Array(6).fill(0),
          superchargerRpm: 12500,
          superchargerBypass: 1,
        },
      ],
      [
        "cranking",
        {
          ...base,
          rpm: 220,
          throttle: 0,
          load: 0,
          boost: 0,
          status: "CRANKING",
          starterEngaged: true,
          starterCurrent: 190,
          batteryVoltage: 10.8,
          superchargerRpm: 550,
          superchargerBypass: 1,
        },
      ],
      [
        "sixth-cylinder-damage",
        {
          ...base,
          cylinderPower: [1, 1, 1, 1, 1, 0],
          bearingKnock: [0, 0, 0, 0, 0, 0.7],
          pistonSlap: [0, 0, 0, 0, 0, 0.5],
        },
      ],
      ["exhaust-hole", { ...base, exhaustRestriction: 0.3, exhaustLeak: 0.6 }],
      ["afterfire", { ...base, rpm: 0, status: "OFF", afterfire: 1 }],
      [
        "hammer",
        {
          ...base,
          rpm: 0,
          status: "OFF",
          damageEvents: [{ kind: "hammer-steel", strength: 1 }],
        },
      ],
      ["paused", { ...base, audible: false }],
    ];
    const report = [];
    for (const [name, frame] of scenarios) {
      const context = new OfflineAudioContext(2, 96000, 48000);
      const url = URL.createObjectURL(
        new Blob([engineWorkletSource()], { type: "application/javascript" }),
      );
      await context.audioWorklet.addModule(url);
      URL.revokeObjectURL(url);
      const node = new AudioWorkletNode(context, "inline-four-engine", {
        outputChannelCount: [2],
        processorOptions: { frame },
      });
      node.connect(context.destination);
      const buffer = await context.startRendering(),
        left = buffer.getChannelData(0),
        right = buffer.getChannelData(1);
      const synth = new EngineSynth(48000),
        fallbackL = new Float32Array(left.length),
        fallbackR = new Float32Array(right.length);
      synth.setFrame(frame);
      synth.render(fallbackL, fallbackR);
      let maxDifference = 0,
        peak = 0,
        energy = 0;
      for (let i = 0; i < left.length; i++) {
        if (!Number.isFinite(left[i]) || !Number.isFinite(right[i]))
          throw new Error(`${name}: nonfinite PCM`);
        maxDifference = Math.max(
          maxDifference,
          Math.abs(left[i] - fallbackL[i]),
          Math.abs(right[i] - fallbackR[i]),
        );
        peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
        energy += ((left[i] + right[i]) * 0.5) ** 2;
        if (frame.rpm === 0 && i > 14400 && (left[i] !== 0 || right[i] !== 0))
          throw new Error(`${name}: tail exceeds 300ms`);
      }
      if (maxDifference !== 0 || peak >= 0.65 * 0.86)
        throw new Error(
          `${name}: parity/headroom failure ${maxDifference}/${peak}`,
        );
      if (name === "paused" ? energy !== 0 : energy === 0)
        throw new Error(`${name}: unexpected silence state`);
      // Encode a bounded native WAV for inspection. These are the actual
      // minified AudioWorklet output, not a second model of the sound.
      const bytes = new Uint8Array(44 + left.length * 4),
        view = new DataView(bytes.buffer);
      for (const [offset, word] of [
        [0, "RIFF"],
        [8, "WAVE"],
        [12, "fmt "],
        [36, "data"],
      ])
        for (let k = 0; k < word.length; k++)
          bytes[offset + k] = word.charCodeAt(k);
      view.setUint32(4, bytes.length - 8, true);
      view.setUint32(16, 16, true);
      view.setUint16(20, 1, true);
      view.setUint16(22, 2, true);
      view.setUint32(24, 48000, true);
      view.setUint32(28, 192000, true);
      view.setUint16(32, 4, true);
      view.setUint16(34, 16, true);
      view.setUint32(40, bytes.length - 44, true);
      for (let i = 0; i < left.length; i++) {
        view.setInt16(44 + i * 4, Math.round(left[i] * 32767), true);
        view.setInt16(46 + i * 4, Math.round(right[i] * 32767), true);
      }
      let binary = "";
      for (let i = 0; i < bytes.length; i += 8192)
        binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
      report.push({
        name,
        frame,
        rms: Math.sqrt(energy / left.length),
        peak,
        maxDifference,
        wav: btoa(binary),
      });
    }
    return report;
  });
  if (errors.length) throw new Error(errors.join("\n"));
  await fs.mkdir(directory, { recursive: true });
  for (const result of results) {
    await fs.writeFile(
      `${directory}/${result.name}.wav`,
      Buffer.from(result.wav, "base64"),
    );
    delete result.wav;
  }
  await fs.writeFile(
    `${directory}/worklet-metrics.json`,
    JSON.stringify(results, null, 2),
  );
  console.log(
    JSON.stringify(
      results.map(({ name, rms, peak, maxDifference }) => ({
        name,
        rms,
        peak,
        maxDifference,
      })),
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}
