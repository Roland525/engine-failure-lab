import type { EngineId } from "../core/types";
import { experiments, resolveExperimentPatch } from "../game/experiments";
import { engineSetup } from "../data/engines";

/**
 * The boost an experiment will really apply on this engine.
 *
 * The engine-aware policy floors the boost at the engine's own ceiling: a
 * naturally aspirated engine gets none, the supercharged one is capped, and the
 * inline four keeps its free experimental input. The value is read from the
 * resolver, so the UI never carries its own copy of the policy.
 */
export function effectiveExperimentBoost(
  experimentId: string,
  engineId: EngineId,
): number | undefined {
  const experiment = experiments[experimentId];
  if (!experiment || experiment.patch.boost === undefined) return undefined;
  return resolveExperimentPatch(experimentId, engineId).boost ?? 0;
}

/**
 * How the boost reads for this engine: "" when the experiment's boost applies
 * unchanged, otherwise "нет наддува" or "наддув до X bar".
 */
export function experimentBoostNote(
  experimentId: string,
  engineId: EngineId,
): string {
  const experiment = experiments[experimentId];
  if (!experiment) return "";
  const wanted = experiment.patch.boost;
  if (wanted === undefined) return "";
  const applied = effectiveExperimentBoost(experimentId, engineId) ?? 0;
  if (applied >= wanted) return "";
  return applied <= 0 ? "нет наддува" : `наддув до ${applied} bar`;
}

/**
 * The gearbox rating an experiment will really run with.
 *
 * The engine-aware policy floors the gearbox at the gearbox the engine is
 * rated for (P5): a preset may raise the rating, never lower it below the
 * engine's own. An experiment written for the inline four therefore names a
 * rating the S85 or the Audi never carries. The value is read from the
 * resolver, so the UI never carries its own copy of the policy.
 */
export function effectiveExperimentGearbox(
  experimentId: string,
  engineId: EngineId,
): number | undefined {
  const experiment = experiments[experimentId];
  if (!experiment || experiment.patch.gearboxRating === undefined)
    return undefined;
  return (
    resolveExperimentPatch(experimentId, engineId).gearboxRating ??
    experiment.patch.gearboxRating
  );
}

/**
 * The turbo oil leak an experiment will really leave.
 *
 * The resolver neutralises the leak on every engine without a turbo (P2): the
 * smoke and the oil burn the hint promises do not happen there at all.
 */
export function effectiveExperimentLeak(
  experimentId: string,
  engineId: EngineId,
): number | undefined {
  const experiment = experiments[experimentId];
  if (!experiment || experiment.patch.turboOilLeak === undefined)
    return undefined;
  return resolveExperimentPatch(experimentId, engineId).turboOilLeak ?? 0;
}

/**
 * Whether the experiment changes nothing the engine can see.
 *
 * The Lab applies an experiment as the factory setup of the engine plus the
 * resolved patch, so an experiment whose resolved patch says the same as the
 * factory setup changes nothing at all. On such an engine the hint must not
 * promise an effect that cannot happen - the boost of the inline four cannot
 * detonate anything on an engine that has no boost, and the turbo leak cannot
 * smoke on an engine that has no turbo.
 */
export function experimentHasNoEffect(
  experimentId: string,
  engineId: EngineId,
): boolean {
  const resolved = resolveExperimentPatch(experimentId, engineId);
  const factory = engineSetup(engineId) as unknown as Record<string, unknown>;
  return Object.entries(resolved).every(
    ([key, value]) => factory[key] === value,
  );
}

/**
 * The experiment's name without the figure a note contradicts.
 *
 * One experiment carries the preset boost in its own name ("Наддув 3 bar").
 * Where a note states what the engine really gets, that number would
 * contradict the note, so it is dropped - but only then: on the engine
 * where the preset applies unchanged, the name is honest and stays.
 */
function nameWithoutContradiction(
  experiment: { name: string; patch: { boost?: number } },
  boost: string,
): string {
  const wanted = experiment.patch.boost;
  return boost && wanted !== undefined && experiment.name.includes(`${wanted} bar`)
    ? experiment.name.replace(`${wanted} bar`, "").trim()
    : experiment.name;
}

/** Label of the experiment for this engine - the button text in the drawer. */
export function experimentLabel(
  experimentId: string,
  engineId: EngineId,
): string {
  const experiment = experiments[experimentId];
  if (!experiment) return "";
  const boost = experimentBoostNote(experimentId, engineId);
  const notes: string[] = [];
  if (boost) notes.push(boost);
  // The resolver can leave the experiment with nothing to do at all, and then
  // the button must not look like it does something.
  if (experimentHasNoEffect(experimentId, engineId)) notes.push("без эффекта");
  const name = nameWithoutContradiction(experiment, boost);
  return notes.length ? `${name} · ${notes.join(" · ")}` : name;
}

/**
 * Hint of the experiment for this engine: the static hint with every number
 * the resolver moved replaced by what will actually be applied.
 *
 * Three things can differ from the preset, and all three are read from the
 * resolver: the boost (the induction's ceiling), the gearbox rating (the P5
 * floor at the engine's own gearbox) and the turbo oil leak (P2 neutralises
 * it on an engine without a turbo, so the experiment does nothing there).
 *
 * This is the export to call for the drawer hint row (`#experiment-hint`) and
 * for the toast, so the button, the row and the tooltip cannot disagree.
 */
export function experimentHint(
  experimentId: string,
  engineId: EngineId,
): string {
  const experiment = experiments[experimentId];
  if (!experiment) return "";
  // The resolver can leave the experiment with nothing to do at all - the
  // boost of an engine without a boost, the turbo leak of an engine without a
  // turbo. Then the hint must not promise the effect it cannot produce.
  if (experimentHasNoEffect(experimentId, engineId)) {
    const why = experimentBoostNote(experimentId, engineId);
    return `Опыт «${nameWithoutContradiction(
      experiment,
      why,
    )}» на этом моторе ничего не меняет${why ? `: ${why}` : ""}.`;
  }
  let hint = experiment.hint;
  const wantedBoost = experiment.patch.boost;
  if (wantedBoost !== undefined) {
    const note = experimentBoostNote(experimentId, engineId);
    if (note) hint = hint.replace(`${wantedBoost} bar`, note);
  }
  // The gearbox the engine is rated for is a floor, so an experiment written
  // for the inline four names a rating the S85 or the Audi never carries.
  const wantedGearbox = experiment.patch.gearboxRating;
  if (wantedGearbox !== undefined) {
    const applied =
      effectiveExperimentGearbox(experimentId, engineId) ?? wantedGearbox;
    if (applied !== wantedGearbox)
      hint = hint.replace(`${wantedGearbox} Н·м`, `${applied} Н·м`);
  }
  return hint;
}
