import { expect, it } from "vitest";
import * as T from "three";
import { AudiEngineModel } from "../src/graphics/audi-engine-model";

it("seats every charger reinforcing rib on the actual curved casting instead of floating above it", () => {
  const model = new AudiEngineModel();
  const housing = model.group.getObjectByName(
    "EA837 integrated supercharger housing",
  ) as T.Mesh;
  const ribs = model.group.getObjectByName(
    "EA837 cast charger top ribs",
  ) as T.Mesh;
  model.group.updateMatrixWorld(true);
  const vertices = ribs.geometry.getAttribute("position");
  let maximumGap = 0;
  for (let i = 0; i < vertices.count; i += 7) {
    const world = ribs.localToWorld(
      new T.Vector3().fromBufferAttribute(vertices, i),
    );
    const ray = new T.Raycaster(
      new T.Vector3(world.x, 4, world.z),
      new T.Vector3(0, -1, 0),
    );
    const hit = ray.intersectObject(housing)[0];
    expect(hit).toBeDefined();
    maximumGap = Math.max(maximumGap, world.y - hit.point.y);
  }
  expect(maximumGap).toBeLessThan(0.024);
  model.dispose();
});
