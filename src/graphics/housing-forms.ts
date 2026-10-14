import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/** A flattened cast reservoir with a sloping outboard wall and circular throttle
 * neck. All rings carry physical UVs; the return is a real hollow casting. */
export function shapedPlenumGeometry() {
  const section = new T.Shape();
  section.moveTo(-0.19, 0.135);
  section.quadraticCurveTo(-0.23, 0.13, -0.23, 0.075);
  section.lineTo(-0.21, -0.23);
  section.quadraticCurveTo(-0.2, -0.305, -0.13, -0.32);
  section.lineTo(0.12, -0.255);
  section.quadraticCurveTo(0.21, -0.23, 0.21, -0.16);
  section.lineTo(0.21, 0.045);
  section.quadraticCurveTo(0.21, 0.135, 0.12, 0.135);
  section.closePath();
  const contour = section.getSpacedPoints(48);
  // The first/last ring closes the blind end; the throttle end remains open.
  const rows = [
    [-1.64, 0, 0],
    [-1.61, 0.42, 0],
    [-1.55, 0.84, 0],
    [-1.43, 1, 0],
    [-1.2, 1, 0],
    [-0.8, 1, 0],
    [-0.4, 1, 0],
    [0, 1, 0],
    [0.4, 1, 0],
    [0.8, 1, 0],
    [1.17, 0.99, 0],
    [1.31, 0.94, 0.12],
    [1.43, 0.88, 0.5],
    [1.54, 1, 1],
    [1.6, 1, 1],
    [1.6, 0.79, 1],
    [1.54, 0.79, 1],
    [1.43, 0.75, 0.5],
    [1.31, 0.81, 0.12],
    [1.17, 0.86, 0],
    [0.8, 0.87, 0],
    [0.4, 0.87, 0],
    [0, 0.87, 0],
    [-0.4, 0.87, 0],
    [-0.8, 0.87, 0],
    [-1.2, 0.87, 0],
    [-1.43, 0.87, 0],
    [-1.52, 0.71, 0],
    [-1.58, 0, 0],
  ];
  const positions: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  rows.forEach(([x, scale, neck], row) => {
    // The four inlet shoulders subtly swell the upper inner wall; the large
    // outer face stays broad enough to show local hammer deformation clearly.
    const shoulder = Math.exp(
      -Math.pow(Math.sin(((x + 1.36) / 0.84) * Math.PI) * 2.2, 2),
    );
    contour.forEach((point, j) => {
      const radial = Math.max(1e-6, point.length());
      const y = T.MathUtils.lerp(
        point.x * scale,
        (point.x / radial) * 0.145 * scale,
        neck,
      );
      const z = T.MathUtils.lerp(
        point.y * scale,
        (point.y / radial) * 0.145 * scale,
        neck,
      );
      positions.push(
        x,
        y + shoulder * 0.018 * (1 - neck) * Math.max(0, y / 0.21),
        z,
      );
      uv.push(x, (j / 48) * 1.48);
      if (row < rows.length - 1 && j < 48) {
        const k = row * 49 + j;
        // The Y/Z contour runs clockwise around +X. Its outer traversal must
        // face away from the reservoir, and the return traversal into its bore.
        indices.push(k, k + 1, k + 49, k + 1, k + 50, k + 49);
      }
    });
  });
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  // Duplicate UV seam vertices share the physical surface normal.
  const normal = g.getAttribute("normal");
  for (let row = 0; row < rows.length; row++) {
    const first = row * 49,
      last = first + 48;
    const n = new T.Vector3()
      .fromBufferAttribute(normal, first)
      .add(new T.Vector3().fromBufferAttribute(normal, last))
      .normalize();
    normal.setXYZ(first, n.x, n.y, n.z);
    normal.setXYZ(last, n.x, n.y, n.z);
  }
  return g;
}

export function shapedIntakeRunnerGeometry(x: number) {
  const curve = new T.CatmullRomCurve3([
    new T.Vector3(x, 2.39, -0.74),
    new T.Vector3(x, 2.435, -0.88),
    new T.Vector3(x, 2.445, -1.02),
    new T.Vector3(x, 2.355, -1.22),
    new T.Vector3(x, 2.12, -1.27),
  ]);
  const g = new T.TubeGeometry(curve, 40, 0.106, 24, false);
  const p = g.getAttribute("position"),
    uv = g.getAttribute("uv");
  for (let i = 0; i < p.count; i++) {
    const t = Math.floor(i / 25) / 40,
      c = curve.getPointAt(t);
    const v = new T.Vector3().fromBufferAttribute(p, i).sub(c);
    const flare = 1 + 0.22 * T.MathUtils.smoothstep(t, 0.62, 0.92);
    v.x *= 1.1 * flare;
    v.y *= flare;
    v.z *= flare;
    v.add(c);
    p.setXYZ(i, v.x, v.y, v.z);
    uv.setXY(i, t * curve.getLength(), ((i % 25) / 24) * 0.69);
  }
  g.computeVertexNormals();
  return g;
}

function axialRing(points: number[][]) {
  const g = new T.LatheGeometry(
    points.map(([r, x]) => new T.Vector2(r, x)),
    48,
  );
  g.rotateZ(-Math.PI / 2);
  return g;
}

/** Open cast endframes, rather than dark decals on a capped cylinder. */
export function ventilatedAlternatorBody() {
  const parts: T.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    for (const profile of [
      [
        [0.22, 0.065],
        [0.26, 0.065],
        [0.267, 0.085],
        [0.26, 0.095],
        [0.23, 0.095],
        [0.22, 0.065],
      ],
      [
        [0.228, 0.183],
        [0.25, 0.183],
        [0.252, 0.195],
        [0.239, 0.21],
        [0.214, 0.21],
        [0.228, 0.183],
      ],
    ]) {
      const ring = axialRing(profile);
      ring.scale(side, 1, 1);
      if (side < 0) {
        // Mirroring coordinates also reverses winding; keep both cast endframes
        // outward-facing without relying on a double-sided material.
        const index = ring.getIndex()!;
        for (let i = 0; i < index.count; i += 3) {
          const a = index.getX(i + 1);
          index.setX(i + 1, index.getX(i + 2));
          index.setX(i + 2, a);
        }
      }
      parts.push(ring);
    }
    for (let j = 0; j < 12; j++) {
      const a = (j / 12) * Math.PI * 2;
      const rib = new T.BoxGeometry(0.123, 0.042, 0.027);
      rib.translate(side * 0.145, 0.242, 0);
      rib.rotateX(a);
      parts.push(rib);
    }
  }
  const stator = axialRing([
    [0.225, -0.064],
    [0.25, -0.064],
    [0.25, 0.064],
    [0.225, 0.064],
    [0.225, -0.064],
  ]);
  parts.push(stator);
  const nonIndexed = parts.map((g) => (g.index ? g.toNonIndexed() : g));
  const merged = mergeGeometries(nonIndexed)!;
  nonIndexed.forEach((g, i) => {
    if (g !== parts[i]) g.dispose();
  });
  parts.forEach((g) => g.dispose());
  return merged;
}

export function alternatorEndFrame() {
  const face = new T.Shape();
  face.absarc(0, 0, 0.238, 0, Math.PI * 2, false);
  const hub = new T.Path();
  hub.absarc(0, 0, 0.057, 0, Math.PI * 2, true);
  face.holes.push(hub);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.025,
      end = a + 0.35;
    const hole = new T.Path();
    hole.moveTo(Math.cos(a) * 0.1, Math.sin(a) * 0.1);
    // These arcs span only twenty degrees; four segments keep the aperture
    // smooth without inheriting the full circular rim's tessellation budget.
    for (let j = 1; j <= 4; j++) {
      const angle = T.MathUtils.lerp(a, end, j / 4);
      hole.lineTo(Math.cos(angle) * 0.1, Math.sin(angle) * 0.1);
    }
    hole.lineTo(Math.cos(end) * 0.207, Math.sin(end) * 0.207);
    for (let j = 1; j <= 4; j++) {
      const angle = T.MathUtils.lerp(end, a, j / 4);
      hole.lineTo(Math.cos(angle) * 0.207, Math.sin(angle) * 0.207);
    }
    hole.closePath();
    face.holes.push(hole);
  }
  const g = new T.ExtrudeGeometry(face, {
    depth: 0.024,
    bevelEnabled: true,
    bevelSize: 0.003,
    bevelThickness: 0.003,
    bevelSegments: 2,
    curveSegments: 24,
  });
  g.translate(0, 0, -0.012);
  g.rotateY(Math.PI / 2);
  return g;
}
