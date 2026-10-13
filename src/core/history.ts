import type { EngineState } from "./types";
export class History {
  frames: EngineState[] = [];
  private last = -Infinity;
  constructor(
    private seconds = 10,
    private hz = 20,
  ) {}
  record(state: EngineState, force = false) {
    if (!force && state.time - this.last < 1 / this.hz - 1e-6) return;
    if (force && this.frames.at(-1)?.time === state.time) this.frames.pop();
    this.last = state.time;
    this.frames.push(structuredClone(state));
    while (
      this.frames.length > 1 &&
      state.time - this.frames[0].time > this.seconds
    )
      this.frames.shift();
  }
  at(fraction: number): EngineState {
    if (!this.frames.length) throw new Error("No replay captured");
    return this.frames[
      Math.round(Math.max(0, Math.min(1, fraction)) * (this.frames.length - 1))
    ];
  }
  clear() {
    this.frames = [];
    this.last = -Infinity;
  }
}
