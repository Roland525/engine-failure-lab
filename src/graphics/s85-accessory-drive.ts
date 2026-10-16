import * as T from "three";
import {
  mergeGeometries,
  toCreasedNormals,
} from "three/addons/utils/BufferGeometryUtils.js";

// Authored positions, not factory dimensions. Main and A/C belts are separate
// axial circuits, as in BMW TIS 11 28 010 / 050. Never simulate accessory health here.
export const s85Pulleys = [
  { y: 1.04, z: 0, radius: 0.29, x: -2.25, direction: 1 },
  { y: 0.95, z: 0.75, radius: 0.215, x: -2.25, direction: 1 },
  { y: 1.63, z: 0, radius: 0.17, x: -2.25, direction: 1 },
  { y: 0.75, z: -0.67, radius: 0.2, x: -2.31, direction: 1 },
  { y: 1.34, z: -0.42, radius: 0.115, x: -2.31, direction: 1 },
  { y: 0.7, z: 0.38, radius: 0.105, x: -2.25, direction: -1 },
] as const;

class DriveArc extends T.Curve<T.Vector3> {
  constructor(
    private x: number,
    private y: number,
    private z: number,
    private radius: number,
    private start: number,
    private sweep: number,
  ) {
    super();
  }
  getPoint(t: number, target = new T.Vector3()) {
    const a = this.start + t * this.sweep;
    return target.set(
      this.x,
      this.y + Math.cos(a) * this.radius,
      this.z + Math.sin(a) * this.radius,
    );
  }
  getLength() {
    return Math.abs(this.sweep) * this.radius;
  }
}

/** Exact tangent spans and circular contact arcs; no spline cutting through discs. */
export function s85BeltPath(circuit: "main" | "ac") {
  const ids = circuit === "main" ? [0, 2, 1, 5] : [0, 3, 4];
  const x = circuit === "main" ? -2.25 : -2.31;
  const wheels = ids.map((id) => {
    const p = s85Pulleys[id];
    return { ...p, radius: p.radius + (p.direction === 1 ? 0.003 : 0.006) };
  });
  const normals = wheels.map((p, i) => {
    const q = wheels[(i + 1) % wheels.length];
    const delta = new T.Vector2(q.y - p.y, q.z - p.z);
    const k =
      (p.direction * p.radius - q.direction * q.radius) / delta.length();
    delta.normalize();
    const h = Math.sqrt(1 - k * k);
    return new T.Vector2(delta.x * k + delta.y * h, delta.y * k - delta.x * h);
  });
  const path = new T.CurvePath<T.Vector3>();
  wheels.forEach((p, i) => {
    const prev = normals[(i + wheels.length - 1) % wheels.length],
      next = normals[i];
    const start = Math.atan2(p.direction * prev.y, p.direction * prev.x);
    const end = Math.atan2(p.direction * next.y, p.direction * next.x);
    const sweep =
      T.MathUtils.euclideanModulo((end - start) * p.direction, Math.PI * 2) *
      p.direction;
    path.add(new DriveArc(x, p.y, p.z, p.radius, start, sweep));
    const q = wheels[(i + 1) % wheels.length];
    path.add(
      new T.LineCurve3(
        new T.Vector3(
          x,
          p.y + p.direction * p.radius * next.x,
          p.z + p.direction * p.radius * next.y,
        ),
        new T.Vector3(
          x,
          q.y + q.direction * q.radius * next.x,
          q.z + q.direction * q.radius * next.y,
        ),
      ),
    );
  });
  path.autoClose = true;
  return path;
}

export function s85BeltGeometry(circuit: "main" | "ac") {
  const path = s85BeltPath(circuit),
    steps = 160,
    half = 0.026;
  // Flat back, six longitudinal contact ribs, actual rectangular sidewalls.
  const profile: [number, number][] = [
    [-half, 0.006],
    [half, 0.006],
    [half, -0.0005],
  ];
  for (let i = 0; i < 6; i++) {
    const right = half - (i * 2 * half) / 6,
      pitch = (2 * half) / 6;
    profile.push(
      [right - pitch * 0.2, -0.003],
      [right - pitch * 0.55, -0.003],
      [right - pitch * 0.85, -0.0005],
      [right - pitch, -0.0005],
    );
  }
  const positions: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  const p = new T.Vector3(),
    tangent = new T.Vector3();
  const length = path.getLength();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    path.getPointAt(t, p);
    path.getTangentAt(t, tangent);
    const n = new T.Vector3(0, tangent.z, -tangent.y).normalize();
    for (const [axial, radial] of profile) {
      positions.push(p.x + axial, p.y + n.y * radial, p.z + n.z * radial);
      uv.push(t * length, axial + half);
    }
  }
  const count = profile.length;
  for (let i = 0; i < steps; i++)
    for (let j = 0; j < count; j++) {
      const a = i * count + j,
        b = i * count + ((j + 1) % count),
        c = a + count,
        d = b + count;
      indices.push(a, c, b, b, c, d);
    }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  const result = toCreasedNormals(g, Math.PI / 5);
  g.dispose();
  return result;
}

/** Axis remains local Y, matching the old cylinder's impact coordinate frame. */
export function s85PulleyGeometry(index: number) {
  const { radius } = s85Pulleys[index],
    smooth = index === 5;
  const front = index === 0 ? 0.098 : 0.033;
  const section: T.Vector2[] = [
    new T.Vector2(radius * 0.76, -0.033),
    new T.Vector2(radius, -0.033),
  ];
  for (let a = -0.03; !smooth && a < front - 0.002; a += 0.008) {
    section.push(
      new T.Vector2(radius, a),
      new T.Vector2(radius - (smooth ? 0 : 0.004), a + 0.003),
      new T.Vector2(radius, Math.min(a + 0.006, front)),
    );
  }
  section.push(
    new T.Vector2(radius, front),
    new T.Vector2(radius * 0.76, front),
    new T.Vector2(radius * 0.76, -0.033),
  );
  const barrel = new T.LatheGeometry(section, radius < 0.15 ? 32 : 40);
  const face = new T.Shape();
  face.absarc(0, 0, radius * 0.8, 0, Math.PI * 2, false);
  const bore = new T.Path();
  bore.absarc(0, 0, radius * 0.16, 0, Math.PI * 2, true);
  face.holes.push(bore);
  if (!smooth)
    for (let i = 0; i < 6; i++) {
      const a = ((i + 0.5) * Math.PI) / 3,
        hole = new T.Path();
      hole.absarc(
        Math.cos(a) * radius * 0.64,
        Math.sin(a) * radius * 0.64,
        radius * 0.105,
        0,
        Math.PI * 2,
        true,
      );
      face.holes.push(hole);
    }
  const plate = new T.ExtrudeGeometry(face, {
    depth: 0.012,
    bevelEnabled: false,
    curveSegments: 12,
  });
  plate.rotateX(-Math.PI / 2);
  plate.translate(0, front - 0.012, 0);
  const pieces = [barrel.toNonIndexed(), plate];
  const g = mergeGeometries(pieces)!;
  barrel.dispose();
  pieces.forEach((p) => p.dispose());
  const result = toCreasedNormals(g, Math.PI / 5);
  g.dispose();
  return result;
}

/** Spin existing meshes about their shaft without reparenting saved impact frames. */
export class S85AccessoryDrive {
  private rotors: {
    mesh: T.Object3D;
    y: number;
    z: number;
    base: T.Quaternion;
    position: T.Vector3;
    ratio: number;
  }[] = [];
  private rotation = new T.Quaternion();
  private axis = new T.Vector3(1, 0, 0);
  private offset = new T.Vector3();
  add(mesh: T.Object3D, index: number) {
    const p = s85Pulleys[index];
    this.rotors.push({
      mesh,
      y: p.y,
      z: p.z,
      base: mesh.quaternion.clone(),
      position: mesh.position.clone(),
      ratio: (0.29 / p.radius) * p.direction,
    });
  }
  update(crankAngle: number) {
    for (const r of this.rotors) {
      this.rotation.setFromAxisAngle(this.axis, -crankAngle * r.ratio);
      r.mesh.quaternion.copy(this.rotation).multiply(r.base);
      this.offset.copy(r.position);
      this.offset.y -= r.y;
      this.offset.z -= r.z;
      this.offset.applyQuaternion(this.rotation);
      this.offset.y += r.y;
      this.offset.z += r.z;
      r.mesh.position.copy(this.offset);
    }
  }
}
