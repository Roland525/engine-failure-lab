import { expect, it } from "vitest";
import * as T from "three";
import { Engine } from "../src/simulation/engine";
import { AudioTimeline } from "../src/audio/engine-audio";
import { ImpactDamage } from "../src/graphics/impact-damage";
import { ImpactLeaks } from "../src/graphics/impact-leaks";
import { AssemblyBuilder } from "../src/graphics/geometry";
import { EngineModel } from "../src/graphics/engine-model";
import { displaceImpact } from "../src/graphics/impact-profile";
import type { Strike } from "../src/core/types";

const strike = (
  material: Strike["material"],
  target: Strike["target"] = "other",
  energy = 150,
): Strike => ({
  mesh: 0,
  target,
  cylinder: 2,
  point: [0, 0, 0.5],
  normal: [0, 0, 1],
  energy,
  material,
});
const advance = (e: Engine, seconds: number) => {
  for (let i = 0; i < seconds * 120; i++) e.step(1 / 120);
};
it("hammer timbre follows the struck surface finish and events do not duplicate", () => {
  const e = new Engine(),
    audio = new AudioTimeline();
  audio.update(e.state, 0, false, 1);
  e.strike(strike("steel", "oil", 60));
  advance(e, 0.02);
  expect(
    audio.update(e.state, 0, false, 1).damageEvents!.map((event) => event.kind),
  ).toContain("hammer-steel");
  expect(audio.update(e.state, 0, false, 1).damageEvents).toHaveLength(0);
});

it("thin, brittle, steel and plastic surfaces have different yield, depth and fracture", () => {
  const hits = ["thin", "cast", "steel", "plastic"].map((material) => {
    const e = new Engine();
    e.strike(strike(material as Strike["material"]));
    return e.state.impacts![0];
  });
  expect(hits[0].depth).toBeGreaterThan(hits[3].depth);
  expect(hits[3].depth).toBeGreaterThan(hits[2].depth);
  expect(hits[2].depth).toBeGreaterThan(hits[1].depth);
  expect(hits.map((h) => h.crack)).toEqual([true, false, false, true]);
  const shapes = hits.map((h) =>
    displaceImpact(new T.Vector3(0.04, 0.02, 0.5), h).toArray(),
  );
  expect(new Set(shapes.map((p) => JSON.stringify(p))).size).toBe(4);
  for (const h of hits)
    expect(displaceImpact(new T.Vector3(0, 0, -0.5), h).z).toBe(-0.5);
});
it("thicker walls resist local yielding and invalid surface parameters are rejected", () => {
  const thin = new Engine(),
    thick = new Engine();
  thin.strike({ ...strike("thin", "oil", 80), thickness: 0.8 });
  thick.strike({ ...strike("thin", "oil", 80), thickness: 4 });
  expect(thin.state.impacts![0].depth).toBeGreaterThan(
    thick.state.impacts![0].depth,
  );
  expect(thin.state.impacts![0].crack).toBe(true);
  expect(thick.state.impacts![0].crack).toBe(false);
  expect(thin.strike({ ...strike("cast"), thickness: NaN })).toBe(false);
  expect(
    thin.strike({ ...strike("cast"), material: "wood" as Strike["material"] }),
  ).toBe(false);
});
it("glancing blows yield less and orient the sheet fold along the approach", () => {
  const direct = new Engine(),
    glancing = new Engine();
  direct.strike({ ...strike("thin", "oil", 80), direction: [0, 0, -1] });
  glancing.strike({ ...strike("thin", "oil", 80), direction: [1, 0, -0.15] });
  expect(glancing.state.impacts![0].depth).toBeLessThan(
    direct.state.impacts![0].depth,
  );
  expect(glancing.state.impacts![0].crack).toBe(false);
  expect(glancing.strike({ ...strike("thin"), direction: [0, 0, 0] })).toBe(
    false,
  );
  expect(glancing.strike({ ...strike("thin"), direction: [1, NaN, 0] })).toBe(
    false,
  );
});
it("fan blows reduce the existing thermal fan drive without puncturing the coolant circuit", () => {
  const damaged = new Engine(),
    healthy = new Engine();
  damaged.strike(strike("plastic", "fan", 150));
  for (const e of [damaged, healthy]) {
    e.state.coolantTemp = 110;
    e.state.headTemp = 110;
    advance(e, 2);
  }
  expect(damaged.state.fanSpeed).toBeLessThan(healthy.state.fanSpeed);
  expect(damaged.state.fanRotorSpeed).toBeLessThan(
    healthy.state.fanRotorSpeed!,
  );
  expect(damaged.state.impactLeaks!.coolant).toBe(0);
  expect(damaged.state.coolantLevel).toBe(100);
  expect(damaged.state.health.cooling).toBe(1);
  damaged.repair();
  expect(damaged.state.impacts ?? []).toHaveLength(0);
});
it("a cracked plastic cover leaks oil without rupturing the head gasket or seizing", () => {
  const e = new Engine();
  e.strike(strike("plastic", "head", 100));
  expect(e.state.impactLeaks!.oil).toBeGreaterThan(0);
  expect(e.state.health.headGasket).toBe(1);
  expect(e.state.cylinders.every((c) => c.valve === 1)).toBe(true);
  expect(e.state.seized).toBe(false);
});
it("light taps do not fabricate a cast fracture and turbo imbalance progresses under boost", () => {
  const tapped = new Engine();
  for (let i = 0; i < 40; i++) tapped.strike(strike("cast", "block", 10));
  expect(tapped.state.impacts!.some((hit) => hit.crack)).toBe(false);
  expect(tapped.state.impactLeaks!.oil).toBe(0);
  const damaged = new Engine(),
    healthy = new Engine();
  damaged.strike(strike("cast", "turbo", 150));
  const initial = damaged.state.health.turbo;
  for (const e of [damaged, healthy]) {
    e.ignition = true;
    e.throttle = 0.5;
    Object.assign(e.state, {
      status: "RUNNING",
      rpm: 3500,
      headTemp: 90,
      blockTemp: 85,
      oilTemp: 85,
      coolantTemp: 90,
    });
    advance(e, 20);
  }
  expect(damaged.state.health.turbo).toBeLessThan(initial);
  expect(damaged.state.boost).toBeLessThan(healthy.state.boost);
  expect(damaged.state.seized).toBe(false);
  damaged.strike(strike("cast", "turbo", 200));
  damaged.strike(strike("cast", "turbo", 200));
  expect(damaged.state.faults.some((f) => f.type === "turbo")).toBe(true);
  expect(damaged.state.seized).toBe(false);
});
it("fractured block damage reaches the struck bore and leaves the other pistons intact", () => {
  const e = new Engine();
  e.strike(strike("cast", "block"));
  e.strike(strike("cast", "block"));
  expect(e.state.cylinders[2].piston).toBeLessThan(1);
  expect(e.state.cylinders[0].piston).toBe(1);
  expect(e.state.seized).toBe(false);
});
it("a sump leak drains oil before film collapses and later bearing heat causes seizure", () => {
  const e = new Engine();
  e.configure({ oil: 0.4 });
  e.ignition = true;
  e.throttle = 0.35;
  Object.assign(e.state, {
    status: "RUNNING",
    rpm: 2800,
    headTemp: 90,
    oilTemp: 85,
    blockTemp: 85,
    coolantTemp: 90,
  });
  e.strike(strike("thin", "oil", 200));
  expect(e.state.seized).toBe(false);
  advance(e, 1);
  expect(e.state.oilLevel).toBeLessThan(0.4);
  expect(e.state.cylinders[0].oilFilm).toBeGreaterThan(0);
  expect(e.state.seized).toBe(false);
  advance(e, 35);
  expect(e.state.oilLevel).toBe(0);
  expect(e.state.faults.some((f) => f.type === "bearing")).toBe(true);
  expect(e.state.seized).toBe(true);
  expect(e.state.oilLevel + e.state.oilSpilled).toBeCloseTo(0.4, 8);
});
it("radiator rupture progresses from coolant loss to head heating and thermal failures", () => {
  const e = new Engine();
  e.ignition = true;
  e.throttle = 0.6;
  Object.assign(e.state, {
    status: "RUNNING",
    rpm: 3500,
    headTemp: 90,
    oilTemp: 85,
    blockTemp: 85,
    coolantTemp: 90,
  });
  e.strike(strike("thin", "coolant", 200));
  expect(e.state.faults).toHaveLength(0);
  advance(e, 60);
  expect(e.state.coolantLevel).toBeLessThan(60);
  expect(e.state.headTemp).toBeGreaterThan(130);
  expect(e.state.health.headGasket).toBeLessThan(0.9);
  advance(e, 60);
  expect(
    e.state.faults.some((f) => f.type === "gasket" || f.type === "piston"),
  ).toBe(true);
});
it("sheet folds reconstruct exactly, adjacent strikes compose and repair removes every scar", () => {
  const b = new AssemblyBuilder(new T.Group());
  const mesh = b.mesh(
    new T.BoxGeometry(1, 1, 1, 8, 8, 8),
    [0, 0, 0],
    0x888888,
    "oil",
  );
  const base = mesh.geometry,
    e = new Engine(),
    damage = new ImpactDamage(b.zones);
  e.strike(strike("thin", "oil"));
  damage.update(e.state.impacts);
  const one = Array.from(mesh.geometry.getAttribute("position").array);
  e.strike({ ...strike("thin", "oil"), point: [0.04, 0.015, 0.5] });
  damage.update(e.state.impacts);
  const two = Array.from(mesh.geometry.getAttribute("position").array);
  expect(two).not.toEqual(one);
  expect(two.every(Number.isFinite)).toBe(true);
  damage.update(e.state.impacts!.slice(0, 1));
  expect(Array.from(mesh.geometry.getAttribute("position").array)).toEqual(one);
  damage.update(e.state.impacts);
  expect(Array.from(mesh.geometry.getAttribute("position").array)).toEqual(two);
  e.repair();
  damage.update(e.state.impacts);
  expect(mesh.geometry).toBe(base);
  expect(mesh.children).toHaveLength(0);
  damage.dispose();
});
it("many nearby hammer blows remain a bounded local wound instead of inverting the whole wall", () => {
  const b = new AssemblyBuilder(new T.Group());
  const mesh = b.mesh(
    new T.BoxGeometry(1, 1, 1, 6, 6, 6),
    [0, 0, 0],
    0x888888,
    "oil",
  );
  const e = new Engine(),
    damage = new ImpactDamage(b.zones);
  for (let i = 0; i < 12; i++) e.strike(strike("thin", "oil", 200));
  damage.update(e.state.impacts);
  const positions = mesh.geometry.getAttribute("position");
  for (let i = 0; i < positions.count; i++) {
    const z = positions.getZ(i);
    expect(z).toBeGreaterThanOrEqual(-0.50001);
    expect(z).toBeLessThan(0.56);
  }
  damage.dispose();
});
it("local steam and pressure spray use snapshot time, hide when dry and restore on rewind", () => {
  const b = new AssemblyBuilder(new T.Group());
  b.mesh(new T.BoxGeometry(1, 1, 1), [0, 2, 0], 0x888888, "coolant");
  const e = new Engine();
  e.strike(strike("thin", "coolant"));
  e.state.time = 1;
  e.state.coolantTemp = 110;
  const leaks = new ImpactLeaks(b.zones);
  leaks.update(e.state, b.root);
  expect(leaks.group.children.filter((c) => c.visible).length).toBeGreaterThan(
    1,
  );
  const positions = leaks.group.children.map((c) => c.position.toArray());
  const opacity = leaks.group.children
    .filter((c) => c instanceof T.Mesh)
    .map((c) => (c as T.Mesh).material as T.Material);
  leaks.update(e.state, b.root);
  expect(leaks.group.children.map((c) => c.position.toArray())).toEqual(
    positions,
  );
  const snapshot = structuredClone(e.state);
  e.state.coolantLevel = 0;
  leaks.update(e.state, b.root);
  expect(leaks.group.children.some((c) => c.visible)).toBe(false);
  leaks.update(snapshot, b.root);
  expect(leaks.group.children.filter((c) => c.visible).length).toBeGreaterThan(
    1,
  );
  expect(opacity.every((m) => Number.isFinite(m.opacity))).toBe(true);
});
it("the radiator pack bends locally and accessory rotation returns to the recorded phase", () => {
  const model = new EngineModel(),
    e = new Engine();
  const fins = model.zones.find(
    (z) => z.mesh.name === "Deformable radiator fin pack",
  )!;
  const id = model.zones.indexOf(fins),
    base = fins.mesh.geometry;
  e.strike({
    ...strike("thin", "coolant", 80),
    mesh: id,
    point: [-2.7985, 1.69, 0],
    normal: [-1, 0, 0],
  });
  model.update(e.state);
  expect(fins.mesh.geometry).not.toBe(base);
  const positions = fins.mesh.geometry.getAttribute("position");
  const far = new T.Vector3();
  for (let i = 0; i < positions.count; i++) {
    far.fromBufferAttribute(positions, i);
    if (Math.abs(far.z) > 0.6)
      expect(Math.abs(far.x + 2.785)).toBeCloseTo(0.0135, 3);
    if (Math.abs(far.z) > 0.6) break;
  }
  e.state.fanAngle = 0.8;
  e.state.turboAngle = 1.2;
  model.update(e.state);
  expect(model.fan.rotation.x).toBe(0.8);
  expect(model.turboRotor.rotation.z).toBe(1.2);
  expect(
    model.turboRotor.getObjectByName("Hot turbine wheel blade 1"),
  ).toBeDefined();
  e.repair();
  model.update(e.state);
  expect(fins.mesh.geometry).toBe(base);
  model.impacts.dispose();
  model.damage.dispose();
});
