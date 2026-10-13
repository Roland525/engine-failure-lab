import { chromium } from "playwright";
import fs from "node:fs/promises";
import { transform } from "esbuild";

const origin = process.env.AUDIO_ORIGIN ?? "http://127.0.0.1:5173";
const browser = await chromium.launch({
  ...(process.env.CHROMIUM_PATH
    ? { executablePath: process.env.CHROMIUM_PATH }
    : { channel: "chrome" }),
  headless: true,
  args: [
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--autoplay-policy=no-user-gesture-required",
    // Keep the actual realtime graph, with Chromium's test sink instead of speakers.
    "--disable-audio-output",
  ],
});
const page = await browser.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
// Exercise the shipped shape too: helper closures introduced by transpilation
// or minification must never leak into the serialized worklet function.
const compiled = await transform(
  await fs.readFile("src/audio/engine-audio.ts", "utf8"),
  {
    loader: "ts",
    target: "es2022",
    format: "esm",
    minify: true,
  },
);
await page.route(`${origin}/audio-module.js`, (route) =>
  route.fulfill({
    contentType: "application/javascript",
    body: compiled.code,
  }),
);
await page.route(`${origin}/audio-check`, (route) =>
  route.fulfill({
    contentType: "text/html",
    body: "<!doctype html><title>Audio check</title>Audio-only verification",
  }),
);
try {
  await page.goto(`${origin}/audio-check`);
  const result = await page.evaluate(async () => {
    const { EngineAudio, EngineSynth, AudioTimeline, engineWorkletSource } =
      await import("/audio-module.js");
    const { Engine } = await import("/src/simulation/engine.ts");
    const state = (rpm = 3000) =>
      Object.assign(structuredClone(new Engine().state), {
        rpm,
        status: "RUNNING",
        time: 1,
        oilPressure: 3.5,
        cylinders: new Engine().state.cylinders.map((c) => ({
          ...c,
          lubrication: 1,
          combustion: 1,
        })),
      });
    const summary = (data) => {
      let energy = 0,
        peak = 0,
        mean = 0;
      for (const sample of data) {
        if (!Number.isFinite(sample)) throw new Error("Non-finite PCM");
        energy += sample * sample;
        peak = Math.max(peak, Math.abs(sample));
        mean += sample;
      }
      return {
        rms: Math.sqrt(energy / data.length),
        peak,
        dc: mean / data.length,
      };
    };
    const wav = (buffer) => {
      const bytes = new ArrayBuffer(44 + buffer.length * 4),
        view = new DataView(bytes);
      const ascii = (offset, text) =>
        [...text].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)));
      ascii(0, "RIFF");
      view.setUint32(4, bytes.byteLength - 8, true);
      ascii(8, "WAVE");
      ascii(12, "fmt ");
      view.setUint32(16, 16, true);
      view.setUint16(20, 1, true);
      view.setUint16(22, 2, true);
      view.setUint32(24, buffer.sampleRate, true);
      view.setUint32(28, buffer.sampleRate * 4, true);
      view.setUint16(32, 4, true);
      view.setUint16(34, 16, true);
      ascii(36, "data");
      view.setUint32(40, bytes.byteLength - 44, true);
      const l = buffer.getChannelData(0),
        r = buffer.getChannelData(1);
      for (let i = 0; i < buffer.length; i++) {
        view.setInt16(44 + i * 4, Math.round(l[i] * 32767), true);
        view.setInt16(46 + i * 4, Math.round(r[i] * 32767), true);
      }
      let binary = "";
      for (const byte of new Uint8Array(bytes))
        binary += String.fromCharCode(byte);
      return btoa(binary);
    };
    const clips = [],
      metrics = {};
    const scenarios = [
      { name: "idle", state: state(850), throttle: 0.04 },
      {
        name: "low-battery-starter",
        state: {
          ...state(75),
          status: "CRANKING",
          starterEngaged: true,
          batteryVoltage: 6,
          starterCurrent: 75,
        },
        throttle: 0,
      },
      {
        name: "disconnected-starter",
        state: {
          ...state(180),
          status: "CRANKING",
          starterEngaged: true,
          batteryVoltage: 0,
          starterCurrent: 0,
        },
        throttle: 0,
        silent: true,
      },
      {
        name: "loaded-shift",
        state: {
          ...state(4200),
          gear: 2,
          speedKph: 45,
          driveTorque: 350,
          shiftEvent: 0,
          shiftRemaining: 0,
        },
        transition: {
          ...state(3000),
          time: 2,
          gear: 3,
          speedKph: 45,
          driveTorque: 350,
          shiftEvent: 1,
          shiftRemaining: 0,
        },
        throttle: 0.7,
        nextThrottle: 0.7,
      },
      {
        name: "rev-limiter",
        state: { ...state(7200), fuelCut: true, limiterStress: 0.35 },
        throttle: 1,
      },
      {
        name: "turbo-lift",
        state: { ...state(4000), boost: 1.8 },
        throttle: 1,
        transition: { ...state(3500), time: 2, boost: 0.2 },
        nextThrottle: 0,
      },
      {
        name: "failure",
        state: state(6000),
        throttle: 1,
        transition: {
          ...state(1800),
          time: 2,
          status: "FAILED",
          failure: {
            type: "rod",
            time: 2,
            cylinder: 1,
            rpm: 6000,
            cause: "offline",
            chain: [],
          },
        },
        nextThrottle: 0,
      },
    ];
    for (const kind of [
      "rod",
      "piston",
      "bearing",
      "valve",
      "gasket",
      "turbo",
      "gear",
      "selector",
      "hammer-sheet",
      "hammer-cast",
      "hammer-steel",
    ]) {
      scenarios.push({
        name: `damage-${kind}`,
        state: { ...state(0), status: "OFF" },
        throttle: 0,
        event: { kind, strength: 0.85 },
      });
    }
    const worn = state(3000);
    worn.cylinders[0].bearing = 0.25;
    scenarios.push({ name: "worn-bearing", state: worn, throttle: 0.65 });
    const valve = state(3000);
    valve.cylinders[0].valve = 0.25;
    valve.cylinders[0].compression = 0.2;
    scenarios.push({
      name: "bent-valve-running",
      state: valve,
      throttle: 0.65,
    });
    const box = state(3000);
    box.gear = 2;
    box.transmission.gears[1] = 0.2;
    box.transmission.bearing = 0.4;
    scenarios.push({ name: "worn-gearbox", state: box, throttle: 0.65 });
    for (const scenario of scenarios) {
      const ctx = new OfflineAudioContext(2, 48000 * 4, 48000);
      const url = URL.createObjectURL(
        new Blob([engineWorkletSource()], { type: "application/javascript" }),
      );
      await ctx.audioWorklet.addModule(url);
      URL.revokeObjectURL(url);
      const timeline = new AudioTimeline();
      let frame = timeline.update(
        scenario.state,
        scenario.throttle,
        false,
        0.65,
      );
      if (scenario.transition)
        frame = timeline.update(
          scenario.transition,
          scenario.nextThrottle,
          false,
          0.65,
        );
      if (scenario.event)
        frame = { ...frame, audible: true, damageEvents: [scenario.event] };
      const node = new AudioWorkletNode(ctx, "inline-four-engine", {
        numberOfInputs: 0,
        outputChannelCount: [2],
        processorOptions: { frame },
      });
      let processorError = false;
      node.onprocessorerror = () => {
        processorError = true;
      };
      node.connect(ctx.destination);
      const start = performance.now(),
        buffer = await ctx.startRendering();
      const left = summary(buffer.getChannelData(0)),
        right = summary(buffer.getChannelData(1));
      const reference = new EngineSynth(48000),
        refLeft = new Float32Array(buffer.length),
        refRight = new Float32Array(buffer.length);
      reference.setFrame(frame);
      reference.render(refLeft, refRight);
      const actual = buffer.getChannelData(0);
      if (
        actual.some((sample, i) => sample !== refLeft[i]) ||
        buffer.getChannelData(1).some((sample, i) => sample !== refRight[i])
      )
        throw new Error(`Worklet/fallback PCM mismatch: ${scenario.name}`);
      if (
        scenario.event &&
        actual.subarray(14400).some((sample) => sample !== 0)
      )
        throw new Error(`Unbounded impact tail: ${scenario.name}`);
      if (
        (scenario.silent
          ? left.rms !== 0 || right.rms !== 0
          : left.rms < (scenario.event ? 0.002 : 0.005)) ||
        left.peak >= 0.95 ||
        processorError
      )
        throw new Error(
          `Invalid worklet output: ${scenario.name} ${JSON.stringify({ left, processorError })}`,
        );
      metrics[scenario.name] = {
        left,
        right,
        renderMs: performance.now() - start,
        seconds: buffer.duration,
      };
      clips.push({ name: scenario.name, base64: wav(buffer) });
    }
    for (const fallback of [false, true]) {
      const descriptor =
        Object.getOwnPropertyDescriptor(
          AudioContext.prototype,
          "audioWorklet",
        ) ??
        Object.getOwnPropertyDescriptor(
          BaseAudioContext.prototype,
          "audioWorklet",
        );
      if (fallback)
        Object.defineProperty(AudioContext.prototype, "audioWorklet", {
          configurable: true,
          get: () => undefined,
        });
      const audio = new EngineAudio();
      audio.volume = 0.65;
      audio.update(state(), 0.8, false);
      await Promise.all([audio.unlock(), audio.unlock()]);
      const ctx = audio.context,
        node = audio.node;
      if (!ctx || !node || ctx.state !== "running")
        throw new Error("Realtime graph did not unlock");
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      node.connect(analyser);
      await new Promise((resolve) => setTimeout(resolve, 350));
      const samples = new Float32Array(2048);
      analyser.getFloatTimeDomainData(samples);
      const running = summary(samples);
      if (running.rms < 0.005)
        throw new Error(
          `Silent realtime graph; fallback=${fallback}; ${JSON.stringify({
            contextState: ctx.state,
            contextTime: ctx.currentTime,
            node: node.constructor.name,
            frame: audio.frame,
            running,
          })}`,
        );
      audio.update(state(), 0.8, true);
      await new Promise((resolve) => setTimeout(resolve, 400));
      analyser.getFloatTimeDomainData(samples);
      const paused = summary(samples);
      if (paused.rms !== 0)
        throw new Error(`Paused graph audible; fallback=${fallback}`);
      metrics[fallback ? "fallback" : "realtime"] = {
        running,
        paused,
        node: node.constructor.name,
        sampleRate: ctx.sampleRate,
      };
      await ctx.close();
      if (fallback) {
        delete AudioContext.prototype.audioWorklet;
        if (descriptor && Object.hasOwn(AudioContext.prototype, "audioWorklet"))
          Object.defineProperty(
            AudioContext.prototype,
            "audioWorklet",
            descriptor,
          );
      }
    }
    const Original = window.AudioContext;
    window.AudioContext = class {
      constructor() {
        throw new Error("Audio unavailable");
      }
    };
    await new EngineAudio().unlock();
    window.AudioContext = Original;
    return { clips, metrics };
  });
  if (errors.length) throw new Error(errors.join("\n"));
  await fs.mkdir("artifacts/audio", { recursive: true });
  for (const clip of result.clips)
    await fs.writeFile(
      `artifacts/audio/${clip.name}.wav`,
      Buffer.from(clip.base64, "base64"),
    );
  await fs.writeFile(
    "artifacts/audio/metrics.json",
    JSON.stringify(result.metrics, null, 2),
  );
  console.log(JSON.stringify(result.metrics, null, 2));
  console.log(
    "Audio browser passed: real offline worklet PCM + WAVs; realtime worklet and HTTP-compatible fallback; pause silence; safe unlock rejection.",
  );
} finally {
  await browser.close();
}
