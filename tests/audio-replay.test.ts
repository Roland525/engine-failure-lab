import { describe, expect, it } from "vitest";
import {
  AudioTimeline,
  type DamageSound,
  type DamageSoundEvent,
} from "../src/audio/engine-audio";
import { Engine } from "../src/simulation/engine";
import type { EngineState } from "../src/core/types";

/**
 * AudioTimeline must re-announce the discrete events a replay passes again.
 * GameLab replays a recorded window (`failureHistory`, else `history`) through
 * the same timeline without calling reset, so simulation time jumps backwards
 * while the event high-water marks stay at the end of the live run.
 */

const DT = 1 / 120;

type Run = {
  frames: EngineState[];
  hammerCast: number;
  hammerSteel: number;
  failureTime: number;
};

/** Records one real run, like GameLab's History, with two hammers and a failure. */
function recordRun(): Run {
  const engine = new Engine();
  engine.ignition = true;
  engine.starter = true;
  engine.throttle = 0.6;
  const frames: EngineState[] = [];
  const step = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds / DT); i++) {
      engine.step(DT);
      frames.push(structuredClone(engine.state));
    }
  };
  step(1);
  engine.starter = false;
  step(1);
  engine.strike({
    mesh: 0,
    target: "block",
    cylinder: -1,
    point: [0, 0, 0],
    normal: [0, 0, 1],
    energy: 60,
  });
  const hammerCast = engine.state.time;
  step(0.6);
  engine.strike({
    mesh: 0,
    target: "gear",
    gear: 2,
    cylinder: -1,
    point: [0, 0, 0],
    normal: [0, 0, 1],
    energy: 40,
  });
  const hammerSteel = engine.state.time;
  step(0.6);
  engine.forceFailure("gasket");
  const failureTime = engine.state.time;
  step(1.2);
  // One exhaust afterfire recorded at a known time; the simulation's own pop
  // schedule is not part of this contract.
  const popIndex = frames.findIndex((f) => f.time > hammerSteel + 0.8);
  const pop = frames[popIndex];
  frames[popIndex] = {
    ...pop,
    exhaust: {
      ...pop.exhaust!,
      afterfireSequence: 1,
      afterfireTime: pop.time,
      afterfireStrength: 0.8,
    },
  };
  return { frames, hammerCast, hammerSteel, failureTime };
}

/** Feeds recorded frames through the timeline the way Lab's loop does. */
function play(
  timeline: AudioTimeline,
  frames: EngineState[],
  paused = false,
  volume = 1,
) {
  const events: DamageSoundEvent[] = [];
  let afterfire = 0;
  for (const frame of frames) {
    const out = timeline.update(frame, frame.throttle, paused, volume);
    events.push(...(out.damageEvents ?? []));
    afterfire += out.afterfire ?? 0;
  }
  return { events, afterfire };
}

const count = (events: DamageSoundEvent[], kind: DamageSound) =>
  events.filter((event) => event.kind === kind).length;

function state(time: number, rpm = 3000): EngineState {
  return Object.assign(structuredClone(new Engine().state), {
    status: "RUNNING" as const,
    rpm,
    time,
    cylinders: new Engine().state.cylinders.map((c) => ({
      ...c,
      combustion: 1,
    })),
  });
}

describe("replay-aware discrete audio", () => {
  it("re-announces failure, hammer and afterfire events when a replay passes them again", () => {
    const run = recordRun();
    const timeline = new AudioTimeline();
    const live = play(timeline, run.frames);
    expect(count(live.events, "gasket")).toBe(1);
    expect(count(live.events, "hammer-cast")).toBe(1);
    expect(count(live.events, "hammer-steel")).toBe(1);
    expect(live.afterfire).toBeGreaterThan(0);

    // The live run keeps going after the recorded window, so the replay start
    // is a large backwards jump.
    const tail = run.frames.at(-1)!;
    const liveTail = { ...tail, time: tail.time + 3 };
    timeline.update(liveTail, liveTail.throttle, false, 1);

    // Replay from after the first strike: that older hit must stay quiet,
    // while the events ahead of the rewind point sound again.
    const start = run.frames.findIndex((f) => f.time > run.hammerCast + 0.35);
    const rewindFrame = run.frames[start];
    expect(rewindFrame.time).toBeGreaterThan(1);
    expect(
      timeline.update(rewindFrame, rewindFrame.throttle, false, 1).damageEvents,
    ).toEqual([]);

    const replay = play(timeline, run.frames.slice(start));
    expect(count(replay.events, "hammer-cast")).toBe(0);
    expect(count(replay.events, "hammer-steel")).toBe(1);
    expect(count(replay.events, "gasket")).toBe(1);
    expect(replay.afterfire).toBeGreaterThan(0);

    // A second rewind re-announces each event once more, never twice per pass.
    timeline.update(rewindFrame, rewindFrame.throttle, false, 1);
    const second = play(timeline, run.frames.slice(start));
    expect(count(second.events, "gasket")).toBe(1);
    expect(count(second.events, "hammer-steel")).toBe(1);

    // Leaving replay hands the same failure back to the live engine: the pass
    // already played it, so it must not fire again.
    expect(
      timeline.update(liveTail, liveTail.throttle, false, 1).damageEvents,
    ).toEqual([]);

    // The live engine then reports a new failure, which sounds normally.
    const next = state(liveTail.time + 1, 0);
    next.status = "FAILED";
    next.failure = {
      type: "rod",
      time: next.time,
      cylinder: 2,
      rpm: 3000,
      cause: "test",
      chain: [],
    };
    expect(
      timeline.update(next, 0, false, 1).damageEvents ?? [],
    ).toContainEqual({ kind: "rod", strength: 1 });
  });

  it("stays silent while a replay is paused or muted and still replays after resume", () => {
    const run = recordRun();
    const timeline = new AudioTimeline();
    play(timeline, run.frames);
    const start = run.frames.findIndex((f) => f.time > run.hammerCast + 0.35);
    const rewindFrame = run.frames[start];

    timeline.update(rewindFrame, rewindFrame.throttle, false, 1);
    const paused = play(timeline, run.frames.slice(start), true, 1);
    expect(paused.events).toEqual([]);
    expect(paused.afterfire).toBe(0);

    timeline.update(rewindFrame, rewindFrame.throttle, false, 1);
    const muted = play(timeline, run.frames.slice(start), false, 0);
    expect(muted.events).toEqual([]);

    timeline.update(rewindFrame, rewindFrame.throttle, false, 1);
    const audible = play(timeline, run.frames.slice(start));
    expect(count(audible.events, "gasket")).toBe(1);
    expect(audible.afterfire).toBeGreaterThan(0);
  });

  it("keeps the stale OFF frame at time zero silent instead of starting a new timeline", () => {
    const timeline = new AudioTimeline();
    timeline.update(state(1), 0.5, false, 1);
    const failed = state(2, 0);
    failed.status = "FAILED";
    failed.failure = {
      type: "rod",
      time: 2,
      cylinder: 0,
      rpm: 3000,
      cause: "test",
      chain: [],
    };
    expect(timeline.update(failed, 0, false, 1).impact).toBeGreaterThan(0);

    // Lab replays expect this stale baseline frame; it is not a replay rewind.
    const off = new Engine().state;
    expect(timeline.update(off, 0, false, 1).damageEvents ?? []).toEqual([]);
    // The OFF frame must not re-arm the pass, so the failure it already played
    // is still owned by the current forward pass.
    expect(timeline.update(failed, 0, false, 1).impact).toBe(0);
  });

  it("does not fabricate a blowoff or starter clunk from the state the live run ended in", () => {
    const timeline = new AudioTimeline();
    const running = { ...state(6), boost: 0.6 };
    timeline.update(running, 0.9, false, 1);
    const cranking = {
      ...state(3, 180),
      boost: 0.6,
      status: "CRANKING" as const,
      starterEngaged: true,
    };
    timeline.update(cranking, 0.9, false, 1);
    timeline.update({ ...cranking, time: 3.05 }, 0.9, false, 1);

    // Rewind to the start of the replayed window: a low throttle and an already
    // engaged starter are the pass's baseline, not operator actions.
    const rewound = {
      ...state(1, 180),
      boost: 0.6,
      status: "CRANKING" as const,
      starterEngaged: true,
    };
    timeline.update(rewound, 0.1, false, 1);
    const first = timeline.update({ ...rewound, time: 1.05 }, 0.1, false, 1);
    // Without re-baselining this frame would look like a throttle lift from 0.9.
    expect(first.blowoff).toBe(0);
    expect(first.starterEdge).toBe(0);
  });
});
