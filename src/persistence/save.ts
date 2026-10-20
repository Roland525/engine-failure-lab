import type { SaveData, Setup } from "../core/types";
import { defaultSetup, oilGrades, parts } from "../data/catalog";
import { challenges } from "../data/challenges";
const KEY = "engine-failure-lab.v1";
export const freshSave = (): SaveData => ({
  version: 1,
  setup: structuredClone(defaultSetup),
  progress: { points: 0, completed: [], unlocked: [] },
  settings: { volume: 0.35, quality: 1.5 },
  seed: 42,
});
const object = (x: unknown): x is Record<string, unknown> =>
  typeof x === "object" && x !== null && !Array.isArray(x);
const number = (x: unknown, min: number, max: number) =>
  typeof x === "number" && Number.isFinite(x) && x >= min && x <= max;
/**
 * The stored setup with only the fields the user actually changed replaced.
 *
 * The policy is enforced where a value is applied to the engine, never in the
 * stored data. A stored value the user did not edit must not be rewritten by
 * that enforcement, so the record keeps the values it had and only the fields
 * the user just chose are replaced - with **the values the user set**, not the
 * clamped ones the engine runs. The clamp is a runtime ceiling, not a data
 * migration: a limiter of 10 000 on the S85 is stored as 10 000 and the engine
 * runs it at 8 250.
 *
 * This is the whole of the SaveData v1 compatibility rule in one place: the
 * accepted range is permissive, a stored value is never mutated by the policy,
 * and the file records what the player set.
 */
export function withChangedSetupFields(
  stored: Setup,
  applied: Partial<Setup>,
  changed: readonly string[],
): Setup {
  const next = { ...stored } as Record<string, unknown>;
  const values = applied as Record<string, unknown>;
  for (const key of changed) {
    const value = values[key];
    if (value !== undefined) next[key] = value;
  }
  return next as unknown as Setup;
}
export function validateSave(input: unknown): SaveData | null {
  if (
    !object(input) ||
    input.version !== 1 ||
    !object(input.setup) ||
    !object(input.progress) ||
    !object(input.settings)
  )
    return null;
  const s = input.setup,
    p = input.progress,
    t = input.settings;
  if (
    s.engineId !== undefined &&
    s.engineId !== "i4-turbo" &&
    s.engineId !== "bmw-s85" &&
    s.engineId !== "audi-ea837"
  )
    return null;
  const bounds: Record<string, [number, number]> = {
    limiter: [0, 12000],
    boost: [0, Number.MAX_VALUE],
    oil: [0, s.engineId === "bmw-s85" || s.engineId === "audi-ea837" ? 12 : 8],
    coolant: [0, 100],
    ambient: [-80, 120],
    load: [0, 1],
    afr: [10, 18],
  };
  for (const [k, [a, b]] of Object.entries(bounds))
    if (!number(s[k], a, b)) return null;
  const optionalBounds: Record<string, [number, number]> = {
    batteryCharge: [0, 100],
    spark: [0, 100],
    ignitionTiming: [-10, 40],
    gasketCondition: [0, 1],
    pistonCondition: [0, 1],
    turboOilLeak: [0, 1],
    coolantLeak: [0, 1],
    oilLeakRate: [0, 1],
    clutchHealth: [0, 1],
    gearboxOil: [0, 3],
    gearCondition: [0, 1],
    gearboxBearingCondition: [0, 1],
    synchronizerCondition: [0, 1],
    damagedGear: [1, 5],
    gearboxLeak: [0, 1],
    thermostat: [0, 2],
    airFilterRestriction: [0, 1],
    gearboxRating: [250, 900],
    clutchRating: [350, 950],
    finalDrive: [3, 5],
  };
  for (const [key, [min, max]] of Object.entries(optionalBounds))
    if (s[key] !== undefined && !number(s[key], min, max)) return null;
  if (s.thermostat !== undefined && !Number.isInteger(s.thermostat))
    return null;
  for (const key of ["batteryConnected", "alternator", "overrunFuel"])
    if (s[key] !== undefined && typeof s[key] !== "boolean") return null;
  if (s.limiter !== 0 && (s.limiter as number) < 3000) return null;
  if (
    typeof s.oilGrade !== "string" ||
    !Object.hasOwn(oilGrades, s.oilGrade) ||
    typeof s.fan !== "boolean" ||
    typeof s.oilPump !== "boolean" ||
    !object(s.parts)
  )
    return null;
  for (const slot of Object.keys(defaultSetup.parts)) {
    const id = s.parts[slot];
    if (id !== "stock" && !parts.some((x) => x.id === id && x.slot === slot))
      return null;
  }
  if (
    !number(p.points, 0, 100000) ||
    !Array.isArray(p.completed) ||
    !Array.isArray(p.unlocked)
  )
    return null;
  if (
    !p.completed.every(
      (x) => typeof x === "string" && challenges.some((c) => c.id === x),
    ) ||
    new Set(p.completed).size !== p.completed.length
  )
    return null;
  if (
    !p.unlocked.every(
      (x) => typeof x === "string" && parts.some((c) => c.id === x),
    ) ||
    new Set(p.unlocked).size !== p.unlocked.length
  )
    return null;
  if (
    !number(t.volume, 0, 1) ||
    !number(t.quality, 0.5, 2) ||
    !number(input.seed, 0, 2147483647)
  )
    return null;
  return {
    version: 1,
    setup: {
      ...structuredClone(defaultSetup),
      ...structuredClone(s),
    } as unknown as Setup,
    progress: {
      points: p.points as number,
      completed: [...p.completed] as string[],
      unlocked: [...p.unlocked] as string[],
    },
    settings: { volume: t.volume as number, quality: t.quality as number },
    seed: input.seed as number,
  };
}
export function loadSave(): SaveData {
  try {
    return (
      validateSave(JSON.parse(localStorage.getItem(KEY) ?? "null")) ??
      freshSave()
    );
  } catch {
    return freshSave();
  }
}
export function storeSave(s: SaveData) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
    return true;
  } catch {
    return false;
  }
}
export function exportSave(s: SaveData) {
  const blob = new Blob([JSON.stringify(s, null, 2)], {
      type: "application/json",
    }),
    url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = "engine-lab-build.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
