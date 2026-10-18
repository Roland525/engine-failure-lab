import { expect, it } from "vitest";
import * as T from "three";
import { S85EngineModel } from "../src/graphics/s85-engine-model";
import { Engine } from "../src/simulation/engine";
import { engineSetup } from "../src/data/engines";
import type { Impact } from "../src/core/types";

function mesh(model: S85EngineModel, name: string) {
  const result = model.group.getObjectByName(name) as T.Mesh;
  expect(result, name).toBeDefined();
  return result;
}
function span(m: T.Mesh, select: (p: T.Vector3) => boolean = () => true) {
  const p = new T.Vector3(),
    result = new T.Box3();
  for (let i = 0; i < m.geometry.attributes.position.count; i++) {
    m.getVertexPosition(i, p);
    if (!select(p)) continue;
    result.expandByPoint(m.localToWorld(p));
  }
  return result;
}

it("seats the engaged clutch between flywheel and pressure face and separates both faces when released", () => {
  const model = new S85EngineModel(),
    state = new Engine(engineSetup("bmw-s85")).state;
  const flywheel = mesh(model, "Crankshaft flywheel"),
    disc = mesh(model, "Clutch friction disc"),
    pressure = mesh(model, "Clutch pressure plate");
  for (const clutch of [0, 1, 0.4, 0]) {
    model.update({ ...state, angle: 0, clutch }, 0);
    model.group.updateMatrixWorld(true);
    const f = span(flywheel),
      d = span(disc),
      p = span(pressure);
    expect(d.min.x - f.max.x).toBeCloseTo(clutch * 0.006, 5);
    if (clutch === 0) expect(p.min.x - d.max.x).toBeCloseTo(0, 5);
    else expect(p.min.x - d.max.x).toBeGreaterThan(clutch * 0.01);
  }
  model.dispose();
});

it("leaves a real input-shaft passage through pressure and release assemblies", () => {
  const model = new S85EngineModel();
  model.group.updateMatrixWorld(true);
  const pressure = mesh(model, "Clutch pressure plate"),
    release = model.group.getObjectByName("Clutch release bearing and fork")!;
  const material = new T.MeshBasicMaterial({ side: T.DoubleSide });
  for (const m of [
    pressure,
    ...(release.children.filter((o) => o instanceof T.Mesh) as T.Mesh[]),
  ]) {
    const isolated = new T.Mesh(m.geometry, material);
    isolated.matrixAutoUpdate = false;
    isolated.matrix.copy(m.matrixWorld);
    isolated.updateMatrixWorld(true);
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8;
      const hits = new T.Raycaster(
        new T.Vector3(2.05, 1.04 + 0.092 * Math.cos(a), 0.092 * Math.sin(a)),
        new T.Vector3(1, 0, 0),
        0,
        0.5,
      ).intersectObject(isolated);
      expect(hits).toHaveLength(0);
    }
  }
  material.dispose();
  model.dispose();
});

it("keeps pressure travel after a hammer dent instead of losing clutch motion with stripped morph attributes", () => {
  const model = new S85EngineModel(),
    state = new Engine(engineSetup("bmw-s85")).state;
  const pressure = mesh(model, "Clutch pressure plate");
  const hit: Impact = {
    id: 1,
    time: 0,
    mesh: model.zones.findIndex((z) => z.mesh === pressure),
    target: "block",
    energy: 80,
    cylinder: -1,
    point: [-0.086, 0.25, 0],
    normal: [-1, 0, 0],
    radius: 0.025,
    depth: 0.008,
    material: "steel",
    thickness: 5,
    crack: false,
  };
  model.update({ ...state, angle: 0, clutch: 0, impacts: [hit] }, 0);
  model.group.updateMatrixWorld(true);
  const atRest = span(pressure).min.x;
  model.update({ ...state, angle: 0, clutch: 1, impacts: [hit] }, 0);
  model.group.updateMatrixWorld(true);
  expect(span(pressure).min.x - atRest).toBeGreaterThan(0.02);
  model.update({ ...state, angle: 0, clutch: 0, impacts: [hit] }, 0);
  model.group.updateMatrixWorld(true);
  expect(span(pressure).min.x).toBeCloseTo(atRest, 6);
  model.dispose();
});

it("transmits diaphragm motion to the pressure ring through a contacting outer thrust land", () => {
  const model = new S85EngineModel(),
    state = new Engine(engineSetup("bmw-s85")).state;
  const pressure = mesh(model, "Clutch pressure plate"),
    spring = mesh(model, "S85 clutch diaphragm leaf 1");
  for (const clutch of [0, 0.2, 0.6, 0.9, 1, 0]) {
    model.update({ ...state, angle: 0, clutch }, 0);
    model.group.updateMatrixWorld(true);
    expect(
      span(pressure, (p) => Math.hypot(p.y, p.z) < 0.325).max.x,
    ).toBeCloseTo(span(spring, (p) => p.y > 0.05).min.x, 5);
  }
  model.dispose();
});

it("keeps three pressure drive tabs engaged in actual open housing grooves through release travel", () => {
  const model = new S85EngineModel(),
    state = new Engine(engineSetup("bmw-s85")).state;
  const pressure = mesh(model, "Clutch pressure plate"),
    cover = mesh(model, "S85 clutch pressure cover and fulcrum");
  const material = new T.MeshBasicMaterial({ side: T.DoubleSide });
  const isolated = (m: T.Mesh) => {
    const result = new T.Mesh(m.geometry, material);
    result.matrixAutoUpdate = false;
    result.matrix.copy(m.matrixWorld);
    result.updateMatrixWorld(true);
    return result;
  };
  for (const clutch of [0, 1]) {
    model.update({ ...state, angle: 0, clutch }, 0);
    model.group.updateMatrixWorld(true);
    const p = isolated(pressure),
      c = isolated(cover);
    const outerLeaf = mesh(model, "S85 clutch diaphragm leaf 1");
    expect(
      span(pressure, (v) => Math.hypot(v.y, v.z) > 0.34).max.x,
    ).toBeLessThan(span(outerLeaf, (v) => v.y > 0.05).min.x - 0.004);
    for (let i = 0; i < 3; i++) {
      const angle = (i * Math.PI * 2) / 3;
      const probe = (m: T.Mesh, angle: number) => {
        const direction = new T.Vector3(0, Math.cos(angle), Math.sin(angle));
        return new T.Raycaster(
          new T.Vector3(pressure.position.x - 0.025, 1.04, 0).addScaledVector(
            direction,
            0.32,
          ),
          direction,
          0,
          0.06,
        )
          .intersectObject(m)
          .map((h) => Math.hypot(h.point.y - 1.04, h.point.z));
      };
      expect(Math.max(...probe(p, angle))).toBeGreaterThan(0.348);
      expect(Math.min(...probe(c, angle))).toBeGreaterThan(0.352);
      // Clear the entire axial travel, including the rear support spokes.
      expect(
        new T.Raycaster(
          new T.Vector3(
            2.18,
            1.04 + 0.345 * Math.cos(angle),
            0.345 * Math.sin(angle),
          ),
          new T.Vector3(1, 0, 0),
          0,
          0.11,
        ).intersectObject(c),
      ).toHaveLength(0);
      expect(Math.min(...probe(c, angle + 0.12))).toBeCloseTo(0.34, 3);
    }
  }
  material.dispose();
  model.dispose();
});

it("keeps the diaphragm spring in contact with the release bearing across clutch snapshots and rewind", () => {
  const model = new S85EngineModel(),
    state = new Engine(engineSetup("bmw-s85")).state;
  const springs = model.zones.filter((z) =>
    z.mesh.name.startsWith("S85 clutch diaphragm leaf "),
  );
  expect(springs.length).toBeGreaterThan(10);
  const release = model.group.getObjectByName(
    "Clutch release bearing and fork",
  )!;
  const bearing = release.children.find((o) => o instanceof T.Mesh) as T.Mesh;
  for (const clutch of [0, 1, 0.35, 0]) {
    model.update({ ...state, angle: 0, clutch }, 0);
    model.group.updateMatrixWorld(true);
    // The bearing touches the inner tips. At full travel the outer fulcrum
    // remains behind them; the whole spring bounding box is not a contact.
    for (const { mesh: spring } of springs)
      expect(span(spring, (p) => p.y < -0.17).max.x).toBeCloseTo(
        span(bearing).min.x,
        5,
      );
  }
  model.dispose();
});

it("joins the rear mounting casting to the crankcase and has blind cast reliefs on its rear face", () => {
  const model = new S85EngineModel();
  model.group.updateMatrixWorld(true);
  const adapter = mesh(model, "Engine to bellhousing adapter plate"),
    caseMesh = mesh(model, "S85 deep skirt bedplate");
  expect(span(adapter).min.x).toBeCloseTo(span(caseMesh).max.x, 5);
  const material = new T.MeshBasicMaterial({ side: T.DoubleSide }),
    isolated = new T.Mesh(adapter.geometry, material);
  isolated.updateMatrixWorld(true);
  const face = (y: number, z: number) =>
    new T.Raycaster(
      new T.Vector3(0.3, y, z),
      new T.Vector3(-1, 0, 0),
      0,
      1,
    ).intersectObject(isolated)[0]?.point.x;
  expect(face(0.69, 0.14)).toBeCloseTo(0.025, 5);
  expect(face(0.8, 0)).toBeCloseTo(0.15, 5);
  material.dispose();
  model.dispose();
});

it("moves a dented diaphragm leaf and its scar through release and back to the same snapshot", () => {
  const model = new S85EngineModel(),
    state = new Engine(engineSetup("bmw-s85")).state;
  const spring = mesh(model, "S85 clutch diaphragm leaf 1"),
    original = spring.geometry;
  const hit: Impact = {
    id: 1,
    time: 0,
    mesh: model.zones.findIndex((z) => z.mesh === spring),
    target: "block",
    energy: 60,
    cylinder: -1,
    point: [0.003, -0.08, 0],
    normal: [1, 0, 0],
    radius: 0.02,
    depth: 0.004,
    material: "steel",
    thickness: 1,
    crack: false,
  };
  model.update({ ...state, angle: 0, clutch: 0, impacts: [hit] }, 0);
  model.group.updateMatrixWorld(true);
  expect(spring.geometry).not.toBe(original);
  const scar = spring.children[0];
  expect(scar).toBeDefined();
  const scarMesh = scar.getObjectByProperty("isMesh", true) as T.Mesh;
  expect(scarMesh).toBeDefined();
  const scarPoint = () =>
    scarMesh.localToWorld(
      new T.Vector3().fromBufferAttribute(
        scarMesh.geometry.attributes.position,
        0,
      ),
    );
  const rest = span(spring, (p) => p.y < -0.17).max.x;
  const scarRest = scarPoint();
  model.update({ ...state, angle: 0, clutch: 1, impacts: [hit] }, 0);
  model.group.updateMatrixWorld(true);
  expect(rest - span(spring, (p) => p.y < -0.17).max.x).toBeCloseTo(0.07, 5);
  expect(scarPoint().distanceTo(scarRest)).toBeGreaterThan(0);
  model.update({ ...state, angle: 0, clutch: 0, impacts: [hit] }, 0);
  model.group.updateMatrixWorld(true);
  expect(span(spring, (p) => p.y < -0.17).max.x).toBeCloseTo(rest, 6);
  expect(scarPoint().distanceTo(scarRest)).toBeLessThan(1e-8);
  model.dispose();
});

it("keeps the release fork behind the rotating housing at full and intermediate release", () => {
  const model = new S85EngineModel(),
    state = new Engine(engineSetup("bmw-s85")).state;
  const release = model.group.getObjectByName(
    "Clutch release bearing and fork",
  )!;
  const fork = release.children.filter((o) => o instanceof T.Mesh)[1] as T.Mesh;
  const housing = mesh(model, "S85 clutch pressure cover and fulcrum");
  for (const clutch of [0, 0.4, 0.8, 1]) {
    model.update({ ...state, angle: 0, clutch }, 0);
    model.group.updateMatrixWorld(true);
    expect(span(fork).min.x - span(housing).max.x).toBeGreaterThan(0.002);
  }
  model.dispose();
});
