import type { EngineState, Setup } from "../core/types";
import { clamp } from "../core/math";

/** Calibrated 55Ah lead-acid battery and starter; not a vehicle service specification. */
export function stepElectrical(
  s: EngineState,
  c: Setup,
  ignition: boolean,
  starter: boolean,
  cold: number,
  dt: number,
) {
  const charge = clamp(s.batteryCharge ?? c.batteryCharge ?? 100, 0, 100);
  const connected = c.batteryConnected !== false;
  const charging =
    connected && s.status === "RUNNING" && c.alternator !== false;
  const available = clamp(charge / 55);
  const energized =
    connected && charge > 0.3 && ignition && starter && s.status !== "RUNNING";
  const current = energized
    ? (s.seized ? 430 : 180 + clamp(cold, 0, 3) * 65) * available
    : 0;
  const openVoltage = 10.8 + (charge / 100) * 1.8;
  s.starterCurrent = current;
  s.starterEngaged = energized;
  s.batteryVoltage = connected
    ? charging
      ? 14.2
      : Math.max(0, openVoltage - current * (0.011 + (1 - available) * 0.025))
    : 0;
  // Alternator reserve charges at 24A; an energized ignition consumes 8A.
  s.batteryCharge = clamp(
    charge +
      (((charging ? 24 : 0) -
        current -
        (connected && ignition ? 8 : 0) -
        (connected ? s.fanSpeed * 18 : 0)) *
        dt) /
        (55 * 36),
    0,
    100,
  );
  return energized ? available * clamp((s.batteryVoltage - 6) / 4.5) : 0;
}
