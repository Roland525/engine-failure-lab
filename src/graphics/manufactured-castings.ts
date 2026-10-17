import * as T from "three";

/** A casting varies along its length; it is not a single extruded bar.
 * End caps have separate normals so a machined end land stays crisp. The
 * outward-only bolt-pad lobes preserve the existing internal clearances. */
export function loftCasting(
  profile: T.Shape,
  from: number,
  to: number,
  boltStations: readonly number[],
  bulge = 0.09,
) {
  const contour = profile.getPoints(24);
  if (contour[0].equals(contour.at(-1)!)) contour.pop();
  if (T.ShapeUtils.isClockWise(contour)) contour.reverse();
  const count = contour.length;
  const bevel = Math.min(0.018, (to - from) / 12);
  const xs = Array.from({ length: 49 }, (_, i) =>
    T.MathUtils.lerp(from, to, i / 48),
  );
  for (const fraction of [0.12, 0.35, 0.65, 1])
    xs.push(from + bevel * fraction, to - bevel * fraction);
  xs.sort((a, b) => a - b);
  const rows = xs.length - 1;
  const bounds = new T.Box2().setFromPoints(contour);
  const centre = bounds.getCenter(new T.Vector2());
  const endScale = (x: number) => {
    const distance = Math.min(x - from, to - x);
    if (distance >= bevel) return 1;
    const t = 1 - distance / bevel;
    return 1 - 0.025 * (1 - Math.sqrt(Math.max(0, 1 - t * t)));
  };
  const stride = count + 1;
  const arc = [0];
  for (let j = 1; j < count; j++)
    arc.push(arc[j - 1] + contour[j].distanceTo(contour[j - 1]));
  arc.push(arc[count - 1] + contour[count - 1].distanceTo(contour[0]));
  const positions: number[] = [],
    uvs: number[] = [],
    indices: number[] = [];
  for (let row = 0; row <= rows; row++) {
    const x = xs[row];
    const pads = Math.max(
      0,
      ...boltStations.map((station) =>
        Math.exp(-(((x - station) / 0.13) ** 2)),
      ),
    );
    const end = Math.min(1, (x - from) / 0.08, (to - x) / 0.08);
    for (let j = 0; j <= count; j++) {
      const point = contour[j % count];
      const scale =
        1 +
        bulge * pads * end * T.MathUtils.clamp((point.y + 0.02) / 0.12, 0, 1);
      const bevelScale = endScale(x);
      positions.push(
        x,
        centre.y + (point.y - centre.y) * bevelScale,
        -(centre.x + (point.x - centre.x) * bevelScale) * scale,
      );
      uvs.push(x - from, arc[j]);
    }
  }
  for (let row = 0; row < rows; row++)
    for (let j = 0; j < count; j++) {
      const a = row * stride + j,
        b = a + 1;
      indices.push(a, b + stride, a + stride, a, b, b + stride);
    }
  const triangles = T.ShapeUtils.triangulateShape(contour, []);
  for (const side of [0, 1]) {
    const offset = positions.length / 3;
    for (const p of contour) {
      positions.push(
        side ? to : from,
        centre.y + (p.y - centre.y) * endScale(side ? to : from),
        -(centre.x + (p.x - centre.x) * endScale(side ? to : from)),
      );
      uvs.push(p.x, p.y);
    }
    for (const [a, b, c] of triangles)
      if (side) indices.push(offset + a, offset + b, offset + c);
      else indices.push(offset + a, offset + c, offset + b);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new T.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  // Duplicate the UV seam, but keep the lighting normal continuous across it.
  const normals = geometry.getAttribute("normal");
  for (let row = 0; row <= rows; row++) {
    const first = row * stride,
      last = first + count;
    const normal = new T.Vector3()
      .fromBufferAttribute(normals, first)
      .add(new T.Vector3().fromBufferAttribute(normals, last))
      .normalize();
    normals.setXYZ(first, normal.x, normal.y, normal.z);
    normals.setXYZ(last, normal.x, normal.y, normal.z);
  }
  return geometry;
}
