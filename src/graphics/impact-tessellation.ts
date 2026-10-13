import * as T from "three";
import type { Impact } from "../core/types";
type Vertex = { p: T.Vector3; uv: T.Vector2 };
/** Subdivide only the wound neighbourhood. Distant faces keep their authored mesh. */
export function impactTessellation(base: T.BufferGeometry, hits: Impact[]) {
  const flat = base.index ? base.toNonIndexed() : base.clone(),
    p = flat.getAttribute("position"),
    uv = flat.getAttribute("uv");
  const positions: number[] = [],
    uvs: number[] = [],
    triangle = new T.Triangle(),
    closest = new T.Vector3();
  const wounds = hits.map((hit) => ({
    p: new T.Vector3(...hit.point),
    r: hit.radius * 1.85,
  }));
  const middle = (a: Vertex, b: Vertex): Vertex => ({
    p: a.p.clone().add(b.p).multiplyScalar(0.5),
    uv: a.uv.clone().add(b.uv).multiplyScalar(0.5),
  });
  const write = (a: Vertex, b: Vertex, c: Vertex, depth: number) => {
    triangle.set(a.p, b.p, c.p);
    const nearby = wounds.some(
      (w) =>
        triangle.closestPointToPoint(w.p, closest).distanceToSquared(w.p) <
        w.r * w.r,
    );
    const ab = a.p.distanceToSquared(b.p),
      bc = b.p.distanceToSquared(c.p),
      ca = c.p.distanceToSquared(a.p);
    if (nearby && depth < 18 && Math.max(ab, bc, ca) > 0.028 ** 2) {
      if (ab >= bc && ab >= ca) {
        const m = middle(a, b);
        write(a, m, c, depth + 1);
        write(m, b, c, depth + 1);
      } else if (bc >= ca) {
        const m = middle(b, c);
        write(a, b, m, depth + 1);
        write(a, m, c, depth + 1);
      } else {
        const m = middle(c, a);
        write(a, b, m, depth + 1);
        write(m, b, c, depth + 1);
      }
      return;
    }
    for (const v of [a, b, c]) {
      positions.push(v.p.x, v.p.y, v.p.z);
      uvs.push(v.uv.x, v.uv.y);
    }
  };
  const vertex = (i: number): Vertex => ({
    p: new T.Vector3().fromBufferAttribute(p, i),
    uv: uv ? new T.Vector2(uv.getX(i), uv.getY(i)) : new T.Vector2(),
  });
  for (let i = 0; i < p.count; i += 3)
    write(vertex(i), vertex(i + 1), vertex(i + 2), 0);
  flat.dispose();
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new T.Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  return geometry;
}
