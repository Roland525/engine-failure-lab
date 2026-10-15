import type { EngineState } from "../core/types";
import { gearRatios } from "./transmission";

/** Kinematic ratio from the actual selected gear, final drive and wheel radius. */
export function engineRpmPerKph(s: EngineState) {
  return (
    (gearRatios[s.gear] * (s.transmission?.finalDrive ?? 4.1) * 60) /
    (3.6 * 0.31 * Math.PI * 2)
  );
}

export function driveCoupling(s: EngineState) {
  const wheelShaftRpm = s.speedKph * engineRpmPerKph(s);
  const slipRpm = s.rpm - wheelShaftRpm;
  const failed =
    s.gear > 0 &&
    ((s.transmission?.gears[s.gear - 1] ?? 1) < 0.12 ||
      (s.transmission?.bearing ?? 1) < 0.12);
  const kind =
    s.gear === 0
      ? "neutral"
      : failed
        ? "failed"
        : (s.shiftRemaining ?? 0) > 0
          ? "shifting"
          : s.clutch >= 0.95
            ? "open"
            : Math.abs(slipRpm) <= 25
              ? "locked"
              : (s.automaticClutch ?? 0) > 0.025 ||
                  s.speedKph < 9 ||
                  s.clutch > 0.2
                ? "engaging"
                : "slipping";
  return { kind, slipRpm, wheelShaftRpm, rpmPerKph: engineRpmPerKph(s) };
}
