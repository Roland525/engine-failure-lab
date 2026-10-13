import { expect, it } from "vitest";
import { Engine } from "../src/simulation/engine";
import { NeedleDynamics, tachometerScale } from "../src/ui/instruments";
import { defaultSetup } from "../src/data/catalog";
import { AudioTimeline } from "../src/audio/engine-audio";
const advance = (e: Engine, seconds: number) => {
  for (let i = 0; i < 120 * seconds; i++) e.step(1 / 120);
};
function warm() {
  const e = new Engine();
  e.configure({ load: 0 });
  e.ignition = true;
  Object.assign(e.state, {
    status: "RUNNING",
    rpm: 850,
    coolantTemp: 90,
    oilTemp: 85,
    headTemp: 90,
    blockTemp: 85,
    oilPressure: 3,
  });
  return e;
}

it("uses the factory operating range on the tachometer and expands it for high-RPM experiments", () => {
  expect(tachometerScale(defaultSetup)).toEqual({
    maximum: 8000,
    redline: 6500,
  });
  expect(tachometerScale({ ...defaultSetup, limiter: 0 })).toEqual({
    maximum: 12000,
    redline: 8000,
  });
  expect(tachometerScale({ ...defaultSetup, limiter: 12000 })).toEqual({
    maximum: 13000,
    redline: 8000,
  });
});
it("moves gauge needles smoothly without overshoot and snaps to a replay seek", () => {
  const needles = new NeedleDynamics();
  needles.update({ rpm: 0, speedKph: 0, time: 0 }, 1 / 60);
  const first = needles.update(
    { rpm: 6000, speedKph: 100, time: 1 / 60 },
    1 / 60,
  );
  expect(first.rpm).toBeGreaterThan(500);
  expect(first.rpm).toBeLessThan(3000);
  expect(first.speed).toBeLessThan(50);
  let last = first;
  for (let i = 2; i < 40; i++) {
    const next = needles.update(
      { rpm: 6000, speedKph: 100, time: i / 60 },
      1 / 60,
    );
    expect(next.rpm).toBeGreaterThanOrEqual(last.rpm);
    expect(next.rpm).toBeLessThanOrEqual(6000);
    last = next;
  }
  expect(last.rpm).toBeGreaterThan(5990);
  expect(needles.update({ rpm: 850, speedKph: 15, time: 0 }, 1 / 60)).toEqual({
    rpm: 850,
    speed: 15,
  });
  expect(
    needles.update({ rpm: 2500, speedKph: 50, time: 1 }, 1 / 60, true),
  ).toEqual({ rpm: 2500, speed: 50 });
});

it.each([0.05, 0.1, 0.15])(
  "does not stall a warm motor when the pedal is pressed lightly to %s",
  (gas) => {
    const e = warm();
    advance(e, 5);
    e.throttle = gas;
    advance(e, 10);
    expect(e.state.status).toBe("RUNNING");
    expect(e.state.rpm).toBeGreaterThan(700);
  },
);

it("transmits static friction without requiring the last fraction of clutch travel", () => {
  const e = warm();
  e.state.gear = 5;
  e.state.speedKph = 100;
  e.state.rpm = 2876.5;
  e.throttle = 0.4;
  e.clutch = 0.15;
  advance(e, 3);
  expect(Math.abs(e.state.rpm - e.state.speedKph * 28.767)).toBeLessThan(12);
});

it("responds progressively to light pedal input instead of leaving a flat idle dead zone", () => {
  const rpms = [0.05, 0.1, 0.15].map((pedal) => {
    const e = warm();
    advance(e, 5);
    e.throttle = pedal;
    advance(e, 10);
    return e.state.rpm;
  });
  expect(rpms[1]).toBeGreaterThan(rpms[0] + 100);
  expect(rpms[2]).toBeGreaterThan(rpms[1] + 100);
});

it.each([
  [1, 2, 126.298, 75.428],
  [2, 3, 75.428, 50.869],
  [3, 4, 50.869, 36.836],
  [4, 5, 36.836, 28.767],
])(
  "settles RPM quickly on an upshift from %i to %i",
  (from, to, oldRpmPerKph, newRpmPerKph) => {
    const e = warm();
    e.state.gear = from;
    e.state.rpm = 6000;
    e.state.speedKph = 6000 / oldRpmPerKph;
    e.throttle = 0.8;
    e.setGear(to);
    let peak = 6000;
    for (let i = 0; i < 120 * 0.75; i++) {
      e.step(1 / 120);
      peak = Math.max(peak, e.state.rpm);
    }
    expect(e.state.gear).toBe(to);
    expect(peak).toBeLessThan(6250);
    expect(
      Math.abs(e.state.rpm - e.state.speedKph * newRpmPerKph),
    ).toBeLessThan(80);
    expect(e.state.transmission!.gears[to - 1]).toBeGreaterThan(0.999);
  },
);

it("does not wear teeth from a normal healthy first-to-second shift near redline", () => {
  const e = warm();
  e.state.gear = 1;
  e.state.rpm = 6900;
  e.state.speedKph = 54.63;
  e.throttle = 0.7;
  e.setGear(2);
  advance(e, 1);
  expect(e.state.transmission!.gears[1]).toBeGreaterThan(0.999);
  expect(e.state.transmission!.synchronizer).toBeGreaterThan(0.999);
});

it("keeps the upshift torque cut from sounding like a rev limiter", () => {
  const e = warm(),
    audio = new AudioTimeline();
  e.state.gear = 1;
  e.state.rpm = 6000;
  e.state.speedKph = 47.5;
  e.throttle = 0.8;
  audio.update(e.state, e.throttle, false, 1);
  e.setGear(2);
  e.step(1 / 120);
  expect(e.state.fuelCut).toBe(true);
  expect(audio.update(e.state, e.throttle, false, 1).limiter).toBe(false);
});

it("limits road speed together with crank RPM in fifth gear", () => {
  const e = warm();
  e.configure({ limiter: 6000 });
  Object.assign(e.state, { gear: 5, rpm: 5800, speedKph: 5800 / 28.767 });
  e.throttle = 1;
  let cuts = 0;
  for (let i = 0; i < 120 * 10; i++) {
    e.step(1 / 120);
    cuts += Number(e.state.fuelCut);
    expect(Math.abs(e.state.rpm - e.state.speedKph * 28.767)).toBeLessThan(2);
    expect(e.state.rpm).toBeLessThan(6020);
    expect(e.state.speedKph).toBeLessThan(6020 / 28.767);
  }
  expect(cuts).toBeGreaterThan(20);
  expect(e.state.status).toBe("RUNNING");
});

it("raises engine RPM on a safe downshift without artificially wearing teeth", () => {
  const e = warm();
  Object.assign(e.state, { gear: 4, rpm: 3000, speedKph: 3000 / 36.836 });
  e.throttle = 0.4;
  e.setGear(3);
  advance(e, 1);
  expect(e.state.gear).toBe(3);
  expect(e.state.rpm).toBeGreaterThan(4000);
  expect(Math.abs(e.state.rpm - e.state.speedKph * 50.869)).toBeLessThan(2);
  expect(e.state.transmission!.gears[2]).toBeGreaterThan(0.999);
});

it("slows both road speed and engine RPM on the overrun with the clutch engaged", () => {
  const e = warm();
  Object.assign(e.state, { gear: 5, rpm: 3500, speedKph: 3500 / 28.767 });
  e.throttle = 0;
  advance(e, 3);
  expect(e.state.rpm).toBeLessThan(3400);
  expect(e.state.speedKph).toBeLessThan(3500 / 28.767 - 3);
  expect(Math.abs(e.state.rpm - e.state.speedKph * 28.767)).toBeLessThan(2);
});
