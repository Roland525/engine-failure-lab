import type { EngineId } from "../core/types";
import { experiments, resolveExperimentPatch } from "../game/experiments";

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

/** Label of the experiment for this engine - the button text in the drawer. */
export function experimentLabel(
  experimentId: string,
  engineId: EngineId,
): string {
  const experiment = experiments[experimentId];
  if (!experiment) return "";
  const note = experimentBoostNote(experimentId, engineId);
  if (!note) return experiment.name;
  const wanted = experiment.patch.boost;
  // One experiment carries the preset boost in its own name ("Наддув 3 bar").
  // That number would contradict the note, so it is dropped from the label.
  const name =
    wanted !== undefined && experiment.name.includes(`${wanted} bar`)
      ? experiment.name.replace(`${wanted} bar`, "").trim()
      : experiment.name;
  return `${name} · ${note}`;
}

/**
 * Hint of the experiment for this engine: the static hint with the preset
 * boost replaced by what will actually be applied.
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
  const wanted = experiment.patch.boost;
  if (wanted === undefined) return experiment.hint;
  const note = experimentBoostNote(experimentId, engineId);
  if (!note) return experiment.hint;
  return experiment.hint.replace(`${wanted} bar`, note);
}
