import { describe, expect, it } from "vitest";
import { Engine } from "../src/simulation/engine";
import { defaultSetup } from "../src/data/catalog";
import {
  updateTransmission,
  TRANSMISSION_BEARING_TEMPERATURE_LIMIT,
} from "../src/simulation/transmission";

/**
 * A gearbox bearing without oil runs metal-to-metal, and the model's friction
 * heat is large enough to push the shell far past anything the metal can
 * survive. The limit is imported from the transmission module, never copied
 * here, so this file states one thing: the reported temperature must stay on
 * the limit the model exports.
 *
 * The limit sits above the two wear thresholds the model already uses, so
 * both gearbox failure paths — the bearing shell and the gear teeth — must
 * still fire on a dry gearbox.
 */

const DT = 1 / 120;

/**
 * A dry gearbox with a slipping clutch: the worst case for a bearing. The
 * transmission is stepped directly, the way the coordinator steps it.
 */
function dryGearbox(seconds: number) {
  const e = new Engine({ ...defaultSetup, gearboxOil: 0 });
  e.state.status = "RUNNING";
  e.state.rpm = 6000;
  e.state.gear = 1;
  const box = e.state.transmission!;
  box.oilLevel = 0;
  box.film = 0;
  box.bearing = 1;
  box.gears = box.gears.map(() => 1);
  e.state.gearboxTemp = 90;
  let peak = 0;
  let bearingFault = -1;
  let gearFault = -1;
  for (let i = 0; i < seconds * 120; i++) {
    e.state.rpm = 6000;
    e.state.gearboxTemp = 90;
    updateTransmission(e.state, DT, 0);
    peak = Math.max(peak, box.bearingTemp);
    if (bearingFault < 0 && box.faults.includes("bearing"))
      bearingFault = i * DT;
    if (
      gearFault < 0 &&
      box.faults.some((fault) => fault.startsWith("gear:"))
    )
      gearFault = i * DT;
  }
  return { peak, bearingFault, gearFault };
}

describe("transmission bearing ceiling", () => {
  it("keeps a dry gearbox on its shell limit instead of four digits", () => {
    const { peak } = dryGearbox(240);
    // The surplus friction heat is removed from the bearing instead of being
    // stored in it, so the temperature settles on the limit and never passes
    // it - and never reaches the four digits the uncapped channel produced.
    expect(peak).toBeLessThanOrEqual(TRANSMISSION_BEARING_TEMPERATURE_LIMIT);
    expect(peak).toBeLessThan(1000);
    expect(peak).toBeGreaterThan(TRANSMISSION_BEARING_TEMPERATURE_LIMIT - 10);
  });

  it("still fails the gearbox bearing and the gear teeth", () => {
    const { bearingFault, gearFault } = dryGearbox(240);
    // The limit is above both wear thresholds, so a dry gearbox still loses
    // its bearing shell and its gear teeth instead of running on forever.
    expect(bearingFault).toBeGreaterThan(0);
    expect(bearingFault).toBeLessThan(60);
    expect(gearFault).toBeGreaterThan(0);
    expect(gearFault).toBeLessThan(240);
  });
});
