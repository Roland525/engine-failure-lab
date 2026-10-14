import { expect, it } from "vitest";
import * as T from "three";
import {
  shapedPlenumGeometry,
  shapedIntakeRunnerGeometry,
  ventilatedAlternatorBody,
  alternatorEndFrame,
} from "../src/graphics/housing-forms";

const surface = (geometry: T.BufferGeometry) =>
  new T.Mesh(geometry, new T.MeshBasicMaterial());

it("picks the outer plenum skin with FrontSide and points its geometric and vertex normals outward", () => {
  const geometry = shapedPlenumGeometry();
  const front = surface(geometry);
  const both = new T.Mesh(
    geometry,
    new T.MeshBasicMaterial({ side: T.DoubleSide }),
  );
  for (const side of [-1, 1]) {
    const ray = new T.Raycaster(
      new T.Vector3(0.15, 0.1, side),
      new T.Vector3(0, 0, -side),
    );
    const outer = ray.intersectObject(both)[0];
    const visible = ray.intersectObject(front)[0];
    expect(outer.face!.normal.z * side).toBeGreaterThan(0.6);
    expect(visible.distance).toBeCloseTo(outer.distance, 6);
    const normals = geometry.getAttribute("normal");
    for (const index of [outer.face!.a, outer.face!.b, outer.face!.c])
      expect(normals.getZ(index) * side).toBeGreaterThan(0.6);
  }
});

it("keeps the intake throttle neck open, the blind end closed and both shell normals outward", () => {
  const mesh = surface(shapedPlenumGeometry());
  const ray = new T.Raycaster(new T.Vector3(2, 0, 0), new T.Vector3(-1, 0, 0));
  const hit = ray.intersectObject(mesh)[0];
  expect(hit.point.x).toBeLessThan(-1.5);
  for (const side of [-1, 1]) {
    const ray = new T.Raycaster(
      new T.Vector3(0.15, 0.1, side),
      new T.Vector3(0, 0, -side),
    );
    const hit = ray.intersectObject(mesh)[0];
    expect(hit).toBeDefined();
    expect(hit.face!.normal.z * side).toBeGreaterThan(0.6);
  }
  const normal = mesh.geometry.getAttribute("normal");
  for (let row = 1; row < 28; row++) {
    const a = new T.Vector3().fromBufferAttribute(normal, row * 49);
    const b = new T.Vector3().fromBufferAttribute(normal, row * 49 + 48);
    expect(a.distanceTo(b)).toBeLessThan(1e-6);
  }
});

it("retains the four head/plenum runner endpoints while raising distinct connected arches", () => {
  for (const x of [-1.26, -0.42, 0.42, 1.26]) {
    const g = shapedIntakeRunnerGeometry(x),
      p = g.getAttribute("position");
    for (const [row, expected] of [
      [0, [x, 2.39, -0.74]],
      [40, [x, 2.12, -1.27]],
    ] as const) {
      const center = new T.Vector3();
      for (let j = 0; j < 24; j++)
        center.add(new T.Vector3().fromBufferAttribute(p, row * 25 + j));
      expect(
        center.divideScalar(24).distanceTo(new T.Vector3(...expected)),
      ).toBeLessThan(1e-6);
    }
    g.computeBoundingBox();
    expect(g.boundingBox!.max.y).toBeGreaterThan(2.5);
    expect(g.boundingBox!.max.x - g.boundingBox!.min.x).toBeLessThan(0.31);
  }
});

it("cuts genuine alternator axial and peripheral ventilation windows on both cast endframes", () => {
  const face = surface(alternatorEndFrame()),
    body = surface(ventilatedAlternatorBody());
  for (const side of [-1, 1]) {
    for (let j = 0; j < 12; j++) {
      const a = (j / 12) * Math.PI * 2 + 0.2;
      const ray = new T.Raycaster(
        new T.Vector3(side, Math.cos(a) * 0.15, Math.sin(a) * 0.15),
        new T.Vector3(-side, 0, 0),
      );
      expect(ray.intersectObject(face)).toHaveLength(0);
      const radial = new T.Vector3(0, Math.cos(a + 0.06), Math.sin(a + 0.06));
      const ventRay = new T.Raycaster(
        new T.Vector3(side * 0.14, radial.y, radial.z),
        radial.clone().negate(),
      );
      expect(ventRay.intersectObject(body)).toHaveLength(0);
    }
    const ribRay = new T.Raycaster(
      new T.Vector3(side * 0.14, 1, 0),
      new T.Vector3(0, -1, 0),
    );
    expect(ribRay.intersectObject(body)[0].point.y).toBeGreaterThan(0.25);
  }
});
