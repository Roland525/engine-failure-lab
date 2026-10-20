import type { ImpactTarget, Strike } from "../core/types";

/**
 * The impact-material classification - ONE source for the damage model
 * (`src/simulation/impacts.ts`) and the sound (`src/audio/engine-audio.ts`).
 *
 * Before this module the two sides each carried their own list of targets, and
 * the lists had drifted: the audio list was missing `alternator`, so an
 * alternator hit was a casting for the damage model but a steel hit for the
 * sound. A reader of either file now sees the same mapping.
 */

/** The material of an impact. Taken from the contract, not restated here. */
export type ImpactMaterial = NonNullable<Strike["material"]>;

/**
 * The targets that are thin liquid sheets: a hose or a wet film.
 */
const THIN_TARGETS: readonly ImpactTarget[] = ["oil", "coolant"];

/**
 * The targets that are castings.
 *
 * An alternator is a casting: an aluminium housing with the stator and the
 * regulator inside it. That is the material the damage model has always used
 * for it, and it is the material the sound now agrees with - an alternator
 * rings like a casing, not like a steel hammer.
 */
const CAST_TARGETS: readonly ImpactTarget[] = [
  "block",
  "head",
  "turbo",
  "gearbox",
  "alternator",
];

/**
 * The default material of a struck target.
 *
 * `plastic` is never a default: it only ever arrives as an explicit
 * `strike.material` (a plastic cover struck by a tool), and the validation
 * allow-list in `impacts.ts` keeps it as a legal value.
 */
export function defaultImpactMaterial(target: ImpactTarget): ImpactMaterial {
  if (THIN_TARGETS.includes(target)) return "thin";
  if (CAST_TARGETS.includes(target)) return "cast";
  return "steel";
}

/**
 * The material of an impact. An explicit material (a strike that carries its
 * own surface contract) wins over the default of the target - on both sides.
 */
export function impactMaterial(
  target: ImpactTarget,
  material?: ImpactMaterial,
): ImpactMaterial {
  return material ?? defaultImpactMaterial(target);
}
