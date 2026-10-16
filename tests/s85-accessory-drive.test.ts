import { expect, it } from "vitest";
import * as T from "three";
import {
  s85BeltGeometry,
  s85BeltPath,
  s85Pulleys,
  s85PulleyGeometry,
} from "../src/graphics/s85-accessory-drive";
import { S85EngineModel } from "../src/graphics/s85-engine-model";
import { Engine } from "../src/simulation/engine";
import { engineSetup } from "../src/data/engines";

it("wraps two closed axial belt circuits with tangent spans outside every driven pulley", () => {
  for (const circuit of ["main", "ac"] as const) {
    const path = s85BeltPath(circuit),
      ids = circuit === "main" ? [0, 1, 2, 5] : [0, 3, 4];
    expect(path.getPointAt(0).distanceTo(path.getPointAt(1))).toBeLessThan(
      1e-7,
    );
    const closest = ids.map(() => Infinity);
    for (let i = 0; i <= 600; i++) {
      const p = path.getPointAt(i / 600);
      ids.forEach((id, j) => {
        const wheel = s85Pulleys[id],
          d = Math.hypot(p.y - wheel.y, p.z - wheel.z) - wheel.radius;
        expect(d, `${circuit} intersects pulley ${id}`).toBeGreaterThan(0.0028);
        closest[j] = Math.min(closest[j], d);
      });
    }
    closest.forEach((gap) => expect(gap).toBeLessThan(0.0061));
    // Every contact arc meets the next straight span without a kink.
    path.curves.forEach((curve, i) => {
      expect(
        curve
          .getTangent(1)
          .dot(path.curves[(i + 1) % path.curves.length].getTangent(0)),
      ).toBeGreaterThan(0.9999);
    });
  }
});

it("gives the belt a flat back and six geometric ribs rather than a circular tube", () => {
  for (const circuit of ["main", "ac"] as const) {
    const g = s85BeltGeometry(circuit);
    g.computeBoundingBox();
    expect(g.boundingBox!.max.x - g.boundingBox!.min.x).toBeCloseTo(0.052, 6);
    const p = g.attributes.position,
      n = g.attributes.normal;
    // A closed belt is an outward-facing solid, including its flat outer back.
    let volume = 0;
    const a = new T.Vector3(),
      b = new T.Vector3(),
      c = new T.Vector3();
    for (let i = 0; i < p.count; i += 3) {
      a.fromBufferAttribute(p, i);
      b.fromBufferAttribute(p, i + 1);
      c.fromBufferAttribute(p, i + 2);
      volume += a.dot(b.cross(c)) / 6;
    }
    expect(volume).toBeGreaterThan(0.0005);
    for (let i = 0; i < p.count; i += 73) {
      expect(Number.isFinite(p.getY(i))).toBe(true);
      expect(new T.Vector3().fromBufferAttribute(n, i).length()).toBeCloseTo(
        1,
        4,
      );
    }
    g.dispose();
  }
});

it("opens real lightening holes in the pulley face and retains its local shaft axis", () => {
  const g = s85PulleyGeometry(1),
    material = new T.MeshBasicMaterial({ side: T.DoubleSide });
  const pulley = new T.Mesh(g, material);
  pulley.updateMatrixWorld(true);
  const r = s85Pulleys[1].radius,
    a = Math.PI / 6;
  const throughHole = new T.Raycaster(
    new T.Vector3(Math.cos(a) * r * 0.64, 0.2, Math.sin(a) * r * 0.64),
    new T.Vector3(0, -1, 0),
  );
  expect(throughHole.intersectObject(pulley)).toHaveLength(0);
  expect(
    new T.Raycaster(
      new T.Vector3(r * 0.4, 0.2, 0),
      new T.Vector3(0, -1, 0),
    ).intersectObject(pulley).length,
  ).toBeGreaterThan(0);
  g.dispose();
  material.dispose();
});

it("uses captured crank angle for pulley and bolt rotation without drift across pause or rewind", () => {
  const m = new S85EngineModel(),
    state = new Engine(engineSetup("bmw-s85")).state;
  const pulleys = m.zones
    .filter((z) => z.mesh.name === "S85 accessory pulley")
    .map((z) => z.mesh);
  const original = pulleys.map((p) => p.quaternion.clone());
  state.angle = 0.83;
  m.update(state, 0);
  m.group.updateMatrixWorld(true);
  const poses = pulleys.map((p) => p.quaternion.clone());
  pulleys.forEach((p, i) => {
    const expected = new T.Quaternion()
      .setFromAxisAngle(
        new T.Vector3(1, 0, 0),
        ((-0.83 * 0.29) / s85Pulleys[i].radius) * s85Pulleys[i].direction,
      )
      .multiply(original[i]);
    expect(p.quaternion.angleTo(expected)).toBeLessThan(1e-7);
    expect(p.position.y).toBeCloseTo(s85Pulleys[i].y, 8);
    expect(p.position.z).toBeCloseTo(s85Pulleys[i].z, 8);
  });
  state.angle = 2.7;
  m.update(state, 0.1);
  state.angle = 0.83;
  m.update(state, 0);
  pulleys.forEach((p, i) =>
    expect(p.quaternion.angleTo(poses[i])).toBeLessThan(1e-7),
  );
  m.update(state, 1);
  pulleys.forEach((p, i) =>
    expect(p.quaternion.angleTo(poses[i])).toBeLessThan(1e-7),
  );
  // The original transform is restored exactly when the recording rewinds.
  state.angle = 0;
  m.update(state, 0);
  pulleys.forEach((p, i) =>
    expect(p.quaternion.angleTo(original[i])).toBeLessThan(1e-7),
  );
  // Bolt instance centres orbit the shaft with the face, rather than rotating
  // about the model origin. Their original absolute instance matrices survive.
  for (const p of pulleys) {
    const zone = m.zones.findIndex((z) => z.mesh === p);
    const bolts = m.zones[zone + 2].mesh as T.InstancedMesh;
    const matrix = new T.Matrix4();
    bolts.getMatrixAt(0, matrix);
    const originalPoint = new T.Vector3().setFromMatrixPosition(matrix);
    state.angle = 0.83;
    m.update(state, 0);
    bolts.updateMatrix();
    const actual = originalPoint.clone().applyMatrix4(bolts.matrix);
    expect(
      Math.hypot(actual.y - p.position.y, actual.z - p.position.z),
    ).toBeCloseTo(
      Math.hypot(
        originalPoint.y - p.position.y,
        originalPoint.z - p.position.z,
      ),
      8,
    );
    state.angle = 0;
    m.update(state, 0);
    bolts.updateMatrix();
    expect(
      originalPoint
        .clone()
        .applyMatrix4(bolts.matrix)
        .distanceTo(originalPoint),
    ).toBeLessThan(1e-8);
  }
  m.dispose();
});

it("keeps divided pulley phases continuous across a captured 720-degree crank wrap", () => {
  const m = new S85EngineModel(),
    state = new Engine(engineSetup("bmw-s85")).state;
  const alt = m.zones.filter((z) => z.mesh.name === "S85 accessory pulley")[1]
    .mesh;
  state.angle = 4 * Math.PI - 0.001;
  state.crankCycles = 12;
  m.update(state, 0);
  const previous = alt.quaternion.clone();
  state.angle = 0.001;
  state.crankCycles = 13;
  m.update(state, 0);
  expect(previous.angleTo(alt.quaternion)).toBeCloseTo(
    (0.002 * 0.29) / 0.215,
    7,
  );
  // Old recordings without the optional counter remain deterministic.
  delete state.crankCycles;
  state.angle = 0;
  m.update(state, 0);
  expect(
    alt.quaternion.angleTo(
      new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), Math.PI / 2),
    ),
  ).toBeLessThan(1e-7);
  m.dispose();
});
