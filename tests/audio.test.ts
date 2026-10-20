import { describe, expect, it } from "vitest";
import * as Audio from "../src/audio/engine-audio";
import { Engine } from "../src/simulation/engine";
import type { EngineState, FailureType } from "../src/core/types";

function state(rpm = 3000): EngineState {
  return Object.assign(structuredClone(new Engine().state), {
    status: "RUNNING" as const,
    rpm,
    time: 1,
    cylinders: new Engine().state.cylinders.map(c => ({ ...c, combustion: 1 })),
  });
}
function render(s = state(), throttle = 0.5, seconds = 2) {
  const timeline = new Audio.AudioTimeline();
  const synth = new Audio.EngineSynth(48000);
  synth.setFrame(timeline.update(s, throttle, false, 1));
  const left = new Float32Array(seconds * 48000);
  const right = new Float32Array(left.length);
  synth.render(left, right);
  return { left, right, synth, timeline };
}
function rms(data: Float32Array, start = 0, end = data.length) {
  let energy = 0;
  for (let i = start; i < end; i++) energy += data[i] ** 2;
  return Math.sqrt(energy / (end - start));
}
function energyAt(data: Float32Array, hz: number) {
  let real = 0,
    imag = 0;
  for (let i = 24000; i < data.length; i++) {
    const phase = (2 * Math.PI * hz * i) / 48000;
    real += data[i] * Math.cos(phase);
    imag += data[i] * Math.sin(phase);
  }
  return real ** 2 + imag ** 2;
}
function turbulentEnergy(data: Float32Array, start = 24000) {
  // Remove pressure-body frequencies below 1kHz. This measures broadband
  // exhaust/intake texture independently of total loudness.
  let low = 0, energy = 0;
  const alpha = 1 - Math.exp(-2 * Math.PI * 1000 / 48000);
  for (let i = 0; i < data.length; i++) {
    low += (data[i] - low) * alpha;
    if (i >= start) energy += (data[i] - low) ** 2;
  }
  return Math.sqrt(energy / (data.length - start));
}

describe("inline-four PCM audio", () => {
  it("keeps firing after a real gasket failure and damaged engine restart", () => {
    const engine = new Engine();
    engine.ignition = true;
    engine.starter = true;
    engine.throttle = 0.6;
    const advance = (seconds: number) => {
      for (let i = 0; i < seconds * 120; i++) engine.step(1 / 120);
    };
    advance(1);
    engine.starter = false;
    advance(2);
    engine.forceFailure("gasket");
    advance(0.7);
    engine.starter = true;
    advance(1);
    engine.starter = false;
    advance(8);
    expect(engine.state.status).toBe("RUNNING");
    expect(engine.state.activeCylinders).toBe(4);
    expect(engine.state.health.headGasket).toBeLessThanOrEqual(0.1);
    const timeline = new Audio.AudioTimeline();
    const frame = timeline.update(engine.state, engine.throttle, false, 1);
    const firing = new Audio.EngineSynth(48000), noCombustion = new Audio.EngineSynth(48000);
    firing.setFrame(frame);
    noCombustion.setFrame({ ...frame, cylinderPower: [0, 0, 0, 0] });
    const left = new Float32Array(96000), right = new Float32Array(left.length);
    const gasOnly = new Float32Array(left.length);
    firing.render(left, right);
    noCombustion.render(gasOnly, new Float32Array(left.length));
    // Compare against the identical leaked-gas/mechanical layers with all four
    // combustion slots disabled; hiss alone cannot satisfy this regression.
    expect(energyAt(left, frame.rpm / 30)).toBeGreaterThan(energyAt(gasOnly, frame.rpm / 30) * 2);
    expect(frame.cylinderPower?.every(power => power > 0.25)).toBe(true);
  });

  it("opens the exhaust spectrum under drivetrain load at the same RPM and throttle", () => {
    const free = state(3000), loaded = structuredClone(free);
    loaded.driveTorque = 350;
    const a = render(free, 0.15).left, b = render(loaded, 0.15).left;
    expect(turbulentEnergy(b) / rms(b, 24000)).toBeGreaterThan(
      turbulentEnergy(a) / rms(a, 24000) * 1.15,
    );
  });

  it("retains intrinsic engine torque in neutral when drivetrain reaction is zero", () => {
    const lowTorque = state(3000), highTorque = structuredClone(lowTorque);
    lowTorque.gear = highTorque.gear = 0;
    lowTorque.driveTorque = highTorque.driveTorque = 0;
    lowTorque.torque = 20;
    highTorque.torque = 280;
    const a = render(lowTorque, 0.15).left, b = render(highTorque, 0.15).left;
    expect(turbulentEnergy(b) / rms(b, 24000)).toBeGreaterThan(
      turbulentEnergy(a) / rms(a, 24000) * 1.1,
    );
  });

  it("retains turbulent damaged-turbo rasp after the one-shot fault has ended", () => {
    const healthy = state(4000);
    healthy.boost = 1;
    const damaged = structuredClone(healthy);
    damaged.health.turbo = 0.1;
    damaged.boost = 0; // a destroyed turbine no longer makes useful boost
    damaged.failure = { type: "turbo", time: 0.1, cylinder: 0, rpm: 4000, cause: "test", chain: [] };
    damaged.faults = [damaged.failure];
    // Timeline's initial snapshot deliberately produces no one-shot impact.
    const normal = render(healthy, 0.8, 3).left;
    const broken = render(damaged, 0.8, 3).left;
    expect(turbulentEnergy(broken, 96000)).toBeGreaterThan(turbulentEnergy(normal, 96000) * 1.15);
  });

  it("gives a gasket leak persistent gas hiss during a damaged restart", () => {
    const engine = new Engine();
    engine.state = state(2800);
    engine.forceFailure("gasket");
    engine.state.status = "RUNNING";
    const frame = new Audio.AudioTimeline().update(engine.state, 0.7, false, 1);
    const leaking = new Audio.EngineSynth(48000), sealed = new Audio.EngineSynth(48000);
    leaking.setFrame(frame);
    sealed.setFrame({ ...frame, gasketLeak: 0 });
    const broken = new Float32Array(144000), normal = new Float32Array(broken.length);
    leaking.render(broken, new Float32Array(broken.length));
    sealed.render(normal, new Float32Array(normal.length));
    // Hold the simulation's reduced compression constant to isolate escaped
    // gas from the retained combustion pressure train.
    expect(turbulentEnergy(broken, 96000)).toBeGreaterThan(turbulentEnergy(normal, 96000) * 1.15);
  });

  it("bounds a held blocked starter in real sample time across repeated frozen frames", () => {
    const timeline = new Audio.AudioTimeline(), synth = new Audio.EngineSynth(48000);
    const stopped = Object.assign(state(0), { seized: true, status: "FAILED" as const });
    timeline.update(stopped, 0, false, 1);
    stopped.time = 2;
    stopped.starterEngaged = true;
    const left = new Float32Array(96000), right = new Float32Array(left.length);
    for (let offset = 0; offset < left.length; offset += 800) {
      synth.setFrame(timeline.update(stopped, 0, false, 1));
      synth.render(left.subarray(offset, offset + 800), right.subarray(offset, offset + 800));
    }
    expect(rms(left, 0, 4800)).toBeGreaterThan(0.005);
    expect(rms(left, 14400)).toBe(0);
    expect(rms(right, 14400)).toBe(0);
  });

  it("keeps zero shaft RPM silent even when the reported status is CRANKING", () => {
    const stopped = state(0);
    stopped.status = "CRANKING";
    stopped.starterEngaged = true;
    const { left } = render(stopped, 1, 1);
    expect(rms(left, 14400)).toBe(0);
  });

  it("limits a seizure and its stale RPM to a 300ms real-time tail", () => {
    const { synth, timeline } = render();
    const seized = Object.assign(state(3000), { seized: true });
    seized.time = 2;
    seized.status = "FAILED";
    seized.failure = { type: "bearing", time: 2, cylinder: 0, rpm: 3000, cause: "test", chain: [] };
    synth.setFrame(timeline.update(seized, 1, false, 1));
    const left = new Float32Array(48000), right = new Float32Array(48000);
    synth.render(left, right);
    expect(rms(left, 0, 4800)).toBeGreaterThan(0.005);
    expect(rms(left, 14400)).toBe(0);
  });

  it("preserves a missing cylinder in the firing cycle after a damaged restart", () => {
    const healthy = render(state(3000), 0.6).left;
    const damaged = state(3000);
    damaged.cylinders[0].compression = 0;
    const broken = render(damaged, 0.6).left;
    expect(broken).not.toEqual(healthy);
    // A missing firing repeats every 720 degrees (25Hz at 3000 RPM), rather
    // than being a one-shot failure sound that vanishes after the restart.
    expect(energyAt(broken, 25)).toBeGreaterThan(energyAt(healthy, 25) * 4);
    expect(rms(broken, 72000)).toBeLessThan(rms(healthy, 72000) * 0.95);
  });

  it("distinguishes a torn rod, a seized bearing and a leaking gasket by their PCM", () => {
    const sounds = ["rod", "bearing", "gasket"].map((type) => {
      const { synth, timeline } = render();
      const failed = state(0);
      failed.status = "FAILED";
      failed.time = 2;
      failed.failure = {
        type: type as FailureType,
        time: 2,
        cylinder: 0,
        rpm: 3000,
        cause: "test",
        chain: [],
      };
      synth.setFrame(timeline.update(failed, 0, false, 1));
      const left = new Float32Array(24000),
        right = new Float32Array(24000);
      synth.render(left, right);
      return left;
    });
    expect(sounds[0]).not.toEqual(sounds[1]);
    expect(sounds[1]).not.toEqual(sounds[2]);
    expect(rms(sounds[0], 0, 4800)).toBeGreaterThan(rms(sounds[0], 19200));
    expect(rms(sounds[2], 9600, 14400)).toBeGreaterThan(0.001);
  });

  it("does not gate away the impact of an immediately seized engine", () => {
    const timeline = new Audio.AudioTimeline();
    timeline.update(state(), 0.5, false, 1);
    const failed = state(0);
    failed.time = 2;
    failed.status = "FAILED";
    failed.failure = {
      type: "bearing",
      time: 2,
      cylinder: 0,
      rpm: 3000,
      cause: "test",
      chain: [],
    };
    expect(timeline.update(failed, 0, false, 1).audible).toBe(true);
    failed.time = 3;
    expect(timeline.update(failed, 0, false, 1).audible).toBe(false);
  });

  it("marks starter engagement once, without replay or paused engagement clicks", () => {
    const timeline = new Audio.AudioTimeline();
    const starting = state(180);
    starting.status = "CRANKING";
    starting.starterEngaged = true;
    expect(timeline.update(starting, 0, false, 1).starterEdge).toBe(1);
    expect(timeline.update(starting, 0, false, 1).starterEdge).toBe(0);
    starting.time = 2;
    starting.status = "STALLED";
    starting.starterEngaged = false;
    expect(timeline.update(starting, 0, false, 1).starterEdge).toBe(-1);
    starting.time = 3;
    starting.status = "CRANKING";
    starting.starterEngaged = true;
    expect(timeline.update(starting, 0, true, 1).starterEdge).toBe(0);
    expect(timeline.update(starting, 0, false, 1).starterEdge).toBe(0);
    starting.time = 1;
    expect(timeline.update(starting, 0, false, 1).starterEdge).toBe(0);
  });

  it.each([44100, 48000, 96000])(
    "keeps cranking finite and audible at %iHz",
    (sampleRate) => {
      const starter = state(180);
      starter.status = "CRANKING";
      starter.starterEngaged = true;
      const synth = new Audio.EngineSynth(sampleRate);
      synth.setFrame(new Audio.AudioTimeline().update(starter, 0, false, 1));
      const left = new Float32Array(sampleRate),
        right = new Float32Array(sampleRate);
      synth.render(left, right);
      expect(left.every(Number.isFinite)).toBe(true);
      expect(rms(left, Math.round(sampleRate * 0.2))).toBeGreaterThan(0.01);
      expect(Math.max(...left.subarray(0, 40000).map(Math.abs))).toBeLessThan(
        0.95,
      );
    },
  );

  it("produces combustion at two firings per crank revolution", () => {
    const { left } = render();
    expect(energyAt(left, 100)).toBeGreaterThan(energyAt(left, 113) * 15);
    expect(rms(left)).toBeGreaterThan(0.025);
  });

  it("is deterministic across worklet block sizes and provides stereo detail", () => {
    const reference = render().left;
    const { synth, timeline } = render(state(), 0.5, 0);
    synth.setFrame(timeline.update(state(), 0.5, false, 1));
    const left = new Float32Array(reference.length),
      right = new Float32Array(reference.length);
    for (let offset = 0; offset < left.length; offset += 128) {
      synth.render(
        left.subarray(offset, offset + 128),
        right.subarray(offset, offset + 128),
      );
    }
    expect(left).toEqual(reference);
    expect(right.some((sample, i) => Math.abs(sample - left[i]) > 0.001)).toBe(
      true,
    );
  });

  it("increases combustion and induction energy under load", () => {
    expect(rms(render(state(), 1).left)).toBeGreaterThan(
      rms(render(state(), 0).left) * 1.4,
    );
  });

  it("keeps legacy limiter-only audio frames rhythmic", () => {
    const cut = state(7200);
    cut.fuelCut = true;
    const frame = new Audio.AudioTimeline().update(cut, 1, false, 1);
    delete frame.combustionCut;
    const synth = new Audio.EngineSynth(48000);
    synth.setFrame(frame);
    const left = new Float32Array(96000);
    synth.render(left, new Float32Array(left.length));
    const windows: number[] = [];
    for (let i = 24000; i < left.length - 480; i += 480)
      windows.push(rms(left, i, i + 480));
    windows.sort((a, b) => a - b);
    expect(windows[Math.floor(windows.length * 0.8)]).toBeGreaterThan(
      windows[Math.floor(windows.length * 0.2)] * 1.6,
    );
  });

  it("has uneven idle, distinct starter cranking, and bearing distress", () => {
    const idle = render(state(850), 0.04).left;
    expect(rms(idle)).toBeGreaterThan(0.02);
    const starter = state(220);
    starter.status = "CRANKING";
    starter.starterEngaged = true;
    const cranking = render(starter, 0).left;
    expect(rms(cranking)).toBeGreaterThan(0.01);
    expect(cranking).not.toEqual(idle);
    const damaged = state();
    damaged.wear = 0.9;
    damaged.oilPressure = 0;
    damaged.cylinders.forEach((c) => {
      c.lubrication = 0;
      c.knock = 0.8;
    });
    expect(rms(render(damaged).left)).toBeGreaterThan(rms(render().left));
  });

  it("releases a decaying blowoff burst when lifting a boosted engine", () => {
    const boosted = state();
    boosted.boost = 1.8;
    const { synth, timeline } = render(boosted, 1, 1);
    const lifted = state();
    lifted.time = 2;
    synth.setFrame(timeline.update(lifted, 0, false, 1));
    const left = new Float32Array(48000),
      right = new Float32Array(48000);
    synth.render(left, right);
    expect(rms(left, 0, 8000)).toBeGreaterThan(rms(left, 40000, 48000) * 1.3);
  });

  it("fades paused, muted, and stopped engines to exact silence", () => {
    for (const mode of ["paused", "muted", "off"]) {
      const { synth, timeline } = render();
      const next = state();
      next.time = 2;
      if (mode === "off") {
        next.status = "OFF";
        next.rpm = 0;
      }
      synth.setFrame(
        timeline.update(next, 1, mode === "paused", mode === "muted" ? 0 : 1),
      );
      const left = new Float32Array(48000),
        right = new Float32Array(48000);
      synth.render(left, right);
      expect(rms(left, 24000)).toBe(0);
    }
  });

  it("leaves headroom for maximum boost, wear, knock and failure transients", () => {
    const damaged = state(16000);
    damaged.wear = 1;
    damaged.boost = 4;
    damaged.cylinders.forEach((c) => {
      c.knock = 1;
      c.lubrication = 0;
    });
    const { left, right, synth, timeline } = render(damaged, 1);
    damaged.time = 2;
    damaged.status = "FAILED";
    damaged.failure = {
      type: "rod",
      time: 2,
      cylinder: 1,
      rpm: 16000,
      cause: "test",
      chain: [],
    };
    synth.setFrame(timeline.update(damaged, 0, false, 1));
    const impactLeft = new Float32Array(48000),
      impactRight = new Float32Array(48000);
    synth.render(impactLeft, impactRight);
    expect(rms(impactLeft, 0, 4800)).toBeGreaterThan(
      rms(impactLeft, 40000, 48000) * 2,
    );
    for (const channel of [left, right, impactLeft, impactRight]) {
      expect(channel.every(Number.isFinite)).toBe(true);
      expect(
        Math.max(...channel.subarray(0, 40000).map(Math.abs)),
      ).toBeLessThan(0.95);
    }
  });
});

describe("audio event timeline", () => {
  it("plays each cumulative fault once without replaying the first failure", () => {
    const timeline = new Audio.AudioTimeline();
    timeline.update(state(), 1, false, 1);
    const first = { type: "valve" as const, time: 2, cylinder: 0, rpm: 3000, cause: "test", chain: [] };
    const second = { ...first, type: "gasket" as const, time: 3 };
    const damaged = Object.assign(state(), { faults: [first], failure: first, time: 2 });
    expect(timeline.update(damaged, 1, false, 1).impact).toBeGreaterThan(0);
    damaged.time = 3;
    Object.assign(damaged, { faults: [first, second] });
    const next = timeline.update(damaged, 1, false, 1);
    expect(next.impact).toBeGreaterThan(0);
    expect(next.failureType).toBe("gasket");
    expect(timeline.update(damaged, 1, false, 1).impact).toBe(0);
    damaged.time = 2;
    expect(timeline.update(damaged, 1, false, 1).impact).toBe(0);
  });

  it("tracks a blocked starter engagement independently of FAILED status", () => {
    const timeline = new Audio.AudioTimeline();
    const blocked = Object.assign(state(0), { status: "FAILED" as const, seized: true, starterEngaged: false });
    timeline.update(blocked, 0, false, 1);
    blocked.time = 2;
    blocked.starterEngaged = true;
    expect(timeline.update(blocked, 0, false, 1).starterEdge).toBe(1);
    blocked.time = 3;
    expect(timeline.update(blocked, 0, false, 1).starterEdge).toBe(0);
    blocked.time = 4;
    blocked.starterEngaged = false;
    expect(timeline.update(blocked, 0, false, 1).starterEdge).toBe(-1);
  });

  it("does not mistake a replay scrub to OFF at time zero for a new experiment", () => {
    const timeline = new Audio.AudioTimeline();
    const off = new Engine().state;
    timeline.update(off, 0, false, 1);
    timeline.update(state(), 0.5, false, 1);
    const failed = state(0);
    failed.time = 2;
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
    timeline.update(off, 0, false, 1);
    const starting = { ...state(180), status: "CRANKING" as const };
    expect(timeline.update(starting, 0, false, 1).starterEdge).toBe(0);
    // The OFF frame at time zero is not a rewind, but the cranking frame at
    // t=1 is the start of the replayed window: that pass re-announces the
    // failure once when it reaches it.
    expect(timeline.update(failed, 0, false, 1).impact).toBeGreaterThan(0);
    expect(timeline.update(failed, 0, false, 1).impact).toBe(0);
  });

  it("does not invent limiter cuts from accumulated stress after the ECU fuel cut ends", () => {
    const stressed = state(8000);
    stressed.limiterStress = 1;
    stressed.fuelCut = false;
    const timeline = new Audio.AudioTimeline();
    expect(timeline.update(stressed, 1, false, 1).limiter).toBe(false);
  });

  it("allows an early new-run failure after explicit rebuild without confusing replay rewind", () => {
    const timeline = new Audio.AudioTimeline();
    const old = state();
    old.time = 300;
    timeline.update(old, 1, false, 1);
    const failed = state();
    failed.time = 0.1;
    failed.status = "FAILED";
    failed.failure = {
      type: "bearing",
      time: 0.1,
      cylinder: 0,
      rpm: 3000,
      cause: "test",
      chain: [],
    };
    expect(timeline.update(failed, 1, false, 1).impact).toBe(0);
    timeline.reset();
    const starting = state(220);
    starting.time = 0.05;
    starting.status = "CRANKING";
    timeline.update(starting, 0, false, 1);
    expect(timeline.update(failed, 1, false, 1).impact).toBeGreaterThan(0);
  });

  it("plays one failure impact per forward pass, not during pause or twice in a pass", () => {
    const timeline = new Audio.AudioTimeline();
    const running = state();
    expect(timeline.update(running, 1, false, 1).impact).toBe(0);
    const failed = state();
    failed.time = 2;
    failed.status = "FAILED";
    failed.failure = {
      type: "rod",
      time: 2,
      cylinder: 1,
      rpm: 6000,
      cause: "test",
      chain: [],
    };
    expect(timeline.update(failed, 1, false, 1).impact).toBeGreaterThan(0);
    expect(timeline.update(failed, 1, false, 1).impact).toBe(0);
    expect(timeline.update(failed, 1, true, 1).impact).toBe(0);
    timeline.update(running, 1, false, 1);
    // The rewind starts a new forward pass: its replay hears the failure once
    // more, and still never twice inside that pass.
    expect(timeline.update(failed, 1, false, 1).impact).toBeGreaterThan(0);
    expect(timeline.update(failed, 1, false, 1).impact).toBe(0);
  });

  it("does not defer a paused failure impact until resume", () => {
    const timeline = new Audio.AudioTimeline();
    timeline.update(state(), 1, false, 1);
    const failed = state();
    failed.time = 2;
    failed.status = "FAILED";
    failed.failure = {
      type: "bearing",
      time: 2,
      cylinder: 0,
      rpm: 3000,
      cause: "test",
      chain: [],
    };
    expect(timeline.update(failed, 1, true, 1).impact).toBe(0);
    expect(timeline.update(failed, 1, false, 1).impact).toBe(0);
  });
});


it("keeps a real engine audible through throttle release, overrun and idle", () => {
  const engine = new Engine(), timeline = new Audio.AudioTimeline(), synth = new Audio.EngineSynth(48000);
  engine.ignition = true; engine.starter = true; engine.throttle = 0.6;
  for (let i=0;i<360;i++) engine.step(1/120);
  engine.starter = false; engine.throttle = 0;
  let sawOverrun = false, sawIdle = false;
  for (let block=0;block<40;block++) {
    const samples = new Float32Array(4800);
    for (let i=0;i<12;i++) {
      engine.step(1/120);
      const frame=timeline.update(engine.state,0,false,1);
      expect(frame.audible).toBe(true);
      synth.setFrame(frame);
      synth.render(samples.subarray(i*400,(i+1)*400),new Float32Array(400));
    }
    if(engine.state.overrunCut) {
      sawOverrun=true;
      expect(rms(samples)).toBeGreaterThan(0.025);
    } else if(engine.state.rpm<1300) {
      sawIdle=true;
      expect(rms(samples)).toBeGreaterThan(0.025);
    }
  }
  expect(sawOverrun).toBe(true); expect(sawIdle).toBe(true);
});
