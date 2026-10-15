import * as T from "three";

/** Real two-sided wall, rather than transparent/double-sided zero-thickness skin.
 * Keep TubeGeometry's path/radius contract for connection and clearance checks. */
export function hollowExhaustGeometry(
  path: T.Curve<T.Vector3>,
  radius: number,
  wall = 0.008,
  segments = 72,
  radial = 24,
) {
  const outer = new T.TubeGeometry(path, segments, radius, radial, false);
  const inner = new T.TubeGeometry(
    path,
    segments,
    Math.max(radius * 0.7, radius - wall),
    radial,
    false,
  );
  const positions = [
    ...outer.attributes.position.array,
    ...inner.attributes.position.array,
  ];
  const uv = [...outer.attributes.uv.array, ...inner.attributes.uv.array];
  const normals = [
    ...outer.attributes.normal.array,
    ...Array.from(inner.attributes.normal.array, (n) => -n),
  ];
  const count = outer.attributes.position.count;
  const indices = Array.from(outer.index!.array);
  const inside = inner.index!;
  for (let k = 0; k < inside.count; k += 3)
    indices.push(
      count + inside.getX(k),
      count + inside.getX(k + 2),
      count + inside.getX(k + 1),
    );
  // Separate vertices on both machined end lands preserve the hard wall normal.
  for (const end of [0, segments]) {
    const start = positions.length / 3;
    const tangent = path
      .getTangent(end / segments)
      .normalize()
      .multiplyScalar(end ? 1 : -1);
    for (const shell of [outer, inner])
      for (let j = 0; j <= radial; j++) {
        const k = end * (radial + 1) + j;
        const p = shell.attributes.position;
        positions.push(p.getX(k), p.getY(k), p.getZ(k));
        normals.push(tangent.x, tangent.y, tangent.z);
        uv.push(j / radial, shell === outer ? 1 : 0);
      }
    for (let j = 0; j < radial; j++) {
      const a = start + j,
        b = a + radial + 1;
      const face = [a, a + 1, b, a + 1, b + 1, b];
      if (end)
        for (let k = 0; k < face.length; k += 3)
          indices.push(face[k], face[k + 2], face[k + 1]);
      else indices.push(...face);
    }
  }
  outer.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  outer.setAttribute("normal", new T.Float32BufferAttribute(normals, 3));
  outer.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  const colors = new Float32Array(positions.length).fill(1);
  // The oxidized bore stays dark while the external stainless skin reflects
  // the studio. It is solid metal, not a transparent cap over the opening.
  colors.fill(0.21, count * 3, count * 6);
  outer.setAttribute("color", new T.BufferAttribute(colors, 3));
  outer.setIndex(indices);
  inner.dispose();
  return outer;
}
