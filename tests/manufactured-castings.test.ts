import { expect, it } from "vitest";
import * as T from "three";
import { loftCasting } from "../src/graphics/manufactured-castings";
import { s85TimingCoverGeometry } from "../src/graphics/s85-reference-shapes";

it("rounds casting end edges without moving the mounting planes", () => {
  const shape = new T.Shape();
  shape.absarc(0, 0, 0.4, 0, Math.PI * 2, false);
  const g = loftCasting(shape, -1, 1, []);
  const mesh = new T.Mesh(g, new T.MeshBasicMaterial());
  mesh.updateMatrixWorld(true);
  const hit = new T.Raycaster(
    new T.Vector3(0.998, 2, 0),
    new T.Vector3(0, -1, 0),
  ).intersectObject(mesh)[0];
  expect(hit.face!.normal.x).toBeGreaterThan(0.1);
  g.computeBoundingBox();
  expect(g.boundingBox!.min.x).toBeCloseTo(-1);
  expect(g.boundingBox!.max.x).toBeCloseTo(1);
  g.dispose();
  mesh.material.dispose();
});

it("lights the curved timing chest continuously while keeping its machined front crisp", () => {
  const g = s85TimingCoverGeometry(),
    p = g.attributes.position,
    n = g.attributes.normal;
  const points = new Map<string, T.Vector3>();
  let shared = 0;
  for (let i = 0; i < p.count; i++) {
    if (
      p.getX(i) < -2.081 ||
      p.getX(i) > -1.879 ||
      p.getY(i) < 1.7 ||
      Math.abs(p.getZ(i)) < 0.3 ||
      Math.abs(n.getX(i)) > 0.01
    )
      continue;
    const key = [p.getX(i), p.getY(i), p.getZ(i)]
      .map((x) => x.toFixed(5))
      .join(":");
    const normal = new T.Vector3().fromBufferAttribute(n, i);
    if (points.has(key)) {
      expect(normal.dot(points.get(key)!)).toBeGreaterThan(0.99999);
      shared++;
    } else points.set(key, normal);
  }
  expect(shared).toBeGreaterThan(10);
  // Large front-face triangles must retain their planar end-land normals.
  expect(
    Array.from({ length: n.count }, (_, i) => n.getX(i)).some(
      (x) => x < -0.999,
    ),
  ).toBe(true);
  g.dispose();
});

it("keeps tiled casting grain continuous around the closing seam", () => {
  const shape = new T.Shape();
  shape.absarc(0, 0, 0.4, 0, Math.PI * 2, false);
  const g = loftCasting(shape, -1, 1, [-0.5, 0.5]);
  const uv = g.attributes.uv,
    p = g.attributes.position,
    index = g.index!;
  for (let i = 0; i < index.count; i += 3) {
    const ids = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    if (ids.every((j) => Math.abs(p.getX(j) - p.getX(ids[0])) < 1e-6)) continue;
    // A side triangle must span one contour segment, never the entire wrap.
    expect(
      Math.max(...ids.map((j) => uv.getY(j))) -
        Math.min(...ids.map((j) => uv.getY(j))),
    ).toBeLessThan(0.1);
  }
  g.dispose();
});

it("has outward single-sided faces on the curved shell and both end lands", () => {
  const shape = new T.Shape();
  shape.absarc(0, 0, 0.4, 0, Math.PI * 2, false);
  const g = loftCasting(shape, -1, 1, [-0.5, 0.5]);
  const mesh = new T.Mesh(g, new T.MeshBasicMaterial());
  mesh.updateMatrixWorld(true);
  for (const axis of [
    new T.Vector3(1, 0, 0),
    new T.Vector3(0, 1, 0),
    new T.Vector3(0, 0, 1),
  ]) {
    for (const sign of [-1, 1]) {
      const origin = axis.clone().multiplyScalar(2 * sign);
      const hits = new T.Raycaster(
        origin,
        origin.clone().normalize().negate(),
      ).intersectObject(mesh);
      expect(hits.length).toBeGreaterThan(0);
      expect(
        hits[0].face!.normal.dot(axis.clone().multiplyScalar(sign)),
      ).toBeGreaterThan(0.9);
    }
  }
  g.dispose();
  mesh.material.dispose();
});
