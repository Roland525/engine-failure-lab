import { expect, it } from "vitest";
import * as T from "three";
import { S85EngineModel } from "../src/graphics/s85-engine-model";
import { s85LocalX, s85Shortening } from "../src/graphics/s85-layout";
import { s85EmblemGeometry } from "../src/graphics/s85-emblem";

it("seats both emblems above the curved collector rather than through it", () => {
  const model = new S85EngineModel();
  for (let bank = 0; bank < 2; bank++) {
    const collector = model.group.getObjectByName(
      `S85 bank ${bank + 1} intake air collector`,
    ) as T.Mesh;
    const geometry = s85EmblemGeometry(collector, bank);
    const material = new T.MeshBasicMaterial();
    const surface = new T.Mesh(collector.geometry, material);
    surface.position.copy(collector.position);
    surface.scale.copy(collector.scale);
    surface.updateMatrixWorld(true);
    const p = geometry.attributes.position;
    for (let i = 0; i < p.count; i += 7) {
      const point = new T.Vector3().fromBufferAttribute(p, i);
      const hit = new T.Raycaster(
        new T.Vector3(point.x, 4, point.z),
        new T.Vector3(0, -1, 0),
      ).intersectObject(surface)[0];
      expect(point.y - hit.point.y).toBeCloseTo(0.0015, 5);
      expect(geometry.attributes.normal.getY(i)).toBeGreaterThan(0.8);
    }
    geometry.dispose();
    material.dispose();
  }
  model.dispose();
});

it("keeps the primary exhaust bundle beside the engine rather than extending along the gearbox", () => {
  const m = new S85EngineModel();
  for (let i = 0; i < 10; i++) {
    const mesh = m.group.getObjectByName(
      `S85 bank ${i < 5 ? 1 : 2} primary header cylinder ${i + 1}`,
    ) as T.Mesh<T.TubeGeometry>;
    expect(mesh.geometry.parameters.radius).toBeGreaterThan(0.1);
    // OEM return bends intentionally reverse X. Keep the real packaging
    // limits, rather than enforcing the old monotonic procedural route.
    for (let j = 0; j <= 80; j++) {
      const point = mesh.geometry.parameters.path.getPointAt(j / 80);
      expect(point.x).toBeLessThan(1.72);
      expect(point.x).toBeGreaterThan(-1.95);
      expect(point.y - mesh.geometry.parameters.radius).toBeGreaterThan(0.253);
    }
  }
  m.dispose();
});

it("separates the silver cast cam covers from the dark central coil carriers and black intake shells", () => {
  const m = new S85EngineModel();
  for (let bank = 1; bank <= 2; bank++) {
    const cover = m.group.getObjectByName(
      `S85 cast aluminum cam cover bank ${bank}`,
    ) as T.Mesh;
    const material = cover.material as T.MeshStandardMaterial;
    expect(material.userData.finish).toBe("cast");
    expect(m.zones.find((z) => z.mesh === cover)!.base.r).toBeGreaterThan(0.3);
  }
  m.dispose();
});

it("closes the assembled crankcase side gap at every cylinder station without a solid internal filler", () => {
  const m = new S85EngineModel();
  m.group.updateMatrixWorld(true);
  const skirt = m.group.getObjectByName("S85 deep skirt bedplate") as T.Mesh;
  const material = new T.MeshBasicMaterial();
  const isolated = new T.Mesh(skirt.geometry, material);
  isolated.matrixAutoUpdate = false;
  isolated.matrix.copy(skirt.matrixWorld);
  isolated.updateMatrixWorld(true);
  for (const sign of [-1, 1])
    for (let c = 0; c < 5; c++)
      for (const y of [0.91, 0.97, 1.025]) {
        const hits = new T.Raycaster(
          new T.Vector3(s85LocalX(c), y, sign * 2),
          new T.Vector3(0, 0, -sign),
        ).intersectObject(isolated);
        expect(
          hits.length,
          `bank ${sign} cylinder ${c} at y=${y} exposes moving crank mechanism`,
        ).toBeGreaterThan(0);
        expect(Math.abs(hits[0].point.z)).toBeGreaterThan(0.47);
      }
  // The open upper crankcase leaves a real void for rotating internals.
  expect(
    new T.Raycaster(
      new T.Vector3(-0.2, 1.1, 0),
      new T.Vector3(0, 1, 0),
    ).intersectObject(isolated),
  ).toHaveLength(0);
  expect(skirt.position.toArray()).toEqual([
    -0.04 - s85Shortening / 2,
    0.75,
    0,
  ]);
  m.setView("X-Ray");
  expect((skirt.material as T.MeshStandardMaterial).opacity).toBeLessThan(0.1);
  m.setView("Normal");
  expect((skirt.material as T.MeshStandardMaterial).opacity).toBe(1);
  material.dispose();
  m.dispose();
});

it("leaves the crank sweep and oil-pan reservoir hollow", () => {
  const m = new S85EngineModel();
  m.group.updateMatrixWorld(true);
  const pan = m.group.getObjectByName("S85 dual-chamber wet sump") as T.Mesh;
  const skirt = m.group.getObjectByName("S85 deep skirt bedplate") as T.Mesh;
  const material = new T.MeshBasicMaterial({ side: T.DoubleSide });
  const make = (source: T.Mesh) => {
    const mesh = new T.Mesh(source.geometry, material);
    mesh.matrixAutoUpdate = false;
    mesh.matrix.copy(source.matrixWorld);
    mesh.updateMatrixWorld(true);
    return mesh;
  };
  const sump = make(pan),
    frame = make(skirt);
  const floor = new T.Raycaster(
    new T.Vector3(0, 0.7, 0),
    new T.Vector3(0, -1, 0),
  ).intersectObject(sump)[0];
  expect(floor).toBeDefined();
  expect(floor.point.y).toBeLessThan(0.4);
  for (let j = 0; j < 24; j++) {
    const angle = (j / 24) * Math.PI * 2;
    const origin = new T.Vector3(
      s85LocalX(2),
      1.04 + Math.cos(angle) * 0.43,
      Math.sin(angle) * 0.43,
    );
    const ray = new T.Raycaster(origin, new T.Vector3(0, 0, 1));
    const hit = ray.intersectObject(frame)[0];
    if (hit) expect(hit.face!.normal.z).toBeLessThan(0);
  }
  material.dispose();
  m.dispose();
});
