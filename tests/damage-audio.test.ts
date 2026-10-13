import { expect, it } from "vitest";
import {
  AudioTimeline,
  EngineSynth,
  type AudioFrame,
  type DamageSound,
} from "../src/audio/engine-audio";
import { Engine } from "../src/simulation/engine";

function running() {
  const e = new Engine();
  e.state.time = 1;
  e.state.rpm = 3000;
  e.state.status = "RUNNING";
  e.state.gear = 2;
  e.state.driveTorque = 1000;
  e.state.cylinders.forEach((c) => {
    c.combustion = 1;
    c.lubrication = 1;
  });
  return e;
}
function pcm(frame: AudioFrame, rate = 48000, seconds = 1) {
  const synth = new EngineSynth(rate);
  synth.setFrame(frame);
  const data = new Float32Array(rate * seconds);
  synth.render(data, new Float32Array(data.length));
  return data;
}
function rms(data: Float32Array, start = 0, end = data.length) {
  let sum = 0;
  for (let i = start; i < end; i++) sum += data[i] ** 2;
  return Math.sqrt(sum / (end - start));
}
function impactFrame(kind: DamageSound, strength = 0.8): AudioFrame {
  const frame = new AudioTimeline().update(new Engine().state, 0, false, 1);
  return {
    ...frame,
    audible: true,
    impact: 0,
    damageEvents: [{ kind, strength }],
  };
}
it("hammer selects the material's impact rather than an unrelated previous engine failure", () => {
  for (const [target, kind] of [
    ["oil", "hammer-sheet"],
    ["block", "hammer-cast"],
    ["gear", "hammer-steel"],
  ] as const) {
    const e = running(),
      timeline = new AudioTimeline();
    e.forceFailure("turbo");
    timeline.update(e.state, 0.5, false, 1);
    e.strike({
      mesh: 0,
      target,
      gear: 2,
      cylinder: -1,
      point: [0, 0, 0.5],
      normal: [0, 0, 1],
      energy: 50,
    });
    e.state.time += 0.01;
    const frame = timeline.update(e.state, 0.5, false, 1);
    expect(frame.damageEvents).toHaveLength(1);
    expect(frame.damageEvents![0].kind).toBe(kind);
    expect(timeline.update(e.state, 0.5, false, 1).damageEvents).toEqual([]);
  }
});
it("a hammer-induced fracture preserves both the strike and the component failure", () => {
  const e = running(),
    t = new AudioTimeline();
  t.update(e.state, 0.5, false, 1);
  e.strike({
    mesh: 0,
    target: "valve",
    cylinder: 0,
    point: [0, 0, 0],
    normal: [0, 0, 1],
    energy: 200,
  });
  e.strike({
    mesh: 0,
    target: "valve",
    cylinder: 0,
    point: [0, 0, 0],
    normal: [0, 0, 1],
    energy: 200,
  });
  e.state.time += 0.01;
  const events = t.update(e.state, 0.5, false, 1).damageEvents!;
  expect(events.some((e) => e.kind === "valve")).toBe(true);
  expect(events.some((e) => e.kind === "hammer-steel")).toBe(true);
});
it("box faults sound once, do not duplicate in replay, and rearm after service", () => {
  const e = running(),
    t = new AudioTimeline();
  t.update(e.state, 0.5, false, 1);
  e.state.time = 2;
  e.state.transmission!.faults = ["gear:2"];
  expect(t.update(e.state, 0.5, false, 1).damageEvents).toEqual([
    { kind: "gear", strength: 0.8 },
  ]);
  expect(t.update(e.state, 0.5, false, 1).damageEvents).toEqual([]);
  const old = structuredClone(e.state);
  old.time = 1;
  expect(t.update(old, 0.5, false, 1).damageEvents).toEqual([]);
  e.state.time = 3;
  expect(t.update(e.state, 0.5, false, 1).damageEvents).toEqual([]);
  e.serviceTransmission();
  e.state.time = 4;
  t.update(e.state, 0.5, false, 1);
  e.state.time = 5;
  e.state.transmission!.faults = ["gear:2"];
  expect(t.update(e.state, 0.5, false, 1).damageEvents![0].kind).toBe("gear");
});
it("each rejected gear attempt makes one selector sound, including at standstill", () => {
  const e = new Engine(),
    t = new AudioTimeline();
  t.update(e.state, 0, false, 1);
  e.configure({ synchronizerCondition: 0.05 });
  for (let i = 0; i < 3; i++) {
    e.setGear(1);
    e.state.time += 0.01;
    const frame = t.update(e.state, 0, false, 1);
    expect(frame.damageEvents).toEqual([{ kind: "selector", strength: 0.3 }]);
    expect(frame.audible).toBe(true);
    expect(t.update(e.state, 0, false, 1).damageEvents).toEqual([]);
  }
});
it("paused and muted gearbox failures are consumed without deferred surprise sounds", () => {
  for (const [paused, volume] of [
    [true, 1],
    [false, 0],
  ] as const) {
    const e = running(),
      t = new AudioTimeline();
    t.update(e.state, 0.5, false, 1);
    e.state.time = 2;
    e.state.transmission!.faults = ["bearing"];
    expect(t.update(e.state, 0.5, paused, volume).damageEvents).toEqual([]);
    e.state.time = 3;
    expect(t.update(e.state, 0.5, false, 1).damageEvents).toEqual([]);
  }
});
it("initial damaged snapshots produce sustained symptoms, not old failure impacts", () => {
  const e = running();
  e.state.transmission!.faults = ["gear:2", "selector"];
  e.state.cylinders[2].bearing = 0.3;
  const f = new AudioTimeline().update(e.state, 0.5, false, 1);
  expect(f.damageEvents).toEqual([]);
  expect(f.bearingKnock![2]).toBeCloseTo(0.7);
});
it.each([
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
] as DamageSound[])(
  "%s impact is audible, finite and ends in exact silence",
  (kind) => {
    const data = pcm(impactFrame(kind));
    expect(data.every(Number.isFinite)).toBe(true);
    expect(rms(data, 0, 4800)).toBeGreaterThan(0.008);
    expect(rms(data, 14400)).toBe(0);
    expect(Math.max(...data.map(Math.abs))).toBeLessThan(0.87);
  },
);
it("metal, sheet and casting strikes have different spectra and heavier blows have more energy", () => {
  const sounds = ["hammer-sheet", "hammer-cast", "hammer-steel"].map((k) =>
    pcm(impactFrame(k as DamageSound)),
  );
  expect(sounds[0]).not.toEqual(sounds[1]);
  expect(sounds[1]).not.toEqual(sounds[2]);
  expect(rms(pcm(impactFrame("hammer-sheet", 1)))).toBeGreaterThan(
    rms(pcm(impactFrame("hammer-sheet", 0.25))) * 1.5,
  );
});
it("worn bearings and valves remain distinct after the transient and stop with the shaft", () => {
  const e = running(),
    healthy = new AudioTimeline().update(e.state, 0.5, false, 1);
  const normal = pcm(healthy);
  const bearing = pcm({ ...healthy, bearingKnock: [0.8, 0, 0, 0] });
  const valve = pcm({ ...healthy, valveTick: [0.8, 0, 0, 0] });
  expect(
    rms(
      bearing.map((n, i) => n - normal[i]),
      24000,
    ),
  ).toBeGreaterThan(0.003);
  expect(
    rms(
      valve.map((n, i) => n - normal[i]),
      24000,
    ),
  ).toBeGreaterThan(0.001);
  expect(bearing).not.toEqual(valve);
  expect(
    rms(
      pcm({ ...healthy, rpm: 0, status: "OFF", bearingKnock: [1, 1, 1, 1] }),
      14400,
    ),
  ).toBe(0);
});
it("box bearing rumble works in neutral but ceases on a jammed stationary shaft", () => {
  const e = running();
  e.state.gear = 0;
  e.state.transmission!.bearing = 0.35;
  const worn = new AudioTimeline().update(e.state, 0.5, false, 1);
  expect(worn.gearboxBearingDamage).toBeCloseTo(0.65);
  expect(worn.gearDamage).toBe(0);
  const data = pcm(worn),
    normal = pcm({ ...worn, gearboxBearingDamage: 0 });
  expect(
    rms(
      data.map((n, i) => n - normal[i]),
      24000,
    ),
  ).toBeGreaterThan(0.002);
  e.state.transmission!.bearing = 0.05;
  expect(
    new AudioTimeline().update(e.state, 0.5, false, 1).gearboxBearingDamage,
  ).toBe(0);
});
it.each([44100, 96000])(
  "concurrent impacts remain bounded and block-size independent at %i Hz",
  (rate) => {
    const frame = impactFrame("gear");
    frame.damageEvents!.push({ kind: "hammer-steel", strength: 0.8 });
    const reference = pcm(frame, rate),
      synth = new EngineSynth(rate);
    synth.setFrame(frame);
    const chunks = new Float32Array(rate);
    for (let i = 0; i < rate; i += 128)
      synth.render(
        chunks.subarray(i, i + 128),
        new Float32Array(Math.min(128, rate - i)),
      );
    expect(chunks).toEqual(reference);
    expect(rms(chunks, Math.ceil(rate * 0.3))).toBe(0);
  },
);
