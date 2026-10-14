import { expect, it } from "vitest";
import * as T from "three";
import { Engine } from "../src/simulation/engine";
import { defaultSetup } from "../src/data/catalog";
import {
  stepElectrical,
  alternatorCondition,
} from "../src/simulation/electrical";
import { stepAirManagement } from "../src/simulation/air-management";
import { stepThermalManagement } from "../src/simulation/thermal-management";
import { EngineModel } from "../src/graphics/engine-model";
import { History } from "../src/core/history";
import type { Strike } from "../src/core/types";

const advance = (e: Engine, seconds: number) => {
  for (let i = 0; i < seconds * 120; i++) e.step(1 / 120);
};
const running = (patch = {}) => {
  const e = new Engine({ ...structuredClone(defaultSetup), ...patch });
  e.ignition = true;
  e.state.status = "RUNNING";
  e.state.rpm = 3000;
  e.throttle = 0.5;
  return e;
};
const strike: Strike = {
  target: "alternator",
  mesh: 0,
  cylinder: -1,
  energy: 200,
  material: "cast",
  thickness: 5,
  point: [0, 0, 0],
  normal: [0, 0, 1],
};

it("a real alternator housing hit loses output, warns, drains the battery and persists until repair", () => {
  const e = running();
  advance(e, 1);
  expect(e.state.batteryVoltage).toBe(14.2);
  e.strike(strike);
  e.strike(strike);
  const charge = e.state.batteryCharge!;
  advance(e, 30);
  expect(alternatorCondition(e.state)).toBe(0);
  expect(e.setup.alternator).toBe(true);
  expect(e.state.alternatorCurrent).toBe(0);
  expect(e.state.batteryCurrent).toBeLessThan(-14);
  expect(e.state.batteryCharge).toBeLessThan(charge - 0.2);
  expect(e.state.batteryVoltage).toBeLessThan(12.6);
  expect(e.state.warnings).toContain("CHARGING FAULT");
  expect(e.state.status).toBe("RUNNING");
  e.configure({ alternator: true });
  advance(e, 1);
  expect(e.state.alternatorCurrent).toBe(0);
  e.serviceTransmission();
  expect(alternatorCondition(e.state)).toBe(0);
  e.repair();
  expect(alternatorCondition(e.state)).toBe(1);
});

it("light taps and legacy generic accessory hits do not silently break the generator", () => {
  const e = running();
  e.strike({ ...strike, energy: 5 });
  e.strike({ ...strike, target: "other" });
  expect(alternatorCondition(e.state)).toBe(1);
  advance(e, 1);
  expect(e.state.batteryVoltage).toBe(14.2);
});

it("current accounting conserves the 55Ah charge and exposes firing and fan demand", () => {
  const e = running({ alternator: false, batteryCharge: 50 });
  e.state.rpm = 1500;
  e.state.throttlePlate = 0.1;
  stepElectrical(e.state, e.setup, true, false, 0, 1);
  const lowDemand = e.state.electricalLoad!;
  const before = e.state.batteryCharge!;
  e.state.rpm = 6000;
  e.state.throttlePlate = 1;
  e.state.fanSpeed = 1;
  stepElectrical(e.state, e.setup, true, false, 0, 1);
  expect(e.state.electricalLoad).toBeGreaterThan(lowDemand + 20);
  expect(e.state.batteryCurrent).toBe(-e.state.electricalLoad!);
  expect(e.state.batteryCharge).toBeCloseTo(
    before + e.state.batteryCurrent! / (55 * 36),
    10,
  );
  const highDemand = e.state.electricalLoad!;
  e.state.fuelCut = true;
  stepElectrical(e.state, e.setup, true, false, 0, 1);
  expect(e.state.electricalLoad).toBeLessThan(highDemand);
});

it("a healthy alternator covers consumers and tapers charge at full SOC", () => {
  const e = running({ batteryCharge: 50 });
  stepElectrical(e.state, e.setup, true, false, 0, 1);
  expect(e.state.batteryCurrent).toBe(24);
  expect(e.state.alternatorCurrent! - e.state.electricalLoad!).toBe(
    e.state.batteryCurrent,
  );
  e.configure({ batteryCharge: 100 });
  stepElectrical(e.state, e.setup, true, false, 0, 1);
  expect(e.state.batteryCurrent).toBe(0);
  expect(e.state.batteryCharge).toBe(100);
  expect(e.state.batteryVoltage).toBe(14.2);
});

it("a weak generator can cover idle demand but discharges under fan load", () => {
  const e = running();
  e.strike(strike);
  e.state.rpm = 850;
  e.state.throttlePlate = 0.1;
  stepElectrical(e.state, e.setup, true, false, 0, 1);
  expect(e.state.batteryCurrent).toBeGreaterThanOrEqual(0);
  e.state.fanSpeed = 1;
  stepElectrical(e.state, e.setup, true, false, 0, 1);
  expect(e.state.batteryCurrent).toBeLessThan(0);
  expect(e.state.batteryVoltage).toBeLessThan(13);
});

it("starter sag is immediate, cranking consumes charge and released START removes its load", () => {
  const e = new Engine({ ...defaultSetup, alternator: false, spark: 0 });
  e.ignition = e.starter = true;
  advance(e, 1);
  expect(e.state.starterCurrent).toBeGreaterThan(100);
  expect(e.state.batteryVoltage).toBeLessThan(11);
  expect(e.state.batteryCharge).toBeLessThan(100);
  e.starter = false;
  advance(e, 0.1);
  expect(e.state.starterCurrent).toBe(0);
  expect(e.state.batteryVoltage).toBeGreaterThan(12);
});

it("a drained battery with a failed generator stops combustion and cannot restart", () => {
  const e = running({ batteryCharge: 0.35, alternator: false });
  advance(e, 8);
  expect(e.state.batteryCharge).toBeLessThanOrEqual(0.3);
  expect(e.state.cylinders.every((c) => c.combustion === 0)).toBe(true);
  advance(e, 8);
  expect(e.state.status).toBe("STALLED");
  e.starter = true;
  advance(e, 2);
  expect(e.state.rpm).toBe(0);
  expect(e.state.starterCurrent).toBe(0);
});

it("disconnected circuits do not consume or charge, and replay keeps actual current/damage", () => {
  const e = running({ batteryConnected: false });
  stepElectrical(e.state, e.setup, true, true, 0, 1);
  expect(e.state.batteryVoltage).toBe(0);
  expect(e.state.batteryCurrent).toBe(0);
  expect(e.state.electricalLoad).toBe(0);
  const live = running();
  live.strike(strike);
  advance(live, 1);
  const history = new History();
  history.record(live.state, true);
  const captured = structuredClone(history.frames[0]);
  live.repair();
  expect(history.frames[0]).toEqual(captured);
  expect(alternatorCondition(history.frames[0])).toBeLessThan(1);
});

it("registered generator surfaces produce alternator contacts without changing mesh indices", () => {
  const model = new EngineModel();
  const assembly = model.group.getObjectByName(
    "Ventilated alternator assembly",
  )!;
  const meshes: T.Mesh[] = [];
  assembly.traverse((o) => {
    if (o instanceof T.Mesh) meshes.push(o);
  });
  expect(meshes.length).toBeGreaterThan(10);
  expect(
    meshes.every(
      (m) =>
        m.userData.impactTarget === "alternator" &&
        Number.isInteger(m.userData.impactMesh),
    ),
  ).toBe(true);
  const pulley = model.group.getObjectByName("Alternator drive pulley")!;
  const pulleyMeshes: T.Mesh[] = [];
  pulley.traverse((o) => {
    if (o instanceof T.Mesh) pulleyMeshes.push(o);
  });
  expect(pulleyMeshes.length).toBeGreaterThan(0);
  expect(
    pulleyMeshes.every((m) => m.userData.impactTarget === "alternator"),
  ).toBe(true);
  model.impacts.dispose();
});

it("filter restriction and missing spark reduce actual indicated torque under comparable load", () => {
  const healthy = running(),
    restricted = running({ airFilterRestriction: 1 });
  for (const e of [healthy, restricted]) {
    e.state.rpm = 4500;
    e.state.throttlePlate = 1;
    e.state.manifoldPressureKpa = 101;
    e.state.friction = 35;
  }
  let good, bad;
  for (let i = 0; i < 120; i++) {
    good = stepAirManagement(healthy.state, healthy.setup, 1, 1, 1 / 120);
    bad = stepAirManagement(restricted.state, restricted.setup, 1, 1, 1 / 120);
  }
  expect(bad!.indicated).toBeLessThan(good!.indicated * 0.8);
  expect(
    stepAirManagement(healthy.state, healthy.setup, 1, 0, 1 / 120).indicated,
  ).toBe(0);
});

it("closed thermostats block hot radiator flow; fan damage reduces heat rejection", () => {
  const hot = running(),
    closed = running({ thermostat: 2 }),
    fan = running();
  for (const e of [hot, closed, fan]) {
    e.state.headTemp = 200;
    e.state.coolantTemp = 115;
    e.state.radiatorTemp = 90;
    e.state.batteryVoltage = 14.2;
  }
  fan.strike({ ...strike, target: "fan", material: "plastic" });
  fan.strike({ ...strike, target: "fan", material: "plastic" });
  for (let i = 0; i < 10 * 120; i++)
    for (const e of [hot, closed, fan])
      stepThermalManagement(e.state, e.setup, 1, 1, 1 / 120);
  expect(closed.state.radiatorFlow).toBe(0);
  expect(hot.state.radiatorFlow).toBeGreaterThan(0.5);
  expect(closed.state.coolantTemp).toBeGreaterThan(hot.state.coolantTemp + 5);
  expect(fan.state.fanSpeed).toBeLessThan(hot.state.fanSpeed);
  expect(fan.state.coolantTemp).toBeGreaterThan(hot.state.coolantTemp);
});
