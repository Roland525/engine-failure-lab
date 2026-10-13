import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/** Replace only the planar front face of the original rounded casting. Its
 * other faces, corner bevels and UVs are copied unchanged. The aperture goes
 * through a 60 mm authored wall and has a genuinely open jagged boundary. */
export function rupturedCastWall(
  source: T.BufferGeometry,
  x: number,
  y: number,
) {
  const flat = source.index ? source.toNonIndexed() : source.clone();
  const p = flat.getAttribute("position"),
    n = flat.getAttribute("normal"),
    uv = flat.getAttribute("uv");
  const positions: number[] = [],
    normals: number[] = [],
    uvs: number[] = [];
  const front = 0.7,
    back = 0.64;
  const bounds = new T.Box2();
  for (let i = 0; i < p.count; i += 3) {
    const onFront = [0, 1, 2].every(
      (j) => Math.abs(p.getZ(i + j) - front) < 1e-5,
    );
    if (onFront) {
      for (let j = 0; j < 3; j++)
        bounds.expandByPoint(new T.Vector2(p.getX(i + j), p.getY(i + j)));
      continue;
    }
    for (let j = 0; j < 3; j++) {
      positions.push(p.getX(i + j), p.getY(i + j), p.getZ(i + j));
      normals.push(n.getX(i + j), n.getY(i + j), n.getZ(i + j));
      uvs.push(uv.getX(i + j), uv.getY(i + j));
    }
  }
  flat.dispose();
  const retained = new T.BufferGeometry();
  retained.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  retained.setAttribute("normal", new T.Float32BufferAttribute(normals, 3));
  retained.setAttribute("uv", new T.Float32BufferAttribute(uvs, 2));
  const panel = new T.Shape();
  panel.moveTo(bounds.min.x, bounds.min.y);
  panel.lineTo(bounds.max.x, bounds.min.y);
  panel.lineTo(bounds.max.x, bounds.max.y);
  panel.lineTo(bounds.min.x, bounds.max.y);
  panel.closePath();
  const points: T.Vector2[] = [];
  for (let i = 0; i < 36; i++) {
    const angle = (-i * Math.PI * 2) / 36;
    const irregular =
      1 + Math.sin(i * 2.31) * 0.075 + Math.sin(i * 0.89) * 0.055;
    points.push(
      new T.Vector2(
        x + Math.cos(angle) * 0.245 * irregular,
        y + Math.sin(angle) * 0.215 * irregular,
      ),
    );
  }
  const aperture = new T.Path(points);
  aperture.closePath();
  panel.holes.push(aperture);
  const wall = new T.ExtrudeGeometry(panel, {
    depth: front - back,
    bevelEnabled: false,
    steps: 1,
  });
  wall.translate(0, 0, back);
  const geometry = mergeGeometries([retained, wall])!;
  retained.dispose();
  wall.dispose();

  // A curled raw edge surrounds the hole; the wall aperture remains clear.
  const edges: number[] = [];
  for (let i = 0; i < points.length; i++) {
    const next = (i + 1) % points.length;
    const a = points[i],
      b = points[next];
    const outward = (v: T.Vector2, index: number) =>
      new T.Vector3(
        x + (v.x - x) * 1.14,
        y + (v.y - y) * 1.14,
        front + 0.018 + (Math.sin(index * 1.7) + 1) * 0.018,
      );
    const innerA = new T.Vector3(a.x, a.y, front),
      innerB = new T.Vector3(b.x, b.y, front);
    const outerA = outward(a, i),
      outerB = outward(b, next);
    const backA = new T.Vector3(a.x, a.y, back),
      backB = new T.Vector3(b.x, b.y, back);
    for (const v of [
      innerA,
      outerA,
      innerB,
      innerB,
      outerA,
      outerB,
      innerA,
      innerB,
      backA,
      innerB,
      backB,
      backA,
    ])
      edges.push(v.x, v.y, v.z);
  }
  const rawEdge = new T.BufferGeometry();
  rawEdge.setAttribute("position", new T.Float32BufferAttribute(edges, 3));
  rawEdge.computeVertexNormals();
  const fragmentShape = new T.Shape(points.slice().reverse());
  fragmentShape.closePath();
  const fragment = new T.ExtrudeGeometry(fragmentShape, {
    depth: front - back,
    bevelEnabled: false,
    steps: 1,
  });
  fragment.translate(-x, -y, -(front - back));
  geometry.computeBoundingSphere();
  rawEdge.computeBoundingSphere();
  return { geometry, rawEdge, fragment, points };
}
