import { expect, it } from "vitest";
import {
  AudioTimeline,
  EngineSynth,
  type AudioFrame,
} from "../src/audio/engine-audio";
import { Engine } from "../src/simulation/engine";

const rate = 48000;
const base: AudioFrame = {
  engineId: "audi-ea837",
  rpm: 3000,
  throttle: 0.7,
  load: 0.7,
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
  superchargerBypass: 0.05,
};
function pcm(frame: AudioFrame, seconds = 2) {
  const synth = new EngineSynth(rate),
    left = new Float32Array(rate * seconds),
    right = new Float32Array(left.length);
  synth.setFrame(frame);
  synth.render(left, right);
  return left.map((x, i) => (x + right[i]) * 0.5);
}
function rms(data: Float32Array) {
  return Math.sqrt(
    data.slice(rate / 2).reduce((s, x) => s + x * x, 0) /
      (data.length - rate / 2),
  );
}
function energy(data: Float32Array, hz: number) {
  let re = 0,
    im = 0;
  for (let i = rate; i < data.length; i++) {
    const a = (i * Math.PI * 2 * hz) / rate;
    re += data[i] * Math.cos(a);
    im += data[i] * Math.sin(a);
  }
  return re * re + im * im;
}
function difference(a: Float32Array, b: Float32Array) {
  return a.map((x, i) => x - b[i]);
}

it("passes the six physical cylinders and recorded compressor telemetry through the timeline", () => {
  const e = new Engine();
  Object.assign(e.state, {
    engineId: "audi-ea837",
    time: 1,
    rpm: 3000,
    status: "RUNNING",
    superchargerRpm: 7100,
    superchargerBypass: 0.23,
  });
  e.state.cylinders = Array.from({ length: 6 }, () => ({
    ...e.state.cylinders[0],
    combustion: 1,
  }));
  const f = new AudioTimeline().update(
    e.state,
    0.7,
    false,
    0.65,
  ) as AudioFrame & { superchargerRpm?: number; superchargerBypass?: number };
  expect(f.engineId).toBe("audi-ea837");
  expect(f.cylinderPower).toHaveLength(6);
  expect(f.superchargerRpm).toBe(7100);
  expect(f.superchargerBypass).toBe(0.23);
});
it("has an even six-cylinder firing rate and renders every physical cylinder", () => {
  const f = { ...base, superchargerRpm: 0 };
  const healthy = pcm(f);
  expect(energy(healthy, 150)).toBeGreaterThan(energy(healthy, 162.5) * 50);
  for (let c = 0; c < 6; c++) {
    const power = Array(6).fill(1);
    power[c] = 0;
    expect(
      rms(difference(healthy, pcm({ ...f, cylinderPower: power }))),
    ).toBeGreaterThan(0.005);
  }
});
it("puts each physical cylinder in its own 720-degree phase", () => {
  const quiet = {
    ...base,
    superchargerRpm: 0,
    cylinderPower: Array(6).fill(0),
  };
  const background = pcm(quiet);
  const phases = Array.from({ length: 6 }, (_, cylinder) => {
    const power = Array(6).fill(0);
    power[cylinder] = 1;
    const isolated = difference(
      pcm({ ...quiet, cylinderPower: power }),
      background,
    );
    let re = 0,
      im = 0;
    for (let i = rate; i < isolated.length; i++) {
      const angle = (2 * Math.PI * 25 * i) / rate;
      re += isolated[i] * Math.cos(angle);
      im -= isolated[i] * Math.sin(angle);
    }
    return Math.atan2(im, re);
  });
  // Compare measured pressure phases; opposite-bank travel has a small delay.
  for (const [cylinder, degrees] of [0, 480, 240, 120, 600, 360].entries()) {
    const error = phases[cylinder] - phases[0] + (degrees / 720) * Math.PI * 2;
    expect(Math.abs(Math.atan2(Math.sin(error), Math.cos(error)))).toBeLessThan(
      0.08,
    );
  }
});
it("uses supplied rotor RPM for a quiet four-lobe order and opens the bypass to unload it", () => {
  const absent = pcm({
    ...base,
    superchargerRpm: undefined,
    superchargerBypass: undefined,
  });
  const stopped = pcm({ ...base, superchargerRpm: 0, superchargerBypass: 1 });
  expect(absent.every((x, i) => x === stopped[i])).toBe(true);
  const closed = difference(
    pcm({ ...base, superchargerRpm: 7890, superchargerBypass: 0 }),
    stopped,
  );
  const open = difference(
    pcm({ ...base, superchargerRpm: 7890, superchargerBypass: 1 }),
    stopped,
  );
  expect(energy(closed, 526)).toBeGreaterThan(energy(closed, 553) * 20);
  expect(rms(closed)).toBeGreaterThan(rms(open) * 2);
  expect(rms(closed)).toBeLessThan(rms(stopped) * 0.25);
});
it("suppresses turbo-only voices and retains fuel-cut pumping", () => {
  const f = { ...base, boost: 0 };
  const healthy = pcm(f);
  expect(
    pcm({ ...f, blowoff: 1, turboHealth: 0 }).every((x, i) => x === healthy[i]),
  ).toBe(true);
  const coast = {
    ...f,
    throttle: 0,
    load: 0,
    combustionCut: true,
    overrun: true,
    cylinderPower: Array(6).fill(0),
  };
  expect(rms(pcm(coast))).toBeGreaterThan(0.005);
  expect(rms(pcm(coast))).toBeLessThan(rms(pcm(f)));
});
it("clears V6 rotor/fault state on engine changes and silences pause/seizure", () => {
  const synth = new EngineSynth(rate);
  synth.setFrame({ ...base, damageEvents: [{ kind: "rod", strength: 1 }] });
  synth.render(new Float32Array(5201), new Float32Array(5201));
  const legacy = {
    ...base,
    engineId: "bmw-s85",
    cylinderPower: Array(10).fill(1),
    cylinderCompression: Array(10).fill(1),
  } as AudioFrame;
  synth.setFrame(legacy);
  const left = new Float32Array(rate * 2),
    right = new Float32Array(left.length);
  synth.render(left, right);
  const fresh = pcm(legacy);
  expect(
    left.every((x, i) => Math.fround((x + right[i]) * 0.5) === fresh[i]),
  ).toBe(true);
  synth.setFrame(base);
  synth.render(left, right);
  const freshAudi = pcm(base);
  expect(
    left.every((x, i) => Math.fround((x + right[i]) * 0.5) === freshAudi[i]),
  ).toBe(true);
  for (const frame of [
    { ...base, audible: false },
    { ...base, seized: true },
  ]) {
    synth.setFrame(frame);
    const l = new Float32Array(rate);
    synth.render(l, new Float32Array(rate));
    expect(l.slice(rate / 2).every((x) => x === 0)).toBe(true);
  }
});
it("pins the S85 revoice while preserving the established I4 samples", () => {
  const oldBase = { ...base, rpm: 3000, throttle: 0.7, load: 0.65, boost: 0 };
  for (const [engineId, count, hash] of [
    ["i4-turbo", 4, 522252732],
    // Explicit S85 source revoice; captured by audio-s85-capture.mjs.
    ["bmw-s85", 10, 1263331326],
  ] as const) {
    const synth = new EngineSynth(rate),
      left = new Float32Array(rate * 3);
    synth.setFrame({
      ...oldBase,
      engineId,
      cylinderPower: Array(count).fill(1),
      cylinderCompression: Array(count).fill(1),
    });
    synth.render(left, new Float32Array(left.length));
    let fingerprint = 0x811c9dc5;
    for (const byte of new Uint8Array(left.buffer))
      fingerprint = Math.imul(fingerprint ^ byte, 0x01000193);
    expect(fingerprint >>> 0).toBe(hash);
  }
});
it("retains compressor drive on fuel cut and cranking, but leaves legacy snapshots quiet", () => {
  for (const frame of [
    {
      ...base,
      overrun: true,
      combustionCut: true,
      cylinderPower: Array(6).fill(0),
    },
    {
      ...base,
      status: "CRANKING" as const,
      rpm: 220,
      superchargerRpm: 550,
      starterEngaged: true,
    },
  ]) {
    const driven = pcm(frame),
      disconnected = pcm({ ...frame, superchargerRpm: 0 });
    expect(rms(difference(driven, disconnected))).toBeGreaterThan(0.00001);
  }
  const old = {
    ...base,
    engineId: undefined,
    superchargerRpm: undefined,
    superchargerBypass: undefined,
  };
  const explicit = pcm({
    ...old,
    engineId: "audi-ea837",
    superchargerRpm: 0,
    superchargerBypass: 1,
  });
  expect(pcm(old).every((x, i) => x === explicit[i])).toBe(true);
});
it("keeps local damage, recorded afterfire and fuel-off compression audible", () => {
  const healthy = pcm(base);
  for (const delta of [
    { exhaustLeak: 0.6 },
    { exhaustRestriction: 0.6 },
    { bearingKnock: [0, 0, 0, 0, 0, 0.8] },
  ]) {
    expect(
      rms(difference(healthy, pcm({ ...base, ...delta }))),
    ).toBeGreaterThan(0.001);
  }
  const coast = {
    ...base,
    overrun: true,
    combustionCut: true,
    cylinderPower: Array(6).fill(0),
  };
  const compressed = pcm(coast),
    empty = pcm({ ...coast, cylinderCompression: Array(6).fill(0) });
  expect(rms(difference(compressed, empty))).toBeGreaterThan(0.005);
  const stopped = { ...base, rpm: 0, status: "OFF" as const, afterfire: 1 };
  const pop = pcm(stopped, 1);
  expect(pop.some((x) => Math.abs(x) > 0.01)).toBe(true);
  expect(pop.slice(rate / 2).every((x) => x === 0)).toBe(true);
});
