import type { EngineState, Setup } from "../core/types";
import { clamp } from "../core/math";

/** Consequences reconstructed from the same recorded surface damage as the renderer. */
export function accessoryCondition(
  s: EngineState,
  target: "starter" | "battery" | "intake" | "exhaust",
) {
  let loss = 0;
  for (const hit of s.impacts ?? []) {
    if (hit.target !== target) continue;
    if (target === "battery") loss += hit.crack ? 1 : hit.depth / 0.18;
    else if (target === "intake") loss += hit.crack ? 0.8 : hit.depth / 0.6;
    else if (target === "exhaust")
      loss += hit.depth / 0.32; // Dented passages restrict flow; a crack is not a plugged outlet.
    else loss += hit.depth / 0.04 + (hit.crack ? 0.4 : 0);
  }
  return clamp(1 - loss);
}

/** Recorded physical impacts remain the single source of accessory damage. */
export function alternatorCondition(s: EngineState) {
  let damage = 0;
  for (const hit of s.impacts ?? []) {
    if (hit.target !== "alternator") continue;
    // A yielded housing can misalign the rotor; a cracked winding loses output.
    // Non-yielding taps do not damage the electrical circuit.
    damage += hit.depth / 0.024 + (hit.crack ? 0.35 : 0);
  }
  return clamp(1 - damage);
}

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
  const connected =
    c.batteryConnected !== false && accessoryCondition(s, "battery") > 0;
  const running = s.status === "RUNNING";
  const available = clamp(charge / 55);
  const starterCondition = accessoryCondition(s, "starter");
  const energized =
    connected &&
    charge > 0.3 &&
    ignition &&
    starter &&
    s.status !== "RUNNING" &&
    starterCondition > 0;
  const current = energized
    ? (s.seized ? 430 : 180 + clamp(cold, 0, 3) * 65) * available
    : 0;
  const openVoltage = 10.8 + (charge / 100) * 1.8;
  // ECU/ignition, fuel pump and firing/injection demand, plus the existing fan.
  // Pedal position alone is not an electrical load; shaft speed and actual
  // firing/fuel-cut state determine the variable portion.
  const firingLoad =
    running && !s.fuelCut
      ? clamp(s.rpm / 6000) * (4 + clamp(s.throttlePlate ?? s.throttle) * 4)
      : 0;
  const consumers = connected
    ? (ignition ? 8 : 0) +
      (running && ignition ? 6 + firingLoad : 0) +
      s.fanSpeed * 18
    : 0;
  const outputCapacity =
    connected && running && c.alternator !== false
      ? 70 * clamp(s.rpm / 1500) * alternatorCondition(s)
      : 0;
  const requestedCharge = Math.min(24, Math.max(0, 100 - charge) * 2);
  const output = Math.min(outputCapacity, consumers + requestedCharge);
  const batteryCurrent = output - consumers - current;
  const regulated = outputCapacity > 0 && output >= consumers;
  s.starterCurrent = current;
  s.starterEngaged = energized;
  s.electricalLoad = consumers + current;
  s.alternatorCurrent = output;
  s.batteryCurrent = batteryCurrent;
  s.batteryVoltage = connected
    ? regulated
      ? 14.2
      : charge <= 0.3 && batteryCurrent < 0
        ? 0
        : Math.max(
            0,
            openVoltage -
              Math.max(0, -batteryCurrent) * (0.011 + (1 - available) * 0.025),
          )
    : 0;
  // 55Ah = 198000 A·s; integrate percent without speeding up the battery clock.
  s.batteryCharge = clamp(charge + (batteryCurrent * dt) / (55 * 36), 0, 100);
  return energized
    ? available * clamp((s.batteryVoltage - 6) / 4.5) * starterCondition
    : 0;
}
