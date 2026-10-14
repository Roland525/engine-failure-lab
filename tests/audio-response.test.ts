import { expect, it } from "vitest";
import { Engine } from "../src/simulation/engine";
import { AudioTimeline, EngineSynth } from "../src/audio/engine-audio";

function warm() {
  const e = new Engine();
  e.configure({ load: 0 });
  e.ignition = true;
  e.throttle = 0.8;
  Object.assign(e.state, {
    status: "RUNNING",
    gear: 1,
    rpm: 6000,
    speedKph: 47.5,
    oilTemp: 85,
    coolantTemp: 90,
    headTemp: 90,
    blockTemp: 85,
    oilPressure: 3,
    boost: 0.48,
    throttlePlate: 0.64,
    manifoldPressureKpa: 134.4,
  });
  return e;
}
function energyAt(samples: Float32Array, hz: number) {
  let re = 0,
    im = 0;
  for (let i = 24000; i < samples.length; i++) {
    const a = (2 * Math.PI * hz * i) / 48000;
    re += samples[i] * Math.cos(a);
    im += samples[i] * Math.sin(a);
  }
  return re * re + im * im;
}
it("keeps compression pulses following RPM through an actual automatic shift torque cut", () => {
  const e = warm(),
    timeline = new AudioTimeline();
  timeline.update(e.state, e.throttle, false, 1);
  e.setGear(2);
  for (let i = 0; i < 12; i++) e.step(1 / 120);
  expect(e.state.fuelCut).toBe(true);
  expect(e.state.overrunCut).toBe(false);
  const frame = timeline.update(e.state, e.throttle, false, 1);
  expect(frame.cylinderPower).toEqual([0, 0, 0, 0]);
  expect(frame.limiter).toBe(false);
  const synth = new EngineSynth(48000),
    without = new EngineSynth(48000);
  synth.setFrame(frame);
  without.setFrame({ ...frame, cylinderCompression: [0, 0, 0, 0] });
  const pcm = new Float32Array(48000),
    mechanical = new Float32Array(48000);
  synth.render(pcm, new Float32Array(48000));
  without.render(mechanical, new Float32Array(48000));
  expect(energyAt(pcm, frame.rpm / 30)).toBeGreaterThan(
    energyAt(mechanical, frame.rpm / 30) * 4,
  );
});
it("sounds engagement when the clutch takes load, rather than while it is still fully open", () => {
  const e = warm(),
    timeline = new AudioTimeline();
  timeline.update(e.state, e.throttle, false, 1);
  e.setGear(2);
  const sounds: { clutch: number; drive: number }[] = [];
  for (let i = 0; i < 120; i++) {
    e.step(1 / 120);
    const frame = timeline.update(e.state, e.throttle, false, 1);
    if (frame.shift)
      sounds.push({ clutch: e.state.clutch, drive: e.state.driveTorque });
  }
  expect(sounds).toHaveLength(1);
  expect(sounds[0].clutch).toBeLessThan(0.35);
  expect(Math.abs(sounds[0].drive)).toBeGreaterThan(100);
});
it("reduces the intake sound with the actual plate during a shift even if the driver holds the pedal", () => {
  const e = warm(),
    timeline = new AudioTimeline();
  e.setGear(2);
  for (let i = 0; i < 24; i++) e.step(1 / 120);
  const frame = timeline.update(e.state, e.throttle, false, 1);
  expect(e.throttle).toBe(0.8);
  expect(frame.throttle).toBeLessThan(0.3);
});
it("follows the closed intake plate on low-speed upshifts without rev matching", () => {
  const e = warm();
  Object.assign(e.state, { rpm: 2500, speedKph: 5 });
  e.setGear(2);
  for (let i = 0; i < 24; i++) e.step(1 / 120);
  const frame = new AudioTimeline().update(e.state, e.throttle, false, 1);
  expect(e.state.shiftRemaining).toBeGreaterThan(0);
  expect(e.state.speedKph).toBeLessThan(9);
  expect(e.throttle).toBe(0.8);
  expect(frame.throttle).toBeCloseTo(Math.sqrt(e.state.throttlePlate!));
  expect(frame.throttle).toBeLessThan(0.3);
});
it("uses the ECU cut without inventing extra firing or backfire cycles from the limiter flag", () => {
  const e = warm();
  e.state.fuelCut = true;
  e.state.cylinders.forEach((c) => (c.combustion = 1));
  const frame = new AudioTimeline().update(e.state, 1, false, 1);
  const pcm = (f: typeof frame) => {
    const synth = new EngineSynth(48000);
    synth.setFrame(f);
    const samples = new Float32Array(48000);
    synth.render(samples, new Float32Array(samples.length));
    return samples;
  };
  const held = pcm(frame);
  expect(held).toEqual(pcm({ ...frame, cylinderPower: [0, 0, 0, 0] }));
  expect(held).toEqual(pcm({ ...frame, limiter: false }));
  expect(energyAt(held, frame.rpm / 30)).toBeGreaterThan(100);
});
it("does not report clutch engagement when selecting neutral", () => {
  const e = warm(),
    timeline = new AudioTimeline();
  timeline.update(e.state, e.throttle, false, 1);
  e.setGear(0);
  let sounds = 0;
  for (let i = 0; i < 120; i++) {
    e.step(1 / 120);
    sounds += Number(!!timeline.update(e.state, e.throttle, false, 1).shift);
  }
  expect(e.state.gear).toBe(0);
  expect(sounds).toBe(0);
});
it.each([
  [1500, 50],
  [3000, 100],
  [6000, 200],
])("keeps the four-cylinder firing pitch tied to %i RPM", (rpm, hz) => {
  const e = warm();
  e.state.gear = 0;
  e.state.rpm = rpm;
  e.state.cylinders.forEach((c) => (c.combustion = 1));
  const frame = new AudioTimeline().update(e.state, 0.4, false, 1),
    synth = new EngineSynth(48000);
  synth.setFrame(frame);
  const pcm = new Float32Array(48000);
  synth.render(pcm, new Float32Array(pcm.length));
  expect(energyAt(pcm, hz)).toBeGreaterThan(energyAt(pcm, hz + 13) * 20);
  expect(energyAt(pcm, hz)).toBeGreaterThan(energyAt(pcm, hz - 13) * 20);
});
it("keeps coast-down clearly audible without adding combustion during fuel cut", () => {
  const engine = new Engine();
  const state = engine.state;
  state.status = "RUNNING";
  state.rpm = 4500;
  state.time = 1;
  state.cylinders.forEach((c) => (c.combustion = 1));
  const frame = new AudioTimeline().update(state, 0.65, false, 1);
  const level = (input: typeof frame) => {
    const synth = new EngineSynth(48000),
      pcm = new Float32Array(48000);
    synth.setFrame(input);
    synth.render(pcm, new Float32Array(pcm.length));
    return Math.sqrt(
      pcm.subarray(12000).reduce((sum, x) => sum + x * x, 0) / 36000,
    );
  };
  const coast = {
    ...frame,
    throttle: 0,
    combustionCut: true,
    overrun: true,
    cylinderPower: [0, 0, 0, 0],
  };
  const ratio = level(coast) / level(frame);
  expect(ratio).toBeGreaterThan(0.4);
  expect(ratio).toBeLessThan(0.8);
});
