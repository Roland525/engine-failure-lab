import { expect, it } from "vitest";
import * as T from "three";
import type { Impact } from "../src/core/types";
import { impactTessellation } from "../src/graphics/impact-tessellation";
import { ImpactDamage } from "../src/graphics/impact-damage";
import { AssemblyBuilder } from "../src/graphics/geometry";
import { EngineModel } from "../src/graphics/engine-model";
import { Engine } from "../src/simulation/engine";

const hit = (patch: Partial<Impact> = {}): Impact => ({
  id: 1,
  time: 0,
  mesh: 0,
  target: "oil",
  energy: 150,
  cylinder: 0,
  point: [0, 0, 0.5],
  normal: [0, 0, 1],
  radius: 0.22,
  depth: 0.1,
  material: "thin",
  thickness: 5,
  crack: false,
  ...patch,
});
const fixture = (geometry: T.BufferGeometry) => {
  const b = new AssemblyBuilder(new T.Group());
  const mesh = b.mesh(geometry, [0, 0, 0], 0x888888, "oil");
  return { mesh, damage: new ImpactDamage(b.zones) };
};

// Recomputing flat normals after private subdivision destroys smooth castings.
it("local subdivision retains spherical normals away from and within the wound", () => {
  const base = new T.SphereGeometry(0.5, 24, 16);
  const geometry = impactTessellation(base, [hit()]);
  const p = geometry.getAttribute("position"),
    n = geometry.getAttribute("normal");
  const vertex = new T.Vector3(),
    normal = new T.Vector3();
  for (let i = 0; i < p.count; i++) {
    vertex.fromBufferAttribute(p, i).normalize();
    normal.fromBufferAttribute(n, i);
    expect(normal.dot(vertex)).toBeGreaterThan(0.995);
  }
  geometry.dispose();
  base.dispose();
});

it("local sheet subdivision has no hanging edge vertices that tear when displaced", () => {
  const base = new T.BoxGeometry(1, 1, 1, 4, 4, 4);
  const geometry = impactTessellation(base, [hit()]);
  const p = geometry.getAttribute("position"),
    edges = new Map<string, number>();
  const key = (i: number) =>
    [p.getX(i), p.getY(i), p.getZ(i)].map((x) => x.toFixed(6)).join();
  for (let i = 0; i < p.count; i += 3)
    for (let j = 0; j < 3; j++) {
      const a = key(i + j),
        b = key(i + ((j + 1) % 3));
      const edge = a < b ? a + ":" + b : b + ":" + a;
      edges.set(edge, (edges.get(edge) ?? 0) + 1);
    }
  expect([...edges.values()].filter((count) => count !== 2)).toHaveLength(0);
  geometry.dispose();
  base.dispose();
});

// Sharing only position when rebuilding normals wrongly rounds panel corners.
it("a noncracking dent across a hard panel corner keeps the closed skin manifold", () => {
  const { mesh, damage } = fixture(new T.BoxGeometry(1, 1, 1, 8, 8, 8));
  damage.update([hit({ point: [0.48, 0, 0.5], depth: 0.09 })]);
  const p = mesh.geometry.getAttribute("position"),
    edges = new Map<string, number>();
  const key = (i: number) =>
    [p.getX(i), p.getY(i), p.getZ(i)].map((x) => x.toFixed(6)).join();
  for (let i = 0; i < p.count; i += 3)
    for (let j = 0; j < 3; j++) {
      const a = key(i + j),
        b = key(i + ((j + 1) % 3));
      const edge = a < b ? a + ":" + b : b + ":" + a;
      edges.set(edge, (edges.get(edge) ?? 0) + 1);
    }
  expect([...edges.values()].filter((count) => count !== 2)).toHaveLength(0);
  const n = mesh.geometry.getAttribute("normal"),
    seams = new Map<string, T.Vector3[]>();
  for (let i = 0; i < p.count; i++) {
    if (p.getX(i) < 0.48 || Math.abs(p.getY(i)) > 0.1 || p.getZ(i) < 0.35)
      continue;
    const shared = key(i),
      normals = seams.get(shared) ?? [];
    normals.push(new T.Vector3().fromBufferAttribute(n, i));
    seams.set(shared, normals);
  }
  expect(
    [...seams.values()].some((normals) =>
      normals.some((a) => normals.some((b) => a.dot(b) < 0.5)),
    ),
  ).toBe(true);
  damage.dispose();
});

it("deformed sheet normals agree across triangle seams while panel edges stay hard", () => {
  const { mesh, damage } = fixture(new T.BoxGeometry(1, 1, 1, 8, 8, 8));
  damage.update([hit()]);
  const p = mesh.geometry.getAttribute("position"),
    n = mesh.geometry.getAttribute("normal");
  const at = new Map<string, T.Vector3>();
  let smoothPairs = 0;
  for (let i = 0; i < p.count; i++) {
    if (
      p.getZ(i) < 0.3 ||
      Math.abs(p.getX(i)) > 0.3 ||
      Math.abs(p.getY(i)) > 0.3
    )
      continue;
    const key = [p.getX(i), p.getY(i), p.getZ(i)]
      .map((x) => x.toFixed(6))
      .join();
    const normal = new T.Vector3().fromBufferAttribute(n, i);
    if (at.has(key)) {
      expect(normal.dot(at.get(key)!)).toBeGreaterThan(0.999);
      smoothPairs++;
    } else at.set(key, normal);
  }
  expect(smoothPairs).toBeGreaterThan(20);
  const cornerNormals: T.Vector3[] = [];
  for (let i = 0; i < p.count; i++)
    if (
      Math.abs(p.getX(i) - 0.5) < 1e-6 &&
      Math.abs(p.getY(i) - 0.5) < 1e-6 &&
      Math.abs(p.getZ(i) - 0.5) < 1e-6
    )
      cornerNormals.push(new T.Vector3().fromBufferAttribute(n, i));
  expect(
    cornerNormals.some((a) => cornerNormals.some((b) => a.dot(b) < 0.01)),
  ).toBe(true);
  damage.dispose();
});

// A painted ribbon must not substitute for an aperture through the outer skin.
it.each(["thin", "cast", "plastic"] as const)(
  "%s cracks open the struck skin and expose thickness while the back remains intact",
  (material) => {
    const { mesh, damage } = fixture(new T.BoxGeometry(1, 1, 1, 6, 6, 6));
    damage.update([hit({ material, crack: true, direction: [1, 0, -1] })]);
    mesh.updateMatrixWorld(true);
    const sideBefore = mesh.material.side;
    mesh.material.side = T.DoubleSide;
    const ray = new T.Raycaster(
      new T.Vector3(0, material === "thin" ? 0.066 : 0, 0.75),
      new T.Vector3(0, 0, -1),
    );
    const contact = ray.intersectObject(mesh, false)[0];
    expect(contact).toBeDefined();
    expect(contact.point.z).toBeCloseTo(-0.5, 5);
    const walls: T.Mesh[] = [];
    mesh.traverse((o) => {
      if (o instanceof T.Mesh && o !== mesh && o.name.includes("fracture"))
        walls.push(o);
    });
    expect(walls.length).toBeGreaterThan(0);
    const wallVertices = walls.flatMap((wall) =>
      Array.from(wall.geometry.getAttribute("position").array),
    );
    const depths = wallVertices.filter((_, i) => i % 3 === 2);
    expect(Math.max(...depths) - Math.min(...depths)).toBeGreaterThan(0.03);
    mesh.material.side = sideBefore;
    damage.dispose();
  },
);

// Euclidean-only selection pulls the other side of a thin double wall inward.
it("a near opposite face is not deformed", () => {
  const near = new T.BoxGeometry(1, 1, 0.03, 8, 8, 1);
  const { mesh, damage } = fixture(near);
  damage.update([hit({ point: [0, 0, 0.015] })]);
  const p = mesh.geometry.getAttribute("position"),
    n = mesh.geometry.getAttribute("normal");
  let back = 0;
  for (let i = 0; i < p.count; i++)
    if (n.getZ(i) < -0.9) {
      expect(p.getZ(i)).toBeCloseTo(-0.015, 6);
      back++;
    }
  expect(back).toBeGreaterThan(20);
  damage.dispose();
});

it("near disconnected facing skins retain their authored position and normals", () => {
  const first = new T.PlaneGeometry(0.4, 0.4, 4, 4).toNonIndexed();
  const second = new T.PlaneGeometry(0.4, 0.4, 4, 4).toNonIndexed();
  second.translate(0, 0, -0.025);
  const geometry = new T.BufferGeometry();
  for (const key of ["position", "normal", "uv"]) {
    const a = first.getAttribute(key),
      b = second.getAttribute(key);
    geometry.setAttribute(
      key,
      new T.Float32BufferAttribute([...a.array, ...b.array], a.itemSize),
    );
  }
  const { mesh, damage } = fixture(geometry);
  damage.update([hit({ point: [0, 0, 0], radius: 0.1 })]);
  const p = mesh.geometry.getAttribute("position");
  let untouched = 0;
  for (let i = 0; i < p.count; i++)
    if (Math.abs(p.getZ(i) + 0.025) < 1e-7) untouched++;
  expect(untouched).toBeGreaterThanOrEqual(
    second.getAttribute("position").count,
  );
  damage.dispose();
  first.dispose();
  second.dispose();
});

it("a fracture lip stays on its struck rear island behind a nearby facing skin", () => {
  const front = new T.PlaneGeometry(0.4, 0.4, 4, 4).toNonIndexed();
  const rear = new T.PlaneGeometry(0.4, 0.4, 4, 4).toNonIndexed();
  rear.translate(0, 0, -0.05);
  const geometry = new T.BufferGeometry();
  for (const key of ["position", "normal", "uv"]) {
    const a = front.getAttribute(key),
      b = rear.getAttribute(key);
    geometry.setAttribute(
      key,
      new T.Float32BufferAttribute([...a.array, ...b.array], a.itemSize),
    );
  }
  const { mesh, damage } = fixture(geometry);
  damage.update([
    hit({
      point: [0, 0, -0.05],
      radius: 0.1,
      depth: 0.012,
      material: "cast",
      crack: true,
    }),
  ]);
  let lipVertices = 0;
  mesh.traverse((o) => {
    if (!(o instanceof T.Mesh) || !o.name.includes("fracture edge")) return;
    const p = o.geometry.getAttribute("position");
    for (let i = 0; i < p.count; i++) {
      expect(p.getZ(i)).toBeLessThan(-0.04);
      expect(p.getZ(i)).toBeGreaterThan(-0.07);
      lipVertices++;
    }
  });
  expect(lipVertices).toBeGreaterThan(20);
  damage.dispose();
  front.dispose();
  rear.dispose();
});

it("overlapping casting chips expose only the exterior wall of their combined opening", () => {
  const { mesh, damage } = fixture(new T.BoxGeometry(1, 1, 1, 6, 6, 6));
  const input = hit({
    crack: true,
    material: "cast",
    depth: 0.012,
    direction: [1, 0, -1],
  });
  damage.update([input, { ...input, id: 2, point: [0.075, 0, 0.5] }]);
  mesh.material.side = T.DoubleSide;
  mesh.updateMatrixWorld(true);
  // The first chip's right edge lies inside the second chip's mouth.
  const ray = new T.Raycaster(
    new T.Vector3(0.11, 0, 0.8),
    new T.Vector3(0, 0, -1),
  );
  const contact = ray.intersectObject(mesh, true)[0];
  expect(contact.point.z).toBeCloseTo(-0.5, 5);
  let crossingVertices = 0;
  mesh.traverse((o) => {
    if (!(o instanceof T.Mesh) || !o.name.includes("fracture")) return;
    const p = o.geometry.getAttribute("position");
    for (let i = 0; i < p.count; i++)
      if (p.getX(i) > 0.09 && p.getX(i) < 0.13 && Math.abs(p.getY(i)) < 0.025)
        crossingVertices++;
  });
  expect(crossingVertices).toBe(0);
  damage.dispose();
});

it("a later breach removes contact marks that would paint across its opening", () => {
  const { mesh, damage } = fixture(new T.BoxGeometry(1, 1, 1, 6, 6, 6));
  const first = hit({ material: "cast", depth: 0.012 });
  damage.update([first, { ...first, id: 2, crack: true }]);
  const ray = new T.Raycaster(
    new T.Vector3(0, 0, 0.75),
    new T.Vector3(0, 0, -1),
  );
  let covered = false;
  mesh.traverse((o) => {
    if (!(o instanceof T.Mesh) || !o.name.includes("contact")) return;
    const local = new T.Mesh(
      o.geometry,
      new T.MeshBasicMaterial({ side: T.DoubleSide }),
    );
    if (ray.intersectObject(local).length) covered = true;
    local.material.dispose();
  });
  expect(covered).toBe(false);
  damage.dispose();
});

it("fracture collars stay within the chipped mouth rather than extending along clipping planes", () => {
  const { mesh, damage } = fixture(new T.BoxGeometry(1, 1, 1, 6, 6, 6));
  damage.update([
    hit({ crack: true, material: "cast", depth: 0.012, direction: [1, 0, -1] }),
  ]);
  mesh.traverse((o) => {
    if (!(o instanceof T.Mesh) || !o.name.includes("fracture")) return;
    const p = o.geometry.getAttribute("position");
    for (let i = 0; i < p.count; i++) {
      expect(Math.abs(p.getX(i))).toBeLessThan(0.14);
      expect(Math.abs(p.getY(i))).toBeLessThan(0.09);
    }
  });
  damage.dispose();
});

it("repair and rewind dispose owned wound resources exactly once and retain shared sources", () => {
  const shared = new T.BoxGeometry(1, 1, 1, 6, 6, 6);
  const { mesh, damage } = fixture(shared);
  let sourceDisposed = 0,
    ownedDisposed = 0,
    ownedCount = 0;
  shared.addEventListener("dispose", () => sourceDisposed++);
  const input = hit({ crack: true, material: "cast", depth: 0.012 });
  damage.update([input]);
  const first = mesh.geometry;
  const originalPositions = Array.from(first.getAttribute("position").array);
  first.addEventListener("dispose", () => ownedDisposed++);
  ownedCount++;
  mesh.traverse((o) => {
    if (!(o instanceof T.Mesh) || o === mesh) return;
    o.geometry.addEventListener("dispose", () => ownedDisposed++);
    ownedCount++;
    (o.material as T.Material).addEventListener(
      "dispose",
      () => ownedDisposed++,
    );
    ownedCount++;
  });
  for (let i = 0; i < 30; i++) expect(damage.update([input])).toBe(false);
  expect(mesh.geometry).toBe(first);
  expect(ownedDisposed).toBe(0);
  damage.update([]);
  expect(mesh.geometry).toBe(shared);
  expect(ownedDisposed).toBe(ownedCount);
  expect(sourceDisposed).toBe(0);
  expect(mesh.children).toHaveLength(0);
  damage.update([input]);
  expect(Array.from(mesh.geometry.getAttribute("position").array)).toEqual(
    originalPositions,
  );
  damage.dispose();
  damage.dispose();
  expect(ownedDisposed).toBe(ownedCount);
  expect(sourceDisposed).toBe(0);
});

it("sixty-four nearby blows have bounded surface work and keep the back skin intact", () => {
  const { mesh, damage } = fixture(new T.BoxGeometry(1, 1, 1, 4, 4, 4));
  const hits = Array.from({ length: 64 }, (_, i) =>
    hit({
      id: i + 1,
      point: [((i % 8) - 3.5) * 0.015, (Math.floor(i / 8) - 3.5) * 0.015, 0.5],
      crack: true,
      material: "cast",
      depth: 0.012,
    }),
  );
  damage.update(hits);
  const p = mesh.geometry.getAttribute("position"),
    n = mesh.geometry.getAttribute("normal");
  expect(p.count).toBeLessThan(180000);
  for (let i = 0; i < p.count; i++) {
    expect(Number.isFinite(p.getZ(i))).toBe(true);
    if (n.getZ(i) < -0.99) expect(p.getZ(i)).toBeCloseTo(-0.5, 6);
  }
  const cached = mesh.geometry;
  expect(damage.update(hits)).toBe(false);
  expect(mesh.geometry).toBe(cached);
  damage.dispose();
});

it("the radiator hammer footprint crushes several neighboring fins without moving the remote rows", () => {
  const model = new EngineModel();
  const zone = model.zones.find(
    (z) => z.mesh.name === "Deformable radiator fin pack",
  )!;
  model.impacts.update([
    hit({
      mesh: model.zones.indexOf(zone),
      target: "coolant",
      point: [-2.7985, 1.69, 0],
      normal: [-1, 0, 0],
      crack: false,
    }),
  ]);
  const p = zone.mesh.geometry.getAttribute("position"),
    n = zone.mesh.geometry.getAttribute("normal"),
    rows = new Set<number>();
  for (let i = 0; i < p.count; i++) {
    if (n.getX(i) < -0.2 && p.getX(i) > -2.788 && Math.abs(p.getZ(i)) < 0.1)
      rows.add(Math.round((p.getY(i) - 1.06) / 0.024));
    if (p.getY(i) < 1.12) expect(p.getX(i)).toBeLessThan(-2.771);
  }
  expect(rows.size).toBeGreaterThanOrEqual(4);
  model.impacts.dispose();
});

it("hammer wounds compose with the authored rod aperture and restore exactly on rewind", () => {
  const model = new EngineModel(),
    state = new Engine().state;
  const block = model.group.getObjectByName(
    "Water-jacket block casting",
  ) as T.Mesh;
  const source = block.geometry;
  Object.assign(state, { status: "FAILED", time: 10.9, rpm: 0 });
  state.failure = {
    type: "rod",
    time: 10,
    cylinder: 2,
    angle: 1.17,
    rpm: 7000,
    cause: "test",
    chain: [],
  };
  state.impacts = [
    hit({
      mesh: model.zones.findIndex((z) => z.mesh === block),
      target: "block",
      material: "cast",
      crack: true,
      depth: 0.012,
      point: [-0.6, -0.3, 0.7],
      direction: [1, 0, -1],
    }),
  ];
  model.update(state);
  const wounded = Array.from(block.geometry.getAttribute("position").array);
  const local = new T.Mesh(
    block.geometry,
    new T.MeshBasicMaterial({ side: T.DoubleSide }),
  );
  const rod = new T.Raycaster(
    new T.Vector3(0.42, 1.5 - block.position.y, 1.5),
    new T.Vector3(0, 0, -1),
  );
  expect(rod.intersectObject(local)[0]?.point.z ?? -Infinity).toBeLessThan(0.5);
  state.time = 10.2;
  model.update(state);
  state.time = 10.9;
  model.update(state);
  expect(Array.from(block.geometry.getAttribute("position").array)).toEqual(
    wounded,
  );
  model.update(new Engine().state);
  expect(block.geometry).toBe(source);
  local.material.dispose();
  model.impacts.dispose();
});
