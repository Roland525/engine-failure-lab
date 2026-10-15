import { expect, it } from "vitest";
import * as T from "three";
import { S85EngineModel } from "../src/graphics/s85-engine-model";
import { Engine } from "../src/simulation/engine";
import { engineSetup } from "../src/data/engines";
import {
  s85DeckHeight,
  s85HeadGap,
  s85LocalX,
} from "../src/graphics/s85-layout";

it("has six distinct main bridges straddling the five crankpins at 98 mm centres", () => {
  const model = new S85EngineModel();
  const x = Array.from(
    { length: 6 },
    (_, i) =>
      model.group.getObjectByName(`S85 main bearing bridge ${i + 1}`)!.position
        .x,
  );
  expect(new Set(x).size).toBe(6);
  for (let i = 1; i < 6; i++)
    expect(x[i] - x[i - 1]).toBeCloseTo((98 / 92) * 0.56, 8);
  expect(x[0]).toBeLessThan(model.pistons[0].position.x);
  expect(x[5]).toBeGreaterThan(model.pistons[4].position.x);
  model.dispose();
});

it("fits the factory inlet/exhaust heads inside circular bores with separate same-row seats", () => {
  const model = new S85EngineModel();
  for (let i = 0; i < 10; i++) {
    const valves = model.valves.slice(i * 4, i * 4 + 4);
    for (const [v, valve] of valves.entries()) {
      const radius = ((v < 2 ? 35 : 30.5) / 92) * 0.28;
      const p = valve.geometry.attributes.position;
      let actualRadius = 0;
      for (let j = 0; j < p.count; j++)
        actualRadius = Math.max(actualRadius, Math.hypot(p.getX(j), p.getZ(j)));
      expect(actualRadius).toBeCloseTo(radius, 7);
      expect(
        Math.hypot(valve.position.x - s85LocalX(i), valve.position.z) + radius,
      ).toBeLessThan(0.28 - 0.003);
    }
    expect(
      valves[1].position.x - valves[0].position.x - (35 / 92) * 0.56,
    ).toBeGreaterThan(0.003);
    expect(
      valves[3].position.x - valves[2].position.x - (30.5 / 92) * 0.56,
    ).toBeGreaterThan(0.003);
  }
  model.dispose();
});

it("drives inlet cams by one chain per bank and exhaust cams in the opposite direction", () => {
  const model = new S85EngineModel(),
    state = new Engine(engineSetup("bmw-s85")).state;
  state.angle = 0.8;
  model.update(state, 0);
  for (let bank = 0; bank < 2; bank++) {
    const intake = model.group.getObjectByName(
      `S85 bank ${bank + 1} intake camshaft`,
    )!;
    const exhaust = model.group.getObjectByName(
      `S85 bank ${bank + 1} exhaust camshaft`,
    )!;
    expect(intake.children[0].rotation.x).toBeCloseTo(-0.4);
    expect(exhaust.children[0].rotation.x).toBeCloseTo(0.4);
    const inletRim = intake.getObjectByName("S85 cam phaser toothed rim")!;
    const outletRim = exhaust.getObjectByName("S85 cam phaser toothed rim")!;
    expect(outletRim.rotation.x - inletRim.rotation.x).toBeCloseTo(
      Math.PI / 40,
      8,
    );
    const chain = model.group.getObjectByName(
      `S85 bank ${bank + 1} intake timing chain`,
    ) as T.Mesh<T.TubeGeometry>;
    expect(chain).toBeDefined();
    // The chain is authored wholly on the intake side of the local V centre.
    const side = bank ? 1 : -1;
    const path = chain.geometry.parameters.path;
    for (let j = 0; j <= 100; j++)
      expect(path.getPoint(j / 100).z * side).toBeGreaterThan(-0.15);
  }
  model.dispose();
});

it("encloses both pairs of cam gears behind the assembled timing chest", () => {
  const model = new S85EngineModel();
  model.group.updateMatrixWorld(true);
  for (let bank = 0; bank < 2; bank++) {
    const cover = model.group.getObjectByName(
      `S85 timing chest bank ${bank + 1}`,
    ) as T.Mesh;
    const isolated = new T.Mesh(cover.geometry, new T.MeshBasicMaterial());
    isolated.updateMatrixWorld(true);
    for (const side of ["intake", "exhaust"]) {
      const cam = model.group.getObjectByName(
        `S85 bank ${bank + 1} ${side} camshaft`,
      )!;
      const rim = cam.getObjectByName("S85 cam phaser toothed rim") as T.Mesh;
      const vertices = rim.geometry.attributes.position;
      for (let i = 0; i < vertices.count; i += 13) {
        const p = cover.worldToLocal(
          rim.localToWorld(new T.Vector3().fromBufferAttribute(vertices, i)),
        );
        const ray = new T.Raycaster(
          new T.Vector3(-3, p.y, p.z),
          new T.Vector3(1, 0, 0),
        );
        const hit = ray.intersectObject(isolated)[0];
        expect(
          hit,
          `bank${bank + 1} ${side} rim vertex ${i} needs an enclosing front casting`,
        ).toBeDefined();
        expect(hit.point.x).toBeLessThan(p.x);
      }
    }
    isolated.material.dispose();
  }
  model.dispose();
});
it("uses broad paired air collectors and the S85 stroke-to-bore ratio", () => {
  const model = new S85EngineModel(),
    state = new Engine(engineSetup("bmw-s85")).state;
  const collector = model.group.getObjectByName(
    "S85 bank 1 intake air collector",
  ) as T.Mesh;
  collector.geometry.computeBoundingBox();
  expect(
    collector.geometry.boundingBox!.getSize(new T.Vector3()).z,
  ).toBeGreaterThan(0.85);
  state.angle = 0;
  model.update(state, 0);
  const tdc = model.pistons[0].position.y;
  state.angle = Math.PI;
  model.update(state, 0);
  const bdc = model.pistons[0].position.y;
  expect((tdc - bdc) / 0.56).toBeCloseTo(75.2 / 92, 5);
  model.dispose();
});

it("recesses all ten combustion roofs and clears the healthy piston crown through 720 degrees", () => {
  const model = new S85EngineModel(),
    state = new Engine(engineSetup("bmw-s85")).state;
  for (let bank = 0; bank < 2; bank++) {
    const head = model.group.getObjectByName(
      `S85 cylinder head bank ${bank + 1}`,
    ) as T.Mesh;
    const isolated = new T.Mesh(head.geometry, new T.MeshBasicMaterial());
    isolated.updateMatrixWorld(true);
    for (let c = 0; c < 5; c++) {
      const ray = new T.Raycaster(
        new T.Vector3(s85LocalX(c), s85DeckHeight - 0.01, 0),
        new T.Vector3(0, 1, 0),
      );
      const hits = ray.intersectObject(isolated);
      expect(hits.length).toBeGreaterThan(0);
      expect(hits[0].point.y - s85DeckHeight).toBeCloseTo(
        0.105 + s85HeadGap,
        5,
      );
      ray.ray.origin.x += 0.278;
      const rim = ray.intersectObject(isolated);
      expect(rim[0].point.y - s85DeckHeight).toBeGreaterThan(s85HeadGap);
    }
    isolated.material.dispose();
  }
  let minimum = Infinity;
  for (let step = 0; step <= 720; step++) {
    state.angle = (step * Math.PI) / 180;
    model.update(state, 0);
    for (let i = 0; i < 10; i++) {
      const crown = model.pistons[i].position.y + (27.4 / 92) * 0.56;
      for (let v = 0; v < 4; v++) {
        const valve = model.valves[i * 4 + v];
        valve.geometry.computeBoundingBox();
        const clearance =
          valve.position.y + valve.geometry.boundingBox!.min.y - crown;
        minimum = Math.min(minimum, clearance);
        expect(clearance).toBeGreaterThan(0.006);
      }
    }
  }
  expect(minimum).toBeLessThan(0.03);
  model.dispose();
});

it("matches BMW's 98 mm bore spacing, 140.7 mm rod and 27.4 mm compression height at 92 mm bore", () => {
  const model = new S85EngineModel(),
    state = new Engine(engineSetup("bmw-s85")).state,
    unitsPerMm = 0.56 / 92;
  model.update(state, 0);
  expect(model.pistons[1].position.x - model.pistons[0].position.x).toBeCloseTo(
    98 * unitsPerMm,
    8,
  );
  const rod = model.rods[0];
  // Measure the actual pin centres in local geometry: no mesh-scale shortcut.
  expect(rod.scale.toArray()).toEqual([1, 1, 1]);
  const big = rod.children.find((o) => o.name === "S85 big-end bearing 1")!;
  expect(-big.position.y * 2).toBeCloseTo(140.7 * unitsPerMm, 8);
  const piston = model.pistons[0];
  piston.geometry.computeBoundingBox();
  expect(piston.geometry.boundingBox!.max.y).toBeCloseTo(27.4 * unitsPerMm, 7);
  expect(model.sleeves.every((o) => /Alusil cylinder bore/.test(o.name))).toBe(
    true,
  );
  model.sleeves[0].geometry.computeBoundingBox();
  const bore = model.sleeves[0].geometry.boundingBox!.getSize(new T.Vector3());
  expect(bore.x).toBeCloseTo(0.56, 7);
  expect(bore.z).toBeCloseTo(0.56, 7);
  expect(piston.geometry.boundingBox!.getSize(new T.Vector3()).x).toBeLessThan(
    bore.x,
  );
  model.dispose();
});
