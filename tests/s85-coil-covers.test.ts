import { expect, it } from "vitest";
import * as T from "three";
import { S85EngineModel } from "../src/graphics/s85-engine-model";
import { s85LocalX } from "../src/graphics/s85-layout";
import { meshCrossings } from "./helpers/mesh-crossings";
import { s85FilterLidGeometry } from "../src/graphics/s85-filter-housing";

it("clears the actual intake, service fittings and existing cam-cover hardware", () => {
  const model = new S85EngineModel();
  model.group.updateMatrixWorld(true);
  const faults: string[] = [];
  for (const bank of [1, 2]) {
    const shell = model.group.getObjectByName(
      `S85 moulded ignition cover bank ${bank}`,
    ) as T.Mesh;
    const box = new T.Box3().setFromObject(shell);
    const obstacles = model.zones.filter((z) =>
      /lateral intake neck|air filter$|intake bellows|intake cuff|intake air collector$|oil filler|cam-cover.*painted|service rail.*plastic/.test(
        z.mesh.name,
      ),
    );
    for (const { mesh } of obstacles)
      if (new T.Box3().setFromObject(mesh).intersectsBox(box)) {
        const count = meshCrossings(shell, mesh);
        if (count) faults.push(`bank${bank}/${mesh.name}: ${count}`);
      }
  }
  expect(faults).toEqual([]);
  model.dispose();
});

it("keeps the two existing filter housings outside the first coils", () => {
  const model = new S85EngineModel();
  model.group.updateMatrixWorld(true);
  for (const bank of [1, 2]) {
    const coil = model.group.getObjectByName(
      `S85 individual ignition coil ${bank === 1 ? 1 : 6}`,
    ) as T.Mesh;
    const filter = model.group.getObjectByName(
      `S85 bank ${bank} air filter`,
    ) as T.Mesh;
    expect(meshCrossings(coil, filter)).toBe(0);
  }
  model.dispose();
});

it("has an open supported filter port instead of feeding a pipe into a solid box", () => {
  const model = new S85EngineModel();
  model.group.updateMatrixWorld(true);
  for (const bank of [1, 2]) {
    const filter = model.group.getObjectByName(`S85 bank ${bank} air filter`)!;
    const material = new T.MeshBasicMaterial({ side: T.DoubleSide });
    const root = new T.Group();
    filter.traverse((o) => {
      if (!(o instanceof T.Mesh)) return;
      const probe = new T.Mesh(o.geometry, material);
      probe.matrixAutoUpdate = false;
      probe.matrix.copy(
        filter.matrixWorld.clone().invert().multiply(o.matrixWorld),
      );
      root.add(probe);
    });
    root.updateMatrixWorld(true);
    const hit = new T.Raycaster(
      new T.Vector3(0, 0.5, 0),
      new T.Vector3(0, -1, 0),
    ).intersectObject(root, true)[0];
    expect(hit).toBeDefined();
    expect(hit.distance).toBeGreaterThan(0.65);
    material.dispose();
  }
  model.dispose();
});

it("hides removable polymer lids in X-Ray and restores them for normal inspection", () => {
  const model = new S85EngineModel();
  model.setView("X-Ray");
  for (const bank of [1, 2])
    expect(
      model.group.getObjectByName(`S85 moulded ignition cover bank ${bank}`)!
        .visible,
    ).toBe(false);
  model.setView("Normal");
  for (const bank of [1, 2])
    expect(
      model.group.getObjectByName(`S85 moulded ignition cover bank ${bank}`)!
        .visible,
    ).toBe(true);
  model.dispose();
});

it("keeps the under-cover loom outside the aluminium and below the polymer roof", () => {
  const model = new S85EngineModel(),
    material = new T.MeshBasicMaterial({ side: T.DoubleSide });
  for (const bank of [1, 2]) {
    const parent = model.group.getObjectByName(`S85 bank ${bank} cover`)!;
    const lid = parent.getObjectByName(
      `S85 cast aluminum cam cover bank ${bank}`,
    ) as T.Mesh;
    const shell = parent.getObjectByName(
      `S85 moulded ignition cover bank ${bank}`,
    ) as T.Mesh;
    const metal = new T.Mesh(lid.geometry, material),
      roof = new T.Mesh(shell.geometry, material);
    metal.position.copy(lid.position);
    metal.updateMatrixWorld(true);
    roof.updateMatrixWorld(true);
    for (const o of parent.children)
      if (
        o instanceof T.Mesh &&
        /^(S85 recessed coil wiring rail|S85 coil loom branch)$/.test(o.name)
      ) {
        const params = (o.geometry as T.TubeGeometry).parameters;
        for (const p of params.path.getSpacedPoints(60)) {
          const below = new T.Raycaster(
            new T.Vector3(p.x, 2.1, p.z),
            new T.Vector3(0, -1, 0),
          ).intersectObject(metal)[0];
          const above = new T.Raycaster(
            p,
            new T.Vector3(0, 1, 0),
          ).intersectObject(roof)[0];
          expect(below, o.name).toBeDefined();
          expect(above, o.name).toBeDefined();
          expect(
            p.y - below.point.y,
            `${o.name}: buried in metal at ${p.toArray()}`,
          ).toBeGreaterThan(params.radius + 0.003);
          expect(
            above.point.y - p.y,
            `${o.name}: pierces cover at ${p.toArray()}`,
          ).toBeGreaterThan(params.radius + 0.003);
        }
      }
  }
  material.dispose();
  model.dispose();
});

it.each([
  "S85 moulded ignition cover bank 1",
  "S85 moulded ignition cover bank 2",
  "S85 bank 1 air filter",
  "S85 manufactured filter lid",
])("has a closed consistently wound %s without degenerate faces", (name) => {
  const model = new S85EngineModel();
  const mesh = model.group.getObjectByName(name) as T.Mesh;
  if (name !== "S85 manufactured filter lid") expect(mesh, name).toBeDefined();
  const g =
    name === "S85 manufactured filter lid"
      ? s85FilterLidGeometry()
      : mesh.geometry;
  const p = g.attributes.position,
    edges = new Map<string, { count: number; direction: number }>();
  let volume = 0;
  const key = (v: T.Vector3) =>
    v
      .toArray()
      .map((n) => Math.round(n * 1e6))
      .join(",");
  for (let i = 0; i < (g.index?.count ?? p.count); i += 3) {
    const v = [0, 1, 2].map((k) =>
      new T.Vector3().fromBufferAttribute(p, g.index?.getX(i + k) ?? i + k),
    );
    expect(new T.Triangle(v[0], v[1], v[2]).getArea()).toBeGreaterThan(1e-12);
    volume += v[0].dot(v[1].clone().cross(v[2])) / 6;
    for (let j = 0; j < 3; j++) {
      const a = key(v[j]),
        b = key(v[(j + 1) % 3]),
        id = [a, b].sort().join("|");
      const e = edges.get(id) ?? { count: 0, direction: 0 };
      e.count++;
      e.direction += a < b ? 1 : -1;
      edges.set(id, e);
    }
  }
  expect(volume).toBeGreaterThan(0);
  expect(
    [...edges.values()].filter((e) => e.count !== 2 || e.direction !== 0),
  ).toHaveLength(0);
  if (name === "S85 manufactured filter lid") g.dispose();
  model.dispose();
});

it.each([1, 2])(
  "covers the five coils on bank%i with five raised moulded lobes and a hollow underside",
  (bank) => {
    const model = new S85EngineModel();
    const shell = model.group.getObjectByName(
      `S85 moulded ignition cover bank ${bank}`,
    ) as T.Mesh;
    expect(shell, "missing black moulded cover").toBeDefined();
    expect(shell.parent?.name).toBe(`S85 bank ${bank} cover`);
    const mat = new T.MeshBasicMaterial({ side: T.DoubleSide }),
      probe = new T.Mesh(shell.geometry, mat);
    probe.updateMatrixWorld(true);
    // Service scallops remove some strips between lobes. Sample the actual
    // remaining top surface, rather than expecting a roof over the neck hole.
    const roof = (x: number) =>
      Math.max(
        ...[-0.1, -0.04, 0.02, 0.08, 0.1, 0.14].map(
          (z) =>
            new T.Raycaster(
              new T.Vector3(x, 2.2, bank === 1 ? z : -z),
              new T.Vector3(0, -1, 0),
            ).intersectObject(probe)[0]?.point.y ?? -Infinity,
        ),
      );
    for (let c = 0; c < 5; c++) {
      const x = s85LocalX(c),
        centre = new T.Vector3(x, 1.75, 0);
      const inside = new T.Raycaster(
        centre,
        new T.Vector3(0, 1, 0),
      ).intersectObject(probe)[0];
      expect(inside, `coil${c + 1} has no cover cavity`).toBeDefined();
      expect(inside.point.y).toBeGreaterThan(1.83);
      if (c < 4)
        expect(roof(x) - roof((x + s85LocalX(c + 1)) / 2)).toBeGreaterThan(
          0.025,
        );
    }
    mat.dispose();
    model.dispose();
  },
);

it("seats formed cover feet at all five coil stations on the actual aluminium crown", () => {
  const model = new S85EngineModel();
  const mat = new T.MeshBasicMaterial({ side: T.DoubleSide });
  for (const bank of [1, 2]) {
    const shell = model.group.getObjectByName(
      `S85 moulded ignition cover bank ${bank}`,
    ) as T.Mesh;
    expect(shell).toBeDefined();
    const lid = model.group.getObjectByName(
      `S85 cast aluminum cam cover bank ${bank}`,
    ) as T.Mesh;
    const probe = new T.Mesh(lid.geometry, mat);
    probe.position.copy(lid.position);
    probe.updateMatrixWorld(true);
    const p = shell.geometry.attributes.position;
    const seats = Array(5).fill(0);
    for (let i = 0; i < p.count; i++)
      if (p.getY(i) < 1.785) {
        const v = new T.Vector3().fromBufferAttribute(p, i);
        const station = Array.from({ length: 5 }, (_, c) => c).find(
          (c) => Math.abs(v.x - s85LocalX(c)) < 0.025,
        );
        if (station === undefined) continue;
        const hit = new T.Raycaster(
          new T.Vector3(v.x, 2.1, v.z),
          new T.Vector3(0, -1, 0),
        ).intersectObject(probe)[0];
        expect(hit).toBeDefined();
        expect(v.y - hit.point.y).toBeGreaterThanOrEqual(-0.0002);
        expect(v.y - hit.point.y).toBeLessThan(0.0015);
        seats[station]++;
      }
    expect(
      seats.every((count) => count >= 4),
      `missing formed foot pair: ${seats}`,
    ).toBe(true);
  }
  mat.dispose();
  model.dispose();
});
