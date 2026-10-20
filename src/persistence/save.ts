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
 * The oil fill range SaveData v1 was written against, in litres.
 *
 * This is the **compatibility contract**, not a physical limit. The oil input
 * of that generation allowed 8 L for the I4 and 12 L for the S85 and the Audi,
 * so files exist whose fill is above the engine's real capacity. The range is
 * kept exactly as it was, and a file is never rejected for exceeding it,
 * because `loadSave` answers a rejected file with a fresh save and the
 * player's points, completed challenges and unlocked parts would be lost with
 * it.
 *
 * The **physical** ceiling is the engine's own `oilCapacity` - 4.5 L for the
 * I4, 9.3 L for the S85, 8.1 L for the Audi - and it is enforced where the
 * value is *used*: in the simulation, and as the input limit of the oil
 * control. It is deliberately **not** enforced here, because a read path must
 * not silently rewrite a persisted value: what the player set is what the file
 * keeps, and how much the engine can actually hold is the engine's business.
 */
const v1OilRange = (engineId: string | undefined): [number, number] => [
  0,
  engineId === "bmw-s85" || engineId === "audi-ea837" ? 12 : 8,
];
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
    oil: v1OilRange(s.engineId),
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
