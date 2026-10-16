import * as T from "three";

/** Audi SSP437: 84.5 × 89, 90 cylinder centres, 153 rods and 18.5 bank
 * stagger, all in mm. Only these mechanism dimensions are factory sourced;
 * compression height, casting margins, rotor diameter/length are authored. */
export const audiMm = (mm: number) => (mm / 84.5) * 0.56;
export const audiBore = audiMm(84.5);
export const audiPitch = audiMm(90);
export const audiRodLength = audiMm(153);
export const audiThrow = audiMm(89) / 2;
export const audiBankStagger = audiMm(18.5);
export const audiCompressionHeight = 0.17;
export const audiDeck = audiThrow + audiRodLength + audiCompressionHeight;
export const audiStationX = (station: number) => -0.69 + station * audiPitch;
export const audiLocalX = (c: number) => audiStationX(c % 3);
export const audiCylinderX = (c: number) =>
  audiLocalX(c) + (c >= 3 ? audiBankStagger : 0);
export const audiBankAngle = (c: number) =>
  c < 3 ? Math.PI / 4 : -Math.PI / 4;
export const audiFiringAngles = [0, 480, 240, 120, 600, 360].map(
  (d) => (d * Math.PI) / 180,
);
export const audiPinHeight = (phase: number) => {
  const z = audiThrow * Math.sin(phase);
  return audiThrow * Math.cos(phase) + Math.sqrt(audiRodLength ** 2 - z ** 2);
};
export const audiCylinderPoint = (c: number, height = 1.13) =>
  new T.Vector3(
    audiCylinderX(c),
    1.04 + height * Math.cos(audiBankAngle(c)),
    height * Math.sin(audiBankAngle(c)),
  );
export const audiRotorLength = 1.36;
export const audiRotorSpacing = 0.268;
export const audiRotorTwist = (160 * Math.PI) / 180;
/** Four-lobe smooth authored profile; matched opposite helicity/phase maintains
 * a positive clearance. It is an illustration, not an Eaton conjugate CAD. */
export const audiRotorRadius = (angle: number) =>
  0.125 + 0.055 * Math.cos(4 * angle);
export const audiRotorPhase = (x: number, side: number) =>
  (side ? -1 : 1) * audiRotorTwist * (x / audiRotorLength + 0.5);
export function audiRotorGeometry(side: number) {
  const positions: number[] = [],
    uv: number[] = [],
    index: number[] = [];
  const rows = 56,
    sides = 96;
  for (let i = 0; i <= rows; i++) {
    const x = (i / rows - 0.5) * audiRotorLength;
    for (let j = 0; j <= sides; j++) {
      const theta = (j / sides) * Math.PI * 2,
        r = audiRotorRadius(theta),
        a = theta + audiRotorPhase(x, side);
      positions.push(x, Math.cos(a) * r, Math.sin(a) * r);
      uv.push((i / rows) * audiRotorLength, (j / sides) * Math.PI * 0.25);
      if (i < rows && j < sides) {
        const k = i * (sides + 1) + j;
        index.push(k, k + sides + 2, k + sides + 1, k, k + 1, k + sides + 2);
      }
    }
  }
  // Cap fan uses existing end rings, sharing normals only on the helical skin.
  for (const end of [0, rows]) {
    const centre = positions.length / 3;
    positions.push((end / rows - 0.5) * audiRotorLength, 0, 0);
    uv.push(0, 0);
    for (let j = 0; j < sides; j++) {
      const k = end * (sides + 1) + j;
      if (end === 0) index.push(centre, k + 1, k);
      else index.push(centre, k, k + 1);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** A closed rectangular multi-rib belt section, with its real width along X.
 * Centreline lives outside both pulley radii; no round rubber rope. */
export function audiBeltGeometry(points: [number, number, number][]) {
  const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
  const positions: number[] = [],
    uv: number[] = [],
    indices: number[] = [],
    steps = 160;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps,
      p = curve.getPointAt(t),
      tangent = curve.getTangentAt(t),
      radial = new T.Vector3(0, -tangent.z, tangent.y).normalize();
    for (const [axial, depth] of [
      [-0.034, -0.004],
      [0.034, -0.004],
      [0.034, 0.004],
      [-0.034, 0.004],
    ]) {
      const v = p.clone().addScaledVector(radial, depth);
      v.x += axial;
      positions.push(v.x, v.y, v.z);
      uv.push(t * curve.getLength(), axial + 0.034);
    }
    if (i < steps)
      for (let j = 0; j < 4; j++) {
        const a = i * 4 + j,
          b = i * 4 + ((j + 1) % 4);
        indices.push(a, b, b + 4, a, b + 4, a + 4);
      }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
