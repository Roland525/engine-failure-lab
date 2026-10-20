/// <reference types="vite/client" />
import * as T from "three";
import type { Zone } from "./geometry";

// Local CC0 assets. Loading is shared across both rigs, never per part or frame.
// Node geometry tests keep the existing procedural fallback without DOM/Image.
const maps = new Map<string, T.Texture>();
function map(file: string, repeat: number, color = false) {
  if (typeof document === "undefined") return undefined;
  const key = `${file}:${repeat}`;
  let texture = maps.get(key);
  if (!texture) {
    texture = new T.TextureLoader().load(
      `${import.meta.env.BASE_URL}assets/engine-surfaces/${file}.webp`,
    );
    texture.name = `ambientCG:${file}`;
    texture.wrapS = texture.wrapT = T.RepeatWrapping;
    texture.repeat.setScalar(repeat);
    texture.colorSpace = color ? T.SRGBColorSpace : T.NoColorSpace;
    texture.anisotropy = 8;
    maps.set(key, texture);
  }
  return texture;
}

/** Photo-scale manufacturing response, shared by the two detailed engine rigs.
 * Keep the original diagnostic zone values authoritative for view transitions.
 * Surface assets do not own health, temperatures, animation or deformation. */
export function applyEngineSurfaces(zones: Zone[]) {
  const visited = new Set<T.Material>();
  for (const zone of zones) {
    const material = zone.mesh.material as T.MeshStandardMaterial;
    const finish = material.userData.finish as string | undefined;
    if (!visited.has(material)) {
      visited.add(material);
      if (finish === "cast" && zone.zone !== "exhaust") {
        material.normalMap = map("Metal027_NormalGL", 9) ?? material.normalMap;
        material.roughnessMap =
          map("cast_roughness", 6) ?? material.roughnessMap;
        // Metal050C is stained sheet metal. Multiplying its photographed
        // illumination over a casting produced centimetre-sized white clouds.
        // Alloy colour belongs to the part; only its fine grain is shared.
        material.map = null;
        material.normalScale.setScalar(0.16);
        material.metalness = 0.88;
        material.roughness = 0.78;
        material.envMapIntensity = 0.95;
      } else if (finish === "machined" || finish === "steel") {
        material.normalMap = map("Metal050C_NormalGL", 5) ?? material.normalMap;
        material.roughnessMap =
          map(
            finish === "steel" ? "cast_roughness" : "machined_roughness",
            5,
          ) ?? material.roughnessMap;
        material.normalScale.setScalar(0.06);
        material.metalness = 0.96;
        material.roughness = finish === "steel" ? 0.66 : 0.5;
        material.envMapIntensity = 0.8;
      } else if (finish === "plastic" || finish === "painted") {
        const plastic = finish === "plastic";
        material.normalMap =
          map(plastic ? "Plastic012A_NormalGL" : "Metal027_NormalGL", 9) ??
          material.normalMap;
        material.roughnessMap =
          map(plastic ? "polymer_roughness" : "coating_roughness", 9) ??
          material.roughnessMap;
        material.normalScale.setScalar(plastic ? 0.12 : 0.1);
        material.metalness = 0;
        material.roughness = 1;
        material.envMapIntensity = 0.3;
        if (material instanceof T.MeshPhysicalMaterial) {
          material.clearcoat = 0.03;
          material.clearcoatRoughness = 0.8;
          material.userData.baseClearcoat = 0.03;
        }
      }
      material.needsUpdate = true;
    }
    zone.metalness = material.metalness;
    zone.roughness = material.roughness;
  }
}

/** S85's moulded collector is finely pebbled, not smooth painted metal. */
export function applyS85SurfaceResponse(zones: Zone[]) {
  for (const zone of zones) {
    const material = zone.mesh.material as T.MeshStandardMaterial;
    if (/^S85 bank [12] intake air collector$/.test(zone.mesh.name)) {
      material.normalMap =
        map("Plastic012A_NormalGL", 12) ?? material.normalMap;
      // The shared grey roughness map multiplied .74 down into a smooth
      // lacquer response. The factory collector is uncoated moulded polymer.
      material.roughnessMap = null;
      material.normalScale.setScalar(0.14);
      material.roughness = 0.87;
      material.envMapIntensity = 0.38;
      material.color.setHex(0x171b1e);
      zone.base.copy(material.color);
      zone.roughness = material.roughness;
    }
    if (
      /^S85 (cast aluminum cam cover bank|cylinder head bank|bored bank|timing chest bank)/.test(
        zone.mesh.name,
      )
    ) {
      material.roughnessMap = null;
      material.roughness = 0.79;
      material.envMapIntensity = 0.65;
      material.normalScale.setScalar(0.12);
      zone.roughness = material.roughness;
    }
    if (
      /^S85 bank [12] (primary header|tapered five-primary)/.test(
        zone.mesh.name,
      )
    ) {
      material.roughnessMap = null;
      material.roughness = 0.64;
      material.envMapIntensity = 0.7;
      zone.roughness = material.roughness;
    }
  }
}
