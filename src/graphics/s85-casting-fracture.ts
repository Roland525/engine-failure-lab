import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/** Replace the actual planar bank wall with a jagged through aperture. The
 * remaining faces/bore surfaces stay unchanged; no dark decal hides a solid. */
export function s85RupturedWall(
  source: T.BufferGeometry,
  x: number,
  side: number,
  seed: number,
) {
  const flat = source.index ? source.toNonIndexed() : source.clone(),
    p = flat.attributes.position;
  const kept: number[] = [],
    bounds = new T.Box2();
  for (let i = 0; i < p.count; i += 3) {
    const wall = [0, 1, 2].every(
      (j) => Math.abs(p.getZ(i + j) - side * 0.43) < 1e-5,
    );
    for (let j = 0; j < 3; j++)
      if (wall)
        bounds.expandByPoint(new T.Vector2(p.getX(i + j), p.getY(i + j)));
      else kept.push(p.getX(i + j), p.getY(i + j), p.getZ(i + j));
  }
  flat.dispose();
  const retained = new T.BufferGeometry();
  retained.setAttribute("position", new T.Float32BufferAttribute(kept, 3));
  const panel = new T.Shape();
  panel.moveTo(bounds.min.x, bounds.min.y);
  panel.lineTo(bounds.max.x, bounds.min.y);
  panel.lineTo(bounds.max.x, bounds.max.y);
  panel.lineTo(bounds.min.x, bounds.max.y);
  panel.closePath();
  const hole = new T.Path();
  for (let i = 0; i <= 32; i++) {
    const a = (-i / 32) * Math.PI * 2,
      r = 1 + Math.sin(i * 2.31 + seed) * 0.09 + Math.cos(i * 0.87) * 0.06,
      px = x + Math.cos(a) * r * 0.205,
      py = 0.72 + Math.sin(a) * r * 0.19;
    if (i === 0) hole.moveTo(px, py);
    else hole.lineTo(px, py);
  }
  panel.holes.push(hole);
  const wall = new T.ExtrudeGeometry(panel, {
    depth: 0.06,
    steps: 1,
    bevelEnabled: false,
  });
  wall.translate(0, 0, 0.37);
  if (side < 0) {
    wall.scale(1, 1, -1);
    // A baked reflection reverses winding, unlike Object3D's determinant-aware
    // renderer path. Reverse every triangle before recomputing wall normals.
    const attr = wall.attributes.position;
    for (let i = 0; i < attr.count; i += 3) {
      const a = new T.Vector3().fromBufferAttribute(attr, i + 1),
        b = new T.Vector3().fromBufferAttribute(attr, i + 2);
      attr.setXYZ(i + 1, b.x, b.y, b.z);
      attr.setXYZ(i + 2, a.x, a.y, a.z);
    }
  }
  wall.deleteAttribute("normal");
  wall.deleteAttribute("uv");
  const result = mergeGeometries([retained, wall])!;
  retained.dispose();
  wall.dispose();
  result.computeVertexNormals();
  const position = result.attributes.position,
    uv = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i++) {
    uv[i * 2] = position.getX(i);
    uv[i * 2 + 1] = position.getY(i);
  }
  result.setAttribute("uv", new T.BufferAttribute(uv, 2));
  return result;
}
