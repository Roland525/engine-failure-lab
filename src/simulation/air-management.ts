import type { EngineState, Setup } from "../core/types";
import { approach, clamp } from "../core/math";
/** Calibrated generic 2L SI air charge/idle controller; pedal requests air, not RPM. */
export function stepAirManagement(
  s: EngineState,
  c: Setup,
  pedal: number,
  combustion: number,
  dt: number,
) {
  const running = s.status === "RUNNING";
  const cold = clamp((65 - s.coolantTemp) / 65);
  s.idleTargetRpm = 850 + cold * 420;
  const curve =
    s.rpm < 1800
      ? 0.76 + (s.rpm / 1800) * 0.18
      : s.rpm < 4500
        ? 0.98
        : Math.max(0.12, 0.98 - (s.rpm - 4500) / 9500);
  const capacity = 230 * curve * (1 + s.boost * 0.75);
  const dyno = c.load * (10 + Math.pow(Math.max(0, s.rpm) / 7000, 1.5) * 190);
  // Preserve the calibrated healthy-engine load. A generator that cannot
  // supply consumers loses its electrical contribution to shaft resistance.
  const supplied =
    s.alternatorCurrent === undefined
      ? c.alternator !== false
        ? 1
        : 0
      : clamp(s.alternatorCurrent / Math.max(0.1, s.electricalLoad ?? 0));
  const accessory = 1 + supplied * (3 + (s.fanSpeed ?? 0) * 3);
  const error = s.idleTargetRpm - s.rpm;
  s.idleIntegrator =
    pedal < 0.025 && running
      ? clamp((s.idleIntegrator ?? 0) + error * 0.025 * dt, -30, 70)
      : approach(s.idleIntegrator ?? 0, 0, 2, dt);
  const idleAir = running
    ? clamp(
        (s.friction +
          dyno +
          accessory +
          17 +
          error * 0.045 +
          (s.idleIntegrator ?? 0)) /
          capacity,
        0.025,
        0.78,
      )
    : 0;
  // Bypass air remains available at light pedal input. The pedal opens the
  // remaining air range continuously instead of creating an idle dead zone.
  const airRequest = idleAir + (1 - idleAir) * pedal;
  const plateTarget = clamp(airRequest) ** 2;
  s.throttlePlate = approach(s.throttlePlate ?? 0, plateTarget, 12, dt);
  const restriction =
    clamp(c.airFilterRestriction ?? 0) *
    Math.pow(clamp(s.rpm / 6000), 2) *
    48 *
    Math.sqrt(s.throttlePlate);
  const pressureTarget =
    s.rpm < 30
      ? 101
      : Math.max(
          28,
          28 + 73 * Math.sqrt(s.throttlePlate) + s.boost * 100 - restriction,
        );
  s.manifoldPressureKpa = approach(
    s.manifoldPressureKpa ?? 101,
    pressureTarget,
    9,
    dt,
  );
  const charge = clamp((s.manifoldPressureKpa - 28) / (73 + s.boost * 100));
  const pumping =
    (Math.max(0, 101 - s.manifoldPressureKpa) / 101) *
    18 *
    (0.5 + s.rpm / 4000);
  return {
    indicated: running ? capacity * charge * combustion : 0,
    dyno,
    accessory,
    pumping,
  };
}
