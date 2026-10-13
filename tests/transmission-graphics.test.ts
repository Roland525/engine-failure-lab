import { expect, it } from "vitest";
import * as T from "three";
import { Engine } from "../src/simulation/engine";
import { EngineModel } from "../src/graphics/engine-model";
it("chips the actual failed gear teeth, highlights it and restores geometry on repair/replay", () => {
  const e = new Engine(),
    model = new EngineModel();
  model.setView("X-Ray");
  const gear = model.group.getObjectByName("Gear 2 output wheel") as T.Mesh;
  const original = gear.geometry;
  e.state.transmission!.gears[1] = 0.05;
  model.update(e.state);
  expect(gear.geometry).not.toBe(original);
  expect(Array.from(gear.geometry.getAttribute("position").array)).not.toEqual(
    Array.from(original.getAttribute("position").array),
  );
  expect((gear.material as T.MeshStandardMaterial).emissive.r).toBeGreaterThan(
    0.1,
  );
  const damaged = structuredClone(e.state);
  e.repair();
  model.update(e.state);
  expect(gear.geometry).toBe(original);
  model.update(damaged);
  expect(gear.geometry).not.toBe(original);
});
it("deforms a damaged selector fork and restores its mechanical pose", () => {
  const e = new Engine(),
    model = new EngineModel();
  const fork = model.group.getObjectByName("1–2 selector fork")!;
  e.state.transmission!.synchronizer = 0.05;
  model.update(e.state);
  expect(Math.abs(fork.rotation.z)).toBeGreaterThan(0.1);
  e.repair();
  model.update(e.state);
  expect(fork.rotation.z).toBe(0);
});
it("locates a seized gearbox bearing through the enclosing casting", () => {
  const e = new Engine(),
    model = new EngineModel();
  e.state.transmission!.bearing = 0.05;
  model.update(e.state);
  const marker = model.group.getObjectByName(
    "Gearbox bearing damage locator 1",
  ) as T.Mesh;
  expect(marker).toBeDefined();
  expect(marker.visible).toBe(true);
  expect((marker.material as T.MeshBasicMaterial).depthTest).toBe(false);
});
