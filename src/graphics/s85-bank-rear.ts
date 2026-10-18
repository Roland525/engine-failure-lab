import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// Guided by the rear casting relief in BMW P0015116. Dimensions are authored
// photo proportions, not measured BMW CAD. Pockets replace the existing wall;
// they are not separate ribs laid over an unchanged rectangular plate.
const pockets = [
  [
    [0.075, 0.56],
    [0.235, 0.54],
    [0.255, 0.78],
    [0.075, 0.82],
  ],
  [
    [0.075, 0.92],
    [0.255, 0.88],
    [0.225, 1.17],
    [0.075, 1.18],
  ],
];
function roundedOutline(points: T.Vector2[]) {
  const shape = new T.Shape();
  for (let i = 0; i < points.length; i++) {
    const a = points[(i + points.length - 1) % points.length],
      b = points[i],
      c = points[(i + 1) % points.length];
    const entry = b.clone().lerp(a, 0.13),
      exit = b.clone().lerp(c, 0.13);
    if (i === 0) shape.moveTo(entry.x, entry.y);
    else shape.lineTo(entry.x, entry.y);
    shape.quadraticCurveTo(b.x, b.y, exit.x, exit.y);
  }
  shape.closePath();
  return shape;
}

/** Replace only the flat rear rectangular wall; retain bore/deck/side triangles
 * verbatim. The deepest pocket remains over .28 behind the last bore end. */
export function s85RearJacketWall(
  source: T.BufferGeometry,
  rear: number,
  bottom: number,
  top: number,
) {
  const positions: number[] = [],
    uv: number[] = [];
  const p = source.attributes.position,
    tex = source.attributes.uv,
    index = source.index;
  for (let face = 0; face < (index?.count ?? p.count); face += 3) {
    const ids = [0, 1, 2].map((k) => (index ? index.getX(face + k) : face + k));
    if (ids.every((i) => Math.abs(p.getX(i) - rear) < 1e-6)) continue;
    for (const i of ids) {
      positions.push(p.getX(i), p.getY(i), p.getZ(i));
      uv.push(tex.getX(i), tex.getY(i));
    }
  }
  const remainder = new T.BufferGeometry();
  remainder.setAttribute(
    "position",
    new T.Float32BufferAttribute(positions, 3),
  );
  remainder.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  remainder.computeVertexNormals();
  const parts = [remainder],
    face = new T.Shape();
  face.moveTo(-0.29, bottom);
  face.lineTo(0.29, bottom);
  face.lineTo(0.29, top);
  face.lineTo(-0.29, top);
  face.closePath();
  const cap = (shape: T.Shape, x: number) => {
    const g = new T.ShapeGeometry(shape, 12);
    g.rotateY(Math.PI / 2);
    g.translate(x, 0, 0);
    const flat = g.toNonIndexed();
    g.dispose();
    parts.push(flat);
  };
  for (const sign of [-1, 1])
    for (const outline of pockets) {
      const corners = outline.map(([z, y]) => new T.Vector2(-sign * z, y));
      const centre = corners
        .reduce((sum, q) => sum.add(q), new T.Vector2())
        .multiplyScalar(1 / corners.length);
      if (T.ShapeUtils.isClockWise(corners)) corners.reverse();
      const profiles = Array.from({ length: 7 }, (_, k) =>
        roundedOutline(
          corners.map((q) => q.clone().lerp(centre, (k / 6) * 0.25)),
        ),
      );
      face.holes.push(new T.Path(profiles[0].getPoints(12).reverse()));
      // Matched rounded loops give continuous fillets, avoiding the stair-step
      // normals that a sampled heightfield produced on the pocket shoulders.
      const xyz: number[] = [],
        uvs: number[] = [];
      for (let k = 0; k < profiles.length - 1; k++) {
        const a = profiles[k].getPoints(12),
          b = profiles[k + 1].getPoints(12);
        const x0 = rear - (0.052 * (1 - Math.cos((k / 6) * Math.PI))) / 2;
        const x1 = rear - (0.052 * (1 - Math.cos(((k + 1) / 6) * Math.PI))) / 2;
        for (let j = 0; j < a.length - 1; j++) {
          const q = [
            [x0, a[j].y, -a[j].x],
            [x0, a[j + 1].y, -a[j + 1].x],
            [x1, b[j + 1].y, -b[j + 1].x],
            [x1, b[j].y, -b[j].x],
          ];
          for (const i of [0, 1, 2, 0, 2, 3]) {
            xyz.push(...q[i]);
            uvs.push(q[i][2], q[i][1]);
          }
        }
      }
      const walls = new T.BufferGeometry();
      walls.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
      walls.setAttribute("uv", new T.Float32BufferAttribute(uvs, 2));
      walls.computeVertexNormals();
      parts.push(walls);
      cap(profiles.at(-1)!, rear - 0.052);
    }
  cap(face, rear);
  const result = mergeGeometries(parts)!;
  parts.forEach((g) => g.dispose());
  return result;
}
