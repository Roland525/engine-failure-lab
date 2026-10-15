import * as T from "three";
let density: T.DataTexture | undefined;
/** Irregular shaded billows, rather than a stack of smooth circular discs. */
export function smokeDensityTexture() {
  if (density) return density;
  const size = 128,
    pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = ((x + 0.5) / size) * 2 - 1,
        v = ((y + 0.5) / size) * 2 - 1;
      const noise =
        Math.sin(u * 16 + Math.cos(v * 11) * 1.5) *
          Math.cos(v * 17 - u * 4) *
          0.055 +
        Math.sin(u * 31 + v * 13) * Math.cos(v * 29 - u * 11) * 0.023;
      let field = 0;
      for (const [cx, cy, r] of [
        [-0.27, 0.1, 0.51],
        [0.16, 0.28, 0.53],
        [0.31, -0.21, 0.49],
        [-0.23, -0.31, 0.42],
        [0, 0, 0.59],
      ])
        field = Math.max(field, 1 - Math.hypot(u - cx, v - cy) / r + noise);
      const edge = T.MathUtils.smoothstep(field, 0, 0.4);
      const structure =
        0.82 + Math.sin(u * 12 + v * 9) * Math.cos(v * 13 - u * 6) * 0.12;
      const shade = Math.round(
        255 * T.MathUtils.clamp(0.79 + v * 0.11 + field * 0.13, 0.65, 1),
      );
      const i = (y * size + x) * 4;
      pixels[i] = pixels[i + 1] = pixels[i + 2] = shade;
      pixels[i + 3] = Math.round(255 * edge * structure);
    }
  density = new T.DataTexture(pixels, size, size, T.RGBAFormat);
  density.colorSpace = T.SRGBColorSpace;
  density.magFilter = T.LinearFilter;
  density.minFilter = T.LinearMipmapLinearFilter;
  density.generateMipmaps = true;
  density.needsUpdate = true;
  density.name = "Exhaust billow density and self-shading";
  return density;
}
