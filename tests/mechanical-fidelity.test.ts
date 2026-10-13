import { describe, expect, it } from "vitest";
import * as T from "three";
import { EngineModel } from "../src/graphics/engine-model";
import { Engine } from "../src/simulation/engine";

const mesh = (model: EngineModel, name: string) =>
  model.group.getObjectByName(name) as T.Mesh;
describe("attached modern inline-four casting hardware", () => {
  const rodSnapshot = () => {
    const state = new Engine().state;
    state.time = 11;
    state.failure = {
      type: "rod" as const,
      cylinder: 0,
      time: 10,
      rpm: 7000,
      cause: "test",
      chain: [],
    };
    return state;
  };
  it("keeps both hose ends seated in their fittings as the struck oil module drops and rewinds", () => {
    const model = new EngineModel();
    model.group.updateMatrixWorld(true);
    const center = (object: T.Object3D) =>
      new T.Box3().setFromObject(object).getCenter(new T.Vector3());
    const names = ["Oil cooler coolant supply", "Oil cooler coolant return"];
    const sources = names.map((name) =>
      center(mesh(model, `${name} socket 0`)),
    );
    model.update(rodSnapshot());
    model.group.updateMatrixWorld(true);
    names.forEach((name, index) => {
      const pipe = mesh(model, name),
        p = pipe.geometry.getAttribute("position"),
        uv = pipe.geometry.getAttribute("uv");
      let length = 0;
      for (let i = 0; i < uv.count; i++) length = Math.max(length, uv.getX(i));
      const end = new T.Vector3();
      let count = 0;
      for (let i = 0; i < p.count; i++)
        if (Math.abs(uv.getX(i) - length) < 1e-5) {
          end.add(new T.Vector3().fromBufferAttribute(p, i));
          count++;
        }
      pipe.localToWorld(end.divideScalar(count));
      expect(
        end.distanceTo(center(mesh(model, `${name} socket 1`))),
      ).toBeLessThan(0.008);
      expect(
        center(mesh(model, `${name} socket 0`)).distanceTo(sources[index]),
      ).toBeLessThan(1e-6);
    });
    model.update(new Engine().state);
    model.group.updateMatrixWorld(true);
    names.forEach((name, index) =>
      expect(
        center(mesh(model, `${name} socket 0`)).distanceTo(sources[index]),
      ).toBeLessThan(1e-6),
    );
  });
  it("refreshes instanced service bolt bounds after displacement and restores them on rewind", () => {
    const model = new EngineModel();
    const bolts = model.zones.find(
      (z) =>
        z.mesh instanceof T.InstancedMesh && z.mesh.userData.rodServiceModule,
    )!.mesh as T.InstancedMesh;
    bolts.computeBoundingSphere();
    const original = bolts.boundingSphere!.clone();
    model.update(rodSnapshot());
    const matrix = new T.Matrix4();
    bolts.getMatrixAt(0, matrix);
    const point = bolts.geometry
      .boundingSphere!.center.clone()
      .applyMatrix4(matrix);
    expect(bolts.boundingSphere!.containsPoint(point)).toBe(true);
    expect(
      bolts.boundingSphere!.center.distanceTo(original.center),
    ).toBeGreaterThan(0.5);
    model.update(new Engine().state);
    expect(
      bolts.boundingSphere!.center.distanceTo(original.center),
    ).toBeLessThan(1e-6);
    expect(bolts.boundingSphere!.radius).toBeCloseTo(original.radius, 6);
  });
  it.each([
    [2, 0.6, 1.39, "Cylinder 3 bearing-saddle cast buttress"],
    [0, -1.26, 1.5, "Oil filter cast mounting adapter"],
  ] as const)(
    "opens a rod rupture through nearby attached hardware for cylinder %i",
    (cylinder, x, y, name) => {
      const model = new EngineModel(),
        state = new Engine().state;
      const hardware = mesh(model, name),
        source = hardware.geometry;
      const ray = new T.Raycaster(
        new T.Vector3(x, y, 2),
        new T.Vector3(0, 0, -1),
      );
      model.group.updateMatrixWorld(true);
      expect(ray.intersectObject(hardware).length).toBeGreaterThan(0);
      state.time = 11;
      state.failure = {
        type: "rod",
        cylinder,
        time: 10,
        rpm: 7000,
        cause: "test",
        chain: [],
      };
      model.update(state);
      model.group.updateMatrixWorld(true);
      const blockHit = ray.intersectObject(
        mesh(model, "Water-jacket block casting"),
      )[0];
      expect(blockHit === undefined || blockHit.point.z < 0.64).toBe(true);
      expect(ray.intersectObject(hardware)).toHaveLength(0);
      model.update(new Engine().state);
      model.group.updateMatrixWorld(true);
      expect(hardware.geometry).toBe(source);
      expect(ray.intersectObject(hardware).length).toBeGreaterThan(0);
    },
  );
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
