import { describe, expect, it } from "vitest";
import { Engine } from "../src/simulation/engine";
import { defaultSetup } from "../src/data/catalog";
import { freshSave, validateSave } from "../src/persistence/save";
import { History } from "../src/core/history";

function advance(e: Engine, seconds: number) {
  for (let i = 0; i < seconds * 120; i++) e.step(1 / 120);
}
function running() {
  const e = new Engine();
  e.ignition = true;
  e.state.status = "RUNNING";
  e.state.rpm = 3000;
  e.throttle = 0.65;
  advance(e, 5);
  return e;
}

describe("electrical starting", () => {
  it("a disconnected battery cannot crank and disconnecting during cranking removes starter current", () => {
    const e = new Engine({ ...defaultSetup, batteryConnected: false });
    expect(e.state.batteryVoltage).toBe(0);
    e.ignition = e.starter = true;
    advance(e, 1);
    expect(e.state.rpm).toBe(0);
    expect(e.state.starterEngaged).toBe(false);
    expect(e.state.starterCurrent).toBe(0);
    e.configure({ batteryConnected: true, spark: 0 });
    advance(e, 1);
    expect(e.state.starterCurrent).toBeGreaterThan(100);
    expect(e.state.starterAngle).toBeGreaterThan(0);
    const angle = e.state.starterAngle;
    e.configure({ batteryConnected: false });
    advance(e, 0.1);
    expect(e.state.starterCurrent).toBe(0);
    expect(e.state.starterAngle).toBe(angle);
  });
  it("low charge reduces crank speed and a healthy starter consumes charge with voltage sag", () => {
    const full = new Engine({ ...defaultSetup, spark: 0 });
    const flat = new Engine({ ...defaultSetup, spark: 0, batteryCharge: 15 });
    for (const e of [full, flat]) {
      e.ignition = e.starter = true;
      advance(e, 2);
    }
    expect(full.state.rpm).toBeGreaterThan(200);
    expect(full.state.rpm).toBeLessThan(270);
    expect(flat.state.rpm).toBeLessThan(full.state.rpm * 0.6);
    expect(full.state.batteryCharge).toBeLessThan(100);
    expect(full.state.batteryVoltage).toBeGreaterThan(9.6);
    expect(full.state.batteryVoltage).toBeLessThan(12.6);
  });
  it("alternator charges while a charging fault drains the same running battery", () => {
    const charged = running(),
      fault = running();
    charged.configure({ batteryCharge: 50 });
    fault.configure({ batteryCharge: 50, alternator: false });
    advance(charged, 30);
    advance(fault, 30);
    expect(charged.state.batteryCharge).toBeGreaterThan(50);
    expect(fault.state.batteryCharge).toBeLessThan(50);
    expect(fault.state.warnings).toContain("CHARGING FAULT");
  });
});

it("a lubricated engine retains film after oil removal, then locally overheats and progressively seizes", () => {
  const e = running();
  e.configure({ oil: 0 });
  advance(e, 1);
  expect(e.state.oilPressure).toBe(0);
  expect(e.state.status).toBe("RUNNING");
  expect(e.state.cylinders[0].oilFilm).toBeGreaterThan(0.5);
  expect(e.state.cylinders[0].bearing).toBeGreaterThan(0.97);
  advance(e, 8);
  expect(e.state.cylinders[0].bearingTemp).toBeGreaterThan(
    e.state.oilTemp + 20,
  );
  expect(e.state.cylinders[0].bearing).toBeLessThan(0.9);
  expect(e.state.seized).toBe(false);
  advance(e, 80);
  expect(e.state.failure?.type).toBe("bearing");
  expect(e.state.seized).toBe(true);
});

it("exhaust gas responds quickly while visible exhaust metal retains thermal inertia", () => {
  const e = new Engine();
  e.ignition = true;
  e.state.status = "RUNNING";
  e.state.rpm = 3000;
  e.throttle = 1;
  advance(e, 1);
  expect(e.state.exhaustGasTemp).toBeGreaterThan(250);
  expect(e.state.exhaustTemp).toBeLessThan(50);
  advance(e, 30);
  expect(e.state.exhaustTemp).toBeGreaterThan(100);
  expect(e.state.exhaustTemp).toBeLessThan(e.state.exhaustGasTemp!);
});

describe("loaded finite shifts", () => {
  it("automatically disconnects a loaded brake-held shift and still permits neutral", () => {
    const e = running();
    e.state.gear = 1;
    e.state.driveTorque = 1000;
    e.setGear(2);
    expect(e.state.shiftRejected).toBe(false);
    expect(e.state.gear).toBe(1);
    advance(e, 0.3);
    expect(e.state.gear).toBe(2);
    e.setGear(0);
    advance(e, 0.3);
    expect(e.state.gear).toBe(0);
    e.setGear(2);
    expect(e.state.shiftRejected).toBe(false);
    advance(e, 0.3);
    expect(e.state.gear).toBe(2);
  });
  it("accepts a moving shift without a clutch pedal and interrupts drive", () => {
    const e = running();
    e.state.gear = 1;
    e.state.speedKph = 35;
    e.setGear(2);
    expect(e.state.gear).toBe(1);
    expect(e.state.shiftRejected).toBe(false);
    expect(e.state.shiftRemaining ?? 0).toBeGreaterThan(0);
    advance(e, 0.1);
    expect(e.state.driveTorque).toBe(0);
  });
  it("interrupts torque until engagement and records one event for one lever selection", () => {
    const e = running();
    e.state.gear = 1;
    e.state.speedKph = 35;
    e.clutch = 1;
    e.setGear(2);
    expect(e.state.gear).toBe(1);
    expect(e.state.shiftRemaining).toBeGreaterThan(0);
    const event = e.state.shiftEvent;
    e.clutch = 0;
    advance(e, 0.1);
    expect(e.state.driveTorque).toBe(0);
    expect(e.state.gear).toBe(1);
    advance(e, 0.3);
    expect(e.state.gear).toBe(2);
    expect(e.state.shiftRemaining).toBe(0);
    expect(e.state.shiftEvent).toBe(event);
  });
  it("a worn clutch reduces transmitted load and heats its local surface", () => {
    const healthy = running(),
      slipping = running();
    slipping.configure({ clutchHealth: 0.2 });
    for (const e of [healthy, slipping]) {
      e.state.gear = 1;
      e.brake = 1;
      advance(e, 2);
    }
    expect(slipping.state.driveTorque).toBeLessThan(healthy.state.driveTorque);
    expect(slipping.state.clutchTemp).toBeGreaterThan(defaultSetup.ambient + 3);
  });
});

it("adjustable leaks consume inventory and an ignition fault reduces torque without instant seizure", () => {
  const good = running(),
    fault = running();
  fault.configure({ spark: 45, coolantLeak: 1, oilLeakRate: 1 });
  advance(good, 10);
  advance(fault, 10);
  let healthyTorque = 0,
    faultyTorque = 0;
  for (let i = 0; i < 240; i++) {
    good.state.rpm = fault.state.rpm = 3000;
    good.step(1 / 120);
    fault.step(1 / 120);
    healthyTorque += good.state.torque;
    faultyTorque += fault.state.torque;
  }
  expect(faultyTorque).toBeLessThan(healthyTorque * 0.8);
  expect(fault.state.coolantLevel).toBeLessThan(100);
  expect(fault.state.oilLevel).toBeLessThan(defaultSetup.oil);
  expect(fault.state.seized).toBe(false);
  expect(fault.state.warnings).toContain("IGNITION MISFIRE");
});

it.each([-80, 120])(
  "extreme ambient %s remains finite and survives persistence",
  (ambient) => {
    const e = new Engine({ ...defaultSetup, ambient });
    e.ignition = e.starter = true;
    advance(e, 10);
    const numbers = (value: unknown): number[] =>
      typeof value === "number"
        ? [value]
        : value && typeof value === "object"
          ? Object.values(value).flatMap(numbers)
          : [];
    expect(numbers(e.state).every(Number.isFinite)).toBe(true);
    const save = freshSave();
    save.setup.ambient = ambient;
    expect(validateSave(save)?.setup.ambient).toBe(ambient);
  },
);

it("old saves acquire safe fault defaults and malformed optional values are rejected", () => {
  const old = freshSave();
  for (const key of [
    "batteryCharge",
    "batteryConnected",
    "alternator",
    "spark",
    "coolantLeak",
    "oilLeakRate",
    "clutchHealth",
  ] as const)
    delete old.setup[key];
  expect(validateSave(old)?.setup.batteryCharge).toBe(100);
  const invalid = freshSave();
  invalid.setup.batteryCharge = -1;
  expect(validateSave(invalid)).toBeNull();
});

describe("reviewed combustion and inertia boundaries", () => {
  it.each([{ spark: 0 }, { batteryCharge: 0, alternator: false }])(
    "loss of combustion energy %j cannot sustain idle or heat exhaust gas",
    (patch) => {
      const e = new Engine({ ...defaultSetup, ...patch });
      e.ignition = true;
      e.state.status = "RUNNING";
      e.state.rpm = 850;
      advance(e, 30);
      expect(e.state.status).toBe("STALLED");
      expect(e.state.rpm).toBe(0);
      expect(e.state.torque).toBe(0);
      expect(e.state.exhaustGasTemp).toBeCloseTo(defaultSetup.ambient, 1);
      expect(e.state.headTemp).toBeCloseTo(defaultSetup.ambient, 1);
      expect(e.state.cylinders.every((c) => c.combustion === 0)).toBe(true);
    },
  );
  it("a fully slipping clutch gives the same unloaded engine acceleration as neutral", () => {
    const neutral = new Engine({ ...defaultSetup, clutchHealth: 0 });
    const slipped = new Engine({ ...defaultSetup, clutchHealth: 0 });
    slipped.state.gear = 1;
    for (const e of [neutral, slipped]) {
      e.ignition = true;
      e.state.status = "RUNNING";
      e.state.rpm = 850;
      e.throttle = 1;
      advance(e, 1);
    }
    expect(slipped.state.driveTorque).toBe(0);
    expect(slipped.state.speedKph).toBe(0);
    expect(slipped.state.rpm).toBeCloseTo(neutral.state.rpm, 8);
  });
  it("partial spark produces reproducible missing-fire snapshots without compression damage", () => {
    const a = new Engine({ ...defaultSetup, spark: 45 }),
      b = new Engine({ ...defaultSetup, spark: 45 });
    for (const e of [a, b]) {
      e.ignition = true;
      e.state.status = "RUNNING";
      e.state.rpm = 3000;
      e.throttle = 0.65;
    }
    const fires = new Set<number>(),
      cylinderZero = new Set<number>();
    for (let i = 0; i < 3 * 120; i++) {
      a.step(1 / 120);
      b.step(1 / 120);
      const pattern = a.state.cylinders.map((c) => c.combustion);
      expect(pattern).toEqual(b.state.cylinders.map((c) => c.combustion));
      pattern.forEach((value) => fires.add(value!));
      cylinderZero.add(pattern[0]!);
    }
    expect(fires.has(0) && fires.has(1)).toBe(true);
    expect(cylinderZero.has(0) && cylinderZero.has(1)).toBe(true);
    expect(a.state.cylinders.every((c) => c.compression === 1)).toBe(true);
  });
  it("records the physical START request even when disconnected or seized and preserves it in replay", () => {
    const e = new Engine({ ...defaultSetup, batteryConnected: false }),
      history = new History();
    e.ignition = e.starter = true;
    e.step(1 / 120);
    expect(e.state.starterRequested).toBe(true);
    expect(e.state.starterEngaged).toBe(false);
    history.record(e.state, true);
    e.starter = false;
    e.step(1 / 120);
    expect(e.state.starterRequested).toBe(false);
    expect(history.at(0).starterRequested).toBe(true);
    e.configure({ batteryConnected: true });
    e.forceFailure("bearing");
    e.starter = true;
    e.step(1 / 120);
    expect(e.state.starterRequested).toBe(true);
    expect(e.state.rpm).toBe(0);
  });
});
