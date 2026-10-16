import { expect, it } from "vitest";
import * as T from "three";
import { S85EngineModel } from "../src/graphics/s85-engine-model";
import { AudiEngineModel } from "../src/graphics/audi-engine-model";
import { audiDeck } from "../src/graphics/audi-layout";

it.each([
  [S85EngineModel, 876],
  [AudiEngineModel, 532],
] as const)(
  "preserves saved v1 impact indices when appending manufacturing details",
  (Model, legacyCount) => {
    const m = new Model();
    // Recorded from the pre-remaster fd57b87 rigs, not generated from this build.
    expect(m.zones[legacyCount - 1].mesh.name).toBe(
      "Triple-core radiator extra rows",
    );
    expect(m.zones[legacyCount - 4].mesh.name).toBe(
      "Race radiator extra cooling core",
    );
    expect(
      m.zones
        .slice(0, legacyCount)
        .some((z) => z.mesh.name.includes("manufactured hardware")),
    ).toBe(false);
    expect(m.zones[legacyCount].mesh.name).toContain("manufactured hardware");
    m.dispose();
  },
);

it("preserves mesh-local saved wound coordinates on both Audi timing covers", () => {
  const m = new AudiEngineModel();
  for (const index of [106, 194]) {
    const mesh = m.zones[index].mesh;
    expect(mesh.name).toContain("rear timing cover bank");
    expect(mesh.position.toArray()).toEqual([1.22, (audiDeck + 0.61) / 2, 0]);
    const point = new T.Vector3(0.065, 0, 0);
    expect(
      mesh
        .localToWorld(point.clone())
        .distanceTo(
          point
            .clone()
            .add(mesh.position)
            .applyMatrix4(mesh.parent!.matrixWorld),
        ),
    ).toBeLessThan(1e-6);
  }
  m.dispose();
});

it.each([S85EngineModel, AudiEngineModel])(
  "keeps the alternator vents physically open rather than painting slots onto a solid cylinder",
  (Model) => {
    const model = new Model();
    const name =
      model.engineId === "bmw-s85"
        ? "S85 vented alternator"
        : "EA837 alternator";
    const alt = model.group.getObjectByName(name) as T.Mesh;
    const cage = new T.Mesh(alt.geometry, new T.MeshBasicMaterial());
    cage.updateMatrixWorld(true);
    alt.geometry.computeBoundingBox();
    const radius = alt.geometry.boundingBox!.getSize(new T.Vector3()).x / 2;
    const hits = (angle: number) => {
      const direction = new T.Vector3(Math.sin(angle), 0, Math.cos(angle));
      return new T.Raycaster(
        direction.clone().multiplyScalar(radius * 2),
        direction.negate(),
      ).intersectObject(cage, false);
    };
    expect(hits(0).length).toBeGreaterThan(0);
    expect(hits(Math.PI / 14)).toHaveLength(0);
    expect(
      alt.children.some((child) => child.name.includes("stator bronze")),
    ).toBe(true);
    for (const view of ["X-Ray", "Thermal", "Normal"] as const)
      model.setView(view);
    for (const zone of model.zones.filter((z) =>
      z.mesh.name.includes("manufactured hardware"),
    )) {
      const mat = zone.mesh.material as T.MeshStandardMaterial;
      expect(mat.metalness).toBeCloseTo(zone.metalness);
      expect(mat.roughness).toBeCloseTo(zone.roughness);
      expect(zone.mesh.visible).toBe(true);
    }
    cage.material.dispose();
    model.dispose();
  },
);
