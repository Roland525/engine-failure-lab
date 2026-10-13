import { expect, it } from "vitest";
import * as T from "three";
import { Engine } from "../src/simulation/engine";
import {
  updateTransmission,
  shiftTransmission,
} from "../src/simulation/transmission";
import { ImpactDamage } from "../src/graphics/impact-damage";
import { AssemblyBuilder } from "../src/graphics/geometry";
import { AudioTimeline } from "../src/audio/engine-audio";
import { tunes, gearboxTunes } from "../src/data/tuning";
import { freshSave, validateSave } from "../src/persistence/save";
import type { Strike } from "../src/core/types";
import { experiments } from "../src/game/experiments";
import { EngineModel } from "../src/graphics/engine-model";
const strike = (target: Strike["target"], energy = 150): Strike => ({
  mesh: 0,
  target,
  energy,
  cylinder: 0,
  point: [0, 0, 0.5],
  normal: [0, 0, 1],
});
const advance = (e: Engine, seconds: number) => {
  for (let i = 0; i < seconds * 120; i++) e.step(1 / 120);
};

it("a small cast-block tap does not destroy compression or seize the engine", () => {
  const e = new Engine();
  expect(e.strike(strike("block", 15))).toBe(true);
  expect(e.state.impacts![0].depth).toBe(0);
  expect(e.state.faults).toEqual([]);
  expect(e.state.seized).toBe(false);
  expect(e.state.health.headGasket).toBe(1);
});
it("dented sump restricts pickup and a ruptured sump loses conserved oil, even stopped", () => {
  const e = new Engine();
  e.strike(strike("oil"));
  expect(e.state.impacts![0].depth).toBeGreaterThan(0.08);
  expect(e.state.health.oilPump).toBeLessThan(1);
  advance(e, 10);
  expect(e.state.oilLevel).toBeLessThan(4.5);
  expect(e.state.oilLevel + e.state.oilSpilled).toBeCloseTo(4.5, 8);
  expect(e.state.warnings).toContain("OIL LEAK");
  expect(e.state.seized).toBe(false);
});
it("radiator strikes reduce cooling and drain only the coolant circuit", () => {
  const e = new Engine();
  e.strike(strike("coolant"));
  advance(e, 20);
  expect(e.state.coolantLevel).toBeLessThan(99);
  expect(e.state.health.cooling).toBeLessThan(1);
  expect(e.state.oilLevel).toBe(4.5);
});
it("casting fractures accumulate locally, not at a remote hit point", () => {
  const e = new Engine();
  e.strike(strike("block"));
  e.strike({ ...strike("block"), point: [2, 0, 0] });
  expect(e.state.impacts!.every((i) => !i.crack)).toBe(true);
  e.strike(strike("block"));
  expect(e.state.impacts!.at(-1)!.crack).toBe(true);
});
it("direct repeated valve blows cause a recoverable local compression failure", () => {
  const e = new Engine();
  e.strike(strike("valve"));
  e.strike(strike("valve"));
  expect(e.state.failure?.type).toBe("valve");
  expect(e.state.failure?.cause).toContain("молотком");
  expect(e.state.cylinders[0].compression).toBeLessThan(0.2);
  expect(e.state.seized).toBe(false);
  expect(e.state.cylinders[1].compression).toBe(1);
});
it("striking an already failed valve does not rewrite another component's failure cause", () => {
  const e = new Engine();
  e.forceFailure("valve");
  e.forceFailure("turbo");
  const cause = e.state.failure!.cause;
  e.strike(strike("valve"));
  expect(e.state.failure!.type).toBe("turbo");
  expect(e.state.failure!.cause).toBe(cause);
  expect(e.state.faults).toHaveLength(2);
});
it("gearbox case damage misaligns bearings, leaks separately and can be serviced separately", () => {
  const e = new Engine();
  e.strike(strike("gearbox"));
  e.strike(strike("gearbox"));
  e.strike({ ...strike("oil"), mesh: 1 });
  advance(e, 10);
  const box = e.state.transmission!;
  expect(box.bearing).toBeLessThan(1);
  expect(box.oilLevel).toBeLessThan(2);
  expect(box.oilLevel + box.leakedOil).toBeCloseTo(2, 8);
  const pump = e.state.health.oilPump;
  e.serviceTransmission();
  expect(e.state.transmission!.bearing).toBe(1);
  expect(e.state.impactLeaks!.gearbox).toBe(0);
  expect(e.state.health.oilPump).toBe(pump);
  expect(e.state.impacts!.every((i) => i.target !== "gearbox")).toBe(true);
  const sequence = e.state.impactSequence!;
  e.strike(strike("gearbox"));
  expect(e.state.impacts!.at(-1)!.id).toBe(sequence + 1);
});
it("invalid strike inputs cannot poison simulation or exceed the bounded history", () => {
  const e = new Engine();
  expect(e.strike({ ...strike("oil"), energy: NaN })).toBe(false);
  expect(e.strike({ ...strike("oil"), point: [Infinity, 0, 0] })).toBe(false);
  expect(e.strike({ ...strike("oil"), normal: [0, 0, 0] })).toBe(false);
  for (let i = 0; i < 64; i++) e.strike(strike("other", 5));
  expect(e.strike(strike("other"))).toBe(false);
  expect(e.state.impacts).toHaveLength(64);
  e.repair();
  expect(e.state.impacts ?? []).toHaveLength(0);
});
it("healthy oil does not prevent overload tooth fatigue, and rated gears resist it", () => {
  const stock = new Engine().state,
    race = new Engine().state;
  for (const s of [stock, race]) {
    s.gear = 2;
    s.rpm = 3000;
    s.driveTorque = 3000;
    s.transmission!.film = 1;
    s.transmission!.inputTorque = 650;
  }
  race.transmission!.rating = 750;
  for (let i = 0; i < 30 * 120; i++) {
    updateTransmission(stock, 1 / 120);
    updateTransmission(race, 1 / 120);
  }
  expect(stock.transmission!.gears[1]).toBeLessThan(0.12);
  expect(stock.transmission!.faults).toContain("gear:2");
  expect(stock.transmission!.debris).toBeGreaterThan(0);
  expect(race.transmission!.gears[1]).toBeGreaterThan(0.99);
  expect(stock.seized).toBe(false);
});
it("rated normal running remains intact over ten minutes", () => {
  const s = new Engine().state;
  s.gear = 3;
  s.rpm = 3000;
  s.driveTorque = 1200;
  s.transmission!.film = 1;
  s.transmission!.inputTorque = 280;
  for (let i = 0; i < 600 * 120; i++) updateTransmission(s, 1 / 120);
  expect(s.transmission!.gears[2]).toBeGreaterThan(0.99);
  expect(s.transmission!.faults).toEqual([]);
});
it("a real brake-held boosted engine strips second gear while the engine keeps running", () => {
  const e = new Engine();
  e.configure({ ...experiments.torqueAbuse.patch, load: 0 });
  e.ignition = true;
  e.state.status = "RUNNING";
  e.state.rpm = 3500;
  e.state.gear = 2;
  e.state.speedKph = 45;
  e.throttle = 1;
  e.brake = 1;
  advance(e, 90);
  expect(e.state.transmission!.faults).toContain("gear:2");
  expect(e.state.driveTorque).toBe(0);
  expect(e.state.status).toBe("RUNNING");
  expect(e.state.seized).toBe(false);
});
it("hitting a gear damages only its selected teeth and hitting the clutch reduces drive capacity", () => {
  const e = new Engine();
  e.strike({ ...strike("gear"), gear: 3 });
  e.strike({ ...strike("gear"), gear: 3 });
  expect(e.state.transmission!.gears[2]).toBeLessThan(0.12);
  expect(e.state.transmission!.gears[0]).toBe(1);
  e.strike(strike("clutch"));
  expect(e.state.transmission!.clutch).toBeLessThan(0.5);
  expect(e.state.oilLevel).toBe(4.5);
  expect(e.strike({ ...strike("gear"), gear: 8 })).toBe(false);
});
it("repeated unsafe downshifts damage selected teeth and synchronizers", () => {
  const s = new Engine().state;
  s.speedKph = 130;
  s.rpm = 2000;
  for (let i = 0; i < 8; i++) shiftTransmission(s, 1);
  expect(s.transmission!.gears[0]).toBeLessThan(0.12);
  expect(s.transmission!.synchronizer).toBeLessThan(0.4);
  expect(s.transmission!.gears[1]).toBe(1);
});
it("hammer audio is audible at standstill and never repeats while scrubbing", () => {
  const e = new Engine(),
    audio = new AudioTimeline();
  audio.update(e.state, 0, false, 1);
  e.strike(strike("oil"));
  advance(e, 0.02);
  const heard = audio.update(e.state, 0, false, 1);
  expect(heard.impact).toBeGreaterThan(0.5);
  expect(heard.audible).toBe(true);
  expect(audio.update(e.state, 0, false, 1).impact).toBe(0);
  const old = structuredClone(e.state);
  old.time = 0;
  expect(audio.update(old, 0, false, 1).impact).toBe(0);
  advance(e, 1);
  expect(audio.update(e.state, 0, false, 1).audible).toBe(false);
});
it("tuning round-trips through legacy-compatible saves and does not heal existing damage", () => {
  const e = new Engine();
  e.strike(strike("oil"));
  const health = e.state.health.oilPump;
  e.configure(tunes.track.patch);
  e.configure(gearboxTunes.race.patch);
  expect(e.state.health.oilPump).toBe(health);
  expect(e.state.transmission!.rating).toBe(750);
  const save = freshSave();
  save.setup = e.setup;
  expect(validateSave(save)?.setup.finalDrive).toBe(3.6);
  save.setup.gearboxRating = Infinity;
  expect(validateSave(save)).toBeNull();
});
it("local mesh dents restore on rewind, keep shared geometry pristine and reconstruct deterministically", () => {
  const builder = new AssemblyBuilder(new T.Group());
  const geometry = new T.BoxGeometry(1, 1, 1, 8, 8, 8);
  const mesh = builder.mesh(geometry, [0, 0, 0], 0x888888, "oil");
  const sibling = new T.Mesh(geometry);
  const baseline = Array.from(geometry.getAttribute("position").array);
  const damage = new ImpactDamage(builder.zones),
    e = new Engine();
  e.strike(strike("oil"));
  damage.update(e.state.impacts);
  const dent = Array.from(mesh.geometry.getAttribute("position").array);
  expect(mesh.geometry).not.toBe(geometry);
  expect(dent).not.toEqual(baseline);
  expect(Array.from(sibling.geometry.getAttribute("position").array)).toEqual(
    baseline,
  );
  expect(dent.every(Number.isFinite)).toBe(true);
  expect(damage.update(e.state.impacts)).toBe(false);
  damage.restoreSources();
  expect(mesh.geometry).toBe(geometry);
  expect(damage.update(e.state.impacts)).toBe(false);
  expect(Array.from(mesh.geometry.getAttribute("position").array)).toEqual(
    dent,
  );
  damage.update([]);
  expect(mesh.geometry).toBe(geometry);
  damage.update(e.state.impacts);
  expect(Array.from(mesh.geometry.getAttribute("position").array)).toEqual(
    dent,
  );
  damage.dispose();
  expect(mesh.geometry).toBe(geometry);
});
it("a new experiment can reuse an impact ID without reusing the old dent", () => {
  const builder = new AssemblyBuilder(new T.Group());
  const mesh = builder.mesh(
    new T.BoxGeometry(1, 1, 1, 8, 8, 8),
    [0, 0, 0],
    0x888888,
    "oil",
  );
  const damage = new ImpactDamage(builder.zones),
    e = new Engine();
  e.strike(strike("oil", 150));
  damage.update(e.state.impacts);
  const before = Array.from(mesh.geometry.getAttribute("position").array);
  e.repair();
  e.strike({ ...strike("oil", 50), point: [0.4, 0, 0.5] });
  expect(e.state.impacts![0].id).toBe(1);
  expect(damage.update(e.state.impacts)).toBe(true);
  expect(Array.from(mesh.geometry.getAttribute("position").array)).not.toEqual(
    before,
  );
});
it("authored valve failure and hammer dents compose without cumulative geometry drift", () => {
  const model = new EngineModel(),
    e = new Engine();
  const index = model.zones.findIndex((z) => z.mesh === model.valves[0]);
  const valve = model.valves[0],
    original = valve.geometry;
  const input = {
    ...strike("valve", 200),
    mesh: index,
    point: [0, -0.2, 0] as Strike["point"],
  };
  e.strike(input);
  e.strike(input);
  advance(e, 1);
  model.update(e.state, 0);
  const damaged = Array.from(valve.geometry.getAttribute("position").array);
  for (let i = 0; i < 20; i++) model.update(e.state, 0);
  expect(Array.from(valve.geometry.getAttribute("position").array)).toEqual(
    damaged,
  );
  e.repair();
  model.update(e.state, 0);
  expect(valve.geometry).toBe(original);
});
