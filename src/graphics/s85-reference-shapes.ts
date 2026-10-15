import {
  s85Shortening,
  s85ShellX,
  s85LocalX,
  s85Bore,
  s85DeckHeight,
  s85HeadGap,
} from "./s85-layout";
import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/** Casting outline follows the factory head's scalloped port flanges and
 * narrowed end lands (BMW P0015139). Outer dimensions and shallow chambers
 * are photo-based approximations, not factory CAD or a volume calibration. */
export function s85HeadGeometry() {
  const shape = new T.Shape(),
    front = -1.93,
    rear = 1.83 - s85Shortening;
  shape.moveTo(front, -0.31);
  shape.quadraticCurveTo(front, -0.43, front + 0.12, -0.43);
  for (let c = 0; c < 5; c++) {
    const x = s85LocalX(c);
    shape.lineTo(x - 0.22, -0.43);
    shape.quadraticCurveTo(x, -0.485, x + 0.22, -0.43);
  }
  shape.lineTo(rear - 0.14, -0.43);
  shape.quadraticCurveTo(rear, -0.43, rear, -0.29);
  shape.lineTo(rear, 0.29);
  shape.quadraticCurveTo(rear, 0.43, rear - 0.14, 0.43);
  for (let c = 4; c >= 0; c--) {
    const x = s85LocalX(c);
    shape.lineTo(x + 0.22, 0.43);
    shape.quadraticCurveTo(x, 0.485, x - 0.22, 0.43);
  }
  shape.lineTo(front + 0.12, 0.43);
  shape.quadraticCurveTo(front, 0.43, front, 0.31);
  shape.closePath();
  const upperShape = shape.clone(),
    radius = s85Bore / 2;
  for (let c = 0; c < 5; c++) {
    const hole = new T.Path();
    hole.absarc(s85LocalX(c), 0, radius, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }
  const extrusion = (profile: T.Shape, depth: number, y: number) => {
    const g = new T.ExtrudeGeometry(profile, {
      depth,
      bevelEnabled: false,
      curveSegments: 32,
    });
    g.rotateX(-Math.PI / 2);
    g.translate(0, y, 0);
    return g;
  };
  const parts: T.BufferGeometry[] = [
    extrusion(shape, 0.105, s85DeckHeight),
    extrusion(upperShape, 0.155, s85DeckHeight + 0.105),
  ];
  // A closed dished roof replaces the old solid slab through the piston crown.
  // The shallow pent-roof interpretation gives a real recess visible below.
  for (let c = 0; c < 5; c++) {
    const bowl = new T.LatheGeometry(
      Array.from({ length: 17 }, (_, j) => {
        const r = (radius * j) / 16;
        return new T.Vector2(
          r,
          s85DeckHeight + 0.105 * (1 - (r / radius) ** 2),
        );
      }),
      48,
    );
    bowl.translate(s85LocalX(c), 0, 0);
    parts.push(bowl.toNonIndexed());
    bowl.dispose();
  }
  const geometry = mergeGeometries(parts)!;
  parts.forEach((g) => g.dispose());
  geometry.translate(0, s85HeadGap, 0);
  return geometry;
}

/** Two-depth wet-sump casting: shallow front oil-return shelf and deeper rear
 * reservoir, with sloped transitions rather than a rounded rectangular brick. */
export function s85SumpGeometry() {
  const s = new T.Shape(),
    rear = 1.52 - s85Shortening;
  s.moveTo(-1.88, 0.68);
  s.lineTo(rear, 0.68);
  s.lineTo(rear, 0.36);
  s.quadraticCurveTo(rear, 0.29, rear - 0.12, 0.28);
  s.lineTo(-0.55, 0.28);
  s.quadraticCurveTo(-0.72, 0.28, -0.79, 0.39);
  s.lineTo(-0.94, 0.49);
  s.lineTo(-1.76, 0.49);
  s.quadraticCurveTo(-1.88, 0.49, -1.88, 0.61);
  s.closePath();
  const g = new T.ExtrudeGeometry(s, {
    depth: 0.96,
    bevelEnabled: true,
    bevelSize: 0.018,
    bevelThickness: 0.018,
    bevelSegments: 2,
    curveSegments: 12,
  });
  g.translate(0, 0, -0.48);
  return g;
}

/** Shared plan perimeter used by the shell, its rolled seam and retaining
 * clips. In model units; positive-Z collector, mirrored by its assembly. */
export function s85CollectorPoint(u: number, v: number) {
  const front = -1.88 + 0.62 * v * v + 0.06 * Math.exp(-v * 20),
    back = 1.7 - 0.24 * v * v,
    edge = Math.exp(-u * 35) + Math.exp(-(1 - u) * 35),
    inner = 0.045 + 0.045 * edge,
    outer = 1.23 + 0.13 * Math.sin(u * Math.PI) - 0.055 * edge;
  return new T.Vector3(
    s85ShellX(front + u * (back - front)),
    0,
    inner + (outer - inner) * v,
  );
}

/** Procedural interpretation of BMW P0015115 and the factory S85 engine-bay
 * photograph. Two broad clamshells meet at a narrow straight valley seam;
 * their outer shoulders and end corners are sculpted, rather than tubular. */
export function s85AirCollectorGeometry() {
  const nx = 32,
    nz = 16,
    positions: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  for (const top of [true, false])
    for (let i = 0; i <= nx; i++)
      for (let j = 0; j <= nz; j++) {
        const u = i / nx,
          v = j / nz,
          plan = s85CollectorPoint(u, v),
          x = plan.x,
          z = plan.z;
        const dome =
            0.19 +
            0.075 * Math.sin(v * Math.PI) +
            0.045 * Math.sin(u * Math.PI) -
            0.045 * (Math.exp(-u * 45) + Math.exp(-(1 - u) * 45)) -
            0.055 * Math.pow(v, 16),
          y = top ? dome : 0.015;
        positions.push(x, y, z);
        uv.push(u * 3.58, v * 1.2);
      }
  const layer = (nx + 1) * (nz + 1);
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      const a = i * (nz + 1) + j,
        b = a + nz + 1;
      indices.push(a, b + 1, b, a, a + 1, b + 1);
      indices.push(
        a + layer,
        b + layer,
        b + 1 + layer,
        a + layer,
        b + 1 + layer,
        a + 1 + layer,
      );
    }
  const perimeter: number[] = [];
  for (let i = 0; i <= nx; i++) perimeter.push(i * (nz + 1));
  for (let j = 1; j <= nz; j++) perimeter.push(nx * (nz + 1) + j);
  for (let i = nx - 1; i >= 0; i--) perimeter.push(i * (nz + 1) + nz);
  for (let j = nz - 1; j > 0; j--) perimeter.push(j);
  let edgeLength = 0;
  for (let k = 0; k < perimeter.length; k++) {
    const a = perimeter[k],
      b = perimeter[(k + 1) % perimeter.length];
    // Duplicate the side vertices: broad dome normals must not smear across
    // the mould parting edge into the vertical lower clamshell.
    const start = positions.length / 3;
    for (const vertex of [a, b, b + layer, a + layer]) {
      positions.push(...positions.slice(vertex * 3, vertex * 3 + 3));
    }
    const nextLength =
      edgeLength +
      Math.hypot(
        positions[a * 3] - positions[b * 3],
        positions[a * 3 + 2] - positions[b * 3 + 2],
      );
    uv.push(
      edgeLength,
      positions[a * 3 + 1],
      nextLength,
      positions[b * 3 + 1],
      nextLength,
      0.015,
      edgeLength,
      0.015,
    );
    edgeLength = nextLength;
    indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

/** A low twin-cam crown with a recessed central coil strip. */
export function s85CamCoverGeometry() {
  const shape = new T.Shape();
  shape.moveTo(-0.39, -0.055);
  shape.lineTo(-0.397, 0.012);
  shape.quadraticCurveTo(-0.37, 0.093, -0.28, 0.125);
  shape.quadraticCurveTo(-0.19, 0.163, -0.13, 0.112);
  shape.lineTo(-0.08, 0.072);
  shape.lineTo(0.08, 0.072);
  shape.lineTo(0.13, 0.112);
  shape.quadraticCurveTo(0.19, 0.163, 0.28, 0.125);
  shape.quadraticCurveTo(0.37, 0.093, 0.397, 0.012);
  shape.lineTo(0.39, -0.055);
  shape.closePath();
  const g = new T.ExtrudeGeometry(shape, {
    depth: 3.64 - s85Shortening,
    steps: 1,
    bevelEnabled: true,
    bevelSize: 0.025,
    bevelThickness: 0.045,
    bevelSegments: 3,
    curveSegments: 16,
  });
  g.rotateY(Math.PI / 2);
  g.translate(-1.87, 0, 0);
  return g;
}

/** The timing chest wraps the two phaser bosses and narrows into the crank
 * drive; it is not a rectangular plate spanning the entire front of the V. */
export function s85TimingCoverGeometry() {
  const s = new T.Shape();
  s.moveTo(-0.19, 0.05);
  s.lineTo(0.19, 0.05);
  s.lineTo(0.235, 0.95);
  s.lineTo(0.36, 1.34);
  s.quadraticCurveTo(0.49, 1.4, 0.49, 1.59);
  s.quadraticCurveTo(0.49, 1.86, 0.22, 1.86);
  s.quadraticCurveTo(0.08, 1.86, 0, 1.74);
  s.quadraticCurveTo(-0.08, 1.86, -0.22, 1.86);
  s.quadraticCurveTo(-0.49, 1.86, -0.49, 1.59);
  s.quadraticCurveTo(-0.49, 1.4, -0.36, 1.34);
  s.lineTo(-0.235, 0.95);
  s.closePath();
  const face = new T.ExtrudeGeometry(s, {
    depth: 0.04,
    steps: 1,
    bevelEnabled: true,
    bevelSize: 0.018,
    bevelThickness: 0.012,
    bevelSegments: 2,
    curveSegments: 16,
  });
  const rim = s.clone(),
    cavity = new T.Path();
  // A deep, open-backed casting encloses the gears from the side as well as
  // the front. The inset leaves real wall thickness and a rear seating land.
  s.getPoints(24)
    .reverse()
    .forEach((p, i) => {
      const x = p.x * 0.94,
        y = 1 + (p.y - 1) * 0.97;
      if (i === 0) cavity.moveTo(x, y);
      else cavity.lineTo(x, y);
    });
  cavity.closePath();
  rim.holes.push(cavity);
  const walls = new T.ExtrudeGeometry(rim, {
    depth: 0.2,
    steps: 1,
    bevelEnabled: false,
    curveSegments: 16,
  });
  walls.translate(0, 0, 0.04);
  const g = mergeGeometries([face, walls])!;
  face.dispose();
  walls.dispose();
  g.rotateY(Math.PI / 2);
  g.translate(-2.12, 0, 0);
  return g;
}
