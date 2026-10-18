import { expect, it } from "vitest";
import * as T from "three";
import { EngineModel } from "../src/graphics/engine-model";
import { S85EngineModel } from "../src/graphics/s85-engine-model";
import { AudiEngineModel } from "../src/graphics/audi-engine-model";

it.each([
  { name: "I4", Model: EngineModel },
  { name: "S85", Model: S85EngineModel },
  { name: "Audi", Model: AudiEngineModel },
])(
  "$name leaves the crankshaft envelope open through the stationary rear adapter",
  ({ Model }) => {
    const model = new Model();
    const adapter = model.group.getObjectByName(
      "Engine to bellhousing adapter plate",
    ) as T.Mesh;
    const material = new T.MeshBasicMaterial({ side: T.DoubleSide });
    const isolated = new T.Mesh(adapter.geometry, material);
    model.group.updateMatrixWorld(true);
    isolated.matrixAutoUpdate = false;
    isolated.matrix.copy(adapter.matrixWorld);
    isolated.updateMatrixWorld(true);
    const axis = model.crank.getWorldPosition(new T.Vector3());
    const through = (y: number, z: number) =>
      new T.Raycaster(
        new T.Vector3(1.6, axis.y + y, axis.z + z),
        new T.Vector3(1, 0, 0),
        0,
        0.5,
      ).intersectObject(isolated);
    // A bore must clear the entire rotating shaft, not just an infinitesimal
    // centre ray. These literal radii include clearance over the .09 S85 shaft.
    for (let i = 0; i < 32; i++) {
      const angle = (i * Math.PI * 2) / 32;
      expect(
        through(0.105 * Math.cos(angle), 0.105 * Math.sin(angle)),
      ).toHaveLength(0);
    }
    expect(through(0, 0)).toHaveLength(0);
    // Reject deleting the plate or cutting a huge opening instead of a bore.
    for (const [y, z] of [
      [0.18, 0],
      [-0.18, 0],
      [0, 0.18],
      [0, -0.18],
    ]) {
      expect(through(y, z).length).toBeGreaterThanOrEqual(2);
    }
    material.dispose();
    model.dispose();
  },
);
