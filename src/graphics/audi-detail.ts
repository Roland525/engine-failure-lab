import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { physicalSurfaceUV } from "./surface-uv";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import {
  AssemblyBuilder,
  type Point,
  type Finish,
  type ZoneName,
} from "./geometry";
import { audiLocalX, audiDeck } from "./audi-layout";

/** Static casting/fastener/loom features are merged by finish, rather than
 * hundreds of extra draw calls. They follow their own bank's exploded pose. */
class DetailBatch {
  private parts = new Map<
    string,
    { color: number; finish: Finish; geometry: T.BufferGeometry[] }
  >();
  constructor(
    private b: AssemblyBuilder,
    private parent: T.Object3D,
    private zone: ZoneName,
    private name: string,
  ) {}
  add(
    g: T.BufferGeometry,
    p: Point,
    color: number,
    finish: Finish,
    r: Point = [0, 0, 0],
  ) {
    physicalSurfaceUV(g);
    g.rotateX(r[0]);
    g.rotateY(r[1]);
    g.rotateZ(r[2]);
    g.translate(...p);
    const flat = g.index ? g.toNonIndexed() : g;
    if (flat !== g) g.dispose();
    const key = `${color}:${finish}`;
    if (!this.parts.has(key))
      this.parts.set(key, { color, finish, geometry: [] });
    this.parts.get(key)!.geometry.push(flat);
  }
  box(
    size: Point,
    p: Point,
    color: number,
    finish: Finish,
    r: Point = [0, 0, 0],
  ) {
    this.add(
      new RoundedBoxGeometry(
        ...size,
        1,
        Math.min(0.008, ...size.map((n) => n / 5)),
      ),
      p,
      color,
      finish,
      r,
    );
  }
  cylinder(
    radius: number,
    height: number,
    p: Point,
    color: number,
    finish: Finish,
    r: Point = [0, 0, 0],
    sides = 20,
  ) {
    this.add(
      new T.CylinderGeometry(radius, radius, height, sides),
      p,
      color,
      finish,
      r,
    );
  }
  tube(points: Point[], radius: number, color: number, finish: Finish) {
    this.add(
      new T.TubeGeometry(
        new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p))),
        Math.max(8, points.length * 3),
        radius,
        6,
        false,
      ),
      [0, 0, 0],
      color,
      finish,
    );
  }
  flush() {
    for (const [key, { color, finish, geometry }] of this.parts) {
      const g = mergeGeometries(geometry)!;
      geometry.forEach((p) => p.dispose());
      const mesh = this.b.mesh(
        this.b.geometry(`${this.name}:${key}`, () => g),
        [0, 0, 0],
        color,
        this.zone,
        this.parent,
        finish,
        true,
      );
      mesh.name = `EA837 detail ${this.name} ${finish}`;
      if (this.zone === "other")
        mesh.userData.impactTarget = this.name.includes("pulley")
          ? "supercharger-belt"
          : "intake";
    }
  }
}
export function audiBankDetail(
  b: AssemblyBuilder,
  body: T.Group,
  head: T.Group,
  cover: T.Group,
  bank: number,
) {
  const sign = bank ? -1 : 1,
    lid = new DetailBatch(b, cover, "head", `coil rail bank ${bank + 1}`);
  const land: Point[] = [
    [-1.06, audiDeck + 0.31, -0.37],
    [1.1, audiDeck + 0.31, -0.37],
    [1.1, audiDeck + 0.31, 0.37],
    [-1.06, audiDeck + 0.31, 0.37],
    [-1.06, audiDeck + 0.31, -0.37],
  ];
  lid.tube(land, 0.012, 0x20292d, "rubber");
  for (let c = 0; c < 3; c++) {
    const x = audiLocalX(c);
    lid.box([0.205, 0.035, 0.23], [x, audiDeck + 0.408, 0], 0x1b2428, "rubber");
    lid.box(
      [0.11, 0.065, 0.09],
      [x + 0.12, audiDeck + 0.455, sign * 0.075],
      0x20292d,
      "plastic",
    );
    lid.box(
      [0.035, 0.035, 0.095],
      [x + 0.17, audiDeck + 0.464, sign * 0.075],
      0x829298,
      "steel",
    );
    lid.cylinder(
      0.035,
      0.025,
      [x - 0.065, audiDeck + 0.435, -sign * 0.085],
      0x4a5558,
      "steel",
    );
    lid.tube(
      [
        [x + 0.18, audiDeck + 0.45, sign * 0.08],
        [x + 0.23, audiDeck + 0.44, sign * 0.19],
        [x + 0.2, audiDeck + 0.43, sign * 0.26],
      ],
      0.016,
      0x1b2428,
      "rubber",
    );
    for (let j = 0; j < 6; j++)
      lid.cylinder(
        0.021,
        0.008,
        [x + 0.19 - j * 0.009, audiDeck + 0.43, sign * 0.26],
        0x20292d,
        "plastic",
        [0, 0, Math.PI / 2],
        12,
      );
    for (const z of [-0.35, 0.35])
      lid.cylinder(0.042, 0.025, [x, audiDeck + 0.365, z], 0x748589, "cast");
  }
  lid.flush();
  const cast = new DetailBatch(b, body, "block", `jacket bank ${bank + 1}`);
  for (let c = 0; c < 3; c++) {
    const x = audiLocalX(c);
    for (const z of [-0.44, 0.44]) {
      cast.cylinder(0.08, 0.025, [x, 0.93, z], 0x929fa3, "cast", [
        Math.PI / 2,
        0,
        0,
      ]);
      cast.cylinder(
        0.058,
        0.005,
        [x, 0.93, z + Math.sign(z) * 0.017],
        0x5d7077,
        "steel",
        [Math.PI / 2, 0, 0],
      );
      cast.box([0.035, 0.66, 0.035], [x + 0.285, 1.05, z], 0x929fa3, "cast");
      cast.box([0.5, 0.035, 0.035], [x, 0.66, z], 0x929fa3, "cast");
    }
  }
  cast.flush();
  const ports = new DetailBatch(b, head, "head", `head ports bank ${bank + 1}`);
  for (let c = 0; c < 3; c++) {
    const x = audiLocalX(c);
    ports.cylinder(
      0.14,
      0.035,
      [x, audiDeck + 0.18, sign * 0.46],
      0x9ba7aa,
      "cast",
      [Math.PI / 2, 0, 0],
    );
    for (const dx of [-0.16, 0.16])
      ports.cylinder(
        0.026,
        0.035,
        [x + dx, audiDeck + 0.18, sign * 0.48],
        0x5e6e72,
        "steel",
        [Math.PI / 2, 0, 0],
        6,
      );
    ports.box(
      [0.045, 0.18, 0.035],
      [x + 0.28, audiDeck + 0.18, sign * 0.45],
      0x9ba7aa,
      "cast",
    );
  }
  ports.flush();
}
export function audiChargerDetail(
  b: AssemblyBuilder,
  parent: T.Group,
  pulley: T.Group,
) {
  const d = new DetailBatch(b, parent, "other", "charger casting"),
    alloy = 0xa5b0b3,
    dark = 0x273238;
  for (const sign of [-1, 1]) {
    d.tube(
      [
        [-0.85, 2.45, sign * 0.79],
        [0.89, 2.45, sign * 0.79],
      ],
      0.013,
      0x56686e,
      "steel",
    );
    for (let i = 0; i < 6; i++) {
      const x = -0.73 + i * 0.3;
      d.box([0.035, 0.2, 0.05], [x, 2.55, sign * 0.85], alloy, "cast");
      d.cylinder(0.04, 0.04, [x, 2.71, sign * 0.78], alloy, "cast");
    }
    d.box([0.12, 0.06, 0.13], [-0.61, 2.75, sign * 0.71], dark, "plastic");
    d.box([0.07, 0.04, 0.075], [-0.68, 2.78, sign * 0.73], 0x4f6268, "steel");
  }
  // The damping plate and captive rubber mounts are the separate plate shown
  // on SSP437 p22, rather than a plastic cover hiding the charger architecture.
  d.box([0.92, 0.018, 0.47], [0.25, 2.99, -0.43], 0x66767d, "steel");
  for (const x of [-0.14, 0.64])
    for (const z of [-0.6, -0.26]) {
      d.cylinder(0.035, 0.021, [x, 2.98, z], dark, "rubber");
      d.cylinder(
        0.021,
        0.008,
        [x, 3.005, z],
        0xb7c0c1,
        "machined",
        [0, 0, 0],
        6,
      );
    }
  // Cast drive bearing end cover, bolted to the long forward snout.
  d.cylinder(0.18, 0.045, [-0.91, 2.68, -0.134], alloy, "cast", [
    0,
    0,
    Math.PI / 2,
  ]);
  for (let j = 0; j < 6; j++) {
    const a = (j / 6) * Math.PI * 2;
    d.cylinder(
      0.022,
      0.025,
      [-0.944, 2.68 + Math.cos(a) * 0.15, -0.134 + Math.sin(a) * 0.15],
      0x71838b,
      "steel",
      [0, 0, Math.PI / 2],
      6,
    );
  }
  for (const z of [-0.19, -0.08])
    d.box([0.6, 0.025, 0.025], [-1.22, 2.76, z], alloy, "cast");
  d.flush();
  const wheel = new DetailBatch(b, pulley, "other", "compressor pulley");
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    wheel.box(
      [0.014, 0.075, 0.018],
      [-0.053, Math.cos(a) * 0.075, Math.sin(a) * 0.075],
      0x6e7f83,
      "steel",
      [a, 0, 0],
    );
  }
  wheel.cylinder(
    0.026,
    0.018,
    [-0.061, 0, 0],
    0xa9b4b5,
    "machined",
    [0, 0, Math.PI / 2],
    6,
  );
  wheel.flush();
}
