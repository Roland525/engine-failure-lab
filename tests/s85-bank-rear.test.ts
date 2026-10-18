import { expect, it } from "vitest";
import * as T from "three";
import { S85EngineModel } from "../src/graphics/s85-engine-model";
import {
  s85DeckHeight,
  s85LocalX,
  s85Bore,
  s85Shortening,
} from "../src/graphics/s85-layout";

it.each([1, 2])(
  "gives bank %i closed rear reliefs separated by full-depth structural lands",
  (bank) => {
    const model = new S85EngineModel();
    const source = model.group.getObjectByName(
      `S85 bored bank ${bank} water jacket`,
    ) as T.Mesh;
    const material = new T.MeshBasicMaterial();
    const probe = new T.Mesh(source.geometry, material);
    probe.updateMatrixWorld(true);
    const rear = (y: number, z: number) => {
      const hit = new T.Raycaster(
        new T.Vector3(2, y, z),
        new T.Vector3(-1, 0, 0),
      ).intersectObject(probe)[0];
      expect(
        hit,
        "blind casting relief must retain an actual closed floor",
      ).toBeDefined();
      return hit.point.x;
    };
    for (const y of [0.69, 1.04]) {
      const land = rear(y, 0);
      for (const z of [-0.17, 0.17]) {
        const floor = rear(y, z);
        expect(land - floor).toBeGreaterThan(0.035);
        expect(floor - (s85LocalX(4) + s85Bore / 2)).toBeGreaterThan(0.22);
      }
    }
    expect(rear(0.46, 0)).toBeCloseTo(1.82 - s85Shortening, 5);
    expect(rear(s85DeckHeight - 0.01, 0)).toBeCloseTo(1.82 - s85Shortening, 5);
    material.dispose();
    model.dispose();
  },
);

it("keeps all five circular bore passages clear through both rear-sculpted jackets", () => {
  const model = new S85EngineModel();
  const material = new T.MeshBasicMaterial({ side: T.DoubleSide });
  for (const bank of [1, 2]) {
    const source = model.group.getObjectByName(
      `S85 bored bank ${bank} water jacket`,
    ) as T.Mesh;
    const probe = new T.Mesh(source.geometry, material);
    probe.updateMatrixWorld(true);
    for (let c = 0; c < 5; c++) {
      for (const z of [-0.24, 0, 0.24]) {
        const hits = new T.Raycaster(
          new T.Vector3(s85LocalX(c), 0.44, z),
          new T.Vector3(0, 1, 0),
          0,
          s85DeckHeight - 0.43,
        ).intersectObject(probe);
        expect(hits).toHaveLength(0);
      }
    }
  }
  material.dispose();
  model.dispose();
});
