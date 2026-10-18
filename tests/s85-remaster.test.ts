import { expect, it } from "vitest";
import * as T from "three";
import {
  s85AirCollectorGeometry,
  s85TimingCoverGeometry,
} from "../src/graphics/s85-reference-shapes";
import { S85EngineModel } from "../src/graphics/s85-engine-model";
import { Engine } from "../src/simulation/engine";
import { engineSetup } from "../src/data/engines";

it("keeps the broad collector roof flat across its central face with separate rolled shoulders", () => {
  const geometry = s85AirCollectorGeometry();
  const material = new T.MeshBasicMaterial();
  const mesh = new T.Mesh(geometry, material);
  mesh.updateMatrixWorld(true);
  const height = (z: number) => {
    const hit = new T.Raycaster(
      new T.Vector3(-0.2, 2, z),
      new T.Vector3(0, -1, 0),
    ).intersectObject(mesh)[0];
    expect(hit).toBeDefined();
    return hit.point.y;
  };
  const roof = [0.35, 0.6, 0.9].map(height);
  // The factory collector has a broad moulded face. An all-over sine dome
  // makes a narrow highlight and an inflated loaf silhouette instead.
  expect(Math.max(...roof) - Math.min(...roof)).toBeLessThan(0.018);
  expect(height(0.08)).toBeLessThan(Math.min(...roof) - 0.04);
  expect(height(1.3)).toBeLessThan(Math.min(...roof) - 0.04);
  geometry.dispose();
  material.dispose();
});

it("gives the timing chest a blind cast relief with a closed floor behind its fastener lands", () => {
  const geometry = s85TimingCoverGeometry(),
    material = new T.MeshBasicMaterial();
  const mesh = new T.Mesh(geometry, material);
  mesh.updateMatrixWorld(true);
  const face = (z: number) =>
    new T.Raycaster(
      new T.Vector3(-3, 0.72, z),
      new T.Vector3(1, 0, 0),
    ).intersectObject(mesh)[0];
  expect(
    face(0),
    "a casting recess must still enclose the chain",
  ).toBeDefined();
  expect(face(0).point.x - face(0.15).point.x).toBeGreaterThan(0.02);
  geometry.dispose();
  material.dispose();
});

it("connects all ten throttle spindle levers to their bank operating rod throughout pedal travel", () => {
  const model = new S85EngineModel();
  const state = new Engine(engineSetup("bmw-s85")).state;
  const positions: T.Vector3[] = [];
  for (const throttle of [0, 0.5, 1]) {
    state.throttle = throttle;
    model.update(state, 0);
    model.group.updateMatrixWorld(true);
    positions.push(
      model.group
        .getObjectByName("S85 throttle linkage ball 1")!
        .getWorldPosition(new T.Vector3()),
    );
    for (let bank = 1; bank <= 2; bank++) {
      const rod = model.group.getObjectByName(
        `S85 bank ${bank} throttle operating rod`,
      ) as T.Mesh;
      expect(rod, "factory bank operating linkage is missing").toBeDefined();
      const a = rod.localToWorld(new T.Vector3(0, -1, 0)),
        b = rod.localToWorld(new T.Vector3(0, 1, 0));
      const line = new T.Line3(a, b);
      for (let c = 0; c < 5; c++) {
        const ball = model.group.getObjectByName(
          `S85 throttle linkage ball ${(bank - 1) * 5 + c + 1}`,
        )!;
        const p = ball.getWorldPosition(new T.Vector3());
        const closest = line.closestPointToPoint(p, false, new T.Vector3());
        expect(p.distanceTo(closest)).toBeLessThan(1e-5);
      }
    }
  }
  expect(positions[0].distanceTo(positions[2])).toBeGreaterThan(0.07);
  model.dispose();
});

it("sculpts the water-jacket wall around each bore while retaining the lower mounting land", () => {
  const model = new S85EngineModel();
  const bank = model.group.getObjectByName(
    "S85 bored bank 1 water jacket",
  ) as T.Mesh;
  const material = new T.MeshBasicMaterial(),
    probe = new T.Mesh(bank.geometry, material);
  probe.updateMatrixWorld(true);
  const outer = (x: number, y: number) =>
    new T.Raycaster(
      new T.Vector3(x, y, 2),
      new T.Vector3(0, 0, -1),
    ).intersectObject(probe)[0].point.z;
  expect(outer(-1.48, 1.06) - outer(-1.18, 1.06)).toBeGreaterThan(0.025);
  expect(outer(-1.48, 0.57)).toBeCloseTo(0.43, 5);
  material.dispose();
  model.dispose();
});
