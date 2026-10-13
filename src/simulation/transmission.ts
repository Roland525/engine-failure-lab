import type { EngineState, Setup, TransmissionState } from "../core/types";
import { approach, clamp } from "../core/math";
export const gearRatios = [0, 3.6, 2.15, 1.45, 1.05, 0.82];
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
  };
}
export function shiftTransmission(s: EngineState, target: number) {
  const box = s.transmission;
  if (!box) return 0.28;
  const wheelRpm = ((s.speedKph / 3.6 / 0.31) * 60) / (2 * Math.PI);
  const mismatch = Math.abs(s.rpm - wheelRpm * gearRatios[target] * 4.1);
  box.shock = target > 0 ? clamp((mismatch - 1700) / 6000) : 0;
  // Selection wears a synchronizer; severe speed mismatch also stresses teeth.
  if (target > 0 && s.speedKph > 10) {
    box.synchronizer = clamp(box.synchronizer - box.shock * 0.035);
    box.gears[target - 1] = clamp(box.gears[target - 1] - box.shock * 0.055);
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
  const contact = (1 - box.film) ** 2;
  const speed = clamp(s.rpm / 6000);
  const load = clamp(Math.abs(s.driveTorque) / 1500);
  box.bearingTemp +=
    ((rotating ? contact * (20 + 35 * speed) + (1 - box.bearing) * 7 : 0) -
      (box.bearingTemp - s.gearboxTemp) * 0.06) *
    dt;
  if (rotating) {
    box.bearing = clamp(
      box.bearing -
        (contact * (0.012 + speed * 0.025) +
          Math.max(0, box.bearingTemp - 170) * 0.0002) *
          dt,
    );
    if (s.gear > 0) {
      const gear = s.gear - 1;
      box.gears[gear] = clamp(
        box.gears[gear] -
          (contact * (0.002 + load * 0.012) +
            Math.max(0, box.bearingTemp - 190) * 0.0001) *
            dt,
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
