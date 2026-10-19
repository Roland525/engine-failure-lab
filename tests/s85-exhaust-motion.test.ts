import { expect, it } from "vitest";
import * as T from "three";
import { S85EngineModel } from "../src/graphics/s85-engine-model";
import { Engine } from "../src/simulation/engine";
import { engineSetup } from "../src/data/engines";
import type { Impact } from "../src/core/types";

it("keeps both catalyst necks concentric with their collector stubs through running vibration", () => {
  const model = new S85EngineModel();
  const state = new Engine(engineSetup("bmw-s85")).state;
  state.cylinders.forEach((c) => (c.combustion = 1));
  for (const rpm of [780, 8250, 0])
    for (let step = 0; step <= 40; step++) {
      model.update({ ...state, rpm, angle: (step * Math.PI) / 10 }, 0);
      model.group.updateMatrixWorld(true);
      for (const bank of [1, 2]) {
        const cat = model.group.getObjectByName(
          `S85 near-engine catalyst bank ${bank}`,
        )!;
        const pipe = model.group.getObjectByName(
          `S85 bank ${bank} five-into-one collector`,
        )!;
        for (const [u, key] of [
          [0.04, "inlet"],
          [0.84, "outlet"],
        ] as const)
          expect(
            cat
              .localToWorld(new T.Vector3(0, u, 0))
              .distanceTo(
                pipe.localToWorld(new T.Vector3(...cat.userData[key])),
              ),
          ).toBeLessThan(1e-6);
      }
    }
  model.dispose();
});

it("leaves clearance between the actual return branches and the bench gearbox", () => {
  const model = new S85EngineModel();
  model.group.updateMatrixWorld(true);
  const paths = [1, 2].map((bank) => {
    const pipe = model.group.getObjectByName(
      `S85 bank ${bank} five-into-one collector`,
    ) as T.Mesh<T.TubeGeometry>;
    return (
      pipe.geometry.parameters.path as T.CurvePath<T.Vector3>
    ).curves[2].getSpacedPoints(600);
  });
  let separation = Infinity,
    clearance = Infinity;
  const solids = model.zones
    .filter((z) =>
      /Rounded twin-shaft gearbox casting|Bored gearbox end casting|Gearbox machined split flange|Gearbox transverse reinforcing rib|Longitudinal gearbox casting web/.test(
        z.mesh.name,
      ),
    )
    .map((z) => new T.Box3().setFromObject(z.mesh));
  for (const a of paths[0])
    for (const b of paths[1])
      separation = Math.min(separation, a.distanceTo(b));
  for (const path of paths)
    for (const p of path)
      for (const box of solids)
        clearance = Math.min(clearance, box.distanceToPoint(p));
  expect(separation, "return pipe surfaces collide").toBeGreaterThan(
    0.208 + 0.005,
  );
  expect(clearance, "return pipe intersects gearbox envelope").toBeGreaterThan(
    0.104 + 0.005,
  );
  model.dispose();
});

it("keeps the flexible link attached to the moving merge and the fixed silencer", () => {
  const model = new S85EngineModel();
  const state = new Engine(engineSetup("bmw-s85")).state;
  state.cylinders.forEach((c) => (c.combustion = 1));
  const merge = model.group.getObjectByName(
    "S85 bench two-inlet exhaust merge",
  )!;
  const flex = model.group.getObjectByName("Downpipe into supported silencer")!;
  const from = new T.Vector3(...flex.userData.connection.from.point),
    to = new T.Vector3(3.6, 0.66, 1.18);
  for (let step = 0; step <= 40; step++) {
    model.update({ ...state, rpm: 8250, angle: (step * Math.PI) / 10 }, 0);
    model.group.updateMatrixWorld(true);
    expect(
      flex
        .localToWorld(from.clone())
        .distanceTo(merge.localToWorld(new T.Vector3(0, 0.12, 0))),
    ).toBeLessThan(1e-6);
    expect(
      flex
        .localToWorld(to.clone())
        .distanceTo(model.group.localToWorld(to.clone())),
    ).toBeLessThan(1e-6);
  }
  model.dispose();
});

it("has open twin merge inlets and a through outlet, with external wall normals", () => {
  const model = new S85EngineModel();
  const merge = model.group.getObjectByName(
    "S85 bench two-inlet exhaust merge",
  ) as T.Mesh;
  const material = new T.MeshBasicMaterial({ side: T.DoubleSide });
  const probe = new T.Mesh(merge.geometry, material);
  probe.updateMatrixWorld(true);
  for (const z of [-0.13, 0.13])
    expect(
      new T.Raycaster(
        new T.Vector3(0, -0.02, z),
        new T.Vector3(0, 1, 0),
        0,
        0.04,
      ).intersectObject(probe),
    ).toHaveLength(0);
  expect(
    new T.Raycaster(
      new T.Vector3(0, 0.1, 0),
      new T.Vector3(0, 1, 0),
      0,
      0.04,
    ).intersectObject(probe),
  ).toHaveLength(0);
  for (const name of [
    "S85 bench two-inlet exhaust merge",
    "Downpipe into supported silencer",
  ]) {
    const mesh = model.group.getObjectByName(name) as T.Mesh;
    const geometry = mesh.geometry.index
      ? mesh.geometry.toNonIndexed()
      : mesh.geometry;
    const p = geometry.attributes.position;
    let volume = 0;
    for (let i = 0; i < p.count; i += 3) {
      const a = new T.Vector3().fromBufferAttribute(p, i),
        b = new T.Vector3().fromBufferAttribute(p, i + 1),
        c = new T.Vector3().fromBufferAttribute(p, i + 2);
      volume += a.dot(b.cross(c)) / 6;
    }
    expect(volume, `${name} has reversed walls`).toBeGreaterThan(0);
    if (geometry !== mesh.geometry) geometry.dispose();
  }
  material.dispose();
  model.dispose();
});

it("closes every merge and bellows wall with consistently directed two-face edges", () => {
  const model = new S85EngineModel();
  for (const name of [
    "S85 bench two-inlet exhaust merge",
    "Downpipe into supported silencer",
  ]) {
    const g = (model.group.getObjectByName(name) as T.Mesh).geometry,
      p = g.attributes.position;
    const edges = new Map<string, { count: number; direction: number }>();
    const key = (v: T.Vector3) =>
      v
        .toArray()
        .map((n) => Math.round(n * 1e6))
        .join(",");
    for (let i = 0; i < (g.index?.count ?? p.count); i += 3) {
      const v = [0, 1, 2].map((k) =>
        new T.Vector3().fromBufferAttribute(
          p,
          g.index ? g.index.getX(i + k) : i + k,
        ),
      );
      expect(
        new T.Triangle(v[0], v[1], v[2]).getArea(),
        `${name}: degenerate face`,
      ).toBeGreaterThan(1e-12);
      for (let j = 0; j < 3; j++) {
        const a = key(v[j]),
          b = key(v[(j + 1) % 3]),
          id = [a, b].sort().join("|");
        const edge = edges.get(id) ?? { count: 0, direction: 0 };
        edge.count++;
        edge.direction += a < b ? 1 : -1;
        edges.set(id, edge);
      }
    }
    expect(
      [...edges.values()].filter((e) => e.count !== 2 || e.direction !== 0),
      `${name}: open/nonmanifold/inverted edges`,
    ).toHaveLength(0);
  }
  model.dispose();
});

it("retains a collector dent and scar through vibration and restores it on rewind", () => {
  const model = new S85EngineModel(),
    state = new Engine(engineSetup("bmw-s85")).state;
  state.cylinders.forEach((c) => (c.combustion = 1));
  const pipe = model.group.getObjectByName(
    "S85 bank 1 five-into-one collector",
  ) as T.Mesh;
  const base = pipe.geometry;
  const material = new T.MeshBasicMaterial({ side: T.DoubleSide });
  const probe = new T.Mesh(base, material);
  probe.updateMatrixWorld(true);
  const path = (base as T.TubeGeometry).parameters
    .path as T.CurvePath<T.Vector3>;
  const centre = path.curves[2].getPoint(0.5);
  const contact = new T.Raycaster(
    centre.clone().add(new T.Vector3(0, 0.4, 0)),
    new T.Vector3(0, -1, 0),
  ).intersectObject(probe)[0];
  expect(contact).toBeDefined();
  const hit: Impact = {
    id: 1,
    time: 0,
    mesh: model.zones.findIndex((z) => z.mesh === pipe),
    target: "exhaust",
    energy: 60,
    cylinder: -1,
    point: contact.point.toArray(),
    normal: [0, 1, 0],
    radius: 0.04,
    depth: 0.008,
    material: "steel",
    thickness: 1,
    crack: false,
  };
  model.update({ ...state, rpm: 8250, angle: 0, impacts: [hit] }, 0);
  const dent = pipe.geometry,
    scar = pipe.children[0];
  expect(dent).not.toBe(base);
  expect(scar).toBeDefined();
  for (const angle of [Math.PI / 10, (Math.PI * 3) / 10, 0]) {
    model.update({ ...state, rpm: 8250, angle, impacts: [hit] }, 0);
    model.group.updateMatrixWorld(true);
    expect(pipe.geometry).toBe(dent);
    expect(pipe.children[0]).toBe(scar);
    expect(
      pipe
        .localToWorld(contact.point.clone())
        .distanceTo(model.powertrain.localToWorld(contact.point.clone())),
    ).toBeLessThan(1e-6);
  }
  model.update({ ...state, rpm: 0, angle: 0, impacts: [] }, 0);
  expect(pipe.geometry).toBe(base);
  expect(pipe.children).toHaveLength(0);
  material.dispose();
  model.dispose();
});

it("gives the two bench branches separate inlets rather than coincident tube ends", () => {
  const model = new S85EngineModel();
  const ends = [1, 2].map((bank) => {
    const pipe = model.group.getObjectByName(
      `S85 bank ${bank} five-into-one collector`,
    ) as T.Mesh;
    return (pipe.geometry as T.TubeGeometry).parameters.path.getPoint(1);
  });
  expect(ends[0].distanceTo(ends[1])).toBeGreaterThan(0.24);
  expect(
    model.group.getObjectByName("S85 bench two-inlet exhaust merge"),
  ).toBeDefined();
  model.dispose();
});
