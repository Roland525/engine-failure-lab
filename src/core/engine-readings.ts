import type { EngineState } from "./types";

/** A pressure switch can stay open at hot idle; running pressure depends on speed. */
export function lowOilPressure(s: EngineState) {
  return s.oilPressure < (s.rpm > 2000 ? 1.4 : 0.55);
}
