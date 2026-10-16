import type { EngineState } from "../core/types";
import { clamp } from "../core/math";

/** Derived from recorded belt impacts; no independent cosmetic health. */
export function superchargerDrive(s: EngineState) {
  let loss = 0;
  for (const hit of s.impacts ?? []) {
    if (hit.target !== "supercharger-belt") continue;
    loss += hit.crack ? 1 : hit.depth / 0.025;
  }
  return clamp(1 - loss);
}

/** Calibrated crank torque loss (Nm), including unloaded recirculation drag. */
export function compressorDriveTorque(
  rpm: number,
  boost: number,
  drive: number,
) {
  return (2 + Math.max(0, rpm) * 0.0005 + Math.max(0, boost) * 16) * drive;
}
