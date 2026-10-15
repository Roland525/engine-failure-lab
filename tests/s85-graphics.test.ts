import { s85RodLength, s85LocalX, s85WorldX } from "../src/graphics/s85-layout";
import { describe, expect, it } from "vitest";
import * as T from "three";
import {
  S85EngineModel,
  s85FiringOrder,
  s85CylinderPoint,
} from "../src/graphics/s85-engine-model";
import { hollowExhaustGeometry } from "../src/graphics/exhaust-geometry";
import { Engine } from "../src/simulation/engine";
import { engineSetup } from "../src/data/engines";
import { EngineModel } from "../src/graphics/engine-model";

describe("S85 mechanical assembly", () => {
  it("has ten independently addressable mechanisms in two 45 degree banks", () => {
    const model = new S85EngineModel();
    expect(model.pistons).toHaveLength(10);
    expect(model.rods).toHaveLength(10);
    expect(model.valves).toHaveLength(40);
    expect(model.cams.children).toHaveLength(4);
    expect(new Set(model.pistons.map((p) => p.userData.cylinder)).size).toBe(
      10,
    );
    expect(s85CylinderPoint(0).z).toBeGreaterThan(0);
    expect(s85CylinderPoint(5).z).toBeLessThan(0);
    const a = s85CylinderPoint(0)
      .sub(new T.Vector3(s85WorldX(0), 1.04, 0))
      .normalize();
    const b = s85CylinderPoint(5)
      .sub(new T.Vector3(s85WorldX(5), 1.04, 0))
      .normalize();
    expect(a.angleTo(b)).toBeCloseTo(Math.PI / 2, 6);
    expect(s85FiringOrder).toEqual([1, 6, 5, 10, 2, 7, 3, 8, 4, 9]);
    for (let i = 0; i < 10; i++) {
      model.selectCylinder(i);
      expect(model.selected).toBe(i);
      expect(model.nearestCylinder(s85CylinderPoint(i))).toBe(i);
    }
    expect(model.group.getObjectByName("Exhaust gas outlet")).toBeDefined();
    model.dispose();
  });
  it("keeps all ten rod eyes on the common journals through 720 degrees", () => {
    const model = new S85EngineModel(),
      state = new Engine(engineSetup("bmw-s85")).state;
    for (let phase = 0; phase <= 40; phase++) {
      state.angle = (phase / 40) * Math.PI * 4;
      model.update(state, 0);
      model.group.updateMatrixWorld(true);
      for (let i = 0; i < 10; i++) {
        const rod = model.rods[i],
          bigEnd = rod.localToWorld(new T.Vector3(0, -s85RodLength / 2, 0)),
          smallEnd = rod.localToWorld(new T.Vector3(0, s85RodLength / 2, 0));
        const journal = model.group.getObjectByName(
          `S85 shared crankpin ${(i % 5) + 1} journal ${i + 1}`,
        )!;
        expect(
          bigEnd.distanceTo(journal.getWorldPosition(new T.Vector3())),
        ).toBeLessThan(1e-6);
        expect(
          smallEnd.distanceTo(
            model.pistons[i].getWorldPosition(new T.Vector3()),
          ),
        ).toBeLessThan(1e-6);
      }
    }
    model.dispose();
  });
  it("deforms the failed bank-two mechanism and restores its original geometry on repair", () => {
    const model = new S85EngineModel(),
      state = new Engine(engineSetup("bmw-s85")).state;
    model.update(state, 0);
    const original = model.rods[8].geometry;
    state.time = 1;
    state.cylinders[8].rod = 0.02;
    state.failure = {
      type: "rod",
      cylinder: 8,
      time: 0,
      rpm: 7500,
      angle: 0,
      cause: "test",
      chain: [],
      damage: {
        mechanism: "rod-buckle",
        seed: 91,
        azimuth: 1,
        severity: 1,
        valve: 0,
      },
    };
    model.update(state, 0);
    expect(model.rods[8].geometry).not.toBe(original);
    expect(model.rods[8].geometry.attributes.position.array).not.toEqual(
      original.attributes.position.array,
    );
    expect(model.rods[3].geometry).toBe(original);
    delete state.failure;
    state.cylinders[8].rod = 1;
    state.time = 0;
    model.update(state, 0);
    expect(model.rods[8].geometry).toBe(original);
    model.dispose();
  });
  it("retains the earlier bank-two bent valve after a later rod failure", () => {
    const model = new S85EngineModel(),
      state = new Engine(engineSetup("bmw-s85")).state;
    const first = {
      type: "valve" as const,
      cylinder: 8,
      time: 0,
      rpm: 8300,
      angle: 0,
      cause: "valve",
      chain: [],
      damage: {
        mechanism: "valve-bend" as const,
        seed: 1,
        azimuth: 1,
        severity: 1,
        valve: 2,
      },
    };
    const second = {
      type: "rod" as const,
      cylinder: 3,
      time: 1,
      rpm: 7400,
      angle: 0,
      cause: "rod",
      chain: [],
      damage: {
        mechanism: "rod-buckle" as const,
        seed: 2,
        azimuth: 1,
        severity: 1,
        valve: 0,
      },
    };
    state.time = 0.8;
    state.cylinders[8].valve = 0.03;
    state.failure = first;
    state.faults = [first];
    model.update(state, 0);
    const bent = new Float32Array(
      model.valves[34].geometry.attributes.position.array,
    );
    state.time = 2;
    state.cylinders[3].rod = 0.03;
    state.failure = second;
    state.faults.push(second);
    model.update(state, 0);
    expect(model.damage.valveStuck(state, 8, 2)).toBe(true);
    expect(model.valves[34].geometry.attributes.position.array).toEqual(bent);
    expect(model.valves[14].geometry.attributes.position.array).not.toEqual(
      bent,
    );
    model.dispose();
  });
  it("shows recorded oil escaping the failed bank and keeps the landed pool when supply stops", () => {
    const model = new S85EngineModel(),
      state = new Engine(engineSetup("bmw-s85")).state;
    state.time = 2;
    state.oilLeakTime = 0.2;
    state.oilSpilled = 0.3;
    state.oilSpray = 0.8;
    state.failure = {
      type: "rod",
      cylinder: 8,
      time: 0.2,
      rpm: 7200,
      cause: "rupture",
      chain: [],
      damage: {
        mechanism: "rod-fracture",
        seed: 1,
        azimuth: 1,
        severity: 1,
        valve: 0,
        breach: true,
      },
    };
    model.update(state, 0);
    expect(model.oilSystem.puddle.visible).toBe(true);
    expect(model.oilSystem.puddle.position.z).toBeLessThan(0);
    expect(model.oilSystem.spray.visible).toBe(true);
    const matrices = new Float32Array(
      model.oilSystem.spray.instanceMatrix.array,
    );
    model.update(structuredClone(state), 0);
    expect(model.oilSystem.spray.instanceMatrix.array).toEqual(matrices);
    state.oilLevel = 0;
    state.oilSpray = 0;
    model.update(state, 0);
    expect(model.oilSystem.spray.visible).toBe(false);
    expect(model.oilSystem.puddle.visible).toBe(true);
    state.time = 0;
    state.oilSpilled = 0;
    delete state.failure;
    model.update(state, 0);
    expect(model.oilSystem.puddle.visible).toBe(false);
    model.dispose();
  });
  it("opens the failed bank's casting wall and restores its intact wall on rewind", () => {
    const model = new S85EngineModel(),
      state = new Engine(engineSetup("bmw-s85")).state;
    const wall = model.group.getObjectByName(
      "S85 bored bank 2 water jacket",
    ) as T.Mesh;
    const cast = new T.Mesh(wall.geometry, new T.MeshBasicMaterial()),
      ray = new T.Raycaster(
        new T.Vector3(s85LocalX(3), 0.72, -0.7),
        new T.Vector3(0, 0, 1),
      );
    cast.updateMatrixWorld(true);
    expect(ray.intersectObject(cast)[0].distance).toBeCloseTo(0.27, 4);
    state.time = 1;
    state.cylinders[8].rod = 0.01;
    state.failure = {
      type: "rod",
      cylinder: 8,
      time: 0,
      rpm: 7000,
      cause: "rupture",
      chain: [],
      damage: {
        mechanism: "rod-fracture",
        seed: 31,
        azimuth: 0,
        severity: 1,
        valve: 0,
        breach: true,
      },
    };
    model.update(state, 0);
    cast.geometry = wall.geometry;
    expect(ray.intersectObject(cast)[0].distance).toBeGreaterThan(0.8);
    state.time = 0;
    delete state.failure;
    state.cylinders[8].rod = 1;
    model.update(state, 0);
    cast.geometry = wall.geometry;
    expect(ray.intersectObject(cast)[0].distance).toBeCloseTo(0.27, 4);
    model.dispose();
  });
});

it("exhaust has opaque inner walls, correct back-facing normals, and stitched rims", () => {
  const curve = new T.CatmullRomCurve3([
    new T.Vector3(0, 0, 0),
    new T.Vector3(0, 0, 1),
    new T.Vector3(0.3, 0, 2),
  ]);
  const g = hollowExhaustGeometry(curve, 0.1, 0.008, 24, 24);
  const mesh = new T.Mesh(g, new T.MeshBasicMaterial());
  mesh.updateMatrixWorld(true);
  // A view inside the opening must hit the inner wall with FrontSide enabled.
  const ray = new T.Raycaster(
    new T.Vector3(0, 0, 0.2),
    new T.Vector3(0, -1, 0),
  );
  expect(ray.intersectObject(mesh).length).toBeGreaterThan(0);
  expect(g.getAttribute("position").count).toBeGreaterThan(2 * 25 * 25);
  expect(g.parameters.path).toBe(curve);
  const p = g.attributes.position,
    n = g.attributes.normal,
    index = g.index!;
  for (let i = index.count - 24 * 6 * 2; i < index.count; i += 3) {
    const vertices = [0, 1, 2].map((k) =>
      new T.Vector3().fromBufferAttribute(p, index.getX(i + k)),
    );
    const normal = new T.Vector3().fromBufferAttribute(n, index.getX(i));
    const face = new T.Vector3()
      .subVectors(vertices[1], vertices[0])
      .cross(new T.Vector3().subVectors(vertices[2], vertices[0]))
      .normalize();
    expect(
      face.dot(normal),
      "machined rim winding must face its declared outward normal",
    ).toBeGreaterThan(0.95);
  }
  g.dispose();
});

it("the tailpipe lip and underside occlude correctly with opaque FrontSide material", () => {
  const model = new EngineModel();
  model.group.updateMatrixWorld(true);
  const tip = model.group.getObjectByName("Open exhaust tailpipe") as T.Mesh;
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2,
      local = new T.Vector3(Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3),
      direction = local.clone().normalize().negate();
    const origin = tip.localToWorld(local),
      normal = direction.transformDirection(tip.matrixWorld);
    const hit = new T.Raycaster(origin, normal).intersectObject(tip)[0];
    expect(
      hit,
      "tailpipe outer wall must occlude from every radial view",
    ).toBeDefined();
    expect(hit?.distance).toBeCloseTo(0.195, 3);
  }
  model.dispose();
});
