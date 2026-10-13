import { describe, expect, it } from "vitest";
import { Engine } from "../src/simulation/engine";
function advance(e: Engine, seconds: number) {
  for (let i = 0; i < seconds * 120; i++) e.step(1 / 120);
}
function running() {
  const e = new Engine();
  e.ignition = true;
  e.state.status = "RUNNING";
  e.state.rpm = 3000;
  e.throttle = 0.6;
  advance(e, 3);
  return e;
}
function dynoTorque(e: Engine) {
  let sum = 0;
  // Compare delivered torque at the same engine speed, away from limiter cuts.
  for (let i = 0; i < 120; i++) {
    e.state.rpm = 3000;
    e.step(1 / 120);
    sum += e.state.torque;
  }
  return sum / 120;
}
describe("distinct persistent engine failures", () => {
  it.each(["valve", "gasket", "turbo"] as const)(
    "%s keeps running with reduced output and can restart after key OFF",
    (type) => {
      const e = running();
      const torque = dynoTorque(e);
      e.forceFailure(type);
      expect(e.state.status).toBe("RUNNING");
      expect(e.state.seized).toBe(false);
      const health = structuredClone(e.state.health);
      const valve = e.state.cylinders[0].valve;
      advance(e, 1);
      expect(e.state.status).toBe("RUNNING");
      expect(dynoTorque(e)).toBeLessThan(torque);
      e.ignition=false;
      advance(e, 4);
      e.ignition=true;
      e.starter = true;
      advance(e, 1);
      e.starter = false;
      advance(e, 8);
      expect(e.state.status).toBe("RUNNING");
      expect(e.state.faults).toHaveLength(1);
      expect(e.state.failure?.type).toBe(type);
      expect(e.state.health.headGasket).toBeLessThanOrEqual(health.headGasket);
      expect(e.state.health.turbo).toBeLessThanOrEqual(health.turbo);
      expect(e.state.cylinders[0].valve).toBeLessThanOrEqual(valve);
      expect(dynoTorque(e)).toBeLessThan(torque);
      if (type === "valve") expect(e.state.activeCylinders).toBe(3);
    },
  );
  it.each(["bearing", "rod", "piston"] as const)(
    "%s blocks motion in under 0.3 seconds and reports a jammed restart",
    (type) => {
      const e = running();
      e.forceFailure(type);
      advance(e, 0.3);
      expect(e.state.seized).toBe(true);
      expect(e.state.rpm).toBe(0);
      e.starter = true;
      advance(e, 1);
      expect(e.state.status).toBe("FAILED");
      expect(e.state.rpm).toBe(0);
      expect(e.state.starterEngaged).toBe(true);
      expect(e.state.startAttempts).toBe(1);
      expect(e.state.warnings).toContain("ENGINE SEIZED");
    },
  );
  it("retains distinct faults and makes the newest one the report without duplicating it", () => {
    const e = running();
    e.forceFailure("turbo");
    e.forceFailure("turbo");
    e.forceFailure("valve");
    expect(e.state.faults.map((f) => f.type)).toEqual(["turbo", "valve"]);
    expect(e.state.failure?.type).toBe("valve");
    e.repair();
    expect(e.state.faults).toEqual([]);
    expect(e.state.seized).toBe(false);
    expect(e.state.activeCylinders).toBe(4);
  });
});
