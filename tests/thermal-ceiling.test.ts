import { describe, expect, it } from "vitest";
import { Engine } from "../src/simulation/engine";
import { defaultSetup } from "../src/data/catalog";
import { captureFailurePattern } from "../src/simulation/failure-pattern";
import {
  stepThermalManagement,
  BEARING_TEMPERATURE_LIMIT,
  BLOCK_TEMPERATURE_LIMIT,
  COOLANT_BOIL_POINT,
  HEAD_TEMPERATURE_LIMIT,
  OIL_TEMPERATURE_LIMIT,
} from "../src/simulation/thermal-management";

/**
 * The thermal ceilings are the only thing that keeps a dry engine from
 * integrating four-digit temperatures: without them the head, the block, the
 * oil and the bearing channels run away, and a coolant that reaches its
 * boiling point keeps heating instead of boiling off.
 *
 * The limits are imported from the model and never copied here, so the file
 * states one thing: the model's behaviour must match the limits it exports.
 * A refactor that drops a ceiling therefore fails this file instead of
 * passing silently.
 *
 * The physical values behind the constants: coolant 140 °C (the boiling point
 * of a 50/50 glycol mix under the 1.0 bar gauge cap), head 480 °C, block
 * 420 °C, oil 200 °C, bearing 350 °C.
 */

const DT = 1 / 120;

describe("thermal ceilings", () => {
  it("lands the dry channels on their limits and never crosses them", () => {
    // A dry engine: the coolant cannot take the heat away, so the head, the
    // block and the oil run up to the limit of their metal.
    const e = new Engine({ ...defaultSetup, coolant: 0 });
    e.state.coolantLevel = 0;
    e.state.coolantTemp = 100;
    e.state.headTemp = 100;
    e.state.blockTemp = 95;
    e.state.oilTemp = 90;
    let peakHead = 0;
    let peakBlock = 0;
    let peakOil = 0;
    for (let i = 0; i < 900 * 120; i++) {
      stepThermalManagement(e.state, e.setup, 4, 1, DT);
      peakHead = Math.max(peakHead, e.state.headTemp);
      peakBlock = Math.max(peakBlock, e.state.blockTemp);
      peakOil = Math.max(peakOil, e.state.oilTemp);
    }
    // The surplus heat is removed from the channel instead of being stored
    // in it, so the channel approaches its limit and never passes it.
    expect(peakHead).toBeLessThanOrEqual(HEAD_TEMPERATURE_LIMIT);
    expect(peakBlock).toBeLessThanOrEqual(BLOCK_TEMPERATURE_LIMIT);
    expect(peakOil).toBeLessThanOrEqual(OIL_TEMPERATURE_LIMIT);
    expect(e.state.headTemp).toBeCloseTo(HEAD_TEMPERATURE_LIMIT, 0);
    expect(e.state.blockTemp).toBeCloseTo(BLOCK_TEMPERATURE_LIMIT, 0);
    expect(e.state.oilTemp).toBeCloseTo(OIL_TEMPERATURE_LIMIT, 0);
  });

  it("boils the coolant off instead of heating it past its boiling point", () => {
    const e = new Engine({ ...defaultSetup, thermostat: 2 });
    e.state.coolantLevel = 100;
    e.state.coolantTemp = 100;
    e.state.headTemp = 200;
    const before = e.state.coolantLevel ?? 0;
    for (let i = 0; i < 120 * 120; i++)
      stepThermalManagement(e.state, e.setup, 6, 1, DT);
    // The liquid coolant cannot take more heat: the surplus is latent heat,
    // the temperature stops at the boiling point and the vapour leaves the
    // circuit as the inventory drops.
    expect(e.state.coolantTemp).toBeLessThanOrEqual(COOLANT_BOIL_POINT);
    expect(e.state.coolantTemp).toBeGreaterThan(COOLANT_BOIL_POINT - 1);
    expect(before - (e.state.coolantLevel ?? 0)).toBeGreaterThan(1);
  });

  it("keeps the bearing on its limit and still fails the bearing", () => {
    const e = new Engine({ ...defaultSetup, oil: 0 });
    e.ignition = true;
    e.starter = true;
    let peakBearing = 0;
    let failure: string | undefined;
    for (let i = 0; i < 60 * 120; i++) {
      // Under load the shell runs metal-to-metal and the friction heat is at
      // its worst, which is where the limit has to hold.
      e.throttle = 0.7;
      e.step(DT);
      peakBearing = Math.max(peakBearing, e.state.cylinders[0].bearingTemp ?? 0);
      if (e.state.failure && !failure) failure = e.state.failure.type;
    }
    // A bearing without an oil film runs metal-to-metal; the shell does not
    // survive more than its melting limit.
    expect(peakBearing).toBeLessThanOrEqual(BEARING_TEMPERATURE_LIMIT);
    // The cap must not silence the failure it is supposed to precede.
    expect(failure).toBe("bearing");
  });

  it("keeps the gasket, coolant and bearing failure thresholds reachable", () => {
    // The head gasket warps above its threshold and blows out below it.
    const hot = new Engine().state;
    hot.headTemp = 200;
    expect(captureFailurePattern(hot, "gasket", 0, 1).mechanism).toBe(
      "gasket-warp",
    );
    const warm = new Engine().state;
    warm.headTemp = 140;
    expect(captureFailurePattern(warm, "gasket", 0, 1).mechanism).toBe(
      "gasket-blowout",
    );
    // A bearing past its threshold wipes instead of only fatiguing.
    const bearing = new Engine().state;
    bearing.cylinders[0].bearingTemp = 180;
    expect(captureFailurePattern(bearing, "bearing", 0, 1).mechanism).toBe(
      "bearing-wipe",
    );
    // The coolant overheat warning still fires above the coolant threshold.
    const e = new Engine();
    e.state.coolantTemp = 115;
    e.step(DT);
    expect(e.state.warnings).toContain("HEAD OVERHEATING");
  });
});
