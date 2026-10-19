import * as T from "three";

function outline(width: number, depth: number, radius: number) {
  const result: T.Vector2[] = [];
  for (let corner = 0; corner < 4; corner++) {
    const x = (corner === 0 || corner === 3 ? 1 : -1) * (width / 2 - radius);
    const z = (corner < 2 ? 1 : -1) * (depth / 2 - radius);
    for (let i = 0; i <= 8; i++) {
      const a = ((corner + i / 8) * Math.PI) / 2;
      result.push(
        new T.Vector2(x + radius * Math.cos(a), z + radius * Math.sin(a)),
      );
    }
  }
  return result;
}

/** Hollow test-cell air-cleaner bin. Dimensions retain the old exterior box;
 * its removable lid has a real circular outlet instead of a solid top face. */
export function s85FilterHousingGeometry() {
  const positions: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  const loops = [
    outline(0.64, 0.68, 0.08),
    outline(0.64, 0.68, 0.08),
    outline(0.604, 0.644, 0.062),
    outline(0.604, 0.644, 0.062),
  ];
  const heights = [-0.24, 0.24, 0.24, -0.222],
    n = loops[0].length;
  for (let row = 0; row < loops.length; row++)
    for (const p of loops[row]) {
      positions.push(p.x, heights[row], p.y);
      uv.push(p.x, p.y + heights[row]);
    }
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < n; i++) {
      const a = row * n + i,
        b = row * n + ((i + 1) % n),
        c = b + n,
        d = a + n;
      indices.push(a, d, b, b, d, c);
    }
  for (const row of [0, 3])
    for (const t of T.ShapeUtils.triangulateShape(loops[row], [])) {
      if (row === 0) indices.push(t[0], t[1], t[2]);
      else indices.push(row * n + t[0], row * n + t[2], row * n + t[1]);
    }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

export function s85FilterLidGeometry() {
  const shape = new T.Shape(outline(0.65, 0.69, 0.08));
  const hole = new T.Path(
    Array.from(
      { length: 64 },
      (_, i) =>
        new T.Vector2(
          0.163 * Math.cos((i * Math.PI) / 32),
          0.163 * Math.sin((i * Math.PI) / 32),
        ),
    ),
  );
  hole.closePath();
  shape.holes.push(hole);
  const g = new T.ExtrudeGeometry(shape, {
    depth: 0.025,
    bevelEnabled: false,
    curveSegments: 16,
  });
  g.rotateX(-Math.PI / 2);
  return g;
}
