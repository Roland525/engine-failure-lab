import { describe, expect, it } from "vitest";
import * as T from "three";
import { EngineModel } from "../src/graphics/engine-model";
import { Engine } from "../src/simulation/engine";

const mesh = (model: EngineModel, name: string) =>
  model.group.getObjectByName(name) as T.Mesh;
describe("attached modern inline-four casting hardware", () => {
  it("has four real through apertures below the coil boots and raised cam chambers", () => {
    const model = new EngineModel(),
      cover = mesh(model, "Ribbed valve cover");
    model.group.updateMatrixWorld(true);
    for (const x of [-1.26, -0.42, 0.42, 1.26]) {
      const ray = new T.Raycaster(
        new T.Vector3(x, 3.5, 0),
        new T.Vector3(0, -1, 0),
      );
      expect(ray.intersectObject(cover)).toHaveLength(0);
    }
    const ray = new T.Raycaster(
      new T.Vector3(0, 3.5, 0.4),
      new T.Vector3(0, -1, 0),
    );
    expect(ray.intersectObject(cover)[0].point.y).toBeGreaterThan(3.02);
  });

  it("retains a continuous planar rod rupture wall across all four bores", () => {
    const model = new EngineModel();
    model.group.updateMatrixWorld(true);
    for (const x of [-1.26, -0.42, 0.42, 1.26]) {
      const ray = new T.Raycaster(
        new T.Vector3(x, 1.5, 2),
        new T.Vector3(0, 0, -1),
      );
      expect(
        ray.intersectObject(mesh(model, "Water-jacket block casting"))[0].point
          .z,
      ).toBeCloseTo(0.7);
    }
  });

  it("merges the paired exhaust branches below the ports instead of using a straight rail", () => {
    const model = new EngineModel(),
      manifold = mesh(model, "Cast exhaust log collector");
    model.group.updateMatrixWorld(true);
    for (const x of [-0.7, 0.8]) {
      const ray = new T.Raycaster(
        new T.Vector3(x, 2.14, 2),
        new T.Vector3(0, 0, -1),
      );
      expect(ray.intersectObject(manifold)[0]?.point.z).toBeGreaterThan(1.1);
    }
    const aboveGallery = new T.Raycaster(
      new T.Vector3(0, 2.18, 2),
      new T.Vector3(0, 0, -1),
    );
    expect(aboveGallery.intersectObject(manifold)).toHaveLength(0);
    expect(
      Array.from(manifold.geometry.getAttribute("position").array).every(
        Number.isFinite,
      ),
    ).toBe(true);
  });

  it("keeps service equipment on engine mounts and explodable cover hardware on the cover", () => {
    const model = new EngineModel();
    expect(mesh(model, "Integrated crankcase separator").parent).toBe(
      model.cover,
    );
    expect(mesh(model, "Oil cooler plate stack").parent).toBe(model.powertrain);
    expect(mesh(model, "Crankcase breather to filtered air").parent).toBe(
      model.powertrain,
    );
    for (const name of [
      "Crankcase breather to filtered air",
      "Oil cooler coolant supply",
      "Oil cooler coolant return",
    ]) {
      const pipe = mesh(model, name);
      expect(pipe.userData.connection).toBeDefined();
      for (const end of [
        pipe.userData.connection.from,
        pipe.userData.connection.to,
      ]) {
        const component = model.group.getObjectByName(end.component);
        expect(component).toBeDefined();
        const box = new T.Box3().setFromObject(component!).expandByScalar(0.08);
        expect(box.containsPoint(new T.Vector3(...end.point))).toBe(true);
      }
    }
    model.setView("X-Ray");
    expect(mesh(model, "Oil cooler plate stack").visible).toBe(false);
    expect(mesh(model, "Integrated crankcase separator").visible).toBe(false);
    model.setView("Normal");
    model.setExploded(true);
    for (let i = 0; i < 80; i++)
      model.update({ ...new Engine().state, time: i / 60 });
    expect(
      mesh(model, "Integrated crankcase separator").getWorldPosition(
        new T.Vector3(),
      ).y,
    ).toBeGreaterThan(3.5);
  });
});
