import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { AssemblyBuilder } from "./geometry";

// Authored test-cell connections, not the E60 underfloor exhaust.
const start = new T.Vector3(3.4, 0.84, 1.18);
const fixed = new T.Vector3(3.6, 0.66, 1.18);
const axis = fixed.clone().sub(start).normalize();
const frame = new T.Matrix4()
  .makeBasis(new T.Vector3(axis.y, -axis.x, 0), axis, new T.Vector3(0, 0, 1))
  .setPosition(start);
const outlet = new T.Vector3(0, 0.12, 0).applyMatrix4(frame);

export function s85BenchInlet(bank: number) {
  return start.clone().add(new T.Vector3(0, 0, bank === 1 ? 0.13 : -0.13));
}
export function s85BenchTail(
  bank: number,
  from: T.Vector3,
  tangent: T.Vector3,
) {
  const end = s85BenchInlet(bank);
  return bank === 1
    ? [
        from,
        from.clone().addScaledVector(tangent, 0.16),
        end.clone().addScaledVector(axis, -0.16),
        end,
      ]
    : [
        from,
        from.clone().addScaledVector(tangent, 0.15),
        new T.Vector3(3.2, 0.39, -1.52),
        new T.Vector3(3.2, 0.39, -0.9),
        new T.Vector3(3.18, 0.39, 0),
        new T.Vector3(2.6, 0.39, 0.7),
        new T.Vector3(2.6, 0.92, 0.85),
        new T.Vector3(2.95, 0.885, 0.96),
        end.clone().addScaledVector(axis, -0.12),
        end,
      ];
}

function capsule(radius: number, separation: number) {
  const points: T.Vector2[] = [];
  for (const half of [0, 1])
    for (let i = 0; i <= 24; i++) {
      const angle = (half + i / 24) * Math.PI;
      points.push(
        new T.Vector2(
          radius * Math.cos(angle),
          radius * Math.sin(angle) + (half ? -separation : separation),
        ),
      );
    }
  return points;
}

/** Hollow capsule-to-round collector with a two-bore inlet plate. */
function mergeGeometry() {
  const positions: number[] = [],
    indices: number[] = [];
  const profiles = [
    [0, 0.112, 0.13],
    [0.025, 0.112, 0.13],
    [0.12, 0.104, 0],
  ];
  const width = 50;
  for (const inner of [false, true])
    for (const [row, [u, r, sep]] of profiles.entries())
      for (const p of capsule(r - (inner ? 0.008 : 0), sep))
        positions.push(p.x, !inner && row === 0 ? -0.008 : u, p.y);
  const p = (i: number) => new T.Vector3().fromArray(positions, i * 3);
  const tri = (a: number, b: number, c: number) => {
    if (
      p(b)
        .sub(p(a))
        .cross(p(c).sub(p(a)))
        .lengthSq() > 1e-18
    )
      indices.push(a, b, c);
  };
  for (const inner of [0, 1])
    for (let row = 0; row < 2; row++)
      for (let j = 0; j < width; j++) {
        const a = (inner * 3 + row) * width + j,
          b = (inner * 3 + row) * width + ((j + 1) % width),
          c = b + width,
          d = a + width;
        if (inner) {
          tri(a, c, b);
          tri(a, d, c);
        } else {
          tri(a, b, c);
          tri(a, c, d);
        }
      }
  for (let j = 0; j < width; j++) {
    const a = 2 * width + j,
      b = 2 * width + ((j + 1) % width);
    tri(a, b, b + 3 * width);
    tri(a, b + 3 * width, a + 3 * width);
  }
  const shell = new T.BufferGeometry();
  shell.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  for (let i = 0; i < indices.length; i += 3)
    [indices[i + 1], indices[i + 2]] = [indices[i + 2], indices[i + 1]];
  shell.setIndex(indices);
  shell.computeVertexNormals();
  const uv: number[] = [];
  for (const inner of [false, true])
    for (const [u, r, sep] of profiles) {
      const loop = capsule(r - (inner ? 0.008 : 0), sep);
      let distance = 0;
      for (let i = 0; i < loop.length; i++) {
        if (i) distance += loop[i].distanceTo(loop[i - 1]);
        uv.push(distance, u);
      }
    }
  shell.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  const plates: T.BufferGeometry[] = [];
  for (const front of [true, false]) {
    const shape = new T.Shape(capsule(front ? 0.112 : 0.104, 0.13));
    for (const sign of [-1, 1]) {
      // Exact closed polygon shares all48 bore-wall vertices. An arc's
      // near-duplicate2π endpoint can leave zero-area Earcut triangles.
      const hole = new T.Path(
        Array.from(
          { length: 48 },
          (_, i) =>
            new T.Vector2(
              0.096 * Math.cos((i * Math.PI) / 24),
              sign * 0.13 + 0.096 * Math.sin((i * Math.PI) / 24),
            ),
        ),
      );
      hole.closePath();
      shape.holes.push(hole);
    }
    const plate = new T.ShapeGeometry(shape, 24);
    plate.rotateX(Math.PI / 2);
    if (front) plate.translate(0, -0.008, 0);
    else {
      const index = plate.index!;
      for (let i = 0; i < index.count; i += 3) {
        const a = index.getX(i + 1);
        index.setX(i + 1, index.getX(i + 2));
        index.setX(i + 2, a);
      }
      plate.computeVertexNormals();
    }
    plates.push(plate.toNonIndexed());
    plate.dispose();
  }
  for (const sign of [-1, 1]) {
    const bore = new T.CylinderGeometry(0.096, 0.096, 0.008, 48, 1, true);
    const index = bore.index!;
    for (let i = 0; i < index.count; i += 3) {
      const a = index.getX(i + 1);
      index.setX(i + 1, index.getX(i + 2));
      index.setX(i + 2, a);
    }
    bore.computeVertexNormals();
    bore.translate(0, -0.004, sign * 0.13);
    plates.push(bore.toNonIndexed());
    bore.dispose();
  }
  const flat = shell.toNonIndexed();
  const merged = mergeGeometries([flat, ...plates])!;
  shell.dispose();
  flat.dispose();
  plates.forEach((p) => p.dispose());
  return merged;
}

function bellowsGeometry() {
  const length = outlet.distanceTo(fixed),
    outer: T.Vector2[] = [],
    inner: T.Vector2[] = [];
  for (let i = 0; i <= 64; i++) {
    const u = i / 64;
    const ripple =
      u < 0.1 || u > 0.9
        ? 0
        : 0.014 * Math.sin(((u - 0.1) / 0.8) * Math.PI * 8) ** 2;
    outer.push(new T.Vector2(0.104 + ripple, u * length));
    inner.push(new T.Vector2(0.098 + ripple, u * length));
  }
  const g = new T.LatheGeometry([...outer, ...inner.reverse(), outer[0]], 32);
  g.applyMatrix4(
    new T.Matrix4().compose(
      outlet,
      new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), axis),
      new T.Vector3(1, 1, 1),
    ),
  );
  return g;
}

/** Matrix animation retains old parent/rest transforms and local wound frames. */
export class S85ExhaustMotion {
  private moving: { mesh: T.Mesh; rest: T.Matrix4 }[] = [];
  private flex: T.Mesh;
  private inverseFlexFrame: T.Matrix4;
  private point = new T.Vector3();
  private delta = new T.Vector3();
  private quaternion = new T.Quaternion();
  private scale = new T.Vector3(1, 1, 1);
  private pose = new T.Matrix4();
  constructor(
    b: AssemblyBuilder,
    private powertrain: T.Group,
  ) {
    const merge = b.mesh(
      mergeGeometry(),
      start.toArray(),
      0x838b88,
      "exhaust",
      powertrain,
      "steel",
      true,
    );
    merge.quaternion.setFromRotationMatrix(frame);
    merge.name = "S85 bench two-inlet exhaust merge";
    for (const bank of [1, 2]) {
      const name = `S85 bank ${bank} five-into-one collector`;
      const pipe = b.root.getObjectByName(name) as T.Mesh;
      pipe.userData.connection.to = {
        component: merge.name,
        point: s85BenchInlet(bank).toArray(),
      };
      this.bind(pipe);
      b.root.traverse((o) => {
        if (!(o instanceof T.Mesh) || o.userData.connectionPipe !== name)
          return;
        if (o.userData.connectionEnd === 1)
          this.reseat(o, s85BenchInlet(bank), axis);
        this.bind(o);
      });
    }
    this.flex = b.root.getObjectByName(
      "Downpipe into supported silencer",
    ) as T.Mesh;
    this.flex.geometry.dispose();
    this.flex.geometry = bellowsGeometry();
    this.flex.userData.connection.from = {
      component: merge.name,
      point: outlet.toArray(),
    };
    this.flex.userData.connection.to.point = fixed.toArray();
    this.flex.updateMatrix();
    this.flex.matrixAutoUpdate = false;
    const rest = new T.Matrix4().compose(
      outlet,
      new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), axis),
      new T.Vector3(1, outlet.distanceTo(fixed), 1),
    );
    this.inverseFlexFrame = rest.invert();
    b.root.traverse((o) => {
      if (
        !(o instanceof T.Mesh) ||
        o.userData.connectionPipe !== this.flex.name
      )
        return;
      const first = o.userData.connectionEnd === 0;
      this.reseat(o, first ? outlet : fixed, axis);
      if (first) this.bind(o);
    });
    this.update();
  }
  private bind(mesh: T.Mesh) {
    mesh.updateMatrix();
    mesh.matrixAutoUpdate = false;
    this.moving.push({ mesh, rest: mesh.matrix.clone() });
  }
  private reseat(mesh: T.Mesh, at: T.Vector3, direction: T.Vector3) {
    mesh.updateMatrix();
    const geometry = mesh.name.includes("socket")
      ? new T.LatheGeometry(
          [
            [0.104, -0.025],
            [0.118, -0.025],
            [0.118, 0.025],
            [0.104, 0.025],
            [0.104, -0.025],
          ].map((p) => new T.Vector2(p[0], p[1])),
          32,
        )
      : new T.TorusGeometry(0.108, 0.006, 8, 32);
    geometry
      .applyMatrix4(
        new T.Matrix4().compose(
          at,
          new T.Quaternion().setFromUnitVectors(
            new T.Vector3(
              0,
              mesh.name.includes("socket") ? 1 : 0,
              mesh.name.includes("socket") ? 0 : 1,
            ),
            direction,
          ),
          new T.Vector3(1, 1, 1),
        ),
      )
      .applyMatrix4(mesh.matrix.clone().invert());
    const old = mesh.geometry;
    mesh.geometry = geometry;
    let shared = false;
    mesh.parent!.traverse((o) => {
      if (o !== mesh && o instanceof T.Mesh && o.geometry === old)
        shared = true;
    });
    if (!shared) old.dispose();
  }
  update() {
    this.powertrain.updateMatrix();
    for (const { mesh, rest } of this.moving) {
      mesh.matrix.multiplyMatrices(this.powertrain.matrix, rest);
      mesh.matrixWorldNeedsUpdate = true;
    }
    this.point.copy(outlet).applyMatrix4(this.powertrain.matrix);
    this.delta.copy(fixed).sub(this.point);
    this.scale.y = this.delta.length();
    this.quaternion.setFromUnitVectors(
      new T.Vector3(0, 1, 0),
      this.delta.normalize(),
    );
    this.pose.compose(this.point, this.quaternion, this.scale);
    this.flex.matrix.multiplyMatrices(this.pose, this.inverseFlexFrame);
    this.flex.matrixWorldNeedsUpdate = true;
  }
}
