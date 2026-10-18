import * as T from "three";
import { AssemblyBuilder, type Point } from "./geometry";
import { s85BankOffset, s85LocalX } from "./s85-layout";
import { hollowExhaustGeometry } from "./exhaust-geometry";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { physicalSurfaceUV } from "./surface-uv";

// Authored from the original BMW7836402 manifold views and BMW P0015116.
// Five individually swept return paths replace the former long straight lanes.
// Photo-guided packaging, not measured equal-length/factory tube centre lines.
const merge: readonly [number, number][] = [
  [0.85, 1.27],
  [1.02275, 1.03225],
  [1.02275, 1.50775],
  [1.30225, 1.123],
  [1.30225, 1.417],
];
const sweeps: readonly Point[][] = [
  [
    [-1.35, 1.18, 1.56],
    [-0.9, 0.88, 1.6],
    [0, 0.78, 1.5],
    [1.1, 0.83, 1.29],
  ],
  [
    [-0.98, 1.27, 1.74],
    [-1.08, 0.9, 1.94],
    [-0.85, 0.54, 1.7],
    [-0.2, 0.54, 1.4],
    [0.85, 0.7, 1.04],
  ],
  [
    [-0.5, 1.25, 1.84],
    [-0.6, 0.95, 1.97],
    [-0.35, 0.73, 2.0],
    [0.3, 0.78, 1.9],
    [1.0, 0.98, 1.55],
  ],
  [
    [0.15, 1.35, 1.85],
    [-0.15, 1.1, 1.95],
    [-0.4, 1.02, 1.75],
    [-0.3, 1.1, 1.45],
    [0, 1.15, 1.25],
    [0.6, 1.2, 1.1],
  ],
  [
    [0.7, 1.25, 1.72],
    [0.3, 1.2, 2.05],
    [0, 1.1, 2.2],
    [0, 0.75, 2.2],
    [0.45, 0.65, 2.15],
    [1.1, 1.35, 1.85],
  ],
];

export function s85ExhaustPrimaryPoints(cylinder: number): Point[] {
  const bank = cylinder >= 5 ? 1 : 0,
    sign = bank ? -1 : 1;
  const offset = s85BankOffset(bank),
    x = s85LocalX(cylinder) + offset;
  const port = new T.Vector3(x, 1.32, sign * 0.46).applyAxisAngle(
    new T.Vector3(1, 0, 0),
    (sign * Math.PI) / 4,
  );
  port.y += 1.04;
  const [endY, endZ] = merge[cylinder % 5];
  const points: Point[] = [
    port.toArray(),
    [x, port.y - 0.148, sign * (Math.abs(port.z) + 0.148)],
  ];
  for (const [sx, y, z] of sweeps[cylinder % 5])
    points.push([sx + offset, y, z * sign]);
  // Finish the return before the reducer lip. A diagonal tube can protrude
  // through its side even when its centre endpoint lies inside the inlet.
  points.push([1.3, endY, sign * endZ], [1.6, endY, sign * endZ]);
  return points;
}

class Bend extends T.Curve<T.Vector3> {
  constructor(
    private center: T.Vector3,
    private start: T.Vector3,
    private axis: T.Vector3,
    private angle: number,
  ) {
    super();
  }
  getPoint(t: number, target = new T.Vector3()) {
    return target
      .copy(this.start)
      .applyAxisAngle(this.axis, this.angle * t)
      .add(this.center);
  }
}

/** Mandrel-style circular elbows retain a finite bore. A Catmull spline through
 * the same layout can overshoot neighboring tubes or collapse a tight bend. */
export function s85ExhaustPrimaryPath(cylinder: number) {
  return roundedExhaustPath(
    s85ExhaustPrimaryPoints(cylinder).map((p) => new T.Vector3(...p)),
    0.18,
  );
}

/** Reused for fixture extensions: finite circular elbows, not overshooting
 * splines whose centreline radius can become smaller than the pipe wall. */
export function roundedExhaustPath(points: T.Vector3[], radius: number) {
  const path = new T.CurvePath<T.Vector3>();
  let previous = points[0];
  for (let i = 1; i < points.length - 1; i++) {
    const incoming = points[i]
        .clone()
        .sub(points[i - 1])
        .normalize(),
      outgoing = points[i + 1].clone().sub(points[i]).normalize();
    const angle = Math.acos(T.MathUtils.clamp(incoming.dot(outgoing), -1, 1)),
      cut = radius * Math.tan(angle / 2);
    const start = points[i].clone().addScaledVector(incoming, -cut),
      end = points[i].clone().addScaledVector(outgoing, cut);
    const axis = incoming.clone().cross(outgoing).normalize();
    const center = start
      .clone()
      .addScaledVector(axis.clone().cross(incoming), radius);
    path.add(new T.LineCurve3(previous, start));
    path.add(new Bend(center, start.clone().sub(center), axis, angle));
    previous = end;
  }
  path.add(new T.LineCurve3(previous, points[points.length - 1]));
  return path;
}

export function s85ExhaustPrimaryGeometry(cylinder: number) {
  const path = s85ExhaustPrimaryPath(cylinder),
    radius = 0.112;
  const geometry = hollowExhaustGeometry(path, radius, 0.008, 144, 24),
    uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++)
    uv.setXY(
      i,
      uv.getX(i) * path.getLength(),
      uv.getY(i) * 2 * Math.PI * radius,
    );
  return geometry;
}

/** Thin open two-stud flange. Retains the old flange's local origin/depth so
 * replay impacts keep addressing the same component coordinate frame. */
export function s85ExhaustFlangeGeometry() {
  const outline = new T.Shape();
  outline.moveTo(-0.14, -0.15);
  outline.lineTo(0.14, -0.15);
  outline.quadraticCurveTo(0.18, -0.15, 0.18, -0.11);
  outline.lineTo(0.18, 0.11);
  outline.quadraticCurveTo(0.18, 0.15, 0.14, 0.15);
  outline.lineTo(-0.14, 0.15);
  outline.quadraticCurveTo(-0.18, 0.15, -0.18, 0.11);
  outline.lineTo(-0.18, -0.11);
  outline.quadraticCurveTo(-0.18, -0.15, -0.14, -0.15);
  for (const [x, y, radius] of [
    [0, 0, 0.105],
    [-0.135, -0.105, 0.021],
    [0.135, 0.105, 0.021],
  ]) {
    const hole = new T.Path();
    hole.absarc(x, y, radius, 0, Math.PI * 2, true);
    outline.holes.push(hole);
  }
  const g = new T.ExtrudeGeometry(outline, {
    depth: 0.035,
    bevelEnabled: false,
    curveSegments: 20,
  });
  g.translate(0, 0, -0.0175);
  return g;
}

/** Append after existing IDs. Studs pass through the flange bores; the nut
 * bearing faces seat exactly on its +Z face. Dimensions are authored. */
export function addS85ExhaustFasteners(b: AssemblyBuilder, parent: T.Group) {
  const flanges = b.zones.filter(
    (z) => z.mesh.name === "S85 exhaust port flange",
  );
  const stud = new T.CylinderGeometry(0.016, 0.016, 0.1, 12);
  physicalSurfaceUV(stud);
  stud.rotateX(Math.PI / 2);
  const hex = new T.Shape(
    Array.from(
      { length: 6 },
      (_, i) =>
        new T.Vector2(
          Math.cos((i * Math.PI) / 3) * 0.032,
          Math.sin((i * Math.PI) / 3) * 0.032,
        ),
    ),
  );
  const hole = new T.Path();
  hole.absarc(0, 0, 0.017, 0, Math.PI * 2, true);
  hex.holes.push(hole);
  const nut = new T.ExtrudeGeometry(hex, {
    depth: 0.02,
    bevelEnabled: false,
    curveSegments: 12,
  });
  nut.translate(0, 0, 0.0175);
  for (let bank = 0; bank < 2; bank++) {
    const parts: T.BufferGeometry[] = [];
    for (const flange of flanges.filter(
      (z) => Math.floor(z.cylinder / 5) === bank,
    )) {
      flange.mesh.updateMatrix();
      for (const sign of [-1, 1])
        for (const source of [stud, nut]) {
          const g = source.clone();
          // Bank2 retains its old flange frame, whose +Z points into the head.
          // Rotate the nut to the accessible exhaust side without reversing
          // triangle winding or remapping saved flange-local impact points.
          if (bank === 1 && source === nut) g.rotateX(Math.PI);
          g.translate(sign * 0.135, sign * 0.105, 0);
          g.applyMatrix4(flange.mesh.matrix);
          parts.push(g.index ? g.toNonIndexed() : g);
          if (g.index) g.dispose();
        }
    }
    const geometry = mergeGeometries(parts)!;
    parts.forEach((g) => g.dispose());
    b.mesh(
      geometry,
      [0, 0, 0],
      0x7d8787,
      "exhaust",
      parent,
      "steel",
      true,
    ).name = `S85 bank ${bank + 1} exhaust flange studs and nuts`;
  }
  stud.dispose();
  nut.dispose();
}
