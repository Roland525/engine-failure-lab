import { describe, expect, it } from "vitest";
import { AudioTimeline, EngineSynth } from "../src/audio/engine-audio";
import { Engine } from "../src/simulation/engine";
import type { EngineState } from "../src/core/types";
import type { AudioFrame } from "../src/audio/engine-audio";

function state(): EngineState & {
  batteryVoltage: number;
  starterCurrent: number;
  shiftEvent: number;
  shiftRemaining: number;
} {
  const s = Object.assign(structuredClone(new Engine().state), {
    time: 1,
    status: "RUNNING" as const,
    rpm: 3000,
    gear: 2,
    clutch: 0,
    speedKph: 40,
    driveTorque: 300,
    batteryVoltage: 12.6,
    starterCurrent: 0,
    shiftEvent: 0,
    shiftRemaining: 0,
  });
  s.cylinders.forEach((c) => Object.assign(c, { combustion: 1 }));
  return s;
}
function pcm(s: ReturnType<typeof state>) {
  return framePcm(new AudioTimeline().update(s, 0.2, false, 1));
}
function framePcm(frame: AudioFrame) {
  const synth = new EngineSynth(48000);
  synth.setFrame(frame);
  const left = new Float32Array(48000);
  synth.render(left, new Float32Array(left.length));
  return left;
}
function rms(data: Float32Array, start = 0, end = data.length) {
  let energy = 0;
  for (let i = start; i < end; i++) energy += data[i] ** 2;
  return Math.sqrt(energy / (end - start));
}

describe("electrical starter and loaded gearbox audio", () => {
  it("adds transmission fault rattle to PCM and removes it when neutral or stopped", () => {
    const healthy = state(),
      damaged = state();
    damaged.transmission!.gears[1] = 0.1;
    const normal = pcm(healthy),
      broken = pcm(damaged);
    expect(broken.some((sample, i) => sample !== normal[i])).toBe(true);
    const frame = new AudioTimeline().update(damaged, 0.2, false, 1);
    expect(frame.gearDamage).toBeGreaterThan(0.5);
    expect(
      new AudioTimeline().update({ ...damaged, gear: 0 }, 0.2, false, 1)
        .gearDamage,
    ).toBe(0);
    expect(
      new AudioTimeline().update(
        { ...damaged, rpm: 0, status: "OFF" },
        0,
        false,
        1,
      ).gearDamage,
    ).toBe(0);
  });
  it("makes healthy cylinders audibly misfire when ignition availability drops", () => {
    const healthy = state(),
      misfiring = state();
    healthy.cylinders.forEach((c) => Object.assign(c, { combustion: 1 }));
    misfiring.cylinders.forEach((c, i) =>
      Object.assign(c, { combustion: i % 2 ? 0.45 : 0 }),
    );
    const normal = pcm(healthy),
      missing = pcm(misfiring);
    expect(missing.some((sample, i) => sample !== normal[i])).toBe(true);
    expect(rms(missing, 14400)).toBeLessThan(rms(normal, 14400) * 0.7);
    expect(
      new AudioTimeline().update(misfiring, 0.2, false, 1).cylinderPower,
    ).toEqual([0, 0.45, 0, 0.45]);
  });

  it("removes exhaust combustion pulses when ignition availability is zero", () => {
    const s = state();
    s.cylinders.forEach((c) => Object.assign(c, { combustion: 0 }));
    const frame = new AudioTimeline().update(s, 0.2, false, 1);
    const actual = framePcm(frame);
    const mechanicalOnly = framePcm({ ...frame, cylinderPower: [0, 0, 0, 0] });
    expect(actual.every((sample, i) => sample === mechanicalOnly[i])).toBe(
      true,
    );
    expect(frame.cylinderPower).toEqual([0, 0, 0, 0]);
  });

  it("applies combustion availability once while retaining old snapshot compression", () => {
    const s = state();
    Object.assign(s.cylinders[0], { compression: 0.6, combustion: 0.5 });
    Object.assign(s.cylinders[1], { compression: 0.6 });
    delete s.cylinders[1].combustion;
    const frame = new AudioTimeline().update(s, 0.2, false, 1);
    expect(frame.cylinderPower?.[0]).toBeCloseTo(0.3);
    expect(frame.cylinderPower?.[1]).toBeCloseTo(0.6);
  });

  it("silences disconnected starter even with stale CRANKING status and RPM", () => {
    const s = Object.assign(state(), {
      status: "CRANKING" as const,
      rpm: 180,
      batteryVoltage: 0,
      starterEngaged: true,
      starterCurrent: 0,
    });
    const frame = new AudioTimeline().update(s, 0, false, 1);
    expect(frame.starterEdge).toBe(0);
    expect(rms(pcm(s))).toBe(0);
  });

  it("bounds disconnect-during-crank silence even when a frozen snapshot retains starter tail time", () => {
    const timeline = new AudioTimeline(),
      synth = new EngineSynth(48000);
    const starting = Object.assign(state(), {
      status: "CRANKING" as const,
      rpm: 180,
      starterEngaged: true,
      batteryVoltage: 10.8,
      starterCurrent: 190,
    });
    synth.setFrame(timeline.update(starting, 0, false, 1));
    synth.render(new Float32Array(2400), new Float32Array(2400));
    const disconnected = {
      ...starting,
      time: 1.05,
      batteryVoltage: 0,
      starterCurrent: 0,
    };
    const data = new Float32Array(48000);
    for (let offset = 0; offset < data.length; offset += 800) {
      synth.setFrame(timeline.update(disconnected, 0, false, 1));
      synth.render(data.subarray(offset, offset + 800), new Float32Array(800));
    }
    expect(rms(data, 14400)).toBe(0);
  });

  it("reduces starter motor energy under low voltage at the same shaft speed", () => {
    const normal = Object.assign(state(), {
      status: "CRANKING" as const,
      rpm: 180,
      starterEngaged: true,
      starterCurrent: 190,
      batteryVoltage: 10.8,
    });
    const weak = { ...normal, batteryVoltage: 6, starterCurrent: 60 };
    expect(rms(pcm(weak), 14400)).toBeLessThan(rms(pcm(normal), 14400) * 0.8);
  });

  it("plays a weak stopped solenoid click once then becomes exactly silent", () => {
    const s = Object.assign(state(), {
      status: "CRANKING" as const,
      rpm: 0,
      starterEngaged: true,
      batteryVoltage: 5,
      starterCurrent: 25,
    });
    const data = pcm(s);
    const healthy = pcm({ ...s, batteryVoltage: 10.8, starterCurrent: 190 });
    expect(rms(data, 0, 4800)).toBeGreaterThan(0.001);
    expect(rms(data, 0, 4800)).toBeLessThan(rms(healthy, 0, 4800) * 0.8);
    expect(rms(data, 14400)).toBe(0);
  });

  it("adds a restrained load-sensitive gear layer only while engaged and rotating", () => {
    const loaded = new AudioTimeline().update(state(), 0.2, false, 1);
    expect(loaded.gearLoad).toBeGreaterThan(0);
    const data = pcm(state());
    const free = pcm({ ...state(), driveTorque: 0 });
    expect(data).not.toEqual(free);
    expect(rms(data)).toBeLessThan(rms(free) * 1.3);
    for (const fields of [
      { gear: 0 },
      { clutch: 1 },
      { rpm: 0 },
      { shiftRemaining: 0.3 },
    ]) {
      const frame = new AudioTimeline().update(
        { ...state(), ...fields },
        0.2,
        false,
        1,
      );
      expect(frame.gearLoad).toBe(0);
      expect(frame.clutchSlip).toBe(0);
    }
  });

  it("makes clutch slip audible as friction without inventing it in neutral", () => {
    const slipping = { ...state(), clutch: 0.5, speedKph: 5 };
    const frame = new AudioTimeline().update(slipping, 0.2, false, 1);
    expect(frame.clutchSlip).toBeGreaterThan(0);
    expect(
      new AudioTimeline().update({ ...slipping, gear: 0 }, 0.2, false, 1)
        .clutchSlip,
    ).toBe(0);
  });

  it("mixes audible quiet gear texture independently of the combustion load layer", () => {
    const frame = new AudioTimeline().update(state(), 0.2, false, 1);
    const loaded = framePcm(frame);
    const engineOnly = framePcm({ ...frame, gearLoad: 0, clutchSlip: 0 });
    const difference = loaded.map((sample, i) => sample - engineOnly[i]);
    expect(rms(difference, 14400)).toBeGreaterThan(0.0002);
    expect(rms(difference, 14400)).toBeLessThan(rms(engineOnly, 14400) * 0.1);
  });

  it("renders a finite shift engagement transient rather than a sustained gearbox tone", () => {
    const frame = new AudioTimeline().update(state(), 0.2, false, 1);
    const shifted = framePcm({ ...frame, shift: 0.35 });
    const continuous = framePcm(frame);
    const difference = shifted.map((sample, i) => sample - continuous[i]);
    expect(rms(difference, 0, 4800)).toBeGreaterThan(0.001);
    expect(rms(difference, 19200)).toBeLessThan(0.00001);
  });

  it("defers one shift click to engagement and never repeats it across replay seeking", () => {
    const timeline = new AudioTimeline(),
      s = state();
    expect(timeline.update(s, 0.2, false, 1).shift).toBe(0);
    Object.assign(s, {
      time: 2,
      shiftEvent: 1,
      shiftRemaining: 0.3,
      clutch: 1,
    });
    expect(timeline.update(s, 0.2, false, 1).shift).toBe(0);
    expect(timeline.update(s, 0.2, false, 1).shift).toBe(0);
    Object.assign(s, { time: 2.4, shiftRemaining: 0, gear: 3 });
    expect(timeline.update(s, 0.2, false, 1).shift).toBe(0);
    Object.assign(s, { time: 2.5, clutch: 0.2 });
    expect(timeline.update(s, 0.2, false, 1).shift).toBeGreaterThan(0);
    expect(timeline.update(s, 0.2, false, 1).shift).toBe(0);
    timeline.update({ ...s, time: 1, shiftEvent: 0 }, 0.2, false, 1);
    expect(timeline.update(s, 0.2, false, 1).shift).toBe(0);
    s.time = 3;
    expect(timeline.update(s, 0.2, false, 1).shift).toBe(0);
  });

  it("consumes paused and muted shifts without deferring their transients to resume", () => {
    for (const [paused, volume] of [
      [true, 1],
      [false, 0],
    ] as const) {
      const timeline = new AudioTimeline(),
        s = state();
      timeline.update(s, 0.2, false, 1);
      Object.assign(s, { time: 2, shiftEvent: 1, shiftRemaining: 0.3 });
      expect(timeline.update(s, 0.2, paused, volume).shift).toBe(0);
      Object.assign(s, { time: 3, shiftRemaining: 0 });
      expect(timeline.update(s, 0.2, false, 1).shift).toBe(0);
    }
  });
});
