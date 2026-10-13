import { describe, expect, it } from "vitest";
import * as T from "three";
import { EngineModel } from "../src/graphics/engine-model";
import { Engine } from "../src/simulation/engine";
import type { FailureType } from "../src/core/types";

function frame(age: number, type: FailureType = "rod", cylinder = 2) {
  const state = new Engine().state;
  Object.assign(state, {
    status: "FAILED",
    time: 10 + age,
    angle: 1.17,
    rpm: 0,
  });
  state.failure = {
    type,
    time: 10,
    cylinder,
    angle: 1.17,
    rpm: 7000,
    cause: "test",
    chain: [],
  };
  return state;
}
const casting = (model: EngineModel) =>
  model.group.getObjectByName("Water-jacket block casting") as T.Mesh;
const positions = (mesh: T.Mesh) =>
  Array.from(mesh.geometry.getAttribute("position").array);
function front(model: EngineModel, x = 0.42) {
  model.group.updateMatrixWorld(true);
  const ray = new T.Raycaster(
    new T.Vector3(x, 1.5, 1.5),
    new T.Vector3(0, 0, -1),
  );
  return ray.intersectObject(casting(model), false)[0]?.point.z;
}

describe("rod impact on its liner and casting", () => {
  it("restores pre-impact liner transparency when rewinding inside the same failure", () => {
    const model = new EngineModel(),
      fresh = new EngineModel();
    model.setView("X-Ray");
    fresh.setView("X-Ray");
    model.update(frame(0.9));
    model.update(frame(0.1));
    fresh.update(frame(0.1));
    const material = model.sleeves[2].material as T.MeshStandardMaterial;
    const reference = fresh.sleeves[2].material as T.MeshStandardMaterial;
    expect(material.opacity).toBe(reference.opacity);
    expect(material.depthWrite).toBe(reference.depthWrite);
    expect(material.transparent).toBe(reference.transparent);
  });

  it("opens an actual local hole through the front casting after the loose rod strikes it", () => {
    const model = new EngineModel();
    expect(front(model)).toBeCloseTo(0.7);
    model.update(frame(0.35));
    expect(front(model)).toBeCloseTo(0.7);
    model.update(frame(0.75));
    expect(front(model) ?? -Infinity).toBeLessThan(0.5);
    expect(front(model, -1.26)).toBeCloseTo(0.7);
    expect(front(model, 1.26)).toBeCloseTo(0.7);
  });

  it("damages only the struck liner and keeps unrelated failure types from puncturing the block", () => {
    const model = new EngineModel(),
      liner = model.sleeves[2];
    const original = positions(liner),
      neighbor = positions(model.sleeves[1]);
    model.setView("X-Ray");
    model.update(frame(0.75));
    expect(positions(liner)).not.toEqual(original);
    expect(positions(model.sleeves[1])).toEqual(neighbor);
    expect((liner.material as T.MeshStandardMaterial).opacity).toBeGreaterThan(
      0.4,
    );
    model.update(frame(1, "bearing"));
    expect(positions(liner)).toEqual(original);
    expect(front(model)).toBeCloseTo(0.7);
  });

  it("reconstructs the impact stage and restores the exact casting, liner, and exterior ribs on rewind and repair", () => {
    const model = new EngineModel(),
      block = casting(model),
      liner = model.sleeves[2];
    const blockGeometry = block.geometry,
      linerGeometry = liner.geometry;
    const ribs = model.zones.filter(
      (z) => z.zone === "block" && z.detail && z.mesh.position.z > 0.6,
    );
    const visibility = ribs.map((z) => z.mesh.visible);
    model.update(frame(0.9));
    const damage = positions(block);
    expect(block.geometry).not.toBe(blockGeometry);
    model.update(frame(0.35));
    expect(block.geometry).toBe(blockGeometry);
    expect(front(model)).toBeCloseTo(0.7);
    model.update(frame(0.9));
    expect(positions(block)).toEqual(damage);
    model.update(frame(-0.1));
    expect(block.geometry).toBe(blockGeometry);
    expect(liner.geometry).toBe(linerGeometry);
    expect(ribs.map((z) => z.mesh.visible)).toEqual(visibility);
    model.update(frame(0.9));
    model.update(new Engine().state);
    expect(block.geometry).toBe(blockGeometry);
    expect(liner.geometry).toBe(linerGeometry);
    expect(front(model)).toBeCloseTo(0.7);
  });

  it("keeps torn casting edges visible in internals and retains bounded deterministic actual casting fragments", () => {
    const model = new EngineModel();
    model.setView("X-Ray");
    model.update(frame(0.9));
    const edge = model.group.getObjectByName(
      "Torn casting wall and impact scars",
    ) as T.Mesh;
    expect(edge).toBeDefined();
    expect(edge.visible).toBe(true);
    expect((edge.material as T.MeshStandardMaterial).opacity).toBe(1);
    const piece = model.group.getObjectByName(
      "Dislodged cast wall fragment",
    ) as T.Mesh;
    expect(piece).toBeDefined();
    expect(piece.visible).toBe(true);
    expect(piece.geometry.type).not.toBe("BoxGeometry");
    const pose = piece.position.clone();
    model.update(frame(8));
    model.update(frame(0.9));
    expect(piece.position.equals(pose)).toBe(true);
    expect(piece.position.length()).toBeLessThan(3);
    let fragments = 0;
    model.group.traverse((o) => {
      if (o.userData.damageFragment && o.visible) fragments++;
    });
    expect(fragments).toBeLessThanOrEqual(3);
  });
});
