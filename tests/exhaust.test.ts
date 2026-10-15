import { expect, it } from "vitest";
import * as T from "three";
import { Engine } from "../src/simulation/engine";
import {
  freshExhaust,
  stepExhaust,
  ignitionEfficiency,
} from "../src/simulation/exhaust";
import { experiments } from "../src/game/experiments";
import { defaultSetup } from "../src/data/catalog";
import { freshSave, validateSave } from "../src/persistence/save";
import { History } from "../src/core/history";
import { AudioTimeline, EngineSynth } from "../src/audio/engine-audio";
import { EngineModel } from "../src/graphics/engine-model";
import { ExhaustPlume } from "../src/graphics/exhaust-plume";
import type { Setup } from "../src/core/types";

const advance = (e: Engine, seconds: number) => {
  for (let i = 0; i < seconds * 120; i++) e.step(1 / 120);
};
const running = (patch: Partial<Setup> = {}) => {
  const e = new Engine({ ...structuredClone(defaultSetup), ...patch, load: 0 });
  e.ignition = true;
  e.state.status = "RUNNING";
  e.state.rpm = 4000;
  e.throttle = 0.6;
  e.state.exhaustGasTemp = 700;
  e.state.exhaustTemp = 400;
  return e;
};

it("stock fuel cut does not invent pops or smoke on a hot, healthy engine", () => {
  const e = running();
  advance(e, 3);
  e.throttle = 0;
  advance(e, 0.1);
  expect(e.state.overrunCut).toBe(true);
  advance(e, 3);
  expect(e.state.exhaust!.afterfireSequence).toBe(0);
  expect(
    e.state.exhaust!.oil + e.state.exhaust!.steam + e.state.exhaust!.soot,
  ).toBe(0);
  expect(e.state.oilLevel).toBe(4.5);
  expect(e.state.coolantLevel).toBe(100);
});

it.each(["wetGasket", "oilTurbo", "wornPistons", "richSmoke"])(
  "%s changes exhaust composition and the corresponding real inventory",
  (id) => {
    const e = running(experiments[id].patch);
    advance(e, 8);
    const x = e.state.exhaust!;
    expect(e.state.status).toBe("RUNNING");
    if (id === "wetGasket") {
      expect(x.steam).toBeGreaterThan(0.1);
      expect(x.coolantBurned).toBeGreaterThan(0);
      expect(e.state.coolantLevel! + x.coolantBurned).toBeCloseTo(100, 8);
      expect(e.state.cylinders[0].compression).toBeLessThan(1);
    } else if (id === "richSmoke") {
      expect(x.soot).toBeGreaterThan(0.1);
      expect(x.oilBurned).toBe(0);
      expect(x.coolantBurned).toBe(0);
    } else {
      expect(x.oil).toBeGreaterThan(0.1);
      expect(x.oilBurned).toBeGreaterThan(0);
      expect(e.state.oilLevel + e.state.oilSpilled + x.oilBurned).toBeCloseTo(
        4.5,
        8,
      );
      expect(x.coolantBurned).toBe(0);
    }
  },
);

it("fluid smoke ends when its inventory is empty; fuel smoke is independent", () => {
  const e = running({
    gasketCondition: 0.1,
    turboOilLeak: 1,
    oil: 0,
    coolant: 0,
    afr: 10.5,
  });
  const s = e.state;
  s.throttlePlate = 0.8;
  s.cylinders.forEach((c) => {
    c.combustion = 1;
  });
  for (let i = 0; i < 120; i++) {
    s.time += 1 / 120;
    stepExhaust(s, e.setup, true, 0, 42, 1 / 120);
  }
  expect(s.exhaust!.steam).toBe(0);
  expect(s.exhaust!.oil).toBe(0);
  expect(s.exhaust!.soot).toBeGreaterThan(0);
  expect(s.oilLevel).toBe(0);
});

it("cold condensation fades when the exhaust warms without consuming coolant", () => {
  const e = running({ ambient: 5 });
  const s = e.state;
  s.exhaustTemp = 10;
  s.throttlePlate = 0.5;
  s.cylinders.forEach((c) => {
    c.combustion = 1;
  });
  for (let i = 0; i < 120; i++) stepExhaust(s, e.setup, true, 0, 42, 1 / 120);
  expect(s.exhaust!.condensation).toBeGreaterThan(0.1);
  s.exhaustTemp = 90;
  for (let i = 0; i < 5 * 120; i++)
    stepExhaust(s, e.setup, true, 0, 42, 1 / 120);
  expect(s.exhaust!.condensation).toBeLessThan(0.001);
  expect(s.exhaust!.coolantBurned).toBe(0);
});

it("hot misfires and deliberate lift fuel cause deterministic, fuel-consuming events", () => {
  const a = running(experiments.liftPops.patch),
    b = running(experiments.liftPops.patch);
  advance(a, 3);
  advance(b, 3);
  a.throttle = b.throttle = 0;
  advance(a, 3);
  advance(b, 3);
  expect(a.state.overrunCut).toBe(false);
  expect(a.state.exhaust!.afterfireSequence).toBeGreaterThan(0);
  expect(a.state.exhaust).toEqual(b.state.exhaust);
  const miss = running(experiments.hotMisfire.patch);
  advance(miss, 5);
  expect(miss.state.exhaust!.afterfireSequence).toBeGreaterThan(0);
  expect(ignitionEfficiency(a.setup)).toBeLessThan(
    ignitionEfficiency(defaultSetup),
  );
});

it("cold raw fuel does not flash, and stopped/seized motors do not feed it", () => {
  const e = running({ spark: 0 });
  const s = e.state;
  s.exhaustGasTemp = s.exhaustTemp = 20;
  s.throttlePlate = 1;
  for (let i = 0; i < 240; i++) {
    s.time += 1 / 120;
    s.crankCycles = i;
    stepExhaust(s, e.setup, true, i - 1, 42, 1 / 120);
  }
  expect(s.exhaust!.fuel).toBeGreaterThan(0.1);
  expect(s.exhaust!.afterfireSequence).toBe(0);
  const stored = s.exhaust!.fuel;
  s.status = "OFF";
  s.rpm = 0;
  stepExhaust(s, e.setup, false, 240, 42, 1);
  expect(s.exhaust!.fuel).toBeLessThan(stored);
});

it("repair resets composition/events and History preserves exact captured emissions", () => {
  const e = running(experiments.lateIgnition.patch);
  advance(e, 5);
  const h = new History();
  h.record(e.state, true);
  const saved = structuredClone(h.frames[0].exhaust);
  e.repair();
  expect(e.state.exhaust).toEqual(freshExhaust());
  expect(h.frames[0].exhaust).toEqual(saved);
});

it("v1 saves accept the new controls, supply old defaults and reject malformed values", () => {
  const save = freshSave();
  save.setup = {
    ...save.setup,
    ...experiments.liftPops.patch,
    turboOilLeak: 0.7,
  };
  expect(validateSave(save)?.setup.overrunFuel).toBe(true);
  delete save.setup.ignitionTiming;
  delete save.setup.overrunFuel;
  expect(validateSave(save)?.setup.ignitionTiming).toBe(12);
  for (const patch of [
    { ignitionTiming: -11 },
    { overrunFuel: 1 },
    { turboOilLeak: -1 },
    { gasketCondition: 2 },
  ])
    expect(
      validateSave({ ...save, setup: { ...save.setup, ...patch } }),
    ).toBeNull();
});

it("audio consumes each afterfire once and suppresses repeats, rewind and paused events", () => {
  const e = running();
  const timeline = new AudioTimeline();
  timeline.update(e.state, 0.6, false, 1);
  e.state.time = 1;
  Object.assign(e.state.exhaust!, {
    afterfireSequence: 1,
    afterfireTime: 1,
    afterfireStrength: 0.8,
  });
  const pop = timeline.update(e.state, 0.6, false, 1);
  expect(pop.afterfire).toBe(0.8);
  expect(timeline.update(e.state, 0.6, false, 1).afterfire).toBe(0);
  e.state.time = 0.5;
  expect(timeline.update(e.state, 0.6, false, 1).afterfire).toBe(0);
  e.state.time = 2;
  Object.assign(e.state.exhaust!, { afterfireSequence: 2, afterfireTime: 2 });
  expect(timeline.update(e.state, 0.6, true, 1).afterfire).toBe(0);
  e.state.time = 2.01;
  expect(timeline.update(e.state, 0.6, false, 1).afterfire).toBe(0);
  const withPop = new EngineSynth(48000),
    quiet = new EngineSynth(48000);
  withPop.setFrame(pop);
  quiet.setFrame({ ...pop, afterfire: 0 });
  const a = new Float32Array(4800),
    b = new Float32Array(4800);
  withPop.render(a, new Float32Array(a.length));
  quiet.render(b, new Float32Array(b.length));
  expect(a.every(Number.isFinite)).toBe(true);
  expect(a.some((value, i) => Math.abs(value - b[i]) > 0.001)).toBe(true);
});

it("a hollow named outlet emits bounded, replay-stable particles and event flames", () => {
  const model = new EngineModel();
  const tip = model.group.getObjectByName("Open exhaust tailpipe") as T.Mesh;
  const mouth = model.group.getObjectByName("Exhaust gas outlet")!;
  expect(tip).toBeDefined();
  expect(mouth.parent).toBe(tip);
  expect(tip.geometry.getAttribute("position").count).toBeGreaterThan(100);
  const plume = new ExhaustPlume(mouth),
    e = running(experiments.wetGasket.patch);
  advance(e, 2);
  plume.update(e.state);
  expect(plume.group.children).toHaveLength(26);
  const positions = plume.group.children.map((o) => o.position.toArray());
  plume.update(structuredClone(e.state));
  expect(plume.group.children.map((o) => o.position.toArray())).toEqual(
    positions,
  );
  expect(plume.group.children.filter((o) => o.visible).length).toBeGreaterThan(
    10,
  );
  e.state.exhaust!.afterfireTime = e.state.time - 0.03;
  e.state.exhaust!.afterfireStrength = 0.8;
  plume.update(e.state);
  expect(plume.group.children.at(-1)!.visible).toBe(true);
  plume.dispose();
  model.impacts.dispose();
});
