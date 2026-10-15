import * as T from "three";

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
          x = -1.88 + u * 3.58 + (1 - u) * 0.62 * v * v - u * 0.24 * v * v;
        const inner = 0.045,
          outer = 1.23 + 0.13 * Math.sin(u * Math.PI),
          z = inner + (outer - inner) * v;
        const dome =
            0.19 +
            0.075 * Math.sin(v * Math.PI) +
            0.045 * Math.sin(u * Math.PI),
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
  for (let k = 0; k < perimeter.length; k++) {
    const a = perimeter[k],
      b = perimeter[(k + 1) % perimeter.length];
    indices.push(a, b, b + layer, a, b + layer, a + layer);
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
  const contour = [
    [-0.39, -0.055],
    [-0.4, 0.015],
    [-0.34, 0.09],
    [-0.24, 0.14],
    [-0.13, 0.12],
    [-0.08, 0.072],
    [0.08, 0.072],
    [0.13, 0.12],
    [0.24, 0.14],
    [0.34, 0.09],
    [0.4, 0.015],
    [0.39, -0.055],
  ];
  const shape = new T.Shape();
  contour.forEach(([z, y], i) => (i ? shape.lineTo(z, y) : shape.moveTo(z, y)));
  shape.closePath();
  const g = new T.ExtrudeGeometry(shape, {
    depth: 3.64,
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
  s.lineTo(0.36, 1.4);
  s.quadraticCurveTo(0.43, 1.62, 0.26, 1.76);
  s.quadraticCurveTo(0.15, 1.82, 0, 1.69);
  s.quadraticCurveTo(-0.15, 1.82, -0.26, 1.76);
  s.quadraticCurveTo(-0.43, 1.62, -0.36, 1.4);
  s.lineTo(-0.235, 0.95);
  s.closePath();
  const g = new T.ExtrudeGeometry(s, {
    depth: 0.085,
    steps: 1,
    bevelEnabled: true,
    bevelSize: 0.018,
    bevelThickness: 0.012,
    bevelSegments: 2,
    curveSegments: 16,
  });
  g.rotateY(Math.PI / 2);
  g.translate(-2.12, 0, 0);
  return g;
}
