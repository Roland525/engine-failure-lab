import * as T from "three";
let texture: T.DataTexture | undefined;
/** Soft procedural density, shared by camera-facing steam and smoke. */
export function vaporTexture() {
  if (texture) return texture;
  const size = 32,
    data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const r = Math.hypot(
        ((x + 0.5) / size) * 2 - 1,
        ((y + 0.5) / size) * 2 - 1,
      );
      const p = (y * size + x) * 4;
      data[p] = data[p + 1] = data[p + 2] = 255;
      data[p + 3] = Math.round(
        255 * Math.max(0, Math.exp(-5 * r * r) - Math.exp(-5)),
      );
    }
  texture = new T.DataTexture(data, size, size, T.RGBAFormat);
  texture.magFilter = T.LinearFilter;
  texture.minFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
