import * as T from "three";

/** Closed asymmetric foundry shell. The annular mouth and rear return are real geometry,
 * rather than exposed ends of a toroidal tube. Axis is Z, matching the recorded rotor. */
export function turboHousing(radius: number, depth: number) {
  const profile = [
    [0.58, -1.1],
    [0.78, -1.1],
    [1.08, -0.72],
    [1.27, -0.12],
    [1.23, 0.38],
    [1.02, 0.87],
    [0.68, 1.02],
    [0.51, 0.75],
    [0.51, -0.65],
    [0.58, -1.1],
  ];
  const positions: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  const segments = 64,
    count = profile.length;
  for (let i = 0; i <= segments; i++) {
    const angle = (i / segments) * Math.PI * 2;
    for (let j = 0; j < count; j++) {
      const [r, z] = profile[j];
      const scroll =
        radius * r +
        (r > 0.78 ? radius * 0.12 * (1 + Math.sin(angle - 0.7)) : 0);
      positions.push(
        Math.cos(angle) * scroll,
        Math.sin(angle) * scroll,
        z * depth,
      );
      uv.push(i / segments, j / (count - 1));
      if (i < segments && j < count - 1) {
        const k = i * count + j;
        indices.push(k, k + count, k + 1, k + 1, k + count, k + count + 1);
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
