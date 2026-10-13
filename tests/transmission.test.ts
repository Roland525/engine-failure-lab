import { expect, it } from "vitest";
import { Engine } from "../src/simulation/engine";
import { defaultSetup } from "../src/data/catalog";
function advance(e: Engine, seconds: number) {
  for (let i = 0; i < seconds * 120; i++) e.step(1 / 120);
}
function running() {
  const e = new Engine();
  e.ignition = true;
  e.state.status = "RUNNING";
  e.state.rpm = 3000;
  e.throttle = 0.6;
  return e;
}
it("can start in a selected gear and pull away with only the gas pedal", () => {
  const e = new Engine();
  e.setGear(1);
  advance(e, 0.4);
  e.ignition = e.starter = true;
  advance(e, 2);
  expect(e.state.status).toBe("RUNNING");
  expect(e.state.speedKph).toBe(0);
  e.starter = false;
  e.throttle = 0.6;
  advance(e, 6);
  expect(e.state.status).toBe("RUNNING");
  expect(e.state.speedKph).toBeGreaterThan(10);
});
it("shifts a moving loaded drivetrain without a separate clutch input", () => {
  const e = running();
  e.state.gear = 1;
  e.state.speedKph = 35;
  e.setGear(2);
  expect(e.state.shiftRejected).toBe(false);
  advance(e, 0.1);
  expect(e.state.driveTorque).toBe(0);
  advance(e, 1.2);
  expect(e.state.gear).toBe(2);
  expect(e.state.driveTorque).toBeGreaterThan(0);
  expect(e.clutch).toBe(0);
});
it("a stripped gear loses its own drive while another gear still drives", () => {
  const e = running();
  e.state.transmission!.gears[0] = 0.05;
  e.state.gear = 1;
  advance(e, 1);
  expect(e.state.driveTorque).toBe(0);
  expect(e.state.seized).toBe(false);
  e.setGear(2);
  advance(e, 1.5);
  expect(e.state.driveTorque).toBeGreaterThan(0);
});
it("dry transmission wears and heats progressively, without falsely seizing the engine", () => {
  const e = running();
  e.configure({ gearboxOil: 0 });
  e.state.gear = 1;
  e.brake = 0.2;
  advance(e, 1);
  expect(e.state.transmission!.bearing).toBeGreaterThan(0.97);
  expect(e.state.transmission!.film).toBeGreaterThan(0.5);
  advance(e, 65);
  expect(e.state.transmission!.bearing).toBeLessThan(0.95);
  expect(e.state.transmission!.faults).toContain("bearing");
  expect(e.state.seized).toBe(false);
});
it("a damaged selector prevents engagement but neutral can still release drive", () => {
  const e = running();
  e.configure({ synchronizerCondition: 0.05 });
  e.setGear(1);
  expect(e.state.shiftRejected).toBe(true);
  expect(e.state.gear).toBe(0);
  e.state.gear = 2;
  e.setGear(0);
  advance(e, 0.8);
  expect(e.state.gear).toBe(0);
});
it("repair resets accumulated gearbox damage and snapshots retain it", () => {
  const e = running();
  e.state.transmission!.gears[2] = 0.05;
  const snapshot = structuredClone(e.state);
  e.repair();
  expect(e.state.transmission!.gears[2]).toBe(1);
  expect(snapshot.transmission!.gears[2]).toBe(0.05);
  expect(e.setup).toEqual(defaultSetup);
});
it("targets a chosen gear defect and repairs only the gearbox without erasing engine damage", () => {
  const e = running();
  e.configure({ damagedGear: 2, gearCondition: 0.05 });
  expect(e.state.transmission!.gears).toEqual([1, 0.05, 1, 1, 1]);
  e.forceFailure("valve");
  e.serviceTransmission();
  expect(e.state.faults[0].type).toBe("valve");
  expect(e.state.cylinders[0].valve).toBeLessThan(0.2);
  expect(e.state.transmission!.gears).toEqual([1, 1, 1, 1, 1]);
});
it("gearbox leakage conserves oil inventory while its protective film remains transient", () => {
  const e = running();
  e.configure({ gearboxLeak: 1 });
  advance(e, 10);
  expect(e.state.transmission!.oilLevel).toBeLessThan(1.8);
  expect(
    e.state.transmission!.oilLevel + e.state.transmission!.leakedOil,
  ).toBeCloseTo(2, 8);
  expect(e.state.transmission!.film).toBeGreaterThan(0.8);
});
