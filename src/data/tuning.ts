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
  /** Factory redline used to adapt ordinary non-I4 tunes. */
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
 * Adapt presets to the installed hardware without changing the input patch.
 * Ordinary tunes use the non-I4 factory redline, rated oil and drivetrain.
 * I4 limiter values remain experimental, just like its unrestricted boost.
 * Failure experiments preserve explicit limiter, oil and drivetrain inputs;
 * induction compatibility still applies to both kinds of patch.
 */
export function resolveTunePatch(
  patch: Partial<Setup>,
  engineId: EngineId,
  intent: "tune" | "experiment" = "tune",
): Partial<Setup> {
  const policy = engineTunePolicy(engineId);
  const resolved: Partial<Setup> = { ...patch };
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
  if (intent === "experiment") return resolved;
  if (
    policy.engineId !== "i4-turbo" &&
    resolved.limiter !== undefined &&
    resolved.limiter > policy.maxLimiter
  )
    resolved.limiter = policy.maxLimiter;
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
