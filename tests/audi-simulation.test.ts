import { describe, expect, it } from "vitest";
import { Engine } from "../src/simulation/engine";
import { engineSetup, getEngineSpec } from "../src/data/engines";
import { History } from "../src/core/history";
import { freshSave, validateSave } from "../src/persistence/save";
import { driveCoupling } from "../src/simulation/drive-coupling";
import type { Strike } from "../src/core/types";

const dt = 1 / 120;
function advance(e: Engine, seconds: number) {
  for (let i = 0; i < seconds * 120; i++) e.step(dt);
}
function warm(rpm = 850) {
  const e = new Engine(engineSetup("audi-ea837"));
  e.ignition = true;
  Object.assign(e.state, {
    status: "RUNNING",
    rpm,
    oilTemp: 95,
    coolantTemp: 95,
    headTemp: 95,
    blockTemp: 95,
  });
  return e;
}
function fullLoad(rpm: number) {
  const e = warm(rpm);
  e.throttle = 1;
  Object.assign(e.state, {
    throttlePlate: 1,
    manifoldPressureKpa: 181,
    boost: 0.8,
    superchargerBypass: 0,
  });
  return e;
}
const hit = (target: Strike["target"], mesh = 100): Strike => ({
  target,
  mesh,
  cylinder: -1,
  point: [0, 0, 0],
  normal: [0, 1, 0],
  energy: 200,
});

describe("early A7 EA837", () => {
  it("selects six physical cylinders with the published even firing order and stock fill", () => {
    const spec = getEngineSpec("audi-ea837");
    expect(spec.id).toBe("audi-ea837");
    expect(spec.induction).toBe("supercharger");
    expect(spec.firingOrder.map((i) => i + 1)).toEqual([1, 4, 3, 6, 2, 5]);
    expect(
      spec.firingAngles.map((a) => Math.round((a * 180) / Math.PI)),
    ).toEqual([0, 480, 240, 120, 600, 360]);
    const setup = engineSetup("audi-ea837");
    expect(setup.oil).toBe(8.1);
    expect(setup.oilGrade).toBe("5W-30");
    expect(new Engine(setup).state.cylinders).toHaveLength(6);
  });

  it.each([
    [2900, 440],
    [4500, 440],
    [5250, (220 * 9549) / 5250],
    [5800, (220 * 9549) / 5800],
    [6500, (220 * 9549) / 6500],
  ])("delivers published warm brake torque at %i rpm", (rpm, torque) => {
    const e = fullLoad(rpm);
    // Hold a warm dynamometer operating point while pressure/controller settle.
    e.state.boost = 0;
    e.state.manifoldPressureKpa = 101;
    for (let i = 0; i < 240; i++) {
      Object.assign(e.state, {
        rpm,
        oilTemp: 95,
        coolantTemp: 95,
        headTemp: 95,
        blockTemp: 95,
      });
      e.step(dt);
    }
    expect(e.state.torque).toBeCloseTo(torque, 0);
  });

  it("starts, idles with bypass open and builds immediate pressure under load", () => {
    const e = new Engine({ ...engineSetup("audi-ea837"), turboOilLeak: 1 });
    e.ignition = e.starter = true;
    advance(e, 3);
    e.starter = false;
    advance(e, 10);
    expect(e.state.status).toBe("RUNNING");
    expect(e.state.rpm).toBeGreaterThan(700);
    expect(e.state.rpm).toBeLessThan(1500);
    expect(e.state.superchargerBypass).toBeGreaterThan(0.95);
    expect(e.state.boost).toBeLessThan(0.02);
    e.throttle = 1;
    e.state.rpm = 3000;
    advance(e, 0.4);
    expect(e.state.boost).toBeGreaterThan(0.6);
    expect(e.state.boost).toBeLessThanOrEqual(0.8);
    expect(e.state.turboRotorSpeed).toBe(0);
    expect(e.state.turboTemp).toBe(e.setup.ambient);
    expect(e.state.exhaust?.oilBurned).toBe(0);
    expect(e.state.faults.some((f) => f.type === "turbo")).toBe(false);
  });

  it("records permanent 2.5x crank drive including cranking and fuel-cut coast", () => {
    const e = new Engine(engineSetup("audi-ea837"));
    e.ignition = e.starter = true;
    e.step(dt);
    expect(e.state.status).toBe("CRANKING");
    expect(e.state.superchargerRpm).toBeCloseTo(e.state.rpm * 2.5, 8);
    e.starter = false;
    Object.assign(e.state, {
      status: "RUNNING",
      rpm: 4000,
      oilTemp: 95,
      coolantTemp: 95,
    });
    e.throttle = 0;
    const prior = e.state.superchargerAngle!;
    e.step(dt);
    expect(e.state.fuelCut).toBe(true);
    expect(e.state.superchargerRpm).toBeCloseTo(e.state.rpm * 2.5, 8);
    expect(e.state.superchargerAngle).toBeCloseTo(
      (prior + ((e.state.rpm * 2.5) / 60) * Math.PI * 2 * dt) % (2 * Math.PI),
      8,
    );
    e.ignition = false;
    e.step(dt);
    expect(e.state.superchargerRpm).toBeCloseTo(e.state.rpm * 2.5, 8);
  });

  it("separates an intake leak from a severed recorded belt and repairs both", () => {
    const leaking = fullLoad(3500),
      belt = fullLoad(3500);
    expect(leaking.strike(hit("intake"))).toBe(true);
    expect(belt.strike(hit("supercharger-belt"))).toBe(true);
    for (const e of [leaking, belt]) {
      for (let i = 0; i < 90; i++) {
        e.state.rpm = 3500;
        e.step(dt);
      }
    }
    expect(leaking.state.boost).toBeLessThan(0.25);
    expect(leaking.state.superchargerRpm).toBeCloseTo(
      leaking.state.rpm * 2.5,
      8,
    );
    expect(belt.state.superchargerRpm).toBe(0);
    expect(belt.state.boost).toBeLessThan(0.01);
    expect(belt.state.torque).toBeLessThan(300);
    expect(belt.state.seized).toBe(false);
    expect(belt.state.warnings).toContain("SUPERCHARGER BELT DAMAGE");
    belt.repair();
    belt.ignition = belt.starter = true;
    belt.step(dt);
    expect(belt.state.superchargerRpm).toBeCloseTo(belt.state.rpm * 2.5, 8);
    expect(belt.strike(hit("turbo"))).toBe(false);
  });

  it("captures rotor telemetry and damage by value while old snapshots and v1 saves remain valid", () => {
    const e = fullLoad(4000),
      h = new History();
    e.step(dt);
    h.record(e.state);
    const frame = structuredClone(h.at(0));
    e.strike(hit("supercharger-belt"));
    e.step(dt);
    h.record(e.state, true);
    expect(h.at(0)).toEqual(frame);
    expect(h.at(1).superchargerRpm).toBe(0);
    const legacy = new Engine().state;
    delete legacy.superchargerRpm;
    delete legacy.superchargerAngle;
    delete legacy.superchargerBypass;
    const old = new History();
    old.record(legacy);
    expect(old.at(0).cylinders).toHaveLength(4);
    const save = freshSave();
    save.setup = engineSetup("audi-ea837");
    expect(validateSave(JSON.parse(JSON.stringify(save)))?.setup.oil).toBe(8.1);
    e.configure({ oil: 8.1 });
    expect(e.state.oilLevel).toBe(8.1);
    const bad = structuredClone(save);
    bad.setup.engineId = "unknown" as typeof bad.setup.engineId;
    expect(validateSave(bad)).toBeNull();
    const i4 = freshSave();
    i4.setup.oil = 8.1;
    expect(validateSave(i4)).toBeNull();
  });

  it("keeps rear-cylinder valve damage local and accumulates all-cylinder wear after oil removal", () => {
    const damaged = warm(2500);
    const valve = { ...hit("valve"), cylinder: 5 };
    for (let i = 0; i < 3; i++) expect(damaged.strike(valve)).toBe(true);
    expect(damaged.state.failure?.cylinder).toBe(5);
    expect(damaged.state.activeCylinders).toBe(5);
    expect(damaged.state.seized).toBe(false);
    expect(damaged.state.cylinders[0].valve).toBe(1);
    expect(damaged.strike({ ...valve, cylinder: 6 })).toBe(false);
    const dry = warm(5000);
    dry.configure({ oil: 0 });
    dry.step(dt);
    expect(dry.state.oilPressure).toBe(0);
    expect(dry.state.seized).toBe(false);
    dry.throttle = 0.6;
    advance(dry, 8);
    expect(dry.state.cylinders.every((c) => c.bearing < 0.95)).toBe(true);
    expect(dry.state.cylinders[5].bearingTemp).toBeGreaterThan(95);
  });

  it("ignores fictitious turbo faults and gives legacy frames neutral compressor defaults", () => {
    const e = fullLoad(3000);
    e.state.health.turbo = 0;
    e.configure({ turboOilLeak: 1 });
    e.forceFailure("turbo");
    e.step(dt);
    expect(e.state.faults).toHaveLength(0);
    expect(e.state.boost).toBeCloseTo(0.8, 8);
    expect(e.state.exhaust?.oilBurned).toBe(0);
    for (const id of [undefined, "bmw-s85"]) {
      const old = new Engine(engineSetup(id));
      delete old.state.superchargerRpm;
      delete old.state.superchargerAngle;
      delete old.state.superchargerBypass;
      old.step(dt);
      expect([
        old.state.superchargerRpm,
        old.state.superchargerAngle,
        old.state.superchargerBypass,
      ]).toEqual([0, 0, 1]);
      expect(old.strike(hit("supercharger-belt"))).toBe(false);
    }
  });

  it.each([
    [1, 3.6],
    [2, 2.15],
    [3, 1.45],
    [4, 1.05],
    [5, 0.82],
  ])(
    "constrains Audi crank and vehicle together in bench gear %i",
    (gear, ratio) => {
      const e = fullLoad(3500);
      const rpmPerKph = (ratio * 4.1 * 60) / (3.6 * 0.31 * Math.PI * 2);
      Object.assign(e.state, {
        gear,
        speedKph: 3500 / rpmPerKph,
        time: 2,
        runStartTime: 0,
        automaticClutch: 0,
      });
      for (let i = 0; i < 240; i++) {
        e.step(dt);
        expect(
          Math.abs(e.state.rpm - e.state.speedKph * rpmPerKph),
        ).toBeLessThan(0.01);
      }
      expect(driveCoupling(e.state).kind).toBe("locked");
      expect(e.state.transmission?.clutch).toBeGreaterThan(0.999);
    },
  );
});
