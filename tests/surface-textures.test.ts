import { describe, expect, it, vi } from "vitest";
import * as T from "three";
import { AssemblyBuilder, type Finish } from "../src/graphics/geometry";
import { EngineModel } from "../src/graphics/engine-model";

const finishes: Finish[] = [
  "cast",
  "machined",
  "steel",
  "bronze",
  "rubber",
  "plastic",
];
const material = (builder: AssemblyBuilder, finish: Finish) =>
  builder.material(0x87969b, "block", finish, -1, true, false);
const bytes = (texture: T.Texture | null) => {
  expect(texture).toBeInstanceOf(T.DataTexture);
  return (texture as T.DataTexture).image.data as Uint8Array;
};

describe("physical surface finishes", () => {
  it("provides finite nonconstant UVs on every textured engine casting", () => {
    const model = new EngineModel();
    model.group.traverse((object) => {
      if (!(object instanceof T.Mesh)) return;
      const m = object.material as T.MeshStandardMaterial;
      if (!m.normalMap && !m.roughnessMap) return;
      const uv = object.geometry.getAttribute("uv");
      expect(uv, object.name).toBeDefined();
      expect(uv.count).toBe(object.geometry.getAttribute("position").count);
      expect(Array.from(uv.array).every(Number.isFinite)).toBe(true);
      expect(new Set(uv.array).size).toBeGreaterThan(1);
    });
  });
  it("provides bounded tangent-space normals and linear roughness without a DOM", () => {
    const builder = new AssemblyBuilder(new T.Group());
    for (const finish of finishes) {
      const m = material(builder, finish);
      const normal = bytes(m.normalMap),
        roughness = bytes(m.roughnessMap);
      expect(m.normalMap!.colorSpace).toBe(T.NoColorSpace);
      expect(m.roughnessMap!.colorSpace).toBe(T.NoColorSpace);
      expect(m.normalMap!.wrapS).toBe(T.RepeatWrapping);
      expect(m.normalMap!.wrapT).toBe(T.RepeatWrapping);
      expect(m.normalMap!.generateMipmaps).toBe(true);
      expect(m.normalMap!.minFilter).toBe(T.LinearMipmapLinearFilter);
      expect(m.normalScale.x).toBeGreaterThan(0);
      expect(m.normalScale.x).toBeLessThan(0.4);
      const greens: number[] = [];
      let maximumNormalError = 0;
      for (let p = 0; p < normal.length; p += 4) {
        const length = Math.hypot(
          ...[0, 1, 2].map((c) => normal[p + c] / 127.5 - 1),
        );
        maximumNormalError = Math.max(maximumNormalError, Math.abs(length - 1));
        greens.push(roughness[p + 1]);
      }
      expect(maximumNormalError).toBeLessThan(0.015);
      expect(
        normal.every((value, index) => index % 4 !== 3 || value === 255),
      ).toBe(true);
      expect(Math.min(...greens)).toBeGreaterThanOrEqual(190);
      expect(Math.max(...greens) - Math.min(...greens)).toBeGreaterThan(12);
    }
  });

  it("shares finish maps across colors, cylinders, and complete assembly builders", () => {
    const a = new AssemblyBuilder(new T.Group()),
      b = new AssemblyBuilder(new T.Group());
    const maps = new Set<T.Texture>();
    for (const finish of finishes) {
      const first = material(a, finish);
      const other = b.material(0x354349, "head", finish, 2, false, true);
      expect(other.normalMap).toBe(first.normalMap);
      expect(other.roughnessMap).toBe(first.roughnessMap);
      maps.add(first.normalMap!);
      maps.add(first.roughnessMap!);
    }
    expect(maps.size).toBe(finishes.length * 2);
  });

  it("reconstructs identical finish maps after a fresh module load", async () => {
    const original = material(new AssemblyBuilder(new T.Group()), "cast");
    const originalNormal = bytes(original.normalMap).slice();
    const originalRoughness = bytes(original.roughnessMap).slice();
    vi.resetModules();
    const { AssemblyBuilder: FreshBuilder } =
      await import("../src/graphics/geometry");
    const fresh = material(new FreshBuilder(new T.Group()), "cast");
    expect(bytes(fresh.normalMap)).toEqual(originalNormal);
    expect(bytes(fresh.roughnessMap)).toEqual(originalRoughness);
  });

  it("makes machining marks directional while cast grain has no dominant brush direction", () => {
    const builder = new AssemblyBuilder(new T.Group());
    const directionalVariation = (finish: Finish) => {
      const texture = material(builder, finish).roughnessMap as T.DataTexture;
      const data = bytes(texture),
        width = texture.image.width,
        height = texture.image.height;
      let dx = 0,
        dy = 0;
      for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
          const at = (px: number, py: number) =>
            data[(py * width + px) * 4 + 1];
          dx += Math.abs(at(x, y) - at((x + 1) % width, y));
          dy += Math.abs(at(x, y) - at(x, (y + 1) % height));
        }
      return dy / dx;
    };
    expect(directionalVariation("machined")).toBeGreaterThan(2);
    expect(directionalVariation("cast")).toBeGreaterThan(0.7);
    expect(directionalVariation("cast")).toBeLessThan(1.4);
  });

  it("keeps instanced fastener finish metadata consistent with the restored material", () => {
    const builder = new AssemblyBuilder(new T.Group());
    const fasteners = builder.bolts([
      [0, 0, 0],
      [1, 0, 0],
    ]);
    const m = fasteners.material as T.MeshStandardMaterial;
    expect(m.normalMap).toBeInstanceOf(T.DataTexture);
    expect(builder.zones[0].roughness).toBe(m.roughness);
    expect(builder.zones[0].metalness).toBe(m.metalness);
  });
});
