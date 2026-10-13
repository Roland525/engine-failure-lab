import { describe, expect, it } from "vitest";
import { Engine } from "../src/simulation/engine";
import { defaultSetup } from "../src/data/catalog";
import { History } from "../src/core/history";

function rev(seconds: number, limiter = 7000) {
  const e = new Engine({ ...defaultSetup, limiter, boost: 0.8, load: 0.05 });
  e.ignition = true;
  e.throttle = 1;
  e.state.status = "RUNNING";
  e.state.rpm = limiter;
  for (let i = 0; i < seconds * 120; i++) e.step(1 / 120);
  return e;
}

describe("oil inventory and physical leaks", () => {
  it("one litre develops pressure loss and progressive bearing distress before seizure under moderate load", () => {
    const low = new Engine({ ...defaultSetup, oil: 1 }),
      normal = new Engine();
    for (const e of [low, normal]) {
      e.ignition = true;
      e.starter = true;
      for (let i = 0; i < 10 * 120; i++) {
        if (e.state.status === "RUNNING") {
          e.starter = false;
          e.throttle = 0.65;
        }
        e.step(1 / 120);
      }
    }
    expect(low.state.status).toBe("RUNNING");
    // Residual film delays early contact, but a low inventory still produces
    // measurable distress well before seizure (whose timing is checked below).
    expect(low.state.cylinders[0].bearing).toBeLessThan(
      normal.state.cylinders[0].bearing - 0.05,
    );
    expect(low.state.oilPressure).toBeLessThan(normal.state.oilPressure * 0.5);
    for (let i = 0; i < 100 * 120; i++) {
      low.step(1 / 120);
      normal.step(1 / 120);
    }
    expect(low.state.failure?.type).toBe("bearing");
    expect(low.state.failure!.time).toBeGreaterThan(15);
    expect(low.state.failure!.time).toBeLessThan(110);
    expect(normal.state.status).toBe("RUNNING");
    expect(normal.state.wear).toBeLessThan(0.05);
  });
  it("short limiter hits retain oil and intact seals", () => {
    const e = rev(3);
    expect(e.state.peakRpm).toBeGreaterThan(6900);
    expect(e.state.limiterStress).toBeGreaterThan(0);
    expect(e.state.oilLeak).toBe(0);
    expect(e.state.oilSpray).toBe(0);
    expect(e.state.oilLevel).toBe(defaultSetup.oil);
  });
  it("sustained factory limiter operation preserves intact seals and oil inventory", () => {
    const e = rev(20);
    expect(e.state.oilLeak).toBe(0);
    expect(e.state.oilSpray).toBe(0);
    expect(e.state.oilSpilled).toBe(0);
    expect(e.state.oilLevel).toBe(defaultSetup.oil);
    expect(e.state.oilLevel + e.state.oilSpilled).toBeCloseTo(
      defaultSetup.oil,
      8,
    );
    expect(e.state.warnings).not.toContain("OIL LEAK");
  });
  it("a conservative low-rpm limiter does not create an oil fountain", () => {
    const e = rev(60, 3500);
    expect(e.state.oilLeak).toBe(0);
    expect(e.state.oilLevel).toBe(defaultSetup.oil);
    expect(e.state.status).toBe("RUNNING");
  });
  it("dry block failure produces no oil and a wet rupture produces a finite burst", () => {
    const stopped = new Engine();
    stopped.forceFailure("rod");
    expect(stopped.state.oilSpray).toBe(0);
    stopped.step(1 / 120);
    expect(stopped.state.oilSpilled).toBe(0);
    const dry = new Engine({ ...defaultSetup, oil: 0 });
    dry.state.rpm = 7000;
    dry.forceFailure("rod");
    expect(dry.state.oilSpray).toBe(0);
    const wet = rev(1);
    wet.forceFailure("rod");
    expect(wet.state.oilSpray).toBeGreaterThan(0.5);
    for (let i = 0; i < 1200; i++) wet.step(1 / 120);
    expect(wet.state.oilSpray).toBe(0);
    expect(wet.state.oilSpilled).toBeGreaterThan(0);
    expect(wet.state.oilLevel).toBeGreaterThanOrEqual(0);
  });
  it("stopping retains the spill and rebuilding resets the physical inventory", () => {
    const e = rev(1);
    e.forceFailure("rod");
    e.ignition = false;
    for (let i = 0; i < 1200; i++) e.step(1 / 120);
    const spilled = e.state.oilSpilled;
    expect(spilled).toBeGreaterThan(0);
    expect(e.state.oilSpray).toBe(0);
    for (let i = 0; i < 120; i++) e.step(1 / 120);
    expect(e.state.oilSpilled).toBe(spilled);
    e.repair();
    expect(e.state.oilLevel).toBe(defaultSetup.oil);
    expect(e.state.oilSpilled).toBe(0);
    expect(e.state.oilLeak).toBe(0);
  });
  it("replay captures the oil damage and throttle independently of live state", () => {
    const e = rev(1),
      h = new History();
    e.forceFailure("rod");
    e.step(1 / 120);
    h.record(e.state);
    const captured = h.at(0);
    expect(captured.throttle).toBe(1);
    expect(captured.oilSpray).toBeGreaterThan(0);
    e.repair();
    expect(captured.oilSpilled).toBeGreaterThan(0);
    expect(captured.oilLevel).toBeLessThan(e.state.oilLevel);
  });
});
