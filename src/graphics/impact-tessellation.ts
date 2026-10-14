import * as T from "three";
import type { Impact } from "../core/types";
type Vertex = { p: T.Vector3; uv: T.Vector2; n: T.Vector3; key: string };
type Face = [Vertex, Vertex, Vertex];
const key = (p: T.Vector3) =>
  p
    .toArray()
    .map((v) => Math.round(v * 1e6))
    .join(",");
const edgeKey = (a: Vertex, b: Vertex) =>
  a.key < b.key ? a.key + ":" + b.key : b.key + ":" + a.key;

/** Refine only the impact neighbourhood. Edge splits are shared by adjoining
 * triangles, including UV and normal seams, so a dent cannot open T-junctions. */
export function impactTessellation(base: T.BufferGeometry, hits: Impact[]) {
  const flat = base.index ? base.toNonIndexed() : base.clone();
  if (!flat.getAttribute("normal")) flat.computeVertexNormals();
  const p = flat.getAttribute("position"),
    uv = flat.getAttribute("uv"),
    n = flat.getAttribute("normal");
  const vertex = (i: number): Vertex => {
    const position = new T.Vector3().fromBufferAttribute(p, i);
    return {
      p: position,
      key: key(position),
      n: new T.Vector3().fromBufferAttribute(n, i),
      uv: uv ? new T.Vector2(uv.getX(i), uv.getY(i)) : new T.Vector2(),
    };
  };
  let faces: Face[] = [];
  for (let i = 0; i < p.count; i += 3)
    faces.push([vertex(i), vertex(i + 1), vertex(i + 2)]);
  flat.dispose();
  const triangle = new T.Triangle(),
    closest = new T.Vector3();
  const wounds = hits.map((hit) => ({
    p: new T.Vector3(...hit.point),
    r: hit.radius * 1.85,
    n: new T.Vector3(...hit.normal),
  }));
  const middle = (a: Vertex, b: Vertex): Vertex => {
    const p = a.p.clone().add(b.p).multiplyScalar(0.5);
    return {
      p,
      key: key(p),
      uv: a.uv.clone().add(b.uv).multiplyScalar(0.5),
      n: a.n.clone().add(b.n).normalize(),
    };
  };
  // Explicit work bound covers sparse oversized source faces as well as 64 hits.
  for (let round = 0; round < 18 && faces.length < 60000; round++) {
    const split = new Set<string>();
    for (const [a, b, c] of faces) {
      triangle.set(a.p, b.p, c.p);
      if (
        !wounds.some(
          (w) =>
            a.n.dot(w.n) + b.n.dot(w.n) + c.n.dot(w.n) > 0.45 &&
            triangle.closestPointToPoint(w.p, closest).distanceToSquared(w.p) <
              w.r * w.r,
        )
      )
        continue;
      const ab = a.p.distanceToSquared(b.p),
        bc = b.p.distanceToSquared(c.p),
        ca = c.p.distanceToSquared(a.p);
      if (Math.max(ab, bc, ca) <= 0.028 ** 2) continue;
      split.add(
        ab >= bc && ab >= ca
          ? edgeKey(a, b)
          : bc >= ca
            ? edgeKey(b, c)
            : edgeKey(c, a),
      );
    }
    if (!split.size) break;
    let refinedCount = faces.length;
    for (const [a, b, c] of faces)
      refinedCount +=
        Number(split.has(edgeKey(a, b))) +
        Number(split.has(edgeKey(b, c))) +
        Number(split.has(edgeKey(c, a)));
    if (refinedCount > 60000) break;
    const next: Face[] = [];
    for (const [a, b, c] of faces) {
      const ab = split.has(edgeKey(a, b)),
        bc = split.has(edgeKey(b, c)),
        ca = split.has(edgeKey(c, a));
      const m = ab ? middle(a, b) : a,
        v = bc ? middle(b, c) : b,
        w = ca ? middle(c, a) : c;
      if (ab && bc && ca) next.push([a, m, w], [m, b, v], [w, v, c], [m, v, w]);
      else if (ab && bc) next.push([m, b, v], [a, m, c], [m, v, c]);
      else if (ab && ca) next.push([a, m, w], [m, b, c], [m, c, w]);
      else if (bc && ca) next.push([w, v, c], [a, b, w], [b, v, w]);
      else if (ab) next.push([a, m, c], [m, b, c]);
      else if (bc) next.push([a, b, v], [a, v, c]);
      else if (ca) next.push([a, b, w], [w, b, c]);
      else next.push([a, b, c]);
    }
    faces = next;
  }
  const positions: number[] = [],
    normals: number[] = [],
    uvs: number[] = [];
  for (const face of faces)
    for (const v of face) {
      positions.push(...v.p.toArray());
      normals.push(...v.n.toArray());
      uvs.push(...v.uv.toArray());
    }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new T.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new T.Float32BufferAttribute(uvs, 2));
  return geometry;
}
