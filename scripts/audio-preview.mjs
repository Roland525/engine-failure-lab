import { writeFile, mkdir, readFile } from "node:fs/promises";
import { transform } from "esbuild";
import { runInNewContext } from "node:vm";
import { EngineSynth, AudioTimeline } from "../src/audio/engine-audio.ts";
import { Engine } from "../src/simulation/engine.ts";

// Reviewable PCM from the same synthesis factory used by the browser worklet.
const sampleRate = 48000;
function wav(left, right) {
  const buffer = Buffer.alloc(44 + left.length * 4);
  buffer.write("RIFF");
  buffer.writeUInt32LE(buffer.length - 8, 4);
  buffer.write("WAVEfmt ", 8);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(2, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 4, 28);
  buffer.writeUInt16LE(4, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(left.length * 4, 40);
  for (let i = 0; i < left.length; i++) {
    buffer.writeInt16LE(
      Math.round(Math.max(-1, Math.min(1, left[i])) * 32767),
      44 + i * 4,
    );
    buffer.writeInt16LE(
      Math.round(Math.max(-1, Math.min(1, right[i])) * 32767),
      46 + i * 4,
    );
  }
  return buffer;
}
function state(rpm, time) {
  return Object.assign(structuredClone(new Engine().state), {
    status: "RUNNING",
    rpm,
    time,
    cylinders: new Engine().state.cylinders.map((c) => ({
      ...c,
      lubrication: 1,
      combustion: 1,
    })),
  });
}
await mkdir("artifacts", { recursive: true });
const metrics = {};
async function clip(name, seconds, frame) {
  const synth = new EngineSynth(sampleRate),
    timeline = new AudioTimeline();
  const left = new Float32Array(sampleRate * seconds),
    right = new Float32Array(left.length);
  for (let i = 0; i < left.length; i += 800) {
    const [s, throttle] = frame(i / sampleRate);
    synth.setFrame(timeline.update(s, throttle, false, 0.65));
    synth.render(left.subarray(i, i + 800), right.subarray(i, i + 800));
  }
  let peak = 0,
    energy = 0, turbulent = 0, low = 0, tail = 0;
  const highpass = 1 - Math.exp(-2 * Math.PI * 1000 / sampleRate);
  for (let i = 0; i < left.length; i++) {
    const sample = left[i];
    peak = Math.max(peak, Math.abs(sample));
    energy += sample * sample;
    low += (sample - low) * highpass;
    turbulent += (sample - low) ** 2;
    if (i >= left.length - sampleRate / 2) tail += sample * sample;
  }
  metrics[name] = {
    seconds,
    peak,
    rms: Math.sqrt(energy / left.length),
    broadbandRms: Math.sqrt(turbulent / left.length),
    finalHalfSecondRms: Math.sqrt(tail / (sampleRate / 2)),
    finite: left.every(Number.isFinite),
  };
  await writeFile(`artifacts/audio-${name}.wav`, wav(left, right));
}
await clip("starter", 6, (t) => [
  { ...state(140 + 18 * t, t + 0.01), status: "CRANKING", starterEngaged: true,
    batteryVoltage: 10.5 - t * 0.05, starterCurrent: 195 },
  0,
]);
await clip("low-battery-starter", 4, (t) => [
  { ...state(t < 2 ? 75 - t * 15 : 0, t + 0.01), status: "CRANKING",
    starterEngaged: t < 2.5, batteryVoltage: t < 2 ? 6.2 - t * 0.4 : 5,
    starterCurrent: t < 2 ? 90 : 25 }, 0,
]);
await clip("disconnected-starter", 2, (t) => [
  { ...state(0, t + 0.01), status: "OFF", starterEngaged: false,
    batteryVoltage: 0, starterCurrent: 0 }, 0,
]);
await clip("rev", 9, (t) => {
  const gas = t < 2 ? 0.04 : t < 6 ? 0.8 : 0;
  const rpm =
    t < 2
      ? 850
      : t < 6
        ? 850 + ((t - 2) / 4) * 6000
        : 6850 - ((t - 6) / 3) * 5800;
  return [{ ...state(rpm, t + 0.01), boost: gas > 0.1 ? 1.2 : 0.1 }, gas];
});
await clip("loaded-shift", 8, (t) => {
  const rpm = t < 3 ? 1800 + t * 1300 : t < 3.35 ? 5700 - (t - 3) * 7000 :
    3250 + (t - 3.35) * 520;
  const shift = t >= 3 && t < 3.35;
  return [{ ...state(rpm, t + 0.01), driveTorque: shift ? 0 : 290,
    boost: shift ? 0.2 : 1.3, gear: t < 3.35 ? 2 : 3,
    clutch: shift ? 1 : t >= 3.35 && t < 3.65 ? 1 - (t - 3.35) / 0.3 : 0,
    speedKph: 25 + t * 6, shiftEvent: t < 3 ? 0 : 1,
    shiftRemaining: shift ? 3.35 - t : 0 }, shift ? 0.03 : 0.85];
});
await clip("misfire", 5, (t) => {
  const s = state(900 + Math.max(0, t - 2) * 700, t + 0.01);
  s.cylinders[0].compression = 0;
  s.cylinders[2].compression = 0.48;
  s.activeCylinders = 2;
  return [s, t < 2 ? 0.05 : 0.55];
});
await clip("damaged-gearbox",4,t=>{
  const s=state(2500+t*450,t+.01);s.gear=2;s.driveTorque=120;s.speedKph=30+t*4;
  s.transmission.gears[1]=.1;return [s,.5];
});
await clip("blocked-starter", 3, (t) => [
  { ...state(0, t + 0.01), status: "FAILED", seized: true,
    starterEngaged: t >= 0.5 }, 0,
]);
for (const type of ["rod", "piston", "bearing", "valve", "gasket", "turbo"]) {
  const seized = ["rod", "piston", "bearing"].includes(type);
  await clip(type, seized ? 3 : 7, (t) => {
    const s = state(
      t < 1 ? 4000 : seized ? 0 : t < 2 ? Math.max(0, 4000 - (t - 1) * 16000) :
        t < 2.7 ? 200 : 1100 + (t - 2.7) * 450,
      t + 0.01,
    );
    if (t >= 1) {
      s.status = seized ? "FAILED" : t < 2 ? "STALLED" : t < 2.7 ? "CRANKING" : "RUNNING";
      s.seized = seized;
      s.starterEngaged = !seized && t >= 2 && t < 2.7;
      s.failure = {
        type,
        time: 1.01,
        cylinder: 0,
        rpm: 4000,
        cause: "Preview",
        chain: [],
      };
      s.faults = [s.failure];
      if (type === "valve") {
        s.cylinders[0].valve = 0.05;
        s.cylinders[0].compression = 0;
        s.activeCylinders = 3;
      }
      if (type === "gasket") {
        // Match Engine.forceFailure's retained pressure/compression state.
        s.health.headGasket = 0.1;
        s.cylinders.forEach(c => { c.compression = 0.62; });
      }
      if (type === "turbo") s.health.turbo = 0.1;
    }
    return [s, t < 1 ? 0.6 : t < 2.7 || seized ? 0 : 0.55];
  });
}
await writeFile(
  "artifacts/audio-metrics.json",
  JSON.stringify(metrics, null, 2),
);
const compiled = await transform(
  await readFile("src/audio/engine-audio.ts", "utf8"),
  {
    loader: "ts",
    target: "es2022",
    format: "esm",
    minify: true,
  },
);
await writeFile("artifacts/audio-compiled.mjs", compiled.code);
// Execute the minified serialized factory in a separate global scope. This
// catches accidental closures introduced by bundling and verifies fallback PCM.
const shipped = await import(new URL("../artifacts/audio-compiled.mjs", import.meta.url));
let Processor;
runInNewContext(shipped.engineWorkletSource(), {
  sampleRate,
  AudioWorkletProcessor: class { constructor() { this.port = {}; } },
  registerProcessor(_name, implementation) { Processor = implementation; },
});
const parityScenarios = {
  damagedGear: (()=>{const s=state(3200,1);s.gear=2;s.transmission.gears[1]=.1;return s;})(),
  loadedShift: { ...state(4200, 1), gear: 3, driveTorque: 350, speedKph: 50 },
  lowVoltageStarter: { ...state(75, 1), status: "CRANKING", starterEngaged: true,
    batteryVoltage: 6, starterCurrent: 75 },
  disconnectedStarter: { ...state(180, 1), status: "CRANKING", starterEngaged: true,
    batteryVoltage: 0, starterCurrent: 0 },
};
for (const [name, s] of Object.entries(parityScenarios)) {
  const checkFrame = new AudioTimeline().update(s, 0.7, false, 0.65);
  if (name === "loadedShift") checkFrame.shift = 0.35;
  const reference = new EngineSynth(sampleRate);
  reference.setFrame(checkFrame);
  const expectedLeft = new Float32Array(sampleRate * 2), expectedRight = new Float32Array(expectedLeft.length);
  reference.render(expectedLeft, expectedRight);
  const processor = new Processor({ processorOptions: { frame: checkFrame } });
  const actualLeft = new Float32Array(expectedLeft.length), actualRight = new Float32Array(expectedLeft.length);
  for (let offset = 0; offset < actualLeft.length; offset += 128) {
    processor.process([], [[actualLeft.subarray(offset, offset + 128), actualRight.subarray(offset, offset + 128)]]);
  }
  if (!actualLeft.every((v, i) => v === expectedLeft[i]) || !actualRight.every((v, i) => v === expectedRight[i])) {
    throw new Error(`Minified worklet PCM differs from the production fallback: ${name}`);
  }
}
await writeFile("artifacts/audio-worklet-parity.json", JSON.stringify({
  sampleRate, samplesPerChannel: sampleRate * 2, blockSize: 128, identical: true,
  scenarios: Object.keys(parityScenarios),
}, null, 2));
console.log(JSON.stringify(metrics, null, 2));
console.log("Minified serialized worklet and fallback: 96000 stereo samples identical in each parity scenario.");
