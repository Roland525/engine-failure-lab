import type { EngineState, SaveData } from "../core/types";
import { challenges } from "../data/challenges";
export function evaluateChallenges(
  state: EngineState,
  save: SaveData,
): string[] {
  const won: string[] = [];
  for (const c of challenges) {
    if (!save.progress.completed.includes(c.id) && c.test(state, save.setup)) {
      save.progress.completed.push(c.id);
      save.progress.points += c.reward;
      won.push(c.id);
    }
  }
  return won;
}
