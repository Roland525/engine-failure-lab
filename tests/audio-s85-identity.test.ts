import { expect, it } from "vitest";
import { EngineSynth, type AudioFrame } from "../src/audio/engine-audio";

const base: AudioFrame = {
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
function pcm(frame: AudioFrame) {
  const synth = new EngineSynth(48000),
    left = new Float32Array(144000),
    right = new Float32Array(left.length);
  synth.setFrame(frame);
  synth.render(left, right);
  return { left, right };
}
function spectrum(frame: AudioFrame) {
  const { left, right } = pcm(frame);
  let low = 0,
    upper = 0,
    lowerEnergy = 0,
    upperEnergy = 0,
    energy = 0,
    peak = 0,
    a = 0,
    b = 0;
  const lowerFilter = 1 - Math.exp((-2 * Math.PI * 250) / 48000);
  const upperFilter = 1 - Math.exp((-2 * Math.PI * 900) / 48000);
  for (let i = 0; i < left.length; i++) {
    const value = (left[i] + right[i]) * 0.5;
    low += (value - low) * lowerFilter;
    upper += (value - upper) * upperFilter;
    if (i < 24000) continue;
    lowerEnergy += low ** 2;
    upperEnergy += (value - upper) ** 2;
    energy += value ** 2;
    a += left[i] ** 2;
    b += right[i] ** 2;
    peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
  }
  return {
    highToLow: Math.sqrt(upperEnergy / lowerEnergy),
    crest: peak / Math.sqrt(energy / 120000),
    channelRatio: Math.sqrt(a / b),
    rms: Math.sqrt(energy / 120000),
    peak,
  };
}

it("preserves the pre-S85-revoice I4 PCM bit-for-bit", () => {
  const { left } = pcm({
    ...base,
    engineId: "i4-turbo",
    cylinderPower: Array(4).fill(1),
    cylinderCompression: Array(4).fill(1),
  });
  // Captured from clean integration 3d43dfa using audio-s85-capture.mjs.
  let fingerprint = 0x811c9dc5;
  for (const byte of new Uint8Array(left.buffer))
    fingerprint = Math.imul(fingerprint ^ byte, 0x01000193);
  expect(fingerprint >>> 0).toBe(522252732);
});

it("routes the physical banks through their own acoustic paths", () => {
  const bankA = spectrum({
    ...base,
    cylinderPower: [...Array(5).fill(1), ...Array(5).fill(0)],
  });
  const bankB = spectrum({
    ...base,
    cylinderPower: [...Array(5).fill(0), ...Array(5).fill(1)],
  });
  expect(bankA.channelRatio).toBeGreaterThan(1.2);
  expect(bankB.channelRatio).toBeLessThan(0.9);
});

it("keeps a clean high-order scream with transient headroom instead of saturating bass", () => {
  const high = spectrum({ ...base, rpm: 7500, throttle: 1, load: 1 });
  expect(high.highToLow).toBeGreaterThan(2.4);
  expect(high.crest).toBeGreaterThan(2.5);
  expect(high.peak).toBeLessThan(0.65 * 0.85);
  expect(high.rms).toBeGreaterThan(0.05);
});

it("opens the S85 induction spectrum with real load without relying on gain alone", () => {
  const light = spectrum({ ...base, rpm: 6000, throttle: 0.1, load: 0.1 });
  const loaded = spectrum({ ...base, rpm: 6000, throttle: 1, load: 1 });
  expect(loaded.highToLow).toBeGreaterThan(light.highToLow * 1.3);
});

it("keeps a steady healthy V10 cycle coherent instead of recoloring every firing", () => {
  const { left, right } = pcm({ ...base, rpm: 7500, throttle: 1, load: 1 });
  let error = 0,
    energy = 0;
  // 7500 RPM takes exactly 768 samples for 720 degrees at 48 kHz.
  // Small turbulence remains; random pressure/formant changes must not smear
  // the healthy engine's continuous pitch. This is not a BMW likeness score.
  for (let i = 48000; i < left.length; i++) {
    const value = (left[i] + right[i]) * 0.5;
    const previous = (left[i - 768] + right[i - 768]) * 0.5;
    error += (value - previous) ** 2;
    energy += value ** 2;
  }
  expect(Math.sqrt(error / energy)).toBeLessThan(0.12);
});
