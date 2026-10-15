import { describe, expect, it } from "vitest";
import * as T from "three";
import { EngineModel } from "../src/graphics/engine-model";
import { LabScene } from "../src/graphics/scene";
import { Engine } from "../src/simulation/engine";
import type { FailureType } from "../src/core/types";

function failed(type: FailureType, age = 1) {
  const state = new Engine().state;
  Object.assign(state, {
    status: "FAILED",
    time: 10 + age,
    angle: 2.3,
    rpm: 0,
  });
  state.failure = {
    type,
    cylinder: 2,
    time: 10,
    rpm: 7000,
    cause: "test",
    chain: [],
  };
  return state;
}
function part(model: EngineModel, type: FailureType): T.Mesh {
  if (type === "rod") return model.rods[2];
  if (type === "piston") return model.pistons[2];
  if (type === "valve") return model.valves[10];
  if (type === "gasket")
    return model.group.getObjectByName("Multi-layer head gasket") as T.Mesh;
  if (type === "turbo") return model.turboRotor.children[1] as T.Mesh;
  return model.zones.find(
    (z) =>
      z.zone === "bearing" &&
      z.cylinder === 2 &&
      z.mesh.geometry.type === "CylinderGeometry",
  )!.mesh;
}
const vertices = (mesh: T.Mesh) =>
  Array.from(mesh.geometry.getAttribute("position").array);
const fragments = (model: EngineModel) => {
  const result: T.Object3D[] = [];
  model.group.traverse((o) => {
    if (o.userData.damageFragment && o.visible) result.push(o);
  });
  return result;
};

describe("authored component damage", () => {
  it.each<FailureType>([
    "rod",
    "piston",
    "bearing",
    "valve",
    "gasket",
    "turbo",
  ])(
    "%s changes its own geometry while preserving the other cylinders",
    (type) => {
      const model = new EngineModel(),
        target = part(model, type);
      const original = vertices(target),
        unaffected = vertices(model.pistons[0]);
      model.update(failed(type));
      expect(vertices(target)).not.toEqual(original);
      expect(vertices(model.pistons[0])).toEqual(unaffected);
      expect(fragments(model).length).toBeLessThanOrEqual(6);
    },
  );

  it("bends the rod before separating two actual jagged rod segments", () => {
    const model = new EngineModel(),
      rod = model.rods[2];
    const original = vertices(rod);
    model.update(failed("rod", 0.16));
    expect(rod.visible).toBe(true);
    expect(vertices(rod)).not.toEqual(original);
    model.update(failed("rod", 0.8));
    expect(rod.visible).toBe(false);
    const pieces = fragments(model);
    expect(pieces.map((p) => p.name)).toEqual(
      expect.arrayContaining([
        "Fractured rod upper segment",
        "Fractured rod lower segment",
      ]),
    );
    for (const piece of pieces) {
      const meshes: T.Mesh[] = [];
      piece.traverse((o) => {
        if (o instanceof T.Mesh) meshes.push(o);
      });
      expect(
        meshes.some((m) => m.geometry.getAttribute("position").count > 30),
      ).toBe(true);
    }
  });

  it.each<FailureType>([
    "rod",
    "piston",
    "bearing",
    "valve",
    "gasket",
    "turbo",
  ])(
    "%s persists after the short event and restores exact healthy geometry on repair or rewind",
    (type) => {
      const model = new EngineModel(),
        target = part(model, type);
      const originalGeometry = target.geometry,
        original = vertices(target);
      model.update(failed(type));
      const damaged = vertices(target);
      expect(damaged).not.toEqual(original);
      model.update(failed(type, 8));
      expect(vertices(target)).toEqual(damaged);
      const before = failed(type, -0.1);
      model.update(before);
      expect(target.geometry).toBe(originalGeometry);
      expect(vertices(target)).toEqual(original);
      expect(fragments(model)).toHaveLength(0);
      model.update(failed(type));
      expect(vertices(target)).toEqual(damaged);
      model.update(new Engine().state);
      expect(target.geometry).toBe(originalGeometry);
      expect(target.visible).toBe(true);
    },
  );

  it("stops failed crank, piston and valve motion even as the simulation coasts", () => {
    const model = new EngineModel();
    model.update(failed("bearing", 1));
    const piston = model.pistons[2].position.clone(),
      valve = model.valves[10].position.clone(),
      crank = model.crank.rotation.x;
    const later = failed("bearing", 3);
    later.angle = 5.7;
    model.update(later);
    expect(model.pistons[2].position.equals(piston)).toBe(true);
    expect(model.valves[10].position.equals(valve)).toBe(true);
    expect(model.crank.rotation.x).toBe(crank);
  });

  it("starts the failure sequence at the recorded crank angle without a pose jump", () => {
    const model = new EngineModel(),
      state = failed("rod", 0);
    state.failure!.angle = 1.17;
    state.angle = 1.17;
    model.update(state);
    expect(model.crank.rotation.x).toBe(1.17);
  });

  it("reconstructs fragment positions from snapshots independent of playback order", () => {
    const model = new EngineModel();
    model.update(failed("rod", 0.8));
    const positions = fragments(model).map((o) => o.position.toArray());
    model.update(failed("rod", 7));
    model.update(failed("rod", 0.8));
    expect(fragments(model).map((o) => o.position.toArray())).toEqual(
      positions,
    );
  });

  it("models an open piston skirt with the crown and wrist-pin cavity visible from below", () => {
    const model = new EngineModel(),
      piston = model.pistons[0];
    model.group.updateMatrixWorld(true);
    const ray = new T.Raycaster(
      new T.Vector3(piston.position.x + 0.15, piston.position.y - 0.6, 0.05),
      new T.Vector3(0, 1, 0),
    );
    const hits = ray.intersectObject(piston, false);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].point.y - piston.position.y).toBeGreaterThan(0.1);
  });

  it("leaves physical combustion bores through the gasket instead of a solid plate", () => {
    const model = new EngineModel(),
      gasket = model.group.getObjectByName("Multi-layer head gasket")!;
    model.group.updateMatrixWorld(true);
    const throughBore = new T.Raycaster(
      new T.Vector3(0.42, 3, 0),
      new T.Vector3(0, -1, 0),
    );
    expect(throughBore.intersectObject(gasket, false)).toHaveLength(0);
    const onDeck = new T.Raycaster(
      new T.Vector3(0.42, 3, 0.55),
      new T.Vector3(0, -1, 0),
    );
    expect(onDeck.intersectObject(gasket, false).length).toBeGreaterThan(0);
  });

  it("keeps a bent exhaust valve's head off-axis while its guide end remains aligned", () => {
    const model = new EngineModel(),
      valve = model.valves[10];
    model.update(failed("valve"));
    const p = valve.geometry.getAttribute("position");
    const upper: number[] = [],
      lower: number[] = [],
      heights = new Set<number>();
    for (let i = 0; i < p.count; i++) {
      heights.add(Math.round(p.getY(i) * 1000));
      if (p.getY(i) > 0.19) upper.push(p.getX(i));
      if (p.getY(i) < -0.19) lower.push(p.getX(i));
    }
    expect(heights.size).toBeGreaterThan(6);
    expect(Math.max(...upper)).toBeLessThan(0.03);
    // Millimetres of local stem bend, with the upper guide still coaxial.
    expect(Math.min(...lower)).toBeGreaterThan(0.008);
    expect(Math.max(...lower)).toBeLessThan(0.06);
  });

  it.each<FailureType>(["rod", "turbo"])(
    "keeps the main camera independent of %s damage inspection",
    (type) => {
      const scene = Object.assign(Object.create(LabScene.prototype), {
        model: new EngineModel(),
        renderer: { shadowMap: {}, render() {} },
        imageRenderer: { render() {} },
        scene: new T.Scene(),
        camera: new T.PerspectiveCamera(),
        controls: { update() {}, target: new T.Vector3() },
        shadowAge: 1,
        shadowDirty: true,
        failureAt: -1,
        debris: [],
        plume: { update() {} },
        leakPlumes: { update() {} },
        feedback: { update() {} },
        hammer: new T.Group(),
        hammerAge: 1,
        hammerRest: new T.Quaternion(),
      }) as LabScene;
      scene.update(failed(type), 1 / 60);
      expect(scene.model.view).toBe("Normal");
      expect(scene.camera.position.length()).toBe(0);
      expect(scene.model.selected).toBe(-1);
    },
  );
});
