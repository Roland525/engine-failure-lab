import {
  s85Shortening,
  s85ShellX,
  s85LocalX,
  s85Bore,
  s85DeckHeight,
  s85HeadGap,
} from "./s85-layout";
import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { loftCasting } from "./manufactured-castings";
import {
  mergeGeometries,
  mergeVertices,
  toCreasedNormals,
} from "three/addons/utils/BufferGeometryUtils.js";

/** Hollow lower crankcase joins both bank feet to the bedplate. The previous
 * shallow box left a real external window around the moving rods. Keep the
 * original mesh origin so saved mesh-local hammer points remain meaningful. */
export function s85CrankcaseGeometry() {
  const from = -1.94,
    to = 1.76 - s85Shortening;
  const skirt = new T.Shape();
  skirt.moveTo(0.63, 1.11);
  skirt.quadraticCurveTo(0.65, 1.02, 0.57, 0.91);
  skirt.lineTo(0.49, 0.64);
  skirt.lineTo(0.43, 0.64);
  skirt.lineTo(0.51, 0.94);
  skirt.quadraticCurveTo(0.59, 1.02, 0.58, 1.11);
  skirt.closePath();
  const extrude = (shape: T.Shape, x: number, length: number) => {
    const geometry = new T.ExtrudeGeometry(shape, {
      depth: length,
      bevelEnabled: false,
      curveSegments: 16,
    });
    geometry.rotateY(Math.PI / 2);
    geometry.translate(x, 0, 0);
    return geometry;
  };
  const opposite = new T.Shape(
    skirt
      .getPoints(16)
      .map((p) => new T.Vector2(-p.x, p.y))
      .reverse(),
  );
  const parts: T.BufferGeometry[] = [
    extrude(skirt, from, to - from),
    extrude(opposite, from, to - from),
  ];
  // End bulkheads carry the crank seals, with real shaft apertures. They stay
  // outside the first/last bore and never fill the rotating internal volume.
  const end = new T.Shape();
  end.moveTo(-0.49, 0.64);
  end.lineTo(-0.64, 1.08);
  end.lineTo(-0.36, 1.54);
  end.quadraticCurveTo(0, 1.79, 0.36, 1.54);
  end.lineTo(0.64, 1.08);
  end.lineTo(0.49, 0.64);
  end.closePath();
  const shaft = new T.Path();
  shaft.absarc(0, 1.04, 0.115, 0, Math.PI * 2, true);
  end.holes.push(shaft);
  parts.push(extrude(end, from, 0.065), extrude(end, to - 0.065, 0.065));
  for (let i = 0; i < 6; i++)
    for (const sign of [-1, 1]) {
      const rib = new RoundedBoxGeometry(0.045, 0.17, 0.065, 1, 0.009);
      rib.translate(-1.78 + i * ((to - from - 0.32) / 5), 0.98, sign * 0.595);
      parts.push(rib);
    }
  const result = mergeGeometries(parts)!;
  parts.forEach((g) => g.dispose());
  result.translate(0.04 + s85Shortening / 2, -0.75, 0);
  return toCreasedNormals(result, Math.PI / 6);
}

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
  // Hollow open-top pan: the old solid extrusion capped the oil reservoir
  // through the lowest crank sweep. Side walls retain the original silhouette.
  const floor = new T.Shape();
  floor.moveTo(-1.88, 0.68);
  floor.lineTo(-1.88, 0.61);
  floor.quadraticCurveTo(-1.88, 0.49, -1.76, 0.49);
  floor.lineTo(-0.94, 0.49);
  floor.lineTo(-0.79, 0.39);
  floor.quadraticCurveTo(-0.72, 0.28, -0.55, 0.28);
  floor.lineTo(rear - 0.12, 0.28);
  floor.quadraticCurveTo(rear, 0.29, rear, 0.36);
  floor.lineTo(rear, 0.68);
  floor.lineTo(rear - 0.05, 0.68);
  floor.lineTo(rear - 0.05, 0.38);
  floor.quadraticCurveTo(rear - 0.05, 0.34, rear - 0.12, 0.33);
  floor.lineTo(-0.55, 0.33);
  floor.quadraticCurveTo(-0.68, 0.33, -0.75, 0.43);
  floor.lineTo(-0.91, 0.54);
  floor.lineTo(-1.74, 0.54);
  floor.quadraticCurveTo(-1.83, 0.54, -1.83, 0.61);
  floor.lineTo(-1.83, 0.68);
  floor.closePath();
  const extrude = (profile: T.Shape, depth: number, z: number) => {
    const g = new T.ExtrudeGeometry(profile, {
      depth,
      bevelEnabled: true,
      bevelSize: 0.006,
      bevelThickness: 0.006,
      bevelSegments: 2,
      curveSegments: 16,
    });
    g.translate(0, 0, z);
    return g;
  };
  const parts = [
    extrude(floor, 0.96, -0.48),
    extrude(s, 0.04, -0.48),
    extrude(s, 0.04, 0.44),
  ];
  const result = mergeGeometries(parts)!;
  parts.forEach((g) => g.dispose());
  return toCreasedNormals(result, Math.PI / 6);
}

/** Shared plan perimeter used by the shell, its rolled seam and retaining
 * clips. In model units; positive-Z collector, mirrored by its assembly. */
export function s85CollectorPoint(u: number, v: number) {
  const front = -2.1 + 0.32 * v * v + 0.06 * Math.exp(-v * 20),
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

/** Height sections traced from the broad faces/rolled shoulders in BMW
 * P0015808. These are authored proportions, not measured factory CAD. Keep
 * the mounting perimeter and local origin for existing impact coordinates. */
function collectorSection(
  t: number,
  points: readonly (readonly [number, number])[],
) {
  for (let i = 1; i < points.length; i++) {
    const [a, y0] = points[i - 1],
      [b, y1] = points[i];
    if (t <= b) {
      const f = (t - a) / (b - a);
      return T.MathUtils.lerp(y0, y1, f * f * (3 - 2 * f));
    }
  }
  return points[points.length - 1][1];
}
const collectorCrossSections = [
  [0, 0.2],
  [0.05, 0.29],
  [0.13, 0.34],
  [0.35, 0.346],
  [0.6, 0.342],
  [0.78, 0.335],
  [0.9, 0.29],
  [0.97, 0.22],
  [1, 0.15],
] as const;
const collectorEndSections = [
  [0, 0.28],
  [0.035, 0.65],
  [0.09, 0.92],
  [0.18, 1],
  [0.45, 1],
  [0.72, 1],
  [0.9, 0.95],
  [0.97, 0.65],
  [1, 0.25],
] as const;

/** Separate clamshells with a broad moulded roof, a rounded end shoulder and
 * a lower mounting seam. The old all-over sine dome inflated the entire lid. */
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
          x = top
            ? s85ShellX(-0.09) + (plan.x - s85ShellX(-0.09)) * 0.975
            : plan.x,
          z = top ? 0.68 + (plan.z - 0.68) * 0.965 : plan.z;
        const roof =
            0.1 +
            (collectorSection(v, collectorCrossSections) - 0.1) *
              collectorSection(u, collectorEndSections),
          y = top ? roof : 0.015;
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
    const nextLength =
      edgeLength +
      Math.hypot(
        positions[a * 3] - positions[b * 3],
        positions[a * 3 + 2] - positions[b * 3 + 2],
      );
    // Rolled shoulder into the unchanged lower mould-parting perimeter.
    const at = (vertex: number, level: number) => [
      positions[(level ? vertex + layer : vertex) * 3],
      level === 2 ? 0.015 : positions[vertex * 3 + 1] - (level ? 0.035 : 0),
      positions[(level ? vertex + layer : vertex) * 3 + 2],
    ];
    for (let level = 0; level < 2; level++) {
      const start = positions.length / 3;
      for (const [vertex, ring, u] of [
        [a, level, edgeLength],
        [b, level, nextLength],
        [b, level + 1, nextLength],
        [a, level + 1, edgeLength],
      ]) {
        const point = at(vertex, ring);
        positions.push(...point);
        uv.push(u, point[1]);
      }
      indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
    }
    edgeLength = nextLength;
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  const creased = toCreasedNormals(g, Math.PI / 3);
  const result = mergeVertices(creased);
  g.dispose();
  creased.dispose();
  return result;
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
  // The cover used to float 9 mm above the head deck, leaving an open band
  // over the valve springs, retainers and cam lobes. The skirt now runs down
  // past the head top (1.5194 u) and laps onto it, so the joint is closed
  // without a coplanar face. Everything above -0.055 - crown, shoulders and
  // plateau - is untouched, so the moulded ignition covers keep their seats
  // on the aluminium and the relocated loom keeps its clearance.
  shape.lineTo(0.39, -0.104);
  shape.lineTo(0.355, -0.118);
  shape.lineTo(-0.355, -0.118);
  shape.lineTo(-0.39, -0.104);
  shape.closePath();
  return loftCasting(
    shape,
    -1.87,
    1.77 - s85Shortening,
    Array.from({ length: 5 }, (_, c) => s85LocalX(c)),
    0.26,
  );
}

/** The timing chest wraps the two phaser bosses and narrows into the crank
 * drive; it is not a rectangular plate spanning the entire front of the V. */
function timingCoverOutline() {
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
  return s;
}

export function s85TimingCoverGeometry() {
  const s = timingCoverOutline(),
    profile = s.clone();
  // Blind cast relief between the stiff fastener/oil-gallery lands. The old
  // constant-depth plate made the whole chain enclosure read as a flat panel.
  // Photo-based sculpting, not measured BMW pocket dimensions.
  const pocket = new T.Shape();
  pocket.moveTo(-0.1, 0.3);
  pocket.quadraticCurveTo(-0.12, 0.35, -0.11, 0.48);
  pocket.lineTo(-0.1, 1.08);
  pocket.quadraticCurveTo(-0.09, 1.2, 0, 1.34);
  pocket.quadraticCurveTo(0.09, 1.2, 0.1, 1.08);
  pocket.lineTo(0.11, 0.48);
  pocket.quadraticCurveTo(0.12, 0.35, 0.1, 0.3);
  pocket.closePath();
  const hole = new T.Path(pocket.getPoints(20).reverse());
  profile.holes.push(hole);
  const face = new T.ExtrudeGeometry(profile, {
    depth: 0.04,
    steps: 1,
    bevelEnabled: true,
    bevelSize: 0.018,
    bevelThickness: 0.012,
    bevelSegments: 2,
    curveSegments: 16,
  });
  const floor = new T.ExtrudeGeometry(pocket, {
    depth: 0.012,
    bevelEnabled: false,
    curveSegments: 20,
  });
  floor.translate(0, 0, 0.028);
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
  const g = mergeGeometries([face, walls, floor])!;
  face.dispose();
  walls.dispose();
  floor.dispose();
  g.rotateY(Math.PI / 2);
  g.translate(-2.12, 0, 0);
  return toCreasedNormals(g, Math.PI / 6);
}

/** Flat cast mounting land, seated in the actual perimeter. A round spline
 * floating ahead of the chest looked like a wire rather than an alloy flange. */
export function s85TimingCoverLandGeometry() {
  const s = timingCoverOutline();
  const inner = new T.Path(
    s
      .getPoints(24)
      .reverse()
      .map((p) => new T.Vector2(p.x * 0.93, 1 + (p.y - 1) * 0.97)),
  );
  s.holes.push(inner);
  const geometry = new T.ExtrudeGeometry(s, {
    depth: 0.021,
    bevelEnabled: true,
    bevelSize: 0.003,
    bevelThickness: 0.002,
    bevelSegments: 2,
    curveSegments: 16,
  });
  geometry.rotateY(Math.PI / 2);
  geometry.translate(-2.14, 0, 0);
  return toCreasedNormals(geometry, Math.PI / 5);
}
