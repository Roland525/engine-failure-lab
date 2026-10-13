import type { EngineState, Impact, Strike, FailureType } from "../core/types";
import { clamp } from "../core/math";

export const impactNames: Record<Strike["target"], string> = {
  oil: "Картер",
  coolant: "Радиатор / охлаждение",
  block: "Блок цилиндров",
  head: "Головка / крышка",
  turbo: "Турбина",
  gearbox: "Корпус КПП",
  piston: "Поршень",
  rod: "Шатун",
  bearing: "Подшипник",
  valve: "Клапан",
  other: "Навесная деталь",
  gear: "Шестерня КПП",
  clutch: "Сцепление",
};

/** Calibrated local plasticity, not a finite-element fracture solver. */
export function applyStrike(
  s: EngineState,
  strike: Strike,
): { impact: Impact; failure?: FailureType } | undefined {
  if (
    !Object.hasOwn(impactNames, strike.target) ||
    !Number.isInteger(strike.mesh) ||
    strike.mesh < 0 ||
    strike.mesh > 10000 ||
    !Number.isInteger(strike.cylinder) ||
    strike.cylinder < -1 ||
    strike.cylinder > 3 ||
    !Number.isFinite(strike.energy) ||
    strike.energy < 1 ||
    strike.energy > 200 ||
    (strike.target === "gear" &&
      (!Number.isInteger(strike.gear) ||
        (strike.gear ?? 0) < 1 ||
        (strike.gear ?? 0) > 5)) ||
    strike.point.length !== 3 ||
    strike.normal.length !== 3 ||
    ![...strike.point, ...strike.normal].every(Number.isFinite) ||
    Math.hypot(...strike.normal) < 0.1 ||
    (s.impacts?.length ?? 0) >= 64
  )
    return;
  const thin = strike.target === "oil" || strike.target === "coolant";
  const cast = ["block", "head", "turbo", "gearbox"].includes(strike.target);
  const yieldEnergy = thin ? 6 : cast ? 35 : 22;
  const damage =
    Math.max(0, strike.energy - yieldEnergy) / (thin ? 140 : cast ? 440 : 220);
  const previous = (s.impacts ?? []).filter(
    (i) =>
      i.mesh === strike.mesh &&
      Math.hypot(...i.point.map((n, j) => n - strike.point[j])) < 0.25,
  );
  const cumulative = previous.reduce((sum, i) => sum + i.energy, strike.energy);
  const crack = cumulative > (thin ? 95 : cast ? 260 : 190);
  const normalLength = Math.hypot(...strike.normal);
  const impact: Impact = {
    ...structuredClone(strike),
    normal: strike.normal.map((n) => n / normalLength) as Strike["normal"],
    id: (s.impactSequence ?? s.impacts?.at(-1)?.id ?? 0) + 1,
    time: s.time,
    depth: Math.min(thin ? 0.12 : 0.045, damage * (thin ? 0.13 : 0.08)),
    radius: 0.09 + Math.sqrt(strike.energy / 200) * 0.13,
    crack,
  };
  (s.impacts ??= []).push(impact);
  s.impactSequence = impact.id;
  const leaks = (s.impactLeaks ??= { oil: 0, coolant: 0, gearbox: 0 });
  let failure: FailureType | undefined;
  const c = s.cylinders[Math.max(0, strike.cylinder)];
  switch (strike.target) {
    case "oil":
      s.health.oilPump = clamp(s.health.oilPump - damage * 0.35);
      if (crack) leaks.oil = clamp(leaks.oil + damage);
      break;
    case "coolant":
      s.health.cooling = clamp(s.health.cooling - damage * 0.45);
      if (crack) leaks.coolant = clamp(leaks.coolant + damage);
      break;
    case "gearbox":
      if (s.transmission) {
        s.transmission.bearing = clamp(s.transmission.bearing - damage * 0.65);
        s.transmission.synchronizer = clamp(
          s.transmission.synchronizer - damage * 0.3,
        );
        s.transmission.debris = clamp(
          (s.transmission.debris ?? 0) + (crack ? damage * 0.3 : 0),
        );
      }
      if (crack) leaks.gearbox = clamp(leaks.gearbox + damage);
      break;
    case "gear":
      if (s.transmission && strike.gear) {
        s.transmission.gears[strike.gear - 1] = clamp(
          s.transmission.gears[strike.gear - 1] - damage,
        );
        s.transmission.debris = clamp(
          (s.transmission.debris ?? 0) + damage * 0.12,
        );
      }
      break;
    case "clutch":
      if (s.transmission)
        s.transmission.clutch = clamp((s.transmission.clutch ?? 1) - damage);
      break;
    case "head":
    case "block":
      if (crack) {
        leaks.oil = clamp(leaks.oil + damage * 0.6);
        if (strike.target === "block")
          leaks.coolant = clamp(leaks.coolant + damage * 0.5);
        s.health.headGasket = clamp(s.health.headGasket - damage);
        if (s.health.headGasket < 0.15) failure = "gasket";
      }
      break;
    case "turbo":
      s.health.turbo = clamp(s.health.turbo - damage);
      if (s.health.turbo < 0.15) failure = "turbo";
      break;
    case "piston":
    case "rod":
    case "bearing":
    case "valve":
      c[strike.target] = clamp(c[strike.target] - damage);
      if (c[strike.target] < 0.15) failure = strike.target;
      break;
  }
  return { impact, failure };
}
