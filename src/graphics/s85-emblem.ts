import * as T from "three";

/** Conform the emblem to the actual triangulated collector, in cover-local
 * coordinates. A flat plaque at a fixed Y intersected the raised front dome. */
export function s85EmblemGeometry(collector: T.Mesh, bank: number) {
  const material = new T.MeshBasicMaterial();
  const surface = new T.Mesh(collector.geometry, material);
  surface.position.copy(collector.position);
  surface.quaternion.copy(collector.quaternion);
  surface.scale.copy(collector.scale);
  surface.updateMatrixWorld(true);
  const geometry = new T.PlaneGeometry(0.43, 0.17, 20, 8);
  const points = geometry.attributes.position;
  const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, -1, 0));
  for (let i = 0; i < points.count; i++) {
    const x = -1.13 - points.getY(i),
      z = (bank ? -1 : 1) * 0.48 - points.getX(i);
    ray.ray.origin.set(x, 4, z);
    const hit = ray.intersectObject(surface, false)[0];
    if (!hit) throw new Error("S85 emblem must remain on its collector");
    points.setXYZ(i, x, hit.point.y + 0.0015, z);
  }
  geometry.computeVertexNormals();
  material.dispose();
  return geometry;
}
