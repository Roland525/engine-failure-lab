import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/** Closed rubber wall with an open bore. Centreline and origin match the old
 * pipe, including its connection/impact metadata. Built once, never per frame. */
export class S85BellowsGeometry extends T.BufferGeometry {
  readonly parameters;
  constructor(
    path: T.Curve<T.Vector3>,
    radius = 0.16,
    wall = 0.014,
    amplitude = 0.012,
    ridges = 9,
    steps = 96,
    sides = 24,
  ) {
    super();
    this.parameters = {
      path,
      radius,
      tubularSegments: steps,
      radialSegments: sides,
      closed: false,
    };
    const frames = path.computeFrenetFrames(steps, false),
      length = path.getLength();
    const positions: number[] = [],
      uv: number[] = [],
      indices: number[] = [];
    const point = new T.Vector3(),
      direction = new T.Vector3();
    const stride = sides + 1,
      layer = (steps + 1) * stride;
    const radiusAt = (t: number) => {
      const wave = T.MathUtils.clamp((t - 0.15) / 0.7, 0, 1);
      return (
        radius +
        amplitude * (0.5 - 0.5 * Math.cos(wave * ridges * Math.PI * 2)) ** 3
      );
    };
    for (const inner of [false, true])
      for (let i = 0; i <= steps; i++) {
        const t = i / steps,
          r = radiusAt(t) - (inner ? wall : 0);
        path.getPointAt(t, point);
        for (let j = 0; j <= sides; j++) {
          const theta = (j / sides) * Math.PI * 2;
          direction
            .copy(frames.normals[i])
            .multiplyScalar(Math.cos(theta))
            .addScaledVector(frames.binormals[i], Math.sin(theta));
          positions.push(
            point.x + direction.x * r,
            point.y + direction.y * r,
            point.z + direction.z * r,
          );
          uv.push(t * length, (j / sides) * Math.PI * 2 * radius);
        }
      }
    for (let i = 0; i < steps; i++)
      for (let j = 0; j < sides; j++) {
        const a = i * stride + j,
          b = a + 1,
          c = a + stride,
          d = c + 1;
        indices.push(
          a,
          b,
          c,
          b,
          d,
          c,
          a + layer,
          c + layer,
          b + layer,
          b + layer,
          c + layer,
          d + layer,
        );
      }
    // Annular end faces duplicate their vertices so the square mouth edge stays crisp.
    for (const end of [0, steps]) {
      const offset = positions.length / 3;
      for (const row of [end * stride, end * stride + layer])
        for (let j = 0; j <= sides; j++) {
          const a = (row + j) * 3;
          positions.push(positions[a], positions[a + 1], positions[a + 2]);
          uv.push((j / sides) * Math.PI * 2 * radius, row >= layer ? wall : 0);
        }
      for (let j = 0; j < sides; j++) {
        const a = offset + j,
          b = a + 1,
          c = a + stride,
          d = c + 1;
        if (end === 0) indices.push(a, c, b, b, c, d);
        else indices.push(a, b, c, b, d, c);
      }
    }
    this.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
    this.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    this.setIndex(indices);
    this.computeVertexNormals();
    const n = this.attributes.normal;
    for (const start of [0, layer])
      for (let i = 0; i <= steps; i++) {
        const a = start + i * stride,
          b = a + sides;
        direction
          .fromBufferAttribute(n, a)
          .add(new T.Vector3().fromBufferAttribute(n, b))
          .normalize();
        n.setXYZ(a, direction.x, direction.y, direction.z);
        n.setXYZ(b, direction.x, direction.y, direction.z);
      }
  }
}

/** Local Y remains the original neck/throttle axis for saved wounds. */
export function s85IntakeNeckGeometry(throttle = false) {
  const points: [number, number][] = throttle
    ? [
        [0.106, -0.09],
        [0.115, -0.09],
        [0.115, 0.045],
        [0.126, 0.076],
        [0.126, 0.09],
        [0.116, 0.09],
        [0.106, 0.045],
        [0.106, -0.09],
      ]
    : [
        [0.148, -0.15],
        [0.17, -0.15],
        [0.173, -0.132],
        [0.17, -0.115],
        [0.17, 0.115],
        [0.173, 0.132],
        [0.17, 0.15],
        [0.148, 0.15],
        [0.148, -0.15],
      ];
  const g = new T.LatheGeometry(
    points.map((p) => new T.Vector2(...p)),
    40,
  );
  return g;
}

export function s85ThrottlePlateGeometry() {
  const plate = new T.CylinderGeometry(0.104, 0.104, 0.008, 32);
  const shaft = new T.CylinderGeometry(0.009, 0.009, 0.252, 12);
  shaft.rotateX(Math.PI / 2);
  const parts = [plate.toNonIndexed(), shaft.toNonIndexed()];
  plate.dispose();
  shaft.dispose();
  const g = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  return g;
}

/** A flat metal band around a rubber cuff, with genuine inside wall. */
export function s85IntakeClampGeometry() {
  return new T.LatheGeometry(
    [
      [0.1605, -0.014],
      [0.1645, -0.014],
      [0.1645, 0.014],
      [0.1605, 0.014],
      [0.1605, -0.014],
    ].map((p) => new T.Vector2(...(p as [number, number]))),
    32,
  );
}
