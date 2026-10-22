import { describe, expect, it } from "vitest";
import { AudioTimeline } from "../src/audio/engine-audio";
import { Engine } from "../src/simulation/engine";

const DT = 1 / 120;

function run(engine: Engine, timeline: AudioTimeline, seconds: number) {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    engine.step(DT);
    timeline.update(engine.state, engine.state.throttle, false, 1);
  }
}

function runningEngine() {
  const engine = new Engine();
  const timeline = new AudioTimeline();
  engine.ignition = true;
  engine.starter = true;
  run(engine, timeline, 1);
  engine.starter = false;
  return { engine, timeline };
}

describe("replay audio regressions", () => {
  it("does not invent a selector rejection when replaying a healthy baseline", () => {
    const { engine, timeline } = runningEngine();
    const before = structuredClone(engine.state);
    run(engine, timeline, 0.05);
    const after = structuredClone(engine.state);
    run(engine, timeline, 0.7);

    expect(before.shiftRejectEvent).toBe(0);
    expect(
      timeline.update(before, before.throttle, false, 1).damageEvents,
    ).toEqual([]);
    expect(
      timeline.update(after, after.throttle, false, 1).damageEvents,
    ).toEqual([]);
  });

  it("keeps failures, gearbox faults and rejections predating the replay baseline silent", () => {
    const { engine, timeline } = runningEngine();
    engine.forceFailure("gasket");
    run(engine, timeline, 0.1);
    engine.state.transmission!.faults = ["gear:2"];
    engine.state.shiftRejectEvent = 3;
    const before = structuredClone(engine.state);
    run(engine, timeline, 0.05);
    const after = structuredClone(engine.state);
    after.transmission!.faults = [...before.transmission!.faults];
    run(engine, timeline, 0.7);

    expect(before.failure!.time).toBeLessThan(before.time);
    expect(
      timeline.update(before, before.throttle, false, 1).damageEvents,
    ).toEqual([]);
    expect(
      timeline.update(after, after.throttle, false, 1).damageEvents,
    ).toEqual([]);
  });

  it("does not replay an afterfire that occurred before the window", () => {
    const { engine, timeline } = runningEngine();
    const before = structuredClone(engine.state);
    run(engine, timeline, 0.05);
    const after = structuredClone(engine.state);
    for (const frame of [before, after]) {
      Object.assign(frame.exhaust!, {
        afterfireSequence: 1,
        afterfireTime: before.time - 0.1,
        afterfireStrength: 0.8,
      });
    }
    run(engine, timeline, 0.7);

    expect(timeline.update(before, before.throttle, false, 1).afterfire).toBe(
      0,
    );
    expect(timeline.update(after, after.throttle, false, 1).afterfire).toBe(0);
  });

  it.each(["earlier", "latest"] as const)(
    "does not invent a blowoff when returning from the %s recorded frame to live",
    (position) => {
      const { engine, timeline } = runningEngine();
      const before = structuredClone(engine.state);
      run(engine, timeline, 0.05);
      const after = structuredClone(engine.state);
      run(engine, timeline, 0.7);
      if (position === "latest") after.time = engine.state.time;
      for (const frame of [before, after]) {
        frame.throttle = 0.9;
        frame.boost = 0.6;
      }
      // Replay entry releases the live controls; recorded snapshots retain them.
      engine.throttle = 0;
      engine.state.throttle = 0;
      timeline.update(engine.state, 0, false, 1);
      timeline.update(before, before.throttle, false, 1);
      timeline.update(after, after.throttle, false, 1);

      expect(timeline.update(engine.state, 0, false, 1).blowoff).toBe(0);
      engine.step(DT);
      expect(timeline.update(engine.state, 0, false, 1).blowoff).toBe(0);

      // A subsequent real live throttle lift must still produce its blowoff.
      engine.state.time += DT;
      engine.state.boost = 0.6;
      timeline.update(engine.state, 0.9, false, 1);
      engine.state.time += DT;
      expect(timeline.update(engine.state, 0, false, 1).blowoff).toBe(0.6);
    },
  );
});

describe("replay boundary event consumption", () => {
  it("preserves a starter press after returning to the live frame at equal time", () => {
    const engine = new Engine();
    const timeline = new AudioTimeline();
    run(engine, timeline, 0.1);
    const before = structuredClone(engine.state);
    run(engine, timeline, 0.7);
    const latest = structuredClone(engine.state);
    timeline.update(before, 0, false, 1);
    timeline.update(latest, 0, false, 1);
    expect(timeline.update(engine.state, 0, false, 1).starterEdge).toBe(0);

    engine.ignition = true;
    engine.starter = true;
    engine.step(DT);
    expect(engine.state.starterEngaged).toBe(true);
    expect(timeline.update(engine.state, 0, false, 1).starterEdge).toBe(1);
  });

  it.each([1, 2, 4])(
    "replays a boundary hammer once after %i presentations of the baseline frame",
    (repetitions) => {
      const { engine, timeline } = runningEngine();
      engine.strike({
        mesh: 0,
        target: "block",
        cylinder: -1,
        point: [0, 0, 0],
        normal: [0, 0, 1],
        energy: 60,
      });
      const before = structuredClone(engine.state);
      run(engine, timeline, 0.05);
      const after = structuredClone(engine.state);
      run(engine, timeline, 0.7);
      for (let i = 0; i < repetitions; i++) {
        expect(
          timeline.update(before, before.throttle, false, 1).damageEvents,
        ).toEqual([]);
      }
      const emitted = timeline.update(after, after.throttle, false, 1);
      expect(emitted.damageEvents).toEqual([
        { kind: "hammer-cast", strength: 0.44 },
      ]);
      expect(
        timeline.update(after, after.throttle, false, 1).damageEvents,
      ).toEqual([]);
    },
  );
});
