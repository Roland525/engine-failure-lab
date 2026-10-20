import type { EngineId, OilGrade, Setup } from "../core/types";
import { defaultSetup } from "./catalog";
import { engineSetup, getEngineSpec } from "./engines";

export const tunes: Record<
  string,
  { name: string; detail: string; patch: Partial<Setup> }
> = {
  road: {
    name: "Заводская",
    detail: "0.6 bar · 7000 RPM · штатные детали",
    patch: {
      boost: 0.6,
      limiter: 7000,
      afr: 12.8,
      oilGrade: "5W-30",
      parts: {
        rods: "stock",
        pistons: "stock",
        pump: "stock",
        radiator: "stock",
        turbo: "stock",
        springs: "stock",
      },
    },
  },
  sport: {
    name: "Street / Stage 1",
    detail: "1.0 bar · 7200 RPM · больше момента и тепла",
    patch: {
      boost: 1,
      limiter: 7200,
      afr: 12.4,
      oilGrade: "5W-40",
      parts: {
        rods: "stock",
        pistons: "stock",
        pump: "stock",
        radiator: "race-radiator",
        turbo: "stock",
        springs: "stock",
      },
    },
  },
  track: {
    name: "Track / Stage 2",
    detail: "1.5 bar · 8200 RPM · ковка, охлаждение, насос",
    patch: {
      boost: 1.5,
      limiter: 8200,
      afr: 12.2,
      oilGrade: "5W-40",
      parts: {
        rods: "forged-rods",
        pistons: "forged-pistons",
        pump: "race-pump",
        radiator: "race-radiator",
        turbo: "race-turbo",
        springs: "race-springs",
      },
    },
  },
  drag: {
    name: "Drag / Stage 3",
    detail: "2.4 bar · 9500 RPM · высокая тепловая и зубовая нагрузка",
    patch: {
      boost: 2.4,
      limiter: 9500,
      afr: 11.8,
      oilGrade: "10W-40",
      parts: {
        rods: "forged-rods",
        pistons: "forged-pistons",
        pump: "race-pump",
        radiator: "race-radiator",
        turbo: "race-turbo",
        springs: "race-springs",
      },
    },
  },
};
export const gearboxTunes: Record<
  string,
  { name: string; patch: Partial<Setup> }
> = {
  stock: {
    name: "Штатная · 320 Н·м",
    patch: { gearboxRating: 320, clutchRating: 450, finalDrive: 4.1 },
  },
  sport: {
    name: "Усиленная · 500 Н·м",
    patch: { gearboxRating: 500, clutchRating: 650, finalDrive: 4.3 },
  },
  race: {
    name: "Гоночная · 750 Н·м",
    patch: { gearboxRating: 750, clutchRating: 850, finalDrive: 3.6 },
  },
};

/**
 * Engine-aware tune policy (W4-TUNE-001, P1–P5).
 *
 * The presets in this file and the experiment patches in `src/game/experiments.ts`
 * were written for the turbo inline-four and are blind for the other two
 * engines: a limiter above the redline, a turbo part on an engine that has no
 * turbo, boost above the supercharger's fixed ceiling, an oil fill above the
 * capacity, an oil grade thinner than the engine is rated for and a gearbox
 * tune below the gearbox the engine is rated for.
 *
 * `resolveTunePatch` turns any such patch into a compliant one before it
 * reaches the engine. It is pure: it never mutates its input, and it never
 * touches a field the patch does not contain.
 */

/**
 * Hot viscosity of a grade, in the number after the W. That number is what
 * makes an oil thick or thin while the engine runs; the W class is a cold
 * rating and does not decide how thin the oil gets in the bearings.
 */
const oilViscosity: Record<OilGrade, number> = {
  "0W-20": 20,
  "5W-30": 30,
  "5W-40": 40,
  "10W-40": 40,
  "20W-50": 50,
  "10W-60": 60,
};

/**
 * The Audi EA837's belt-driven compressor has a fixed stock ceiling
 * (src/simulation/engine.ts: "the 0.8 bar stock ceiling is not tuning"), so
 * 0.8 bar is a limit, not a tunable value.
 */
const SUPERCHARGER_BOOST_LIMIT = 0.8;

/** What one engine may carry, as the policy sees it. */
export interface EngineTunePolicy {
  engineId: EngineId;
  /** Highest limiter the engine may carry, in rev/min (P1). */
  maxLimiter: number;
  /**
   * Highest boost the engine may carry, in bar (P3). `null` means the boost
   * is a free experimental input (the turbo inline-four) and is not clamped.
   */
  maxBoost: number | null;
  /** Whether a turbo part may be offered and installed (P2). */
  allowsTurboPart: boolean;
  /** Rated oil fill, in litres (P4). */
  oilCapacity: number;
  /** Rated oil grade (P4). */
  oilGrade: OilGrade;
  /**
   * Rated gearbox torque, in N·m (P5). A gearbox tune may raise it, never
   * lower it: the stock option must mean that engine's stock gearbox.
   */
  ratedGearboxRating: number;
  /** Rated clutch torque, in N·m (P5), with the same rule. */
  ratedClutchRating: number;
}

/**
 * The policy for one engine.
 *
 * The redline, the induction and the oil capacity come from the engine spec.
 * The rated oil grade and the rated gearbox and clutch come from
 * `engineSetup`, the same factory setup the coordinator starts an engine with:
 * that is where the factory values live, so they are read from there instead
 * of being written a second time here. The supercharger ceiling is a literal
 * of this module, because it is a property of the belt-driven compressor and
 * not of the engine's setup.
 */
export function engineTunePolicy(engineId: EngineId): EngineTunePolicy {
  const spec = getEngineSpec(engineId);
  const rated = engineSetup(spec.id);
  return {
    engineId: spec.id,
    maxLimiter: spec.redline,
    maxBoost:
      spec.induction === "turbo"
        ? null
        : spec.induction === "supercharger"
          ? SUPERCHARGER_BOOST_LIMIT
          : 0,
    allowsTurboPart: spec.induction === "turbo",
    oilCapacity: spec.oilCapacity,
    oilGrade: rated.oilGrade,
    // The factory setup always carries the gearbox and clutch ratings; the
    // assertion only satisfies the optional field type.
    ratedGearboxRating: rated.gearboxRating ?? defaultSetup.gearboxRating!,
    ratedClutchRating: rated.clutchRating ?? defaultSetup.clutchRating!,
  };
}

/**
 * Resolve a tune or experiment patch against the selected engine (P1–P5).
 *
 * - P1: the limiter never exceeds the engine's redline; `0` stays the
 *   documented unrestricted state and is never clamped.
 * - P2: a turbo part is only installed on an engine that has a turbo. A
 *   turbo-only field (`turboOilLeak`) is neutralised on the others, the way
 *   the coordinator neutralised it before the resolver existed.
 * - P3: the boost follows the induction. The turbo inline-four keeps it as a
 *   free experimental input, the naturally aspirated S85 carries 0 bar, and
 *   the supercharged Audi is capped at its fixed stock ceiling.
 * - P4: the oil fill never exceeds the engine's capacity, and the oil grade
 *   is never thinner than the engine's rated grade.
 * - P5: the gearbox and clutch ratings are never lower than the engine's own
 *   gearbox. The rendered "stock" gearbox tune carries the inline-four's
 *   320/450 N·m, and applying it to the S85 (650/750 N·m) or the Audi
 *   (550/650 N·m) would fit the engine with a weaker drivetrain than the one
 *   it is rated for. A tune may still raise the ratings.
 *
 * The input is never mutated and a field the patch does not contain is never
 * added or changed.
 */
export function resolveTunePatch(
  patch: Partial<Setup>,
  engineId: EngineId,
): Partial<Setup> {
  const policy = engineTunePolicy(engineId);
  const resolved: Partial<Setup> = { ...patch };
  if (resolved.limiter !== undefined && resolved.limiter > policy.maxLimiter)
    resolved.limiter = policy.maxLimiter;
  if (resolved.parts) {
    const parts = { ...resolved.parts };
    if (!policy.allowsTurboPart && parts.turbo !== "stock")
      parts.turbo = "stock";
    resolved.parts = parts;
  }
  if (resolved.turboOilLeak !== undefined && !policy.allowsTurboPart)
    resolved.turboOilLeak = 0;
  if (resolved.boost !== undefined && policy.maxBoost !== null)
    resolved.boost = Math.min(resolved.boost, policy.maxBoost);
  if (resolved.oil !== undefined)
    resolved.oil = Math.max(0, Math.min(resolved.oil, policy.oilCapacity));
  if (resolved.oilGrade !== undefined) {
    if (
      oilViscosity[resolved.oilGrade] < oilViscosity[policy.oilGrade]
    )
      resolved.oilGrade = policy.oilGrade;
  }
  if (resolved.gearboxRating !== undefined)
    resolved.gearboxRating = Math.max(
      resolved.gearboxRating,
      policy.ratedGearboxRating,
    );
  if (resolved.clutchRating !== undefined)
    resolved.clutchRating = Math.max(
      resolved.clutchRating,
      policy.ratedClutchRating,
    );
  return resolved;
}
