import { describe, expect, it } from "vitest";
import * as T from "three";
import { EngineModel } from "../src/graphics/engine-model";
import { Engine } from "../src/simulation/engine";

const frame = () =>
  Object.assign(structuredClone(new Engine().state), {
    cylinders: new Engine().state.cylinders.map((c) => ({
      ...c,
      lubrication: 0.9,
    })),
    oilLeakTime: 1,
    time: 4,
    status: "RUNNING" as const,
    rpm: 4500,
    angle: 1.2,
    oilLevel: 4.5,
    oilSpilled: 0,
    oilFlow: 0.8,
    oilLeak: 0,
    oilSpray: 0,
    throttle: 0.7,
    crankcasePressure: 0.03,
    limiterStress: 0,
  });

// Removing level/flow gates, deriving transforms from dt, or retaining spills after
// a repaired snapshot must break these tests. Assertions inspect rendered geometry.
describe("physical oil rendering", () => {
  it("leaves actual mechanisms unobstructed in X-Ray failure inspection", () => {
    const model = new EngineModel();
    model.setView("X-Ray");
    model.update({ ...frame(), status: "FAILED", oilSpray: 1, oilLeak: 1 });
    expect(model.oilSystem.film.visible).toBe(false);
    expect(model.oilSystem.sump.visible).toBe(false);
    expect(model.oilSystem.journalFilm.visible).toBe(false);
    expect(model.oilSystem.fountain.visible).toBe(false);
    model.update({ ...frame(), oilSpray: 1, oilLeak: 1 });
    expect(model.oilSystem.fountain.visible).toBe(false);
    expect(model.oilSystem.sprayDroplets.visible).toBe(false);
    model.setView("Fluids");
    model.update(frame());
    expect(model.oilSystem.film.visible).toBe(true);
    expect(model.oilSystem.sump.visible).toBe(true);
  });
  it("returns heavy oil droplets downward rather than pumping them upward", () => {
    const model = new EngineModel();
    model.setView("Fluids");
    const state = frame();
    const matrix = new T.Matrix4();
    model.update(state);
    model.oilSystem.droplets.getMatrixAt(0, matrix);
    const before = matrix.elements[13];
    model.update({ ...state, time: state.time + 0.01 });
    model.oilSystem.droplets.getMatrixAt(0, matrix);
    expect(matrix.elements[13]).toBeLessThan(before);
  });
  it("shows a real changing sump level and suppresses every jet when empty", () => {
    const model = new EngineModel();
    expect(model.oilSystem).toBeDefined();
    model.setView("Fluids");
    const full = frame();
    model.update(full);
    const depth = model.oilSystem.sump.scale.y;
    model.update({ ...full, oilLevel: 1.5 });
    expect(model.oilSystem.sump.scale.y).toBeLessThan(depth);
    model.update({ ...full, oilLevel: 0, oilSpray: 1 });
    expect(model.oilSystem.sump.visible).toBe(false);
    expect(model.oilSystem.pistonJets.count).toBe(0);
    expect(model.oilSystem.camJets.count).toBe(0);
    expect(model.oilSystem.fountain.count).toBe(0);
    expect(model.oilSystem.sprayDroplets.count).toBe(0);
  });

  it("feeds crank journals, moving piston undersides and head cams with wet amber oil", () => {
    const model = new EngineModel();
    expect(model.oilSystem).toBeDefined();
    const state = frame();
    model.setView("Fluids");
    model.update(state);
    const oil = model.oilSystem;
    expect(oil.internal.visible).toBe(true);
    expect(oil.galleries.visible).toBe(true);
    expect(oil.pistonJets.count).toBeGreaterThan(20);
    expect(oil.camJets.count).toBeGreaterThan(15);
    expect(oil.film.count).toBeGreaterThan(4);
    expect(oil.journalFilm.count).toBe(9);
    const material = oil.pistonJets.material as T.MeshPhysicalMaterial;
    expect(material.isMeshPhysicalMaterial).toBe(true);
    expect(material.roughness).toBeLessThan(0.3);
    expect(material.opacity).toBe(1);
    const jetMatrix = new T.Matrix4();
    oil.pistonJets.getMatrixAt(0, jetMatrix);
    expect(jetMatrix.elements[13]).toBeGreaterThan(1.2);
    model.setView("X-Ray");
    model.update(state);
    expect(oil.internal.visible).toBe(false);
    model.setView("Normal");
    model.update(state);
    expect(oil.internal.visible).toBe(false);
  });

  it("stops pump jets while leaving retained sump oil and a spilled puddle", () => {
    const model = new EngineModel();
    expect(model.oilSystem).toBeDefined();
    model.setView("Fluids");
    model.update({
      ...frame(),
      status: "OFF",
      rpm: 0,
      oilFlow: 1,
      oilSpilled: 0.7,
    });
    expect(model.oilSystem.pistonJets.count).toBe(0);
    expect(model.oilSystem.camJets.count).toBe(0);
    expect(model.oilSystem.sump.visible).toBe(true);
    expect(model.oilSystem.puddle.visible).toBe(true);
    model.update({ ...frame(), oilFlow: 0 });
    expect(model.oilSystem.pistonJets.count).toBe(0);
    expect(model.oilSystem.camJets.count).toBe(0);
  });

  it("keeps normal view free of fountains while growing a bounded grounded spill", () => {
    const model = new EngineModel();
    expect(model.oilSystem).toBeDefined();
    const state = {
      ...frame(),
      oilLeak: 0.8,
      oilSpray: 0.8,
      oilSpilled: 0.2,
      limiterStress: 0.9,
    };
    model.update(state);
    const oil = model.oilSystem;
    expect(oil.fountain.count).toBe(0);
    expect(oil.sprayDroplets.count).toBe(0);
    expect(oil.puddle.visible).toBe(true);
    const radius = oil.puddle.scale.x;
    model.update({ ...state, oilSpilled: 1.5 });
    expect(oil.puddle.scale.x).toBeGreaterThan(radius);
    expect(oil.puddle.scale.x).toBeLessThanOrEqual(0.65);
    expect(oil.puddle.position.y).toBe(0.266);
    expect(
      (oil.puddle.material as T.MeshPhysicalMaterial).roughness,
    ).toBeLessThan(0.15);
    const count = oil.fountain.count;
    model.update({
      ...state,
      failure: {
        type: "rod",
        cylinder: 2,
        time: 3,
        rpm: 8500,
        cause: "overrev",
        chain: [],
      },
      oilLeak: 0.9,
    });
    expect(oil.fountain.count).toBe(count);
  });

  it("reconstructs identical particle and wet-film transforms when a replay frame returns", () => {
    const model = new EngineModel();
    expect(model.oilSystem).toBeDefined();
    model.setView("Fluids");
    const state = { ...frame(), oilLeak: 0.8, oilSpray: 0.8, oilSpilled: 0.9 };
    model.update(state);
    const oil = model.oilSystem;
    const rendered = () =>
      [
        oil.pistonJets,
        oil.camJets,
        oil.film,
        oil.journalFilm,
        oil.fountain,
        oil.sprayDroplets,
        oil.splashes,
      ].map((mesh) => ({
        count: mesh.count,
        transforms: Array.from(mesh.instanceMatrix.array),
      }));
    const before = rendered();
    const original = structuredClone(state);
    model.update({ ...state, time: 14, angle: 3, oilSpray: 0.3 }, 0.1);
    model.update(state, 0);
    expect(rendered()).toEqual(before);
    expect(state).toEqual(original);
  });

  it("repairs all spill effects without allocating another batch and carries head oil with explosion", () => {
    const model = new EngineModel();
    expect(model.oilSystem).toBeDefined();
    model.setView("Fluids");
    const state = { ...frame(), oilSpilled: 1, oilSpray: 0.8 };
    model.update(state);
    const meshIds: number[] = [];
    model.group.traverse((o) => {
      if (o instanceof T.Mesh) meshIds.push(o.id);
    });
    model.setExploded(true);
    for (let i = 0; i < 90; i++) model.update(state);
    expect(model.oilSystem.head.position.y).toBeCloseTo(model.head.position.y);
    model.update(frame());
    expect(model.oilSystem.fountain.count).toBe(0);
    expect(model.oilSystem.sprayDroplets.count).toBe(0);
    expect(model.oilSystem.splashes.count).toBe(0);
    expect(model.oilSystem.puddle.visible).toBe(false);
    const afterIds: number[] = [];
    model.group.traverse((o) => {
      if (o instanceof T.Mesh) afterIds.push(o.id);
    });
    expect(afterIds).toEqual(meshIds);
  });
});

describe("four-stroke valve motion", () => {
  it("opens intake on descent and exhaust on ascent for the 1-3-4-2 firing order", () => {
    const model = new EngineModel();
    const state = frame();
    const firing = [0, 3 * Math.PI, Math.PI, 2 * Math.PI];
    for (let cylinder = 0; cylinder < 4; cylinder++) {
      const intake = model.valves[cylinder * 4];
      const exhaust = model.valves[cylinder * 4 + 2];
      for (const [cycle, intakeOpen, exhaustOpen] of [
        [0.5 * Math.PI, false, false], // Power stroke: both seated.
        [1.5 * Math.PI, false, true], // Exhaust: piston rising.
        [2.5 * Math.PI, true, false], // Intake: piston falling.
        [3.5 * Math.PI, false, false], // Compression: both seated.
      ] as const) {
        state.angle = firing[cylinder] + cycle;
        model.update(state);
        expect(intake.position.y < 2.455).toBe(intakeOpen);
        expect(exhaust.position.y < 2.455).toBe(exhaustOpen);
      }
      let overlappingDegrees = 0;
      let intakeDegrees = 0;
      let exhaustDegrees = 0;
      for (let degrees = 0; degrees < 720; degrees += 5) {
        state.angle = firing[cylinder] + (degrees / 180) * Math.PI;
        model.update(state);
        const intakeLift = 2.46 - intake.position.y;
        const exhaustLift = 2.46 - exhaust.position.y;
        if (intakeLift > 1e-6) intakeDegrees += 5;
        if (exhaustLift > 1e-6) exhaustDegrees += 5;
        if (intakeLift > 1e-6 && exhaustLift > 1e-6) overlappingDegrees += 5;
      }
      expect(intakeDegrees).toBeGreaterThanOrEqual(210);
      expect(intakeDegrees).toBeLessThanOrEqual(225);
      expect(exhaustDegrees).toBeGreaterThanOrEqual(210);
      expect(exhaustDegrees).toBeLessThanOrEqual(225);
      expect(overlappingDegrees).toBeGreaterThan(0);
      expect(overlappingDegrees).toBeLessThanOrEqual(40);
    }
  });
});

it("does not paint dry cylinder sleeves and never spawns oil before breach birth", () => {
  const model = new EngineModel();
  const state = frame();
  model.setView("Fluids");
  model.update({
    ...state,
    cylinders: state.cylinders.map((c) => ({ ...c, lubrication: 0, oilFilm: 0 })),
  });
  expect(model.oilSystem.film.count).toBe(0);
  expect(model.oilSystem.journalFilm.count).toBe(0);
  model.update({
    ...state,
    oilLeak: 1,
    oilSpray: 1,
    oilLeakTime: state.time + 1,
  });
  expect(model.oilSystem.fountain.count).toBe(0);
  expect(model.oilSystem.sprayDroplets.count).toBe(0);
  expect(model.oilSystem.splashes.count).toBe(0);
});
