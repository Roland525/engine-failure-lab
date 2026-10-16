import { describe, expect, it } from "vitest";
import { Engine } from "../src/simulation/engine";
import {
  dashboardState,
  gaugeAngle,
  tachometerScale,
} from "../src/ui/instruments";
import { engineSetup } from "../src/data/engines";

it("marks the Audi bench limiter rather than its rated-power RPM", () => {
  const scale = tachometerScale(engineSetup("audi-ea837"));
  expect(scale.redline).toBe(7000);
  expect(scale.maximum).toBeGreaterThan(scale.redline);
});

describe("instruments reflect actual power and faults", () => {
  it("clamps the needle at dial ends and handles invalid input", () => {
    expect(gaugeAngle(-20, 8000)).toBe(-130);
    expect(gaugeAngle(4000, 8000)).toBe(0);
    expect(gaugeAngle(12000, 8000)).toBe(130);
    expect(gaugeAngle(NaN, 8000)).toBe(-130);
  });
  it("tests lamps with ignition on before starting", () => {
    const s = new Engine().state;
    const lamps = dashboardState(s, true);
    expect(lamps.key).toBe("ON");
    expect(lamps.oil).toBe(true);
    expect(lamps.battery).toBe(true);
    expect(lamps.check).toBe(true);
    expect(dashboardState(s, false).oil).toBe(false);
  });
  it("returns key to ON after release and keeps real faults lit", () => {
    const s = new Engine().state;
    s.status = "CRANKING";
    s.starterEngaged = true;
    s.starterRequested = true;
    expect(dashboardState(s, true).key).toBe("START");
    s.status = "RUNNING";
    s.starterEngaged = false;
    s.starterRequested = false;
    s.oilPressure = 3;
    s.batteryVoltage = 14.1;
    expect(dashboardState(s, true)).toMatchObject({
      key: "ON",
      oil: false,
      battery: false,
      check: false,
    });
    s.headTemp = 150;
    s.coolantTemp = 120;
    s.brake = 1;
    s.cylinders[0].compression = 0.15;
    expect(dashboardState(s, true)).toMatchObject({
      check: true,
      coolant: true,
      brake: true,
    });
  });
  it("moves the held key into START even when battery cannot energize the motor", () => {
    const s = new Engine().state;
    s.batteryVoltage = 0;
    s.starterEngaged = false;
    s.starterRequested = true;
    expect(dashboardState(s, true)).toMatchObject({
      key: "START",
      oil: false,
      battery: false,
      check: false,
    });
  });
  it("illuminates temperature and pressure warnings before damage thresholds", () => {
    const s = new Engine().state;
    s.status = "RUNNING";
    s.oilPressure = 1.15;
    s.rpm = 3000;
    s.headTemp = 125;
    s.coolantTemp = 113;
    expect(dashboardState(s, true)).toMatchObject({ oil: true, coolant: true });
  });
  it("accepts normal hot idle pressure and uses coolant rather than head-metal temperature", () => {
    const s = new Engine().state;
    s.status = "RUNNING";
    s.rpm = 850;
    s.oilPressure = 1.1;
    s.headTemp = 125;
    s.coolantTemp = 95;
    expect(dashboardState(s, true)).toMatchObject({
      oil: false,
      coolant: false,
    });
  });
});
