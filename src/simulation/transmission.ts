import type { EngineState, Setup, TransmissionState } from "../core/types";
import { approach, clamp } from "../core/math";
import { BEARING_HEAT_FLOW } from "./thermal-management";
export const gearRatios = [0, 3.6, 2.15, 1.45, 1.05, 0.82];

/**
 * The temperature at which a gearbox bearing is destroyed.
 *
 * A gearbox runs its bearings in an oil bath, and a dry box runs them
 * metal-to-metal. The gear oil degrades above roughly 190 °C, the cage
 * (polymer or brass) follows it, and the hardened steel of the races loses
 * its temper and spalls. The limit is set above the two wear thresholds the
 * model already uses — 170 °C for the bearing shell and 190 °C for the gear
 * teeth — so both failure paths stay reachable while the temperature itself
 * stays in a range the metal can actually reach.
 */
export const TRANSMISSION_BEARING_TEMPERATURE_LIMIT = 250;
/** Automatic clutch transition, expressed in the existing recorded state. */
export function revMatchTarget(s: EngineState) {
  const ratio =
    gearRatios[s.pendingGear ?? s.gear] * (s.transmission?.finalDrive ?? 4.1);
  if (
    s.speedKph <= 9 ||
    ratio <= 0 ||
    !((s.shiftRemaining ?? 0) > 0 || (s.automaticClutch ?? 0) > 0.025)
  )
    return undefined;
  return (((s.speedKph / 3.6 / 0.31) * 60) / (Math.PI * 2)) * ratio;
}
export function freshTransmission(setup: Setup): TransmissionState {
  const oilLevel = setup.gearboxOil ?? 2;
  const gears = Array(5).fill(1);
  gears[clamp(Math.round(setup.damagedGear ?? 2), 1, 5) - 1] =
    setup.gearCondition ?? 1;
  return {
    oilLevel,
    leakedOil: 0,
    film: oilLevel > 0 ? 0.95 : 0.08,
    bearing: setup.gearboxBearingCondition ?? 1,
    synchronizer: setup.synchronizerCondition ?? 1,
    gears,
    shock: 0,
    bearingTemp: setup.ambient,
    faults: [],
    rating: setup.gearboxRating ?? 320,
    clutchRating: setup.clutchRating ?? 450,
    finalDrive: setup.finalDrive ?? 4.1,
    inputTorque: 0,
    debris: 0,
    fatigue: Array(5).fill(0),
    clutch: 1,
  };
}
export function shiftTransmission(s: EngineState, target: number) {
  const box = s.transmission;
  if (!box) return 0.28;
  const wheelRpm = ((s.speedKph / 3.6 / 0.31) * 60) / (2 * Math.PI);
  const targetRpm = wheelRpm * gearRatios[target] * (box.finalDrive ?? 4.1);
  // Normal RPM differences are the synchronizer's job. A deliberate gear
  // selection demanding an engine overspeed is the damaging mismatch.
  const overspeed = targetRpm - Math.max(8000, s.rpm);
  box.shock = target > 0 ? clamp((overspeed - 1700) / 6000) : 0;
  box.shiftShock = box.shock;
  // Selection wears a synchronizer; severe speed mismatch also stresses teeth.
  if (target > 0 && s.speedKph > 10) {
    const abuse = box.shock ** 2;
    box.synchronizer = clamp(box.synchronizer - abuse * 0.09);
    box.gears[target - 1] = clamp(box.gears[target - 1] - abuse * 0.14);
    box.debris = clamp((box.debris ?? 0) + abuse * 0.025);
  }
  return target === 0 ? 0.16 : 0.28 + (1 - box.synchronizer) * 0.55;
}
export function updateTransmission(s: EngineState, dt: number, leak = 0) {
  const box = s.transmission;
  if (!box) return;
  const loss = Math.min(box.oilLevel, clamp(leak) * 0.03 * dt);
  box.oilLevel -= loss;
  box.leakedOil = (box.leakedOil ?? 0) + loss;
  const rotating = s.rpm > 50 || s.speedKph > 1;
  const supply = clamp(box.oilLevel / 1.4);
  box.film = approach(
    box.film,
    supply,
    supply > box.film ? 1.5 : rotating ? 0.22 : 0.0005,
    dt,
  );
  const contact = (1 - box.film) ** 2 + (box.debris ?? 0) * 0.2;
  const speed = clamp(s.rpm / 6000);
  const load = clamp(Math.abs(s.driveTorque) / 1500);
  const localHeat = rotating
    ? contact * (20 + 35 * speed) + (1 - box.bearing) * 7
    : 0;
  // A bearing without gear oil runs metal-to-metal. The shell does not
  // survive more than its limit, so the temperature settles there instead of
  // running away with the friction heat.
  box.bearingTemp = approach(
    box.bearingTemp,
    Math.min(
      TRANSMISSION_BEARING_TEMPERATURE_LIMIT,
      s.gearboxTemp + localHeat / BEARING_HEAT_FLOW,
    ),
    BEARING_HEAT_FLOW,
    dt,
  );
  if (rotating) {
    box.bearing = clamp(
      box.bearing -
        (contact * (0.012 + speed * 0.025) +
          Math.max(0, box.bearingTemp - 170) * 0.0002) *
          dt,
    );
    if (s.gear > 0) {
      const gear = s.gear - 1;
      const overload = Math.max(
        0,
        Math.abs(box.inputTorque ?? 0) /
          ((box.rating ?? 320) * Math.max(0.12, box.gears[gear])) -
          1,
      );
      const fatigue = (box.fatigue ??= Array(5).fill(0));
      const toothLoss =
        (overload ** 3 * 0.06 +
          (Math.abs(box.inputTorque ?? 0) / (box.rating ?? 320)) * 0.000001) *
        dt;
      fatigue[gear] += toothLoss;
      box.debris = clamp((box.debris ?? 0) + toothLoss * 0.25);
      box.gears[gear] = clamp(
        box.gears[gear] -
          (contact * (0.002 + load * 0.012) +
            Math.max(0, box.bearingTemp - 190) * 0.0001) *
            dt -
          toothLoss,
      );
    }
  }
  box.shock = approach(box.shock, 0, 4, dt);
  box.faults = [];
  if (box.bearing < 0.12) box.faults.push("bearing");
  if (box.synchronizer < 0.12) box.faults.push("selector");
  box.gears.forEach((health, i) => {
    if (health < 0.12) box.faults.push(`gear:${i + 1}`);
  });
}
