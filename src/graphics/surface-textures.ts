import * as T from "three";

export type Finish =
  "cast" | "machined" | "steel" | "rubber" | "plastic" | "bronze" | "painted";
interface SurfaceTextures {
  colorMap: T.DataTexture;
  normalMap: T.DataTexture;
  roughnessMap: T.DataTexture;
  normalStrength: number;
}
const size = 128;
const surfaces = new Map<Finish, SurfaceTextures>();
const profile: Record<
  Finish,
  { seed: number; repeat: number; strength: number }
> = {
  cast: { seed: 11, repeat: 9, strength: 0.24 },
  machined: { seed: 23, repeat: 8, strength: 0.07 },
  steel: { seed: 37, repeat: 8, strength: 0.065 },
  bronze: { seed: 41, repeat: 6, strength: 0.055 },
  rubber: { seed: 53, repeat: 4, strength: 0.065 },
  plastic: { seed: 67, repeat: 3.4, strength: 0.1 },
  painted: { seed: 79, repeat: 6, strength: 0.05 },
};

function noise(x: number, y: number, seed: number) {
  let value =
    Math.imul(x + seed * 101, 374761393) + Math.imul(y + seed, 668265263);
  value = Math.imul(value ^ (value >>> 13), 1274126177);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967295;
}

/** Periodic interpolated grain avoids a repeating seam in both the height and its derivative. */
function grain(x: number, y: number, cells: number, seed: number) {
  const px = (x * cells) / size,
    py = (y * cells) / size;
  const ix = Math.floor(px),
    iy = Math.floor(py);
  const smooth = (v: number) => v * v * (3 - 2 * v);
  const u = smooth(px - ix),
    v = smooth(py - iy);
  const at = (dx: number, dy: number) =>
    noise((ix + dx) % cells, (iy + dy) % cells, seed);
  return T.MathUtils.lerp(
    T.MathUtils.lerp(at(0, 0), at(1, 0), u),
    T.MathUtils.lerp(at(0, 1), at(1, 1), u),
    v,
  );
}

function texture(data: Uint8Array, repeat: number, name: string) {
  const map = new T.DataTexture(
    data,
    size,
    size,
    T.RGBAFormat,
    T.UnsignedByteType,
  );
  map.name = name;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.repeat.set(repeat, repeat);
  map.colorSpace = T.NoColorSpace;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

/** Six finish pairs are reused by every diagnostic material; no image assets or canvas required. */
export function surfaceTextures(finish: Finish): SurfaceTextures {
  const cached = surfaces.get(finish);
  if (cached) return cached;
  const { seed, repeat, strength } = profile[finish];
  const heights = new Float32Array(size * size);
  const finishVariation = new Float32Array(size * size);
  const normal = new Uint8Array(size * size * 4),
    color = new Uint8Array(normal.length),
    roughness = new Uint8Array(normal.length);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const fine = noise(x, y, seed);
      const medium = grain(x, y, 32, seed),
        coarse = grain(x, y, 16, seed + 1);
      const turned =
        noise(0, y, seed) * 0.7 +
        (Math.sin((y * Math.PI * 2 * 23) / size) + 1) * 0.15;
      let height: number;
      switch (finish) {
        case "cast":
          height = medium * 0.57 + coarse * 0.3 + fine * 0.13;
          break;
        case "machined":
          height = turned * 0.91 + medium * 0.06 + fine * 0.03;
          break;
        case "steel":
          height = turned * 0.7 + medium * 0.2 + fine * 0.1;
          break;
        case "bronze":
          height = turned * 0.8 + coarse * 0.14 + fine * 0.06;
          break;
        case "rubber":
          height = medium * 0.55 + fine * 0.3 + turned * 0.15;
          break;
        case "plastic":
          height = grain(x, y, 64, seed) * 0.7 + fine * 0.3;
          break;
        case "painted":
          height = medium * 0.75 + fine * 0.25;
          break;
      }
      // Microscopic relief should modulate a highlight, not read as a second
      // crumpled sheet. Cast pores retain a distinct but shallow amplitude;
      // pressed, coated and moulded surfaces have much smaller height variation.
      finishVariation[y * size + x] = height;
      heights[y * size + x] =
        0.5 +
        (height - 0.5) *
          (finish === "cast"
            ? 0.38
            : finish === "plastic"
              ? 0.45
              : finish === "rubber"
                ? 0.3
                : 0.22);
    }
  const at = (x: number, y: number) =>
    heights[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const p = (y * size + x) * 4;
      const nx = (at(x - 1, y) - at(x + 1, y)) * 2.3;
      const ny = (at(x, y - 1) - at(x, y + 1)) * 2.3;
      const length = Math.hypot(nx, ny, 1);
      normal[p] = Math.round(((nx / length) * 0.5 + 0.5) * 255);
      normal[p + 1] = Math.round(((ny / length) * 0.5 + 0.5) * 255);
      normal[p + 2] = Math.round(((1 / length) * 0.5 + 0.5) * 255);
      normal[p + 3] = 255;
      // Subtle pores and surface variation, without painting dirt into healthy
      // geometry. The base tint still comes from the diagnostic material.
      const albedo = Math.round(
        (finish === "cast" ? 244 : 249) +
          at(x, y) * (finish === "cast" ? 11 : 6),
      );
      color[p] = color[p + 1] = color[p + 2] = albedo;
      color[p + 3] = 255;
      // StandardMaterial multiplies roughness by the map's green channel.
      // Keep this modulation close to unity so broad highlights retain the chosen physical finish.
      // Polishing variation changes the highlight independently of pore depth.
      // Attenuating physical relief must not flatten every roughness finish.
      // Moulded air collectors have a fine pebbled highlight, unlike polished
      // steel. Give this finish enough roughness variation to survive mipmaps.
      const value = Math.round(
        finish === "plastic"
          ? 218 + finishVariation[y * size + x] * 37
          : 235 + finishVariation[y * size + x] * 20,
      );
      roughness[p] = roughness[p + 1] = roughness[p + 2] = value;
      roughness[p + 3] = 255;
    }
  const surface = {
    colorMap: texture(color, repeat, `${finish}:surface-albedo`),
    normalMap: texture(normal, repeat, `${finish}:micro-normal`),
    roughnessMap: texture(roughness, repeat, `${finish}:roughness`),
    normalStrength: strength,
  };
  surface.colorMap.colorSpace = T.SRGBColorSpace;
  surfaces.set(finish, surface);
  return surface;
}
