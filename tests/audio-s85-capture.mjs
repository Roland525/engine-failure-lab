// npx tsx tests/audio-s85-capture.mjs before|after
// Procedural PCM only: reference recordings are never copied into the game.
import fs from "node:fs/promises";
import { createHash } from "node:crypto";
import { EngineSynth } from "../src/audio/engine-audio.ts";

const label = process.argv[2] ?? "after";
if (!/^[a-z0-9-]+$/i.test(label)) throw new Error("Invalid capture label");
const rate = 48000;
const directory =
  process.env.S85_CAPTURE_DIRECTORY ?? "artifacts/audio-s85-reference";
await fs.mkdir(directory, { recursive: true });
const base = {
  engineId: "bmw-s85",
  rpm: 3000,
  throttle: 0.7,
  load: 0.65,
  status: "RUNNING",
  boost: 0,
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
  cylinderPower: Array(10).fill(1),
  cylinderCompression: Array(10).fill(1),
};
function metrics(left, right) {
  let fnv = 0x811c9dc5;
  for (const byte of new Uint8Array(left.buffer))
    fnv = Math.imul(fnv ^ byte, 0x01000193);
  let low250 = 0,
    low900 = 0,
    low4000 = 0,
    total = 0,
    low = 0,
    mid = 0,
    high = 0,
    peak = 0,
    clipped = 0,
    leftEnergy = 0,
    rightEnergy = 0,
    side = 0;
  const a250 = 1 - Math.exp((-2 * Math.PI * 250) / rate);
  const a900 = 1 - Math.exp((-2 * Math.PI * 900) / rate);
  const a4000 = 1 - Math.exp((-2 * Math.PI * 4000) / rate);
  for (let i = 0; i < left.length; i++) {
    const value = (left[i] + right[i]) * 0.5;
    low250 += (value - low250) * a250;
    low900 += (value - low900) * a900;
    low4000 += (value - low4000) * a4000;
    if (i < rate / 2) continue;
    total += value ** 2;
    low += low250 ** 2;
    mid += (low900 - low250) ** 2;
    high += (low4000 - low900) ** 2;
    leftEnergy += left[i] ** 2;
    rightEnergy += right[i] ** 2;
    side += ((left[i] - right[i]) * 0.5) ** 2;
    peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
    if (Math.abs(left[i]) > 0.65 * 0.85 || Math.abs(right[i]) > 0.65 * 0.85)
      clipped++;
  }
  const n = left.length - rate / 2,
    rms = Math.sqrt(total / n);
  return {
    rms,
    peak,
    crest: peak / rms,
    low250: Math.sqrt(low / n),
    mid250to900: Math.sqrt(mid / n),
    high900to4000: Math.sqrt(high / n),
    highToLow: Math.sqrt(high / Math.max(1e-12, low)),
    leftToRight: Math.sqrt(leftEnergy / Math.max(1e-12, rightEnergy)),
    sideToMid: Math.sqrt(side / Math.max(1e-12, total)),
    nearCeilingFraction: clipped / n,
    fnv: fnv >>> 0,
    hash: createHash("sha256").update(Buffer.from(left.buffer)).digest("hex"),
  };
}
function wav(left, right) {
  const data = Buffer.alloc(44 + left.length * 4);
  data.write("RIFF", 0);
  data.writeUInt32LE(data.length - 8, 4);
  data.write("WAVEfmt ", 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(2, 22);
  data.writeUInt32LE(rate, 24);
  data.writeUInt32LE(rate * 4, 28);
  data.writeUInt16LE(4, 32);
  data.writeUInt16LE(16, 34);
  data.write("data", 36);
  data.writeUInt32LE(left.length * 4, 40);
  for (let i = 0; i < left.length; i++) {
    data.writeInt16LE(
      Math.round(Math.max(-1, Math.min(1, left[i])) * 32767),
      44 + i * 4,
    );
    data.writeInt16LE(
      Math.round(Math.max(-1, Math.min(1, right[i])) * 32767),
      46 + i * 4,
    );
  }
  return data;
}
const scenarios = [
  ["idle", { ...base, rpm: 850, throttle: 0.03, load: 0.08 }],
  ["3000", base],
  ["7500", { ...base, rpm: 7500, throttle: 1, load: 1 }],
  ["7500-light", { ...base, rpm: 7500, throttle: 0.1, load: 0.1 }],
  [
    "bank-a",
    { ...base, cylinderPower: [...Array(5).fill(1), ...Array(5).fill(0)] },
  ],
  [
    "bank-b",
    { ...base, cylinderPower: [...Array(5).fill(0), ...Array(5).fill(1)] },
  ],
  [
    "i4-3000",
    {
      ...base,
      engineId: "i4-turbo",
      cylinderPower: Array(4).fill(1),
      cylinderCompression: Array(4).fill(1),
    },
  ],
];
const report = {};
for (const [name, frame] of scenarios) {
  const synth = new EngineSynth(rate),
    left = new Float32Array(rate * 3),
    right = new Float32Array(left.length);
  synth.setFrame(frame);
  synth.render(left, right);
  report[name] = metrics(left, right);
  await fs.writeFile(`${directory}/${label}-${name}.wav`, wav(left, right));
}
const synth = new EngineSynth(rate),
  left = new Float32Array(rate * 9),
  right = new Float32Array(left.length);
for (let start = 0; start < left.length; start += 400) {
  const seconds = start / rate;
  const rpm =
    seconds < 1
      ? 850
      : seconds < 5.7
        ? 850 + ((seconds - 1) / 4.7) * 7400
        : Math.max(850, 8250 - (seconds - 5.7) * 2800);
  const pedal = seconds < 1 ? 0.03 : seconds < 5.7 ? 0.8 : 0;
  synth.setFrame({
    ...base,
    rpm,
    throttle: pedal,
    load: pedal * 0.9,
    overrun: seconds >= 5.7 && rpm > 1400,
    combustionCut: seconds >= 5.7 && rpm > 1400,
    cylinderPower: Array(10).fill(seconds >= 5.7 && rpm > 1400 ? 0 : 1),
  });
  synth.render(
    left.subarray(start, start + 400),
    right.subarray(start, start + 400),
  );
}
await fs.writeFile(`${directory}/${label}-rev-sweep.wav`, wav(left, right));
await fs.writeFile(
  `${directory}/${label}-metrics.json`,
  JSON.stringify(report, null, 2),
);
if (label === "after") {
  // Equal-RMS A/B clips expose timbre changes independently of the new gain
  // staging. Both halves are our own procedural PCM, never reference media.
  for (const name of ["idle", "3000", "7500", "rev-sweep"]) {
    try {
      const old = await fs.readFile(`${directory}/before-${name}.wav`);
      const current = await fs.readFile(`${directory}/after-${name}.wav`);
      const channels = (bytes) => {
        const frames = (bytes.length - 44) / 4;
        const left = new Float32Array(frames),
          right = new Float32Array(frames);
        let energy = 0;
        for (let i = 0; i < frames; i++) {
          left[i] = bytes.readInt16LE(44 + i * 4) / 32767;
          right[i] = bytes.readInt16LE(46 + i * 4) / 32767;
          energy += ((left[i] + right[i]) * 0.5) ** 2;
        }
        return { left, right, rms: Math.sqrt(energy / frames) };
      };
      const a = channels(old),
        b = channels(current),
        gap = Math.round(rate * 0.35);
      const crest = (clip) => {
        let peak = 0;
        for (let i = 0; i < clip.left.length; i++)
          peak = Math.max(
            peak,
            Math.abs(clip.left[i]),
            Math.abs(clip.right[i]),
          );
        return peak / Math.max(1e-6, clip.rms);
      };
      const matchedRms = Math.min(0.14, 0.94 / Math.max(crest(a), crest(b)));
      if (name === "rev-sweep") {
        for (const [clip, prefix] of [
          [a, "before"],
          [b, "after"],
        ]) {
          const left = clip.left.slice(rate * 0.5, rate * 6.5);
          const right = clip.right.slice(rate * 0.5, rate * 6.5);
          const fade = Math.round(rate * 0.025);
          for (let i = 0; i < fade; i++) {
            const gain = i / fade;
            left[i] *= gain;
            right[i] *= gain;
            left[left.length - 1 - i] *= gain;
            right[right.length - 1 - i] *= gain;
          }
          await fs.writeFile(
            `${directory}/${prefix}-audition-6s.wav`,
            wav(left, right),
          );
        }
      }
      for (const [clip, prefix] of [
        [a, "before"],
        [b, "after"],
      ]) {
        const gain = matchedRms / Math.max(1e-6, clip.rms);
        const left = clip.left.map((x) => x * gain),
          right = clip.right.map((x) => x * gain);
        if (
          left.some((x) => Math.abs(x) > 0.98) ||
          right.some((x) => Math.abs(x) > 0.98)
        )
          throw new Error("Level-matched clip would clip");
        await fs.writeFile(
          `${directory}/${prefix}-${name}-matched.wav`,
          wav(left, right),
        );
      }
      const left = new Float32Array(a.left.length + gap + b.left.length),
        right = new Float32Array(left.length);
      for (const [clip, start] of [
        [a, 0],
        [b, a.left.length + gap],
      ]) {
        const gain = matchedRms / Math.max(1e-6, clip.rms);
        for (let i = 0; i < clip.left.length; i++) {
          left[start + i] = clip.left[i] * gain;
          right[start + i] = clip.right[i] * gain;
        }
      }
      if (
        left.some((x) => Math.abs(x) > 0.98) ||
        right.some((x) => Math.abs(x) > 0.98)
      )
        throw new Error("Level-matched clip would clip");
      await fs.writeFile(
        `${directory}/comparison-${name}.wav`,
        wav(left, right),
      );
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
}
console.log(JSON.stringify(report, null, 2));
