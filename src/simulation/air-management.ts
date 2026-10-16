import type { EngineState, Setup } from "../core/types";
import { approach, clamp } from "../core/math";
import { getEngineSpec } from "../data/engines";
import { compressorDriveTorque, superchargerDrive } from "./supercharger";

/** Calibrated full-load brake torque, interpolated between factory anchor points. */
function s85Torque(rpm: number) {
  const points = [
    [0, 180],
    [850, 280],
    [2000, 390],
    // BMW UK M5 press kit, 16 May 2005: 450 Nm available at 3500 rpm.
    [3500, 450],
    [5000, 500],
    [6100, 520],
    [7750, (373 * 9549) / 7750],
    [8250, 420],
    [10000, 160],
    [15000, 0],
  ];
  for (let i = 1; i < points.length; i++) {
    if (rpm <= points[i][0]) {
      const [a, torqueA] = points[i - 1],
        [b, torqueB] = points[i];
      return torqueA + (torqueB - torqueA) * clamp((rpm - a) / (b - a));
    }
  }
  return 0;
}
/** A7 factory anchors; intermediate/lower-speed torque is laboratory interpolation. */
function ea837Torque(rpm: number) {
  if (rpm >= 5250 && rpm <= 6500) return (220 * 9549) / rpm;
  const points = [
    [0, 150],
    [850, 220],
    [1600, 360],
    [2900, 440],
    [4500, 440],
    [5250, (220 * 9549) / 5250],
    [6500, (220 * 9549) / 6500],
    [7000, 280],
    [9000, 100],
    [12000, 0],
  ];
  for (let i = 1; i < points.length; i++) {
    if (rpm <= points[i][0]) {
      const [a, ta] = points[i - 1],
        [b, tb] = points[i];
      return ta + (tb - ta) * clamp((rpm - a) / (b - a));
    }
  }
  return 0;
}
/** Calibrated generic 2L SI air charge/idle controller; pedal requests air, not RPM. */
export function stepAirManagement(
  s: EngineState,
  c: Setup,
  pedal: number,
  combustion: number,
  dt: number,
) {
  const running = s.status === "RUNNING";
  const spec = getEngineSpec(s.engineId);
  const displacement = spec.displacementLiters / 2;
  const cold = clamp((65 - s.coolantTemp) / 65);
  s.idleTargetRpm = spec.idleRpm + cold * 420;
  const curve =
    s.rpm < 1800
      ? 0.76 + (s.rpm / 1800) * 0.18
      : s.rpm < 4500
        ? 0.98
        : Math.max(0.12, 0.98 - (s.rpm - 4500) / 9500);
  const dyno =
    c.load *
    (10 + Math.pow(Math.max(0, s.rpm) / spec.redline, 1.5) * 190) *
    spec.dynoScale;
  // Preserve the calibrated healthy-engine load. A generator that cannot
  // supply consumers loses its electrical contribution to shaft resistance.
  const supplied =
    s.alternatorCurrent === undefined
      ? c.alternator !== false
        ? 1
        : 0
      : clamp(s.alternatorCurrent / Math.max(0.1, s.electricalLoad ?? 0));
  const compressor =
    spec.induction === "supercharger"
      ? compressorDriveTorque(s.rpm, s.boost, superchargerDrive(s))
      : 0;
  const accessory = 1 + supplied * (3 + (s.fanSpeed ?? 0) * 3) + compressor;
  // Factory torque is brake torque. Reconstruct indicated torque by adding the
  // healthy operating-temperature losses before air and cylinder health attenuate it.
  const capacity =
    spec.induction === "supercharger"
      ? (ea837Torque(s.rpm) +
          (17 + s.rpm * 0.0018 + s.rpm * s.rpm * 0.00000032) *
            spec.frictionScale +
          4 +
          compressorDriveTorque(s.rpm, 0.8, 1)) *
        ((1 + s.boost) / 1.8)
      : spec.naturallyAspirated
        ? s85Torque(s.rpm) +
          (17 + s.rpm * 0.0018 + s.rpm * s.rpm * 0.00000032) * 1.55 +
          4
        : 230 * curve * (1 + s.boost * 0.75);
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
    displacement *
    (0.5 + s.rpm / 4000);
  return {
    indicated: running ? capacity * charge * combustion : 0,
    dyno,
    accessory,
    pumping,
  };
}
