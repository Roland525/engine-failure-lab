import { expect, it } from "vitest";
import * as T from "three";
import {
  S85BellowsGeometry,
  s85IntakeNeckGeometry,
} from "../src/graphics/s85-intake-detail";
import { S85EngineModel } from "../src/graphics/s85-engine-model";
import { Engine } from "../src/simulation/engine";
import { engineSetup } from "../src/data/engines";

it("leaves the intake neck and ten throttle bores physically open with inward-facing inner walls", () => {
  for (const throttle of [false, true]) {
    const g = s85IntakeNeckGeometry(throttle),
      mat = new T.MeshBasicMaterial(),
      mesh = new T.Mesh(g, mat);
    mesh.updateMatrixWorld(true);
    expect(
      new T.Raycaster(
        new T.Vector3(0, -1, 0),
        new T.Vector3(0, 1, 0),
      ).intersectObject(mesh),
    ).toHaveLength(0);
    const inner = new T.Raycaster(
      new T.Vector3(0, 0, 0),
      new T.Vector3(1, 0, 0),
    ).intersectObject(mesh);
    expect(inner[0].distance).toBeCloseTo(throttle ? 0.106 : 0.148, 5);
    const wall = new T.Raycaster(
      new T.Vector3(throttle ? 0.12 : 0.159, -1, 0),
      new T.Vector3(0, 1, 0),
    ).intersectObject(mesh);
    expect(wall.length).toBeGreaterThan(0);
    g.dispose();
    mat.dispose();
  }
});

it("makes a continuous corrugated wall with a clear bore, closed annular ends and outward winding", () => {
  const g = new S85BellowsGeometry(
    new T.LineCurve3(new T.Vector3(), new T.Vector3(0, 1, 0)),
  );
  const mat = new T.MeshBasicMaterial(),
    mesh = new T.Mesh(g, mat);
  mesh.updateMatrixWorld(true);
  expect(
    new T.Raycaster(
      new T.Vector3(0, -0.1, 0),
      new T.Vector3(0, 1, 0),
    ).intersectObject(mesh),
  ).toHaveLength(0);
  expect(
    new T.Raycaster(
      new T.Vector3(0.153, -0.1, 0),
      new T.Vector3(0, 1, 0),
    ).intersectObject(mesh)[0].distance,
  ).toBeCloseTo(0.1, 5);
  const inner = new T.Raycaster(
    new T.Vector3(0, 0.5, 0),
    new T.Vector3(1, 0, 0),
  ).intersectObject(mesh)[0];
  expect(inner.distance).toBeCloseTo(0.158, 4);
  const index = g.index!,
    p = g.attributes.position,
    n = g.attributes.normal;
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3();
  let volume = 0;
  for (let i = 0; i < index.count; i += 3) {
    a.fromBufferAttribute(p, index.getX(i));
    b.fromBufferAttribute(p, index.getX(i + 1));
    c.fromBufferAttribute(p, index.getX(i + 2));
    volume += a.dot(b.cross(c)) / 6;
  }
  expect(volume).toBeGreaterThan(0.01);
  const stride = 25,
    layer = 97 * stride;
  for (const start of [0, layer])
    for (let i = 0; i <= 96; i++)
      expect(
        a
          .fromBufferAttribute(n, start + i * stride)
          .dot(b.fromBufferAttribute(n, start + i * stride + 24)),
      ).toBeGreaterThan(0.99999);
  g.dispose();
  mat.dispose();
});

it("preserves all 926 prior impact IDs and keeps new clamps/loom on their original assembly parents", () => {
  const m = new S85EngineModel();
  expect(m.zones[925].mesh.name).toBe("S85 A/C accessory belt");
  expect(
    m.zones.slice(0, 926).some((z) => z.mesh.name.includes("loom retention")),
  ).toBe(false);
  const state = new Engine(engineSetup("bmw-s85")).state;
  for (const throttle of [0, 1]) {
    state.throttle = throttle;
    m.update(state, 0);
    m.throttles.forEach((p) =>
      expect(p.rotation.z).toBeCloseTo(throttle * Math.PI * 0.46, 7),
    );
  }
  // Only external intake fittings belong to this visibility contract. Later
  // appended moving internals (for example clutch leaves) stay visible in X-Ray.
  const fittings = m.zones
    .slice(926)
    .filter((z) =>
      /intake|loom retention|coil|upper cover|VANOS/.test(z.mesh.name),
    );
  expect(fittings.length).toBeGreaterThan(0);
  m.setView("X-Ray");
  fittings.forEach((z) => expect(z.mesh.visible).toBe(false));
  m.setView("Normal");
  fittings.forEach((z) => expect(z.mesh.visible).toBe(true));
  for (let bank = 1; bank <= 2; bank++) {
    const cover = m.group.getObjectByName(`S85 bank ${bank} cover`)!;
    const clips = fittings.filter((z) =>
      z.mesh.name.includes(`bank ${bank} loom retention`),
    );
    expect(clips).toHaveLength(2);
    clips.forEach((z) => expect(z.mesh.parent).toBe(cover));
  }
  m.dispose();
});
