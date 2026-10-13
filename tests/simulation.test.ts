import { describe, expect, it } from "vitest";
import { Engine } from "../src/simulation/engine";
import { defaultSetup } from "../src/data/catalog";
function run(patch = {}, seconds = 60, throttle = 0.6) {
  const e = new Engine({ ...defaultSetup, ...patch });
  e.ignition = true;
  e.starter = true;
  for (let i = 0; i < seconds * 120; i++) {
    if (e.state.status === "RUNNING") {
      e.starter = false;
      e.throttle = throttle;
    }
    e.step(1 / 120);
  }
  return e;
}
describe("causal simulation", () => {
  it("moderate load visibly heats the head and combustion surfaces within a minute", () => {
    const loaded = run({}, 60, 0.65), idle = run({}, 60, 0);
    expect(loaded.state.headTemp).toBeGreaterThan(75);
    expect(loaded.state.headTemp).toBeGreaterThan(idle.state.headTemp + 25);
    expect(loaded.state.cylinders[0].temp).toBeGreaterThan(loaded.state.headTemp + 5);
  });
  it("greater stand load creates more heat at the same throttle", () => {
    const light = run({ load: 0.1 }, 45, 0.65);
    const heavy = run({ load: 0.9 }, 45, 0.65);
    expect(heavy.state.headTemp).toBeGreaterThan(light.state.headTemp + 5);
  });
  it("normal run remains healthy and stable", () => {
    const e = run({}, 120);
    expect(e.state.status).toBe("RUNNING");
    expect(e.state.oilPressure).toBeGreaterThan(2);
    expect(e.state.headTemp).toBeLessThan(125);
    expect(e.state.health.crank).toBeGreaterThan(0.9);
  });
  it("zero oil collapses pressure and destroys bearings", () => {
    const e = run({ oil: 0 }, 60);
    expect(e.state.oilPressure).toBe(0);
    expect(e.state.cylinders[0].bearing).toBeLessThan(0.5);
    expect(e.state.failure?.type).toBe("bearing");
  });
  it("zero coolant causes overheating", () => {
    const e = run({ coolant: 0 }, 60, 0.8);
    expect(e.state.headTemp).toBeGreaterThan(130);
    expect(e.state.health.headGasket).toBeLessThan(1);
  });
  it("limiter off reaches unsafe rpm and damages valvetrain", () => {
    const e = run({ limiter: 0, load: 0 }, 60, 1);
    expect(e.state.peakRpm).toBeGreaterThan(9500);
    expect(e.state.cylinders[0].valve).toBeLessThan(0.9);
  });
  it("three bar raises knock and stress", () => {
    const normal = run({}, 20, 1),
      high = run({ boost: 3 }, 20, 1);
    expect(high.state.peakStress).toBeGreaterThan(normal.state.peakStress);
    expect(high.state.cylinders[0].piston).toBeLessThan(
      normal.state.cylinders[0].piston,
    );
  });
  it("the first arctic attempt needs thin oil while thick oil needs retries", () => {
    expect(run({ ambient: -40, oilGrade: "20W-50" }, 5).state.status).not.toBe(
      "RUNNING",
    );
    expect(run({ ambient: -40, oilGrade: "0W-20" }, 5).state.status).toBe(
      "RUNNING",
    );
  });
  it("stops and all values remain finite", () => {
    const e = run();
    e.ignition = false;
    for (let i = 0; i < 1200; i++) e.step(1 / 120);
    expect(e.state.status).toBe("OFF");
    expect(e.state.rpm).toBeLessThan(1);
    expect(JSON.stringify(e.state)).not.toContain("null");
  });
});
it("sustained overspeed progresses to valve contact rather than self-protecting indefinitely", () => {
  const e = run({ limiter: 0, load: 0 }, 100, 1);
  expect(e.state.failure?.type).toBe("valve");
});
it("a healthy baseline can idle for two minutes without oil-starvation damage", () => {
  const e = run({}, 120, 0);
  expect(e.state.status).toBe("RUNNING");
  expect(e.state.wear).toBeLessThan(0.02);
});
it.each([-40, 20, 50])("a stopped engine stays at ambient %s°C", (ambient) => {
  const e = new Engine({ ...defaultSetup, ambient });
  for (let i = 0; i < 120 * 120; i++) e.step(1 / 120);
  expect(e.state.oilTemp).toBeCloseTo(ambient, 2);
  expect(e.state.blockTemp).toBeCloseTo(ambient, 2);
  expect(e.state.coolantTemp).toBeCloseTo(ambient, 2);
  expect(e.state.turboTemp).toBeCloseTo(ambient, 2);
});
it("fluid views reflect absent oil and coolant rather than showing fictitious flow", () => {
  const e = run({ oil: 0, coolant: 0 }, 10, 0.6);
  expect(e.state.oilFlow).toBe(0);
  expect(e.state.coolantFlow).toBe(0);
  expect(e.state.intakeFlow).toBeGreaterThan(0);
  const idle = new Engine();
  idle.step(1 / 120);
  expect(
    idle.state.oilFlow + idle.state.coolantFlow + idle.state.intakeFlow,
  ).toBe(0);
});
