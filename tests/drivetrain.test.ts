import { describe, expect, it } from "vitest";
import { Engine } from "../src/simulation/engine";
import { History } from "../src/core/history";

it("retains complete crank cycles so neutral gears do not jump at phase wrap", () => {
  const e = new Engine();
  e.ignition = true;
  e.state.status = "RUNNING";
  e.state.rpm = 850;
  const history = new History();
  let previous = 0,
    wraps = 0;
  for (let tick = 0; tick < 360; tick++) {
    const previousPhase = e.state.angle;
    e.step(1 / 120);
    const shaft = e.state.angle + (e.state.crankCycles ?? 0) * Math.PI * 4;
    expect(shaft - previous).toBeCloseTo(
      ((e.state.rpm / 60) * Math.PI * 2) / 120,
      9,
    );
    if (e.state.angle < previousPhase) wraps++;
    previous = shaft;
    history.record(e.state);
  }
  expect(wraps).toBeGreaterThan(10);
  history.record(e.state, true);
  expect(history.at(1).crankCycles).toBe(e.state.crankCycles);
  e.repair();
  expect(e.state.crankCycles).toBe(0);
});
import { defaultSetup } from "../src/data/catalog";

function advance(e: Engine, seconds: number) {
  for (let i = 0; i < seconds * 120; i++) e.step(1 / 120);
}
function running() {
  const e = new Engine();
  e.ignition = true;
  e.state.status = "RUNNING";
  e.state.rpm = 1500;
  e.throttle = 0.65;
  return e;
}
describe("manual five-speed drivetrain", () => {
  it("neutral and a disengaged clutch isolate the wheels from engine torque", () => {
    const neutral = running(),
      open = running();
    open.setGear(1);
    open.clutch = 1;
    advance(neutral, 8);
    advance(open, 8);
    expect(neutral.state.speedKph).toBe(0);
    expect(open.state.speedKph).toBe(0);
    expect(neutral.state.driveTorque).toBe(0);
    expect(open.state.driveTorque).toBe(0);
    expect(open.state.rpm).toBeCloseTo(neutral.state.rpm, 4);
  });
  it("first gear accelerates, an upshift drops RPM, and braking decelerates", () => {
    const e = running();
    e.setGear(1);
    advance(e, 10);
    expect(e.state.speedKph).toBeGreaterThan(25);
    expect(e.state.driveTorque).toBeGreaterThan(0);
    const rpm = e.state.rpm;
    e.clutch = 1;
    e.setGear(2);
    advance(e, 0.3);
    e.clutch = 0;
    advance(e, 0.6);
    expect(e.state.rpm).toBeLessThan(rpm * 0.9);
    const speed = e.state.speedKph;
    e.clutch = 1;
    e.brake = 0.8;
    advance(e, 3);
    expect(e.state.speedKph).toBeLessThan(speed - 15);
    expect(e.state.clutch).toBe(1);
    expect(e.state.brake).toBe(0.8);
  });
  it("an unsafe downshift mechanically overrevs despite the fuel limiter", () => {
    const e = running();
    e.throttle = 0;
    e.state.speedKph = 130;
    e.state.rpm = 3000;
    e.clutch = 1;
    e.setGear(1);
    advance(e, 0.3);
    e.clutch = 0;
    advance(e, 2);
    expect(e.state.peakRpm).toBeGreaterThan(9500);
    expect(Math.min(...e.state.cylinders.map((c) => c.valve))).toBeLessThan(
      0.99,
    );
  });
  it("clutch slip heats the gearbox while neutral stays near ambient", () => {
    const driving = running(),
      neutral = running();
    driving.setGear(1);
    advance(driving, 5);
    driving.clutch = 0.5;
    driving.brake = 0.6;
    advance(driving, 15);
    advance(neutral, 15);
    expect(driving.state.gearboxTemp).toBeGreaterThan(
      neutral.state.gearboxTemp + 5,
    );
    expect(driving.state.drivelineAngle).toBeGreaterThan(0);
  });
  it("repair returns live drivetrain controls to neutral without adding them to Setup", () => {
    const e = running();
    e.setGear(3);
    e.clutch = 1;
    e.brake = 1;
    e.repair();
    expect(e.state.gear).toBe(0);
    expect(e.state.speedKph).toBe(0);
    expect(e.clutch + e.brake).toBe(0);
    expect(e.setup).toEqual(defaultSetup);
  });
});
