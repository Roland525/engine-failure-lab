import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import {
  AssemblyBuilder,
  type Point,
  type Finish,
  type ZoneName,
} from "./geometry";
import { physicalSurfaceUV } from "./surface-uv";
import { s85FilterLidGeometry } from "./s85-filter-housing";
import { s85LocalX, s85Shortening } from "./s85-layout";
import { audiLocalX, audiDeck } from "./audi-layout";
import {
  S85BellowsGeometry,
  s85IntakeClampGeometry,
} from "./s85-intake-detail";

/** Manufacture-level details share buffers by material/parent. Each batch is
 * an exterior part of the existing rig and uses its real impact target. */
class Hardware {
  private batches = new Map<
    string,
    { geometry: T.BufferGeometry[]; color: number; finish: Finish }
  >();
  constructor(
    private builder: AssemblyBuilder,
    private parent: T.Object3D,
    private zone: ZoneName,
    private label: string,
  ) {}
  add(
    geometry: T.BufferGeometry,
    position: Point,
    color: number,
    finish: Finish,
    rotation: Point = [0, 0, 0],
  ) {
    physicalSurfaceUV(geometry);
    geometry.rotateX(rotation[0]);
    geometry.rotateY(rotation[1]);
    geometry.rotateZ(rotation[2]);
    geometry.translate(...position);
    const part = geometry.index ? geometry.toNonIndexed() : geometry;
    if (part !== geometry) geometry.dispose();
    const key = `${color}:${finish}`;
    if (!this.batches.has(key))
      this.batches.set(key, { geometry: [], color, finish });
    this.batches.get(key)!.geometry.push(part);
  }
  box(
    size: Point,
    position: Point,
    color: number,
    finish: Finish,
    rotation?: Point,
  ) {
    this.add(
      new RoundedBoxGeometry(
        ...size,
        1,
        Math.min(0.012, ...size.map((x) => x / 5)),
      ),
      position,
      color,
      finish,
      rotation,
    );
  }
  cylinder(
    radius: number,
    length: number,
    position: Point,
    color: number,
    finish: Finish,
    rotation?: Point,
    sides = 24,
  ) {
    this.add(
      new T.CylinderGeometry(radius, radius, length, sides),
      position,
      color,
      finish,
      rotation,
    );
  }
  torx(position: Point, radius = 0.026, rotation: Point = [0, 0, 0]) {
    const profile = new T.Shape();
    profile.absarc(0, 0, radius, 0, Math.PI * 2, false);
    const hole = new T.Path();
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2,
        r = radius * (0.45 + Math.cos(a * 6) * 0.09);
      if (!i) hole.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else hole.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    hole.closePath();
    profile.holes.push(hole);
    const screw = new T.ExtrudeGeometry(profile, {
      depth: radius * 0.4,
      bevelEnabled: false,
      curveSegments: 12,
    });
    screw.rotateX(-Math.PI / 2);
    this.add(screw, position, 0x9ba3a5, "machined", rotation);
    const well = new T.CylinderGeometry(
      radius * 0.57,
      radius * 0.57,
      0.002,
      24,
    );
    well.translate(0, -0.001, 0);
    this.add(well, position, 0x13191d, "steel", rotation);
  }
  tube(points: Point[], radius: number, color: number, finish: Finish) {
    this.add(
      new T.TubeGeometry(
        new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p))),
        28,
        radius,
        8,
        false,
      ),
      [0, 0, 0],
      color,
      finish,
    );
  }
  finish(target?: string) {
    for (const [key, batch] of this.batches) {
      const merged = mergeGeometries(batch.geometry)!;
      batch.geometry.forEach((g) => g.dispose());
      const mesh = this.builder.mesh(
        this.builder.geometry(`${this.label}:${key}`, () => merged),
        [0, 0, 0],
        batch.color,
        this.zone,
        this.parent,
        batch.finish,
        true,
      );
      mesh.name = `${this.label} ${batch.finish} manufactured hardware`;
      if (target) mesh.userData.impactTarget = target;
    }
  }
}

function alternatorCage(radius: number, length: number) {
  const pieces: T.BufferGeometry[] = [];
  for (const y of [-length * 0.43, length * 0.43]) {
    const ring = new T.LatheGeometry(
      [
        new T.Vector2(radius * 0.73, -0.025),
        new T.Vector2(radius, -0.025),
        new T.Vector2(radius, 0.025),
        new T.Vector2(radius * 0.73, 0.025),
      ],
      48,
    );
    ring.translate(0, y, 0);
    pieces.push(ring.toNonIndexed());
    ring.dispose();
  }
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const rib = new RoundedBoxGeometry(
      radius * 0.16,
      length * 0.9,
      radius * 0.18,
      1,
      0.006,
    );
    rib.rotateY(a);
    rib.translate(Math.sin(a) * radius * 0.92, 0, Math.cos(a) * radius * 0.92);
    pieces.push(rib.toNonIndexed());
    rib.dispose();
  }
  const geometry = mergeGeometries(pieces)!;
  pieces.forEach((g) => g.dispose());
  return geometry;
}

export function addEngineDressing(
  builder: AssemblyBuilder,
  root: T.Group,
  engine: "bmw-s85" | "audi-ea837",
) {
  const bmw = engine === "bmw-s85",
    prefix = bmw ? "S85" : "EA837";
  // Real open vent windows, stator winding bundles and a separate pulley hub.
  const alt = root.getObjectByName(
    bmw ? "S85 vented alternator" : "EA837 alternator",
  ) as T.Mesh | undefined;
  if (alt) {
    alt.geometry.computeBoundingBox();
    const size = alt.geometry.boundingBox!.getSize(new T.Vector3());
    const radius = Math.max(size.x, size.z) / 2,
      length = size.y;
    alt.geometry = builder.geometry(`${prefix}:vented-alternator-cage`, () =>
      alternatorCage(radius, length),
    );
    const hardware = new Hardware(
      builder,
      alt,
      "other",
      `${prefix} alternator stator`,
    );
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      hardware.box(
        [radius * 0.16, length * 0.58, radius * 0.2],
        [Math.sin(a) * radius * 0.75, 0, Math.cos(a) * radius * 0.75],
        0x865128,
        "bronze",
        [0, a, 0],
      );
    }
    for (const y of [-length / 2 - 0.025, length / 2 + 0.015]) {
      hardware.cylinder(radius * 0.43, 0.025, [0, y, 0], 0x657177, "steel");
      hardware.torx([0, y + 0.013, 0], radius * 0.17);
    }
    hardware.finish("alternator");
  }
  const filter = root.getObjectByName(
    bmw ? "S85 cartridge filter cap" : "EA837 oil filter cap",
  ) as T.Mesh;
  if (filter) {
    const hardware = new Hardware(
      builder,
      filter,
      "oil",
      `${prefix} cartridge tool lands`,
    );
    const radius = bmw ? 0.148 : 0.123,
      top = bmw ? 0.037 : 0.16;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      hardware.box(
        [0.018, 0.045, 0.014],
        [Math.sin(a) * radius, top - 0.024, Math.cos(a) * radius],
        0x12191d,
        "plastic",
        [0, a, 0],
      );
    }
    if (!bmw)
      hardware.cylinder(
        0.065,
        0.033,
        [0, top + 0.01, 0],
        0x20282c,
        "plastic",
        [0, 0, 0],
        6,
      );
    hardware.finish("oil");
  }
  if (bmw)
    for (let bank = 0; bank < 2; bank++) {
      const filterBox = root.getObjectByName(
        `S85 bank ${bank + 1} air filter`,
      ) as T.Mesh;
      const hardware = new Hardware(
        builder,
        filterBox,
        "other",
        `S85 bank ${bank + 1} filter lid`,
      );
      hardware.add(s85FilterLidGeometry(), [0, 0.24, 0], 0x171e21, "plastic");
      for (let i = 0; i < 7; i++) {
        const x = -0.21 + i * 0.07;
        if (Math.abs(x) > 0.18)
          hardware.box(
            [0.017, 0.015, 0.47],
            [x, 0.273, 0],
            0x1d2529,
            "plastic",
          );
        else
          for (const sign of [-1, 1])
            hardware.box(
              [0.017, 0.015, 0.055],
              [x, 0.273, sign * 0.2075],
              0x1d2529,
              "plastic",
            );
      }
      for (const x of [-0.22, 0.22])
        for (const z of [-0.335, 0.335]) {
          hardware.box([0.075, 0.075, 0.024], [x, 0.15, z], 0x566168, "steel");
          hardware.box([0.06, 0.018, 0.027], [x, 0.2, z], 0x8d989d, "steel");
        }
      hardware.finish("intake");
    }
  for (let bank = 0; bank < 2; bank++) {
    const cover = root.getObjectByName(
      `${prefix} bank ${bank + 1} cover`,
    ) as T.Group;
    const body = root.getObjectByName(
      `${prefix} bank ${bank + 1} mechanisms`,
    ) as T.Group;
    const count = bmw ? 5 : 3,
      height = bmw ? 1.63 : audiDeck + 0.36;
    const coverHardware = new Hardware(
      builder,
      cover,
      "head",
      `${prefix} bank ${bank + 1} service rail`,
    );
    if (bmw)
      coverHardware.box(
        [2.94, 0.035, 0.19],
        [-0.29, height + 0.084, 0],
        0x171f23,
        "plastic",
      );
    for (let i = 0; i < count; i++) {
      const x = bmw ? s85LocalX(i) : audiLocalX(i);
      for (const sign of [-1, 1]) {
        coverHardware.cylinder(
          0.046,
          0.025,
          [x, height + 0.021, sign * 0.385],
          0x30383a,
          bmw ? "painted" : "cast",
        );
        coverHardware.torx([x, height + 0.035, sign * 0.385]);
        coverHardware.box(
          [0.2, 0.04, 0.022],
          [x, height + 0.052, sign * 0.26],
          0x11181b,
          "plastic",
        );
      }
      // Coil pack has a separate shell, strain relief, lock and seated boot.
      coverHardware.box(
        [0.085, 0.06, 0.085],
        bmw
          ? [x, height + 0.13, (bank ? -1 : 1) * 0.105]
          : [x + 0.19, height + 0.105, bank ? -0.22 : 0.22],
        0x171f23,
        "plastic",
      );
      coverHardware.box(
        [0.045, 0.019, 0.046],
        bmw
          ? [x, height + 0.1685, (bank ? -1 : 1) * 0.105]
          : [x + 0.19, height + 0.145, bank ? -0.22 : 0.22],
        0x6c7374,
        "steel",
      );
    }
    const from = bmw ? -1.83 : -1.06,
      to = bmw ? 1.65 - s85Shortening : 1.08;
    for (const sign of [-1, 1]) {
      coverHardware.tube(
        [
          [from, height + 0.006, sign * 0.386],
          [to, height + 0.006, sign * 0.386],
        ],
        0.009,
        0x141b1d,
        "rubber",
      );
    }
    coverHardware.finish("head");
    const cast = new Hardware(
      builder,
      body,
      "block",
      `${prefix} bank ${bank + 1} casting lands`,
    );
    for (let i = 0; i < count; i++) {
      const x = bmw ? s85LocalX(i) : audiLocalX(i);
      for (const sign of [-1, 1]) {
        cast.cylinder(
          0.059,
          0.026,
          [x + 0.22, 0.7, sign * 0.435],
          0x65747a,
          "cast",
          [Math.PI / 2, 0, 0],
        );
        cast.torx([x + 0.22, 0.7, sign * 0.453], 0.024, [
          (sign * Math.PI) / 2,
          0,
          0,
        ]);
      }
    }
    cast.finish("block");
  }
}

/** Appended after every older zone producer to preserve saved numeric impact IDs. */
export function addS85FrontConnections(
  builder: AssemblyBuilder,
  root: T.Group,
) {
  const powertrain = root.getObjectByName(
    "S85 engine and transmission on elastic mounts",
  )!;
  const connections = new Hardware(
    builder,
    powertrain,
    "other",
    "S85 front connections",
  );
  root.traverse((o) => {
    if (
      o.name !== "S85 sculpted front coolant crossover" &&
      o.name !== "S85 front throttle actuator and harness bridge"
    )
      return;
    const mesh = o as T.Mesh<T.TubeGeometry>;
    const path = mesh.geometry.parameters.path;
    const hose = o.name.includes("coolant"),
      count = hose ? 2 : 26;
    for (let i = 0; i < count; i++) {
      const t = hose ? [0.1, 0.89][i] : 0.06 + (i / (count - 1)) * 0.88;
      const p = path.getPointAt(t),
        tangent = path.getTangentAt(t);
      const ring = new T.TorusGeometry(
        hose ? 0.076 : 0.071,
        hose ? 0.005 : 0.003,
        6,
        24,
      );
      ring.applyQuaternion(
        new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), tangent),
      );
      connections.add(
        ring,
        p.toArray(),
        hose ? 0xa0aaab : 0x20272a,
        hose ? "steel" : "rubber",
      );
      if (hose) {
        // The screw housing sits on the front of the same clamp, not floating
        // alongside the interpolated hose control points.
        connections.box(
          [0.019, 0.031, 0.029],
          [p.x - 0.078, p.y, p.z],
          0xa0aaab,
          "steel",
        );
      }
    }
  });
  // A supported auxiliary compressor behind its existing lower-left pulley.
  connections.cylinder(0.171, 0.39, [-1.98, 0.75, -0.67], 0x929c9f, "cast", [
    0,
    0,
    Math.PI / 2,
  ]);
  connections.cylinder(
    0.045,
    0.18,
    [-2.26, 0.75, -0.67],
    0x929c9f,
    "machined",
    [0, 0, Math.PI / 2],
  );
  for (const z of [-0.79, -0.55]) {
    connections.box([0.32, 0.085, 0.058], [-1.94, 0.89, z], 0x929c9f, "cast");
    connections.torx([-2.1, 0.89, z], 0.025, [0, 0, Math.PI / 2]);
  }
  connections.finish();
  for (let bank = 1; bank <= 2; bank++) {
    const parent = root.getObjectByName(`S85 bank ${bank} head`)!;
    const casting = new Hardware(
      builder,
      parent,
      "head",
      `S85 bank ${bank} front casting`,
    );
    for (const z of [-0.22, 0.22]) {
      casting.add(
        new T.TorusGeometry(0.145, 0.009, 6, 40),
        [-2.235, 1.59, z],
        0xabb4b5,
        "machined",
        [0, Math.PI / 2, 0],
      );
      casting.add(
        new T.TorusGeometry(0.073, 0.005, 6, 32),
        [-2.244, 1.59, z],
        0x859294,
        "machined",
        [0, Math.PI / 2, 0],
      );
      casting.box(
        [0.018, 0.37, 0.036],
        [-2.137, 1.13, z * 0.73],
        0xabb4b5,
        "cast",
        [z > 0 ? 0.14 : -0.14, 0, 0],
      );
      // Lower seating bosses stay on the timing cover face.
      casting.cylinder(0.043, 0.02, [-2.14, 0.86, z * 0.65], 0xabb4b5, "cast", [
        0,
        0,
        Math.PI / 2,
      ]);
      casting.torx([-2.16, 0.86, z * 0.65], 0.024, [0, 0, Math.PI / 2]);
    }
    casting.finish();
  }
}

/** The old zones stay in place; small new fittings are appended in static batches. */
export function addS85IntakeConnections(
  builder: AssemblyBuilder,
  root: T.Group,
) {
  const cuffs = new Hardware(builder, root, "other", "S85 intake cuff clamps");
  for (let bank = 1; bank <= 2; bank++) {
    const loomSign = bank === 1 ? 1 : -1;
    const air = root.getObjectByName(
      `S85 filtered air bank ${bank}`,
    ) as T.Mesh<T.TubeGeometry>;
    const path = air.geometry.parameters.path;
    for (const t of [0.07, 0.93]) {
      const p = path.getPointAt(t),
        tangent = path.getTangentAt(t);
      const band = s85IntakeClampGeometry();
      band.applyQuaternion(
        new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), tangent),
      );
      cuffs.add(band, p.toArray(), 0x939d9f, "steel");
      // A frame normal picks a real point on the band, not a fixed world offset.
      const radial = new T.Vector3(-1, 0, 0)
        .addScaledVector(tangent, tangent.x)
        .normalize();
      const screw = p.clone().addScaledVector(radial, 0.165);
      cuffs.box([0.025, 0.04, 0.027], screw.toArray(), 0x939d9f, "steel");
    }
    const cover = root.getObjectByName(`S85 bank ${bank} cover`)!;
    const loom = new Hardware(
      builder,
      cover,
      "head",
      `S85 bank ${bank} loom retention`,
    );
    for (let c = 0; c < 5; c++) {
      const x = s85LocalX(c);
      const clip = new T.TorusGeometry(0.019, 0.003, 6, 16, Math.PI * 1.3);
      loom.add(clip, [x + 0.09, 1.815, loomSign * 0.16], 0x566168, "steel", [
        0,
        Math.PI / 2,
        0,
      ]);
      // Two moulded latch rails meet the seated connector and its locking tab.
      for (const side of [-1, 1])
        loom.box(
          [0.012, 0.017, 0.06],
          [x + side * 0.036, 1.794, loomSign * 0.105],
          0x171f23,
          "plastic",
        );
    }
    loom.finish("head");
  }
  cuffs.finish("intake");
  for (const zone of builder.zones) {
    if (zone.mesh.name !== "S85 coil loom branch") continue;
    const old = zone.mesh.geometry as T.TubeGeometry;
    zone.mesh.geometry = builder.geometry(
      `S85 coil sleeve ${zone.cylinder}`,
      () =>
        new S85BellowsGeometry(
          old.parameters.path,
          0.012,
          0.003,
          0.002,
          7,
          48,
          12,
        ),
    );
    old.dispose();
  }
}
