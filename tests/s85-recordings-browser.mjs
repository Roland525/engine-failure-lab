import { chromium } from "playwright";
import { build } from "esbuild";
import assert from "node:assert/strict";
import fs from "node:fs/promises";

// Original test tones exercise playback and muting; never game audio assets.
const rate = 48000,
  length = Math.round(rate * 1.3),
  wav = Buffer.alloc(44 + length * 2);
wav.write("RIFF", 0);
wav.writeUInt32LE(wav.length - 8, 4);
wav.write("WAVEfmt ", 8);
wav.writeUInt32LE(16, 16);
wav.writeUInt16LE(1, 20);
wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(rate, 24);
wav.writeUInt32LE(rate * 2, 28);
wav.writeUInt16LE(2, 32);
wav.writeUInt16LE(16, 34);
wav.write("data", 36);
wav.writeUInt32LE(length * 2, 40);
for (let i = 0; i < length; i++)
  wav.writeInt16LE(
    Math.round(Math.sin((i * 2 * Math.PI * 500) / rate) * 6000),
    44 + i * 2,
  );
const loud = Buffer.from(wav);
for (let i = 0; i < length; i++)
  loud.writeInt16LE(
    Math.round(Math.sin((i * 2 * Math.PI * 500) / rate) * 29490),
    44 + i * 2,
  );
const origin = process.env.AUDIO_ORIGIN ?? "http://127.0.0.1:5195";
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--disable-audio-output"],
});
const page = await browser.newPage(),
  errors = [];
page.on("pageerror", (e) => errors.push(e.message));
try {
  const compiled = await build({
    entryPoints: ["src/audio/s85-recording-player.ts"],
    bundle: true,
    write: false,
    format: "esm",
    target: "es2022",
    minify: true,
  });
  await page.route(`${origin}/recording-test-module.js`, (r) =>
    r.fulfill({
      contentType: "application/javascript",
      body: compiled.outputFiles[0].text,
    }),
  );
  await page.route(`${origin}/recording-test`, (r) =>
    r.fulfill({
      contentType: "text/html",
      body: "<!doctype html><title>Original recording-player fixtures</title>",
    }),
  );
  await page.route("**/assets/audio/s85/**", (r) =>
    r.fulfill({
      contentType: "audio/wav",
      body: r.request().url().includes("loud-") ? loud : wav,
    }),
  );
  await page.goto(`${origin}/recording-test`);
  const results = await page.evaluate(async () => {
    const { S85RecordingPlayer, createS85RecordingOutput } =
      await import("/recording-test-module.js");
    const bank = {
      engineId: "bmw-s85",
      configuration: "Original test tones, not BMW audio",
      rights: {
        author: "Engine Lab",
        license: "CC0-1.0",
        sourceUrl: "https://example.org/original-test-signals",
        attribution: "Original fixtures",
        embeddedUse: true,
        verified: true,
      },
      clips: [
        {
          id: "start",
          role: "startup",
          rpm: 0,
          load: 0,
          gain: 0.5,
          url: "/assets/audio/s85/start.wav",
        },
        ...[850, 1500, 3000, 5000, 7500].flatMap((rpm, i) => [
          {
            id: `run-${rpm}`,
            role: ["idle", "low", "low", "mid", "high"][i],
            rpm,
            load: 0.7,
            gain: 0.5,
            url: `/assets/audio/s85/run-${rpm}.wav`,
            loopStart: 0.1,
            loopEnd: 1.1,
          },
          {
            id: `decel-${rpm}`,
            role: "deceleration",
            rpm,
            load: 0,
            gain: 0.5,
            url: `/assets/audio/s85/decel-${rpm}.wav`,
            loopStart: 0.1,
            loopEnd: 1.1,
          },
        ]),
      ],
    };
    const frame = {
      engineId: "bmw-s85",
      rpm: 5000,
      throttle: 0.7,
      load: 0.7,
      status: "RUNNING",
      boost: 0,
      wear: 0,
      knock: 0,
      dry: 0,
      limiter: false,
      volume: 0.5,
      audible: true,
      impact: 0,
      blowoff: 0,
      spray: 0,
      cylinderPower: Array(10).fill(1),
    };
    const results = [];
    for (const mode of [
      "pause",
      "engine-swap",
      "startup",
      "invalid-duration",
      "loud-crossfade",
      "combined-headroom",
    ]) {
      const ctx = new OfflineAudioContext(2, 24000, 48000);
      const copy = structuredClone(bank);
      if (mode === "invalid-duration")
        copy.clips.find((c) => c.role === "high").loopEnd = 10;
      const loudMode =
        mode === "loud-crossfade" || mode === "combined-headroom";
      if (loudMode)
        copy.clips.forEach((c) => {
          c.gain = 2;
          c.url = c.url.replace("/s85/", "/s85/loud-");
        });
      const destination =
        mode === "combined-headroom"
          ? createS85RecordingOutput(ctx, ctx.destination)
          : ctx.destination;
      const player = new S85RecordingPlayer(ctx, copy, destination);
      const loaded = await player.load();
      const startup = {
        ...frame,
        rpm: 200,
        status: "CRANKING",
        starterEdge: 1,
        starterEngaged: true,
        cylinderPower: Array(10).fill(0),
      };
      const active = player.update(
        mode === "startup"
          ? startup
          : loudMode
            ? { ...frame, rpm: 2125, volume: 1, load: 1 }
            : frame,
      );
      if (mode === "combined-headroom") {
        const overlay = ctx.createBufferSource(),
          buffer = ctx.createBuffer(1, 24000, 48000);
        const samples = buffer.getChannelData(0);
        for (let i = 0; i < samples.length; i++)
          samples[i] = 0.9 * Math.sin((i * 2 * Math.PI * 500) / 48000);
        overlay.buffer = buffer;
        overlay.connect(destination);
        overlay.start();
        overlay.stop(0.2);
      }
      const change = ctx.suspend(0.2).then(async () => {
        player.update(
          mode === "engine-swap"
            ? { ...frame, engineId: "i4-turbo" }
            : { ...frame, audible: false },
        );
        await ctx.resume();
      });
      const rendered = await ctx.startRendering();
      await change;
      const data = rendered.getChannelData(0);
      let energy = 0,
        tail = 0,
        peak = 0;
      for (let i = 0; i < data.length; i++) {
        if (!Number.isFinite(data[i]))
          throw new Error("Non-finite recording PCM");
        peak = Math.max(peak, Math.abs(data[i]));
        if (i > 2400 && i < 8500) energy += data[i] * data[i];
        if (i > 14400) tail = Math.max(tail, Math.abs(data[i]));
      }
      results.push({
        mode,
        loaded,
        active,
        rms: Math.sqrt(energy / 6100),
        peak,
        tail,
      });
      player.dispose();
    }
    return results;
  });
  for (const r of results) {
    assert.equal(r.loaded, r.mode !== "invalid-duration");
    assert.equal(r.active, r.mode !== "invalid-duration");
    assert.equal(r.tail, 0);
    if (r.loaded)
      assert(
        r.rms > 0.005 &&
          r.peak <
            (r.mode === "combined-headroom"
              ? 0.87
              : r.mode === "loud-crossfade"
                ? 0.65
                : 0.25),
        `${r.mode} peak ${r.peak}`,
      );
    else assert.equal(r.peak, 0);
  }
  assert.deepEqual(errors, []);
  await fs.mkdir("artifacts/s85-full-remaster/audio", { recursive: true });
  await fs.writeFile(
    "artifacts/s85-full-remaster/audio/recording-player.json",
    JSON.stringify({ results, errors }, null, 2),
  );
  console.log(JSON.stringify({ results, errors }));
} finally {
  await browser.close();
}
