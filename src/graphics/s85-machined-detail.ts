import { s85Pulleys } from "./s85-accessory-drive";
import { S85BellowsGeometry } from "./s85-intake-detail";
import { s85LocalX, s85WorldX, s85ShellX } from "./s85-layout";
import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import {
  AssemblyBuilder,
  type Finish,
  type Point,
  type ZoneName,
} from "./geometry";
import { s85CollectorPoint } from "./s85-reference-shapes";
import { physicalSurfaceUV } from "./surface-uv";

/** Small fixed features share a draw call by finish and assembly. They follow
 * their real shell in exploded/X-Ray views and do not add a second damage rig. */
class DetailBatch {
  private parts = new Map<
    string,
    { color: number; finish: Finish; parts: T.BufferGeometry[] }
  >();
  constructor(
    private b: AssemblyBuilder,
    private parent: T.Object3D,
    private zone: ZoneName,
    private name: string,
  ) {}
  add(
    g: T.BufferGeometry,
    color: number,
    finish: Finish,
    p: Point = [0, 0, 0],
    rotation: Point = [0, 0, 0],
  ) {
    physicalSurfaceUV(g);
    g.rotateX(rotation[0]);
    g.rotateY(rotation[1]);
    g.rotateZ(rotation[2]);
    g.translate(...p);
    // Stock box, cylinder and tube geometries have different index layouts.
    const part = g.index ? g.toNonIndexed() : g;
    if (part !== g) g.dispose();
    const key = `${color}:${finish}`;
    if (!this.parts.has(key)) this.parts.set(key, { color, finish, parts: [] });
    this.parts.get(key)!.parts.push(part);
  }
  box(
    size: Point,
    p: Point,
    color: number,
    finish: Finish,
    rotation: Point = [0, 0, 0],
  ) {
    this.add(
      new RoundedBoxGeometry(
        ...size,
        1,
        Math.min(0.008, ...size.map((n) => n / 4)),
      ),
      color,
      finish,
      p,
      rotation,
    );
  }
  cylinder(
    r: number,
    h: number,
    p: Point,
    color: number,
    finish: Finish,
    rotation: Point = [0, 0, 0],
    sides = 24,
  ) {
    this.add(
      new T.CylinderGeometry(r, r, h, sides),
      color,
      finish,
      p,
      rotation,
    );
  }
  tube(points: Point[], radius: number, color: number, finish: Finish) {
    const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
    const g = new T.TubeGeometry(
        path,
        Math.max(8, Math.min(128, points.length * 2)),
        radius,
        8,
        false,
      ),
      uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++)
      uv.setXY(
        i,
        uv.getX(i) * path.getLength(),
        uv.getY(i) * Math.PI * 2 * radius,
      );
    this.add(g, color, finish);
  }
  flush() {
    for (const [key, { color, finish, parts }] of this.parts) {
      const geometry = mergeGeometries(parts)!;
      parts.forEach((g) => g.dispose());
      const mesh = this.b.mesh(
        this.b.geometry(`${this.name}:${key}`, () => geometry),
        [0, 0, 0],
        color,
        this.zone,
        this.parent,
        finish,
        true,
      );
      mesh.name = `S85 detail ${this.name} ${finish} ${color.toString(16)}`;
      if (/collector|intake bellows/.test(this.name))
        mesh.userData.impactTarget = "intake";
    }
  }
}

export function addS85BankDetail(
  b: AssemblyBuilder,
  body: T.Group,
  head: T.Group,
  cover: T.Group,
  bank: number,
) {
  const lid = new DetailBatch(b, cover, "head", `cam-cover bank ${bank + 1}`);
  // A gasket and a narrow rolled mounting land, rather than a broad silver
  // stripe across the coated cast aluminum crown.
  const perimeter: Point[] = [
    [-1.86, 1.573, -0.36],
    [-1.79, 1.573, -0.391],
    [1.66, 1.573, -0.391],
    [1.77, 1.573, -0.34],
    [1.77, 1.573, 0.34],
    [1.66, 1.573, 0.391],
    [-1.79, 1.573, 0.391],
    [-1.86, 1.573, 0.36],
    [-1.86, 1.573, -0.36],
  ];
  for (const p of perimeter) p[0] = s85ShellX(p[0]);
  lid.tube(perimeter, 0.012, 0x141b1d, "rubber");
  lid.tube(
    perimeter.map(([x, y, z]) => [x, y + 0.018, z]),
    0.016,
    0x343c40,
    "painted",
  );
  for (let c = 0; c < 5; c++) {
    const x = s85LocalX(c);
    for (const sign of [-1, 1]) {
      // Low captive Torx heads and mounting bosses replace oversized hexagons.
      lid.cylinder(0.041, 0.025, [x, 1.625, sign * 0.365], 0x343c40, "painted");
      lid.cylinder(
        0.024,
        0.009,
        [x, 1.641, sign * 0.365],
        0x909b9d,
        "machined",
      );
      lid.cylinder(
        0.01,
        0.001,
        [x, 1.646, sign * 0.365],
        0x141b1d,
        "rubber",
        [0, 0, 0],
        6,
      );
      lid.tube(
        [
          [x - 0.13, 1.692, sign * 0.335],
          [x - 0.13, 1.757, sign * 0.28],
          [x - 0.13, 1.775, sign * 0.21],
          [x - 0.13, 1.749, sign * 0.13],
        ],
        0.009,
        0x343c40,
        "painted",
      );
    }
    const loomSign = bank === 0 ? 1 : -1;
    lid.box(
      [0.14, 0.025, 0.07],
      [x, 1.76, loomSign * 0.12],
      0x141b1d,
      "rubber",
    );
    lid.box(
      [0.075, 0.016, 0.018],
      [x, 1.777, loomSign * 0.143],
      0x909b9d,
      "machined",
    );
    // Corrugation is restricted to the loom, not scattered decorative pipes.
    for (let j = 0; j < 5; j++)
      lid.cylinder(
        0.019,
        0.008,
        [x + 0.03 + j * 0.011, 1.815, loomSign * 0.16],
        0x141b1d,
        "rubber",
        [0, 0, Math.PI / 2],
        12,
      );
  }
  lid.flush();
  const cast = new DetailBatch(
    b,
    body,
    "block",
    `water-jacket bank ${bank + 1}`,
  );
  const wall = body.getObjectByName(
    `S85 bored bank ${bank + 1} water jacket`,
  ) as T.Mesh;
  const probeMaterial = new T.MeshBasicMaterial(),
    probe = new T.Mesh(wall.geometry, probeMaterial);
  probe.updateMatrixWorld(true);
  for (let c = 0; c < 5; c++) {
    const x = s85LocalX(c);
    for (const sign of [-1, 1]) {
      // Seat the cast boss and press-fit core plug on the actual profiled wall.
      // This probe is construction-only; no frame/strike raycasting is added.
      const hit = new T.Raycaster(
        new T.Vector3(x, 0.9, sign),
        new T.Vector3(0, 0, -sign),
      ).intersectObject(probe)[0];
      if (!hit) throw new Error("S85 core plug needs a water-jacket wall");
      const outer = Math.abs(hit.point.z);
      cast.cylinder(
        0.086,
        0.024,
        [x, 0.9, sign * (outer + 0.009)],
        0x9ba7aa,
        "cast",
        [Math.PI / 2, 0, 0],
      );
      cast.cylinder(
        0.063,
        0.005,
        [x, 0.9, sign * (outer + 0.022)],
        0x637277,
        "steel",
        [Math.PI / 2, 0, 0],
      );
      cast.box(
        [0.042, 0.58, 0.024],
        [x + 0.29, 0.85, sign * 0.438],
        0x9ba7aa,
        "cast",
      );
      cast.box([0.55, 0.026, 0.025], [x, 0.57, sign * 0.442], 0x9ba7aa, "cast");
    }
  }
  probeMaterial.dispose();
  cast.flush();
  const deck = new DetailBatch(b, head, "head", `head flange bank ${bank + 1}`);
  const sign = bank ? -1 : 1;
  for (let c = 0; c < 5; c++) {
    const x = s85LocalX(c);
    // The fuel injector is in the valley face of the head, clear of the
    // central plug/coil strip. Its port boss is perpendicular to that face.
    deck.cylinder(0.13, 0.038, [x, 1.31, -sign * 0.446], 0x9ba7aa, "cast", [
      Math.PI / 2,
      0,
      0,
    ]);
    for (const side of [-1, 1])
      deck.cylinder(
        0.027,
        0.025,
        [x + side * 0.16, 1.33, sign * 0.455],
        0x637277,
        "steel",
        [Math.PI / 2, 0, 0],
      );
  }
  deck.flush();
  const timing = new DetailBatch(
    b,
    body,
    "block",
    `VANOS chest bank ${bank + 1}`,
  );
  for (const sign of [-1, 1]) {
    timing.tube(
      [
        [-2.15, 0.94, sign * 0.2],
        [-2.15, 1.16, sign * 0.29],
        [-2.15, 1.39, sign * 0.32],
      ],
      0.014,
      0xa1acae,
      "cast",
    );
    timing.tube(
      [
        [-2.151, 1.0, sign * 0.18],
        [-2.151, 1.24, sign * 0.15],
        [-2.151, 1.43, sign * 0.13],
      ],
      0.011,
      0xa1acae,
      "cast",
    );
    const groove = new T.TorusGeometry(0.116, 0.004, 6, 40);
    timing.add(
      groove,
      0x576467,
      "steel",
      [-2.244, 1.59, sign * 0.22],
      [0, Math.PI / 2, 0],
    );
    timing.box(
      [0.055, 0.095, 0.07],
      [-2.18, 1.37, sign * 0.31],
      0x202a2e,
      "plastic",
    );
    timing.box(
      [0.013, 0.044, 0.05],
      [-2.211, 1.37, sign * 0.31],
      0x657377,
      "steel",
    );
  }
  timing.flush();
}

export function addS85CollectorDetail(
  b: AssemblyBuilder,
  parent: T.Object3D,
  bank: number,
) {
  const d = new DetailBatch(b, parent, "other", `collector bank ${bank + 1}`),
    sign = bank ? -1 : 1;
  const outline: Point[] = [];
  for (let j = 0; j <= 16; j++) {
    const p = s85CollectorPoint(0, j / 16);
    outline.push([p.x, 2.548, p.z * sign]);
  }
  for (let i = 1; i <= 32; i++) {
    const p = s85CollectorPoint(i / 32, 1);
    outline.push([p.x, 2.548, p.z * sign]);
  }
  for (let j = 15; j >= 0; j--) {
    const p = s85CollectorPoint(1, j / 16);
    outline.push([p.x, 2.548, p.z * sign]);
  }
  for (let i = 31; i >= 0; i--) {
    const p = s85CollectorPoint(i / 32, 0);
    outline.push([p.x, 2.548, p.z * sign]);
  }
  d.tube(outline, 0.009, 0x10181c, "rubber");
  d.tube(
    outline.map(([x, y, z]) => [x, y - 0.027, z]),
    0.013,
    0x30383c,
    "plastic",
  );
  // Small external latches retain the two injection-moulded halves. The
  // broad factory top remains clean and has no invented bolt grid.
  for (const u of [0.15, 0.43, 0.73, 0.93]) {
    const p = s85CollectorPoint(u, 1);
    d.box([0.065, 0.055, 0.026], [p.x, 2.527, p.z * sign], 0x30383c, "plastic");
    d.box(
      [0.022, 0.035, 0.008],
      [p.x, 2.53, (p.z + 0.017) * sign],
      0x778387,
      "steel",
    );
  }
  // Injector wiring boots, fuel-rail retention saddles and crimp collars.
  for (let c = 0; c < 5; c++) {
    const x = s85WorldX(bank * 5 + c);
    d.box(
      [0.075, 0.065, 0.07],
      [x + 0.12, 2.36, sign * 0.72],
      0x10181c,
      "rubber",
    );
    d.box(
      [0.028, 0.11, 0.055],
      [x - 0.15, 2.365, sign * 0.72],
      0x778387,
      "steel",
    );
    for (const y of [2.285, 2.385])
      d.cylinder(0.034, 0.014, [x + 0.12, y, sign * 0.71], 0x778387, "steel");
  }
  d.flush();
}

export function s85IntakeBellows(
  b: AssemblyBuilder,
  air: T.Mesh,
  bank: number,
  path: T.Curve<T.Vector3> = (air.geometry as T.TubeGeometry).parameters.path,
) {
  const originalPath = (air.geometry as T.TubeGeometry).parameters.path;
  if (path !== originalPath) {
    let band = 0;
    for (const socket of b.root.children) {
      if (
        !(socket instanceof T.Mesh) ||
        socket.userData.connectionPipe !== air.name
      )
        continue;
      const t = socket.userData.connectionEnd as number;
      const direction = path.getTangent(t).normalize();
      const isBand = socket.name.endsWith("retaining band");
      const offset = isBand ? (band++ % 2 ? 0.052 : -0.052) : 0;
      const point = path.getPoint(t).addScaledVector(direction, offset);
      const q = new T.Quaternion().setFromUnitVectors(
        new T.Vector3(0, isBand ? 0 : 1, isBand ? 1 : 0),
        direction,
      );
      socket.updateMatrix();
      const transform = socket.matrix
        .clone()
        .invert()
        .multiply(new T.Matrix4().compose(point, q, new T.Vector3(1, 1, 1)));
      const old = socket.geometry;
      socket.geometry = b.geometry(
        `s85-routed-socket:${air.name}:${t}:${isBand ? band : 0}`,
        () => old.clone().applyMatrix4(transform),
      );
    }
  }
  const d = new DetailBatch(
    b,
    b.root,
    "other",
    `intake bellows bank ${bank + 1}`,
  );
  air.geometry.dispose();
  air.geometry = new S85BellowsGeometry(path);
  for (let i = 0; i < 2; i++) {
    const t = i ? 0.985 : 0.015,
      p = path.getPoint(t),
      tangent = path.getTangent(t);
    const g = new T.TorusGeometry(0.162, 0.004, 6, 32);
    g.applyQuaternion(
      new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), tangent),
    );
    d.add(g, 0x30383c, "rubber", p.toArray());
  }
  d.flush();
}

export function addS85DriveDetail(b: AssemblyBuilder, parent: T.Group) {
  for (const [name, y, z, x, h] of [
    ["alternator", 0.95, 0.75, -2.09, 0.38],
    ["coolant pump", 1.63, 0, -2.17, 0.19],
  ] as const) {
    const shaft = b.cylinder(
      0.049,
      h,
      [x, y, z],
      0x8f9b9e,
      "other",
      parent,
      "machined",
      true,
    );
    shaft.rotation.z = Math.PI / 2;
    shaft.name = `S85 ${name} drive shaft`;
  }
  const d = new DetailBatch(b, parent, "other", "accessory supports");
  for (const z of [-0.12, 0.12]) {
    d.box([0.33, 0.09, 0.055], [-2.01, 1.63, z], 0x9ba7aa, "cast");
    d.box([0.28, 0.07, 0.055], [-1.97, 0.95, 0.75 + z], 0x9ba7aa, "cast");
  }
  // Alternator pole windows and the two cast mounting ears belong to the
  // alternator, not the front belt. Distinct from a featureless solid drum.
  for (let j = 0; j < 16; j++) {
    const a = (j / 16) * Math.PI * 2;
    d.box(
      [0.18, 0.026, 0.028],
      [-1.79, 0.95 + Math.cos(a) * 0.194, 0.75 + Math.sin(a) * 0.194],
      0x1e2a2d,
      "rubber",
      [a, 0, 0],
    );
  }
  for (const z of [0.5, 1])
    d.cylinder(0.047, 0.11, [-1.79, 0.95, z], 0x9ba7aa, "cast");
  for (const [index, { y, z, radius: r, x }] of s85Pulleys.entries()) {
    const faceX = x - (index === 0 ? 0.098 : 0.033);
    d.cylinder(r * 0.21, 0.016, [faceX - 0.01, y, z], 0x9ba7aa, "machined", [
      0,
      0,
      Math.PI / 2,
    ]);
    d.cylinder(
      r * 0.09,
      0.002,
      [faceX - 0.019, y, z],
      0x1e2a2d,
      "rubber",
      [0, 0, Math.PI / 2],
      6,
    );
  }
  d.flush();
}
