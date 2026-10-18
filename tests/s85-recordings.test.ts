import { expect, it } from "vitest";
import {
  validateS85RecordingBank,
  s85RecordingMix,
  approvedS85Recordings,
  canUseS85Recordings,
  type S85RecordingBank,
} from "../src/audio/s85-recordings";
import type { AudioFrame } from "../src/audio/engine-audio";
import { AudioTimeline } from "../src/audio/engine-audio";
import { Engine } from "../src/simulation/engine";
import { engineSetup } from "../src/data/engines";

// Metadata for original generated test signals, never a shipped BMW recording.
export const recordingFixture = (): S85RecordingBank => ({
  engineId: "bmw-s85",
  configuration: "Test signals only",
  rights: {
    author: "Engine Lab tests",
    license: "CC0-1.0",
    sourceUrl: "https://example.org/original-test-signals",
    embeddedUse: true,
    verified: true,
    attribution: "Original software test fixture",
  },
  clips: [
    {
      id: "start",
      role: "startup",
      rpm: 0,
      load: 0,
      url: "/assets/audio/s85/test-start.wav",
      gain: 0.5,
    },
    ...([850, 1500, 3000, 5000, 7500] as const).map((rpm, i) => ({
      id: `run-${rpm}`,
      role: (["idle", "low", "low", "mid", "high"] as const)[i],
      rpm,
      load: 0.7,
      url: `/assets/audio/s85/test-${rpm}.wav`,
      gain: 0.5,
      loopStart: 0.1,
      loopEnd: 1.1,
    })),
    ...[850, 1500, 3000, 5000, 7500].map((rpm) => ({
      id: `decel-${rpm}`,
      role: "deceleration" as const,
      rpm,
      load: 0,
      url: `/assets/audio/s85/test-decel-${rpm}.wav`,
      gain: 0.5,
      loopStart: 0.1,
      loopEnd: 1.1,
    })),
  ],
});
const frame = (rpm: number): AudioFrame => ({
  engineId: "bmw-s85",
  rpm,
  throttle: 0.7,
  load: 0.7,
  status: "RUNNING",
  boost: 0,
  wear: 0,
  knock: 0,
  dry: 0,
  limiter: false,
  volume: 0.5,
  audible: true,
  impact: 0,
  blowoff: 0,
  spray: 0,
  cylinderPower: Array(10).fill(1),
});

it("accepts a real healthy cold-start timeline even before oil pressure has built", () => {
  const engine = new Engine(engineSetup("bmw-s85")),
    timeline = new AudioTimeline();
  engine.ignition = engine.starter = true;
  engine.step(1 / 120);
  const starting = timeline.update(engine.state, 0, false, 0.5);
  expect(starting.starterEngaged).toBe(true);
  expect(canUseS85Recordings(starting)).toBe(true);
  for (let i = 0; i < 360; i++) engine.step(1 / 120);
  engine.starter = false;
  engine.step(1 / 120);
  const running = timeline.update(engine.state, 0, false, 0.5);
  expect(running.status).toBe("RUNNING");
  expect(canUseS85Recordings(running)).toBe(true);
});

it("does not ship or approve a recording bank without acquired recordings", () => {
  expect(approvedS85Recordings).toBeUndefined();
});
it("rejects missing embedded-use rights, missing roles and nonlocal or invalid recording resources", () => {
  const bank = recordingFixture();
  expect(() => validateS85RecordingBank(bank)).not.toThrow();
  expect(() =>
    validateS85RecordingBank({
      ...bank,
      rights: { ...bank.rights, embeddedUse: false },
    }),
  ).toThrow(/rights/i);
  expect(() =>
    validateS85RecordingBank({
      ...bank,
      rights: { ...bank.rights, embeddedUse: "false", verified: "false" },
    } as unknown as S85RecordingBank),
  ).toThrow(/rights/i);
  expect(() =>
    validateS85RecordingBank({
      ...bank,
      clips: bank.clips.filter((c) => c.role !== "high"),
    }),
  ).toThrow(/high/i);
  for (const url of [
    "https://example.org/a.wav",
    "/assets/audio/s85/../a.wav",
  ]) {
    expect(() =>
      validateS85RecordingBank({
        ...bank,
        clips: bank.clips.map((c, i) => (i ? c : { ...c, url })),
      }),
    ).toThrow(/resource/i);
  }
  expect(() =>
    validateS85RecordingBank({
      ...bank,
      clips: bank.clips.map((c) =>
        c.role === "idle" ? { ...c, loopEnd: 0.05 } : c,
      ),
    }),
  ).toThrow(/loop/i);
});
it("crossfades matching RPM voices at equal power without shifting any clip across the whole RPM range", () => {
  const bank = recordingFixture();
  validateS85RecordingBank(bank);
  const voices = s85RecordingMix(bank, frame(2125));
  expect(voices).toHaveLength(2);
  expect(voices.map((v) => v.id)).toEqual(["run-1500", "run-3000"]);
  expect(voices[0].weight).toBeCloseTo(Math.SQRT1_2, 7);
  expect(voices[1].weight).toBeCloseTo(Math.SQRT1_2, 7);
  expect(voices[0].rate).toBeCloseTo(2125 / 1500, 7);
  expect(voices[1].rate).toBeCloseTo(2125 / 3000, 7);
  for (let rpm = 700; rpm <= 8250; rpm += 25) {
    const mix = s85RecordingMix(bank, frame(rpm));
    expect(mix.reduce((sum, v) => sum + v.weight * v.weight, 0)).toBeCloseTo(
      1,
      7,
    );
    mix.forEach((v) => {
      expect(v.rate).toBeGreaterThanOrEqual(2 / 3);
      expect(v.rate).toBeLessThanOrEqual(1.5);
    });
  }
});
it("uses recorded deceleration on real fuel cut and suppresses playback on stop, pause, engine swap or mechanical damage", () => {
  const bank = recordingFixture(),
    f = frame(5000);
  expect(
    s85RecordingMix(bank, { ...f, overrun: true }).map((v) => v.id),
  ).toEqual(["decel-5000"]);
  expect(
    s85RecordingMix(bank, { ...f, combustionCut: true }).map((v) => v.id),
  ).toEqual(["decel-5000"]);
  // Fuel-off cylinders intentionally produce zero power; that is not a
  // mechanical fault and must still play the real overrun recording.
  expect(
    s85RecordingMix(bank, {
      ...f,
      overrun: true,
      combustionCut: true,
      cylinderPower: Array(10).fill(0),
      cylinderCompression: Array(10).fill(1),
    }).map((v) => v.id),
  ).toEqual(["decel-5000"]);
  for (const change of [
    { audible: false },
    { status: "OFF" as const, rpm: 0 },
    { engineId: "i4-turbo" as const },
    { seized: true },
    { exhaustLeak: 0.2 },
    { cylinderPower: [0, ...Array(9).fill(1)] },
  ])
    expect(s85RecordingMix(bank, { ...f, ...change })).toEqual([]);
});
