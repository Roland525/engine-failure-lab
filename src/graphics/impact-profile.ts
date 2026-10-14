import * as T from "three";
import type { Impact } from "../core/types";

export function impactMaterial(hit: Impact) {
  return (
    hit.material ??
    (["oil", "coolant"].includes(hit.target)
      ? "thin"
      : ["block", "head", "turbo", "gearbox"].includes(hit.target)
        ? "cast"
        : "steel")
  );
}

export function impactBasis(hit: Impact) {
  const normal = new T.Vector3(...hit.normal).normalize();
  const tangent = new T.Vector3(
    Math.abs(normal.y) < 0.9 ? 0 : 1,
    Math.abs(normal.y) < 0.9 ? 1 : 0,
    0,
  )
    .cross(normal)
    .normalize();
  const rotation = (hit.id * 2.399 + hit.point[0] * 3) % (Math.PI * 2);
  tangent.applyAxisAngle(normal, rotation);
  if (hit.direction) {
    const direction = new T.Vector3(...hit.direction).normalize();
    direction.addScaledVector(normal, -direction.dot(normal));
    if (direction.lengthSq() > 0.02) tangent.copy(direction).normalize();
  }
  return { normal, tangent, across: normal.clone().cross(tangent) };
}

/** Sheet opens along the drawn-in crease beside the contact bowl. Keep the
 * fracture topology and fluid outlet in the same undeformed surface frame. */
export function impactMouthPoint(hit: Impact) {
  const point = new T.Vector3(...hit.point);
  if (impactMaterial(hit) === "thin")
    point.addScaledVector(impactBasis(hit).across, hit.radius * 0.3);
  return point;
}

/** Sheet draws in and folds; brittle casting chips; steel retains a shallow peened mark.
 * Evaluate in the undeformed surface frame so adjacent hits compose without drifting. */
export function impactDeformer(hit: Impact) {
  const { normal, tangent, across } = impactBasis(hit);
  const point = new T.Vector3(...hit.point),
    relative = new T.Vector3();
  const material = impactMaterial(hit);
  return (vertex: T.Vector3, surfaceNormal?: T.Vector3) => {
    // A thin panel's reverse skin can be closer than the dent radius.
    // Its outward normal still makes it a different struck surface.
    if (surfaceNormal && surfaceNormal.dot(normal) < 0.15) return vertex;
    relative.copy(vertex).sub(point);
    const depth = relative.dot(normal);
    if (Math.abs(depth) > hit.radius * 0.65) return vertex;
    const u = relative.dot(tangent) / hit.radius;
    const v = relative.dot(across) / hit.radius;
    const oval = Math.hypot(u * (material === "thin" ? 0.8 : 1), v * 1.2);
    if (oval > 1.8) return vertex;
    const bowl = Math.exp(-3.6 * oval * oval);
    const lip = Math.exp(-24 * (oval - 0.84) ** 2);
    let displacement = -hit.depth * bowl;
    if (material === "thin") {
      const fold =
        Math.exp(-90 * (v - 0.13 * Math.sin(u * 4)) ** 2) *
        Math.exp(-3 * u * u);
      displacement += hit.depth * (0.16 * lip - 0.26 * fold);
      vertex.addScaledVector(tangent, -u * hit.depth * bowl * 0.12);
      vertex.addScaledVector(across, -v * hit.depth * bowl * 0.1);
    } else if (material === "cast") {
      const facet = 0.72 + 0.28 * Math.cos(Math.atan2(v, u) * 5 + hit.id);
      displacement *= facet;
      if (hit.crack)
        displacement -=
          hit.depth * 0.28 * Math.exp(-50 * v * v) * Math.exp(-3 * u * u);
    } else if (material === "plastic") {
      displacement += hit.depth * 0.09 * lip;
      if (hit.crack)
        displacement -=
          hit.depth * 0.25 * Math.exp(-70 * v * v) * Math.exp(-2 * u * u);
    } else displacement += hit.depth * 0.04 * lip;
    return vertex.addScaledVector(normal, displacement);
  };
}
export function displaceImpact(vertex: T.Vector3, hit: Impact) {
  return impactDeformer(hit)(vertex);
}

/** A wound saturates locally: repeated blows cannot pull the entire opposite wall inside out.
 * Reuse scratch vectors while tessellating a mesh or positioning its leak outlet. */
export function impactComposition(hits: Impact[]) {
  const deformations = hits.map(impactDeformer),
    normals = hits.map((hit) => new T.Vector3(...hit.normal).normalize());
  const limit = Math.max(
    0,
    ...hits.map(
      (hit) =>
        hit.radius *
        { thin: 1.25, cast: 0.18, steel: 0.22, plastic: 0.7 }[
          impactMaterial(hit)
        ],
    ),
  );
  const displacement = new T.Vector3(),
    delta = new T.Vector3();
  return (source: T.Vector3, surfaceNormal?: T.Vector3) => {
    displacement.set(0, 0, 0);
    let influence = -1,
      normal = normals[0];
    for (let i = 0; i < deformations.length; i++) {
      delta.copy(source);
      deformations[i](delta, surfaceNormal).sub(source);
      if (delta.lengthSq() > influence) {
        influence = delta.lengthSq();
        normal = normals[i];
      }
      displacement.add(delta);
    }
    if (normal) {
      const outward = displacement.dot(normal);
      if (outward > 0.04) displacement.addScaledVector(normal, 0.04 - outward);
    }
    if (displacement.length() > limit) displacement.setLength(limit);
    return source.clone().add(displacement);
  };
}
