import type { EngineState, Impact, Strike, FailureType } from "../core/types";
import { getEngineSpec } from "../data/engines";
import { clamp } from "../core/math";

export const impactNames: Record<Strike["target"], string> = {
  "supercharger-belt": "Ремень компрессора",
  starter: "Стартер",
  battery: "Аккумулятор",
  intake: "Впуск / наддув",
  exhaust: "Выпуск",
  alternator: "Генератор",
  fan: "Вентилятор радиатора",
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
    (strike.target === "turbo" &&
      getEngineSpec(s.engineId).induction !== "turbo") ||
    (strike.target === "supercharger-belt" &&
      getEngineSpec(s.engineId).induction !== "supercharger") ||
    !Number.isInteger(strike.mesh) ||
    strike.mesh < 0 ||
    strike.mesh > 10000 ||
    !Number.isInteger(strike.cylinder) ||
    strike.cylinder < -1 ||
    strike.cylinder >= s.cylinders.length ||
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
    (strike.material !== undefined &&
      !["thin", "cast", "steel", "plastic"].includes(strike.material)) ||
    (strike.thickness !== undefined &&
      (!Number.isFinite(strike.thickness) ||
        strike.thickness < 0.3 ||
        strike.thickness > 20)) ||
    (strike.direction !== undefined &&
      (strike.direction.length !== 3 ||
        !strike.direction.every(Number.isFinite) ||
        Math.hypot(...strike.direction) < 0.1)) ||
    (s.impacts?.length ?? 0) >= 64
  )
    return;
  const material =
    strike.material ??
    (["oil", "coolant"].includes(strike.target)
      ? "thin"
      : ["block", "head", "turbo", "gearbox", "alternator"].includes(
            strike.target,
          )
        ? "cast"
        : "steel");
  const thin = material === "thin",
    cast = material === "cast",
    plastic = material === "plastic";
  const thicknessFactor = Math.sqrt(
    (strike.thickness ?? (thin ? 1.2 : plastic ? 3 : 5)) /
      (thin ? 1.2 : plastic ? 3 : 5),
  );
  const effectiveEnergy = (hit: Strike) =>
    hit.energy *
    (hit.direction
      ? 0.35 +
        (0.65 *
          Math.abs(
            hit.direction.reduce((sum, n, j) => sum + n * hit.normal[j], 0),
          )) /
          Math.hypot(...hit.direction) /
          Math.hypot(...hit.normal)
      : 1);
  const yieldEnergy =
    (thin ? 6 : cast ? 35 : plastic ? 8 : 22) * thicknessFactor;
  const damage =
    Math.max(0, effectiveEnergy(strike) - yieldEnergy) /
    ((thin ? 140 : cast ? 440 : plastic ? 170 : 220) * thicknessFactor);
  const previous = (s.impacts ?? []).filter(
    (i) =>
      i.mesh === strike.mesh &&
      Math.hypot(...i.point.map((n, j) => n - strike.point[j])) < 0.25,
  );
  const cumulative = previous.reduce(
    (sum, i) =>
      sum +
      (effectiveEnergy(i) > yieldEnergy ? effectiveEnergy(i) : 0) *
        Math.max(
          0,
          1 - Math.hypot(...i.point.map((n, j) => n - strike.point[j])) / 0.25,
        ),
    effectiveEnergy(strike) > yieldEnergy ? effectiveEnergy(strike) : 0,
  );
  const crack =
    cumulative >
    (thin ? 95 : cast ? 260 : plastic ? 75 : 190) * thicknessFactor;
  const normalLength = Math.hypot(...strike.normal);
  const impact: Impact = {
    ...structuredClone(strike),
    normal: strike.normal.map((n) => n / normalLength) as Strike["normal"],
    id: (s.impactSequence ?? s.impacts?.at(-1)?.id ?? 0) + 1,
    time: s.time,
    depth: Math.min(
      thin ? 0.12 : plastic ? 0.075 : cast ? 0.012 : 0.018,
      damage * (thin ? 0.13 : plastic ? 0.09 : cast ? 0.025 : 0.028),
    ),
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
        if (plastic) break; // A cracked cover leaks; it does not rupture the head gasket.
        if (strike.target === "block")
          leaks.coolant = clamp(leaks.coolant + damage * 0.5);
        s.health.headGasket = clamp(s.health.headGasket - damage);
        if (strike.target === "block")
          c.piston = clamp(c.piston - damage * 0.45);
        else c.valve = clamp(c.valve - damage * 0.35);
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
