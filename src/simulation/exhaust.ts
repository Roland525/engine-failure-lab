import type { EngineState, Setup, ExhaustState, Impact } from "../core/types";
import { getEngineSpec } from "../data/engines";
import { approach, clamp } from "../core/math";

export const freshExhaust = (): ExhaustState => ({
  outletFraction: 1,
  flow: 0,
  fuel: 0,
  steam: 0,
  oil: 0,
  soot: 0,
  condensation: 0,
  oilBurned: 0,
  coolantBurned: 0,
  afterfireSequence: 0,
  afterfireTime: -10,
  afterfireStrength: 0,
});

/** Union repeated contacts at the same rupture; renderers use these exact recorded mouths. */
export function exhaustLeakSources(impacts: Impact[] = []) {
  const holes: Impact[] = [];
  for (let i = impacts.length - 1; i >= 0; i--) {
    const hit = impacts[i];
    if (hit.target !== "exhaust" || !hit.crack) continue;
    if (
      !holes.some(
        (h) =>
          h.mesh === hit.mesh &&
          Math.hypot(...h.point.map((n, j) => n - hit.point[j])) <
            Math.max(h.radius, hit.radius),
      )
    )
      holes.push(hit);
  }
  return holes;
}
export const ignitionEfficiency = (c: Setup) =>
  clamp(
    1 -
      Math.max(0, 12 - (c.ignitionTiming ?? 12)) * 0.018 -
      Math.max(0, (c.ignitionTiming ?? 12) - 18) * 0.008,
    0.45,
    1,
  );
const variation = (seed: number, cycle: number) => {
  let hash = Math.imul(seed ^ cycle, 0x45d9f3b);
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296;
};

/** One simulation-owned exhaust path; renderers and audio only consume it. */
export function stepExhaust(
  s: EngineState,
  c: Setup,
  ignition: boolean,
  previousCycle: number,
  seed: number,
  dt: number,
) {
  const x = (s.exhaust ??= freshExhaust());
  x.outletFraction =
    1 -
    clamp(
      exhaustLeakSources(s.impacts).reduce(
        (sum, h) => sum + 0.22 + h.depth * 3,
        0,
      ),
      0,
      0.9,
    );
  const running = s.status === "RUNNING" && !s.seized;
  const pumping = running
    ? clamp(s.rpm / 4500) * (0.25 + clamp(s.throttlePlate ?? s.throttle) * 0.75)
    : 0;
  const combustion =
    s.cylinders.reduce(
      (sum, cylinder) =>
        sum + (cylinder.combustion ?? 0) * cylinder.compression,
      0,
    ) / s.cylinders.length;
  const injected = running && ignition && !s.fuelCut;
  const retard = clamp((12 - (c.ignitionTiming ?? 12)) / 22);
  const rich = clamp((11.8 - c.afr) / 2);
  const missing = injected ? 1 - combustion : 0;
  const onLift = running && c.overrunFuel && s.throttle < 0.015 && s.rpm > 1800;
  const unburned = injected
    ? pumping *
      (missing * 0.8 + rich * 0.14 + retard * 0.3 + (onLift ? 0.3 : 0))
    : 0;
  x.fuel = clamp(x.fuel + (unburned - x.fuel * (0.45 + pumping * 0.9)) * dt);

  const gasket = clamp((0.8 - s.health.headGasket) / 0.65);
  const rings =
    s.cylinders.reduce(
      (sum, cylinder) => sum + clamp((0.65 - cylinder.piston) / 0.5),
      0,
    ) / s.cylinders.length;
  const turboFault = s.faults.some(
    (f) => f.damage?.mechanism === "turbo-bearing-rub",
  );
  const turboLeak =
    getEngineSpec(s.engineId).induction !== "turbo"
      ? 0
      : clamp((c.turboOilLeak ?? 0) + (turboFault ? 0.7 : 0));
  const oilLoss = Math.min(
    s.oilLevel,
    running ? (turboLeak * 0.0035 + rings * 0.0018) * pumping * dt : 0,
  );
  const coolantLoss = Math.min(
    s.coolantLevel ?? c.coolant,
    running ? gasket * pumping * 0.22 * dt : 0,
  );
  s.oilLevel -= oilLoss;
  s.coolantLevel = Math.max(0, (s.coolantLevel ?? c.coolant) - coolantLoss);
  x.oilBurned += oilLoss;
  x.coolantBurned += coolantLoss;
  x.flow = approach(x.flow, pumping, 3, dt);
  x.oil = approach(x.oil, oilLoss > 0 ? clamp(oilLoss / dt / 0.002) : 0, 3, dt);
  x.steam = approach(
    x.steam,
    coolantLoss > 0 ? clamp(coolantLoss / dt / 0.1) : 0,
    3,
    dt,
  );
  x.soot = approach(x.soot, injected ? rich * combustion * pumping : 0, 3, dt);
  const cold = clamp((65 - s.exhaustTemp) / 60) * clamp((30 - c.ambient) / 40);
  x.condensation = approach(
    x.condensation,
    running ? cold * combustion * pumping * 0.6 : 0,
    2,
    dt,
  );

  const cycle = s.crankCycles ?? 0;
  const hot = (s.exhaustGasTemp ?? s.exhaustTemp) > 430 || s.exhaustTemp > 280;
  if (
    hot &&
    !s.seized &&
    x.fuel > 0.095 &&
    s.time - x.afterfireTime > 0.16 &&
    cycle > previousCycle &&
    variation(seed, cycle) > 0.35
  ) {
    x.afterfireSequence++;
    x.afterfireTime = s.time;
    x.afterfireStrength = clamp(0.2 + x.fuel * 1.8 + retard * 0.2);
    x.fuel *= 0.32;
    s.exhaustGasTemp =
      (s.exhaustGasTemp ?? s.exhaustTemp) + x.afterfireStrength * 8;
  }
}
