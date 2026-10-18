import { expect, it } from "vitest";
import {
  AudioTimeline,
  EngineSynth,
  type AudioFrame,
} from "../src/audio/engine-audio";
import { Engine } from "../src/simulation/engine";

// Optional fields also describe old saved/replay frames, which omit them.
type ModelFrame = AudioFrame & {
  engineId?: AudioFrame["engineId"];
  exhaustLeak?: number;
  exhaustRestriction?: number;
};
function frame(count = 10, rpm = 3000): ModelFrame {
  const engine = new Engine();
  Object.assign(engine.state, {
    time: 1,
    rpm,
    status: "RUNNING",
    gear: 0,
    engineId: count === 10 ? "bmw-s85" : "i4-turbo",
  });
  engine.state.cylinders = Array.from({ length: count }, () => ({
    ...engine.state.cylinders[0],
    combustion: 1,
    compression: 1,
  }));
  return new AudioTimeline().update(engine.state, 0.65, false, 1);
}
function render(input: ModelFrame, rate = 48000) {
  const synth = new EngineSynth(rate);
  synth.setFrame(input);
  const data = new Float32Array(rate);
  synth.render(data, new Float32Array(rate));
  return data;
}
function rms(data: Float32Array, from = 24000, to = data.length) {
  let sum = 0;
  for (let i = from; i < to; i++) sum += data[i] ** 2;
  return Math.sqrt(sum / (to - from));
}
function energy(data: Float32Array, hz: number) {
  let real = 0,
    imaginary = 0;
  for (let i = 24000; i < data.length; i++) {
    const angle = (2 * Math.PI * hz * i) / 48000;
    real += data[i] * Math.cos(angle);
    imaginary += data[i] * Math.sin(angle);
  }
  return real ** 2 + imaginary ** 2;
}
function difference(a: Float32Array, b: Float32Array) {
  return a.map((value, i) => value - b[i]);
}

it("hands healthy S85 tonal sound to recordings while retaining a stopped hammer transient", () => {
  const healthy = frame(10, 6000);
  const recorded = { ...healthy, recordedTone: 1 };
  expect(rms(render(recorded))).toBeLessThan(rms(render(healthy)) * 0.5);
  const stopped: ModelFrame = {
    ...healthy,
    rpm: 0,
    status: "OFF",
    impact: 0.8,
    damageEvents: [{ kind: "hammer-cast", strength: 0.8 }],
  };
  expect(render({ ...stopped, recordedTone: 1 } as ModelFrame)).toEqual(
    render(stopped),
  );
});

it.each([
  [4, 3000, 100],
  [10, 1500, 125],
  [10, 3000, 250],
  [10, 6000, 500],
])("uses the %i-cylinder firing rate at %i RPM", (count, rpm, hz) => {
  const input = frame(count, rpm);
  expect(input.engineId).toBe(count === 10 ? "bmw-s85" : "i4-turbo");
  const pcm = render(input);
  expect(pcm.every(Number.isFinite)).toBe(true);
  // Probe between whole-cycle harmonics: 13 Hz happens to land on the
  // legitimate adjacent 137.5 Hz engine order at 1500 RPM.
  const betweenOrders = rpm / 240;
  expect(energy(pcm, hz)).toBeGreaterThan(energy(pcm, hz + betweenOrders) * 20);
  expect(energy(pcm, hz)).toBeGreaterThan(energy(pcm, hz - betweenOrders) * 20);
});

it("renders all ten physical cylinders and retains a missing cylinder across cycles", () => {
  const input = frame(),
    healthy = render(input);
  for (let cylinder = 0; cylinder < 10; cylinder++) {
    const power = input.cylinderPower!.slice();
    power[cylinder] = 0;
    const missing = render({ ...input, cylinderPower: power });
    expect(rms(difference(healthy, missing))).toBeGreaterThan(0.01);
    // Isolate the missing slot; healthy unequal firing already contains a
    // cycle-order component which can interfere with a particular missing slot.
    const lost = difference(healthy, missing);
    expect(energy(lost, 25)).toBeGreaterThan(energy(lost, 38) * 10);
  }
});

it("distinguishes BMW's 90/54-degree timing from an evenly firing ten-cylinder train", () => {
  const input = frame();
  const pcm = render(input);
  // Alternating 90/54 produces a 144-degree pair period: 125 Hz at 3000 RPM.
  expect(energy(pcm, 125)).toBeGreaterThan(energy(pcm, 138) * 20);
});

it("clears old combustion and fault tails when changing the engine model", () => {
  const synth = new EngineSynth(48000),
    i4 = frame(4),
    v10 = frame();
  synth.setFrame({ ...i4, damageEvents: [{ kind: "rod", strength: 1 }] });
  synth.render(new Float32Array(7103), new Float32Array(7103));
  synth.setFrame(v10);
  const switched = new Float32Array(48000);
  synth.render(switched, new Float32Array(48000));
  const fresh = render(v10);
  expect(switched.every((value, i) => value === fresh[i])).toBe(true);
});

it("supports legacy ten-cylinder audio frames and suppresses turbo voices on the S85", () => {
  const input = frame();
  const explicit = render(input);
  const legacy = render({ ...input, engineId: undefined });
  const staleTurbo = render({ ...input, boost: 2, blowoff: 1, turboHealth: 0 });
  expect(legacy.every((value, i) => value === explicit[i])).toBe(true);
  expect(staleTurbo.every((value, i) => value === explicit[i])).toBe(true);
});

it("never invents afterfire from a legacy limiter gate with no combustion or compression", () => {
  const input = {
    ...frame(),
    limiter: true,
    combustionCut: undefined,
    cylinderPower: Array(10).fill(0),
    cylinderCompression: Array(10).fill(0),
  };
  const cut = render(input),
    open = render({ ...input, limiter: false });
  expect(cut.every((value, i) => value === open[i])).toBe(true);
});

it("starts a fresh event timeline when switching to an engine with its own simulation clock", () => {
  const engine = new Engine(),
    timeline = new AudioTimeline();
  engine.state.time = 20;
  timeline.update(engine.state, 0, false, 1);
  Object.assign(engine.state, { time: 0, engineId: "bmw-s85" });
  const switched = timeline.update(engine.state, 0, false, 1);
  expect(switched.damageEvents).toEqual([]);
  engine.state.time = 0.01;
  engine.strike({
    mesh: 1,
    target: "exhaust",
    cylinder: -1,
    material: "thin",
    point: [0, 0, 0],
    normal: [0, 1, 0],
    energy: 50,
  });
  const hit = timeline.update(engine.state, 0, false, 1);
  expect(hit.damageEvents?.[0]?.kind).toBe("hammer-sheet");
  expect(hit.audible).toBe(true);
});

it("keeps dented and ruptured exhaust acoustics after the hammer transient expires", () => {
  const engine = new Engine();
  Object.assign(engine.state, { time: 1, rpm: 3500, status: "RUNNING" });
  engine.state.cylinders.forEach((c) => (c.combustion = 1));
  const timeline = new AudioTimeline();
  const intact = timeline.update(engine.state, 0.7, false, 1);
  engine.strike({
    mesh: 1,
    target: "exhaust",
    cylinder: -1,
    point: [0, 0, 0],
    normal: [0, 1, 0],
    material: "thin",
    energy: 45,
  });
  engine.state.time = 3;
  const dent = timeline.update(engine.state, 0.7, false, 1) as ModelFrame;
  expect(dent.exhaustRestriction).toBeGreaterThan(0);
  expect(dent.exhaustLeak).toBe(0);
  engine.strike({
    mesh: 2,
    target: "exhaust",
    cylinder: -1,
    point: [0.6, 0, 0],
    normal: [0, 1, 0],
    material: "thin",
    energy: 200,
  });
  engine.state.exhaust!.outletFraction = 0.6;
  engine.state.time = 5;
  const hole = timeline.update(engine.state, 0.7, false, 1) as ModelFrame;
  expect(hole.exhaustLeak).toBeCloseTo(0.4);
  const pcm = [intact, dent, hole].map((f) =>
    render({ ...f, damageEvents: [], impact: 0 }),
  );
  expect(rms(difference(pcm[0], pcm[1]))).toBeGreaterThan(0.008);
  expect(rms(difference(pcm[1], pcm[2]))).toBeGreaterThan(0.008);
  for (const samples of pcm) {
    expect(samples.every(Number.isFinite)).toBe(true);
    expect(Math.max(...samples.map(Math.abs))).toBeLessThan(0.87);
  }
});

it("gives a real afterfire event a pressure front and finite low-frequency return", () => {
  const stopped = { ...frame(), rpm: 0, status: "OFF" as const, audible: true };
  const small = render({ ...stopped, afterfire: 0.2 });
  const large = render({ ...stopped, afterfire: 1 });
  expect(rms(large, 0, 4800)).toBeGreaterThan(rms(small, 0, 4800) * 1.5);
  expect(rms(large, 2400, 7200)).toBeGreaterThan(0.004);
  expect(rms(large, 14400)).toBe(0);
  expect(rms(render(stopped), 0, 48000)).toBe(0);
});

it.each([44100, 48000, 96000])(
  "keeps V10 damage/overrun PCM deterministic and within headroom at %i Hz",
  (rate) => {
    const input = {
      ...frame(10, 8250),
      boost: 0,
      exhaustLeak: 0.9,
      exhaustRestriction: 0.8,
      load: 1,
      bearingKnock: Array(10).fill(0.7),
      valveTick: Array(10).fill(0.6),
      afterfire: 1,
      damageEvents: [{ kind: "hammer-steel" as const, strength: 1 }],
    };
    const reference = render(input, rate),
      synth = new EngineSynth(rate);
    synth.setFrame(input);
    const chunks = new Float32Array(rate);
    for (let i = 0; i < rate; i += 128)
      synth.render(
        chunks.subarray(i, i + 128),
        new Float32Array(Math.min(128, rate - i)),
      );
    expect(chunks).toEqual(reference);
    expect(chunks.every(Number.isFinite)).toBe(true);
    expect(Math.max(...chunks.map(Math.abs))).toBeLessThan(0.87);
    const coast = render({
      ...frame(),
      throttle: 0,
      combustionCut: true,
      overrun: true,
      cylinderPower: Array(10).fill(0),
    });
    expect(rms(coast)).toBeGreaterThan(0.015);
  },
);
