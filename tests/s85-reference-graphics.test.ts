import { expect, it } from "vitest";
import * as T from "three";
import { S85EngineModel } from "../src/graphics/s85-engine-model";
import { Engine } from "../src/simulation/engine";
import { engineSetup } from "../src/data/engines";
it("uses broad paired air collectors and the S85 stroke-to-bore ratio", () => {
  const model = new S85EngineModel(),
    state = new Engine(engineSetup("bmw-s85")).state;
  const collector = model.group.getObjectByName(
    "S85 bank 1 intake air collector",
  ) as T.Mesh;
  collector.geometry.computeBoundingBox();
  expect(
    collector.geometry.boundingBox!.getSize(new T.Vector3()).z,
  ).toBeGreaterThan(0.85);
  state.angle = 0;
  model.update(state, 0);
  const tdc = model.pistons[0].position.y;
  state.angle = Math.PI;
  model.update(state, 0);
  const bdc = model.pistons[0].position.y;
  expect((tdc - bdc) / 0.56).toBeCloseTo(75.2 / 92, 5);
  model.dispose();
});
