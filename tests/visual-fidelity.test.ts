import { expect, it } from "vitest";
import * as T from "three";
import { AssemblyBuilder } from "../src/graphics/geometry";
import { physicalSurfaceUV } from "../src/graphics/surface-uv";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { EngineModel } from "../src/graphics/engine-model";
import { Engine } from "../src/simulation/engine";

it("keeps casting grain the same physical size on rounded housings of different lengths", () => {
  const small = new RoundedBoxGeometry(1, 0.8, 0.6, 2, 0.04);
  const large = new RoundedBoxGeometry(4, 0.8, 0.6, 2, 0.04);
  physicalSurfaceUV(small);
  physicalSurfaceUV(large);
  const span = (g: T.BufferGeometry) => {
    const uv = g.getAttribute("uv");
    return (
      Math.max(...Array.from({ length: uv.count }, (_, i) => uv.getX(i))) -
      Math.min(...Array.from({ length: uv.count }, (_, i) => uv.getX(i)))
    );
  };
  expect(span(large)).toBeGreaterThan(span(small) * 3);
});

it("uses a separate clear coat for painted parts and retains a distinct metal casting finish", () => {
  const b = new AssemblyBuilder(new T.Group());
  const paint = b.box(
    [1, 1, 1],
    [0, 0, 0],
    0x802b20,
    "head",
    b.root,
    "painted",
  );
  const casting = b.box(
    [1, 1, 1],
    [2, 0, 0],
    0x909698,
    "block",
    b.root,
    "cast",
  );
  const coated = paint.material as T.MeshPhysicalMaterial;
  expect(coated.isMeshPhysicalMaterial).toBe(true);
  expect(coated.clearcoat).toBeGreaterThan(0.2);
  expect(coated.clearcoatRoughness).toBeGreaterThan(0.2);
  expect((casting.material as T.MeshStandardMaterial).map).toBeTruthy();
  expect(
    (casting.material as T.MeshStandardMaterial).normalScale.x,
  ).toBeGreaterThan(0.2);
  expect(
    (casting.material as T.MeshStandardMaterial).metalness,
  ).toBeGreaterThan(coated.metalness);
});

it("removes clearcoat reflections in diagnostics and restores the physical finish afterwards", () => {
  const model = new EngineModel(),
    state = new Engine().state;
  const painted = model.zones.find(
    (z) => z.mesh.material instanceof T.MeshPhysicalMaterial,
  )!;
  const material = painted.mesh.material as T.MeshPhysicalMaterial;
  model.update(state);
  const original = material.clearcoat;
  expect(original).toBeGreaterThan(0);
  for (const view of ["Thermal", "X-Ray", "Stress"] as const) {
    model.setView(view);
    model.update(state);
    expect(material.clearcoat).toBe(0);
  }
  model.setView("Normal");
  model.update(state);
  expect(material.clearcoat).toBe(original);
});
