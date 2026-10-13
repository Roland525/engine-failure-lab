import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { EngineState, View } from "../core/types";
import { clamp } from "../core/math";
import { cylinderX } from "./detailing";

type Point = [number, number, number];
const TAU = Math.PI * 2;
const fraction = (value: number) => value - Math.floor(value);
const noise = (index: number) =>
  fraction(Math.sin(index * 127.1 + 43.7) * 43758.5453);

/** All oil motion is reconstructed from a snapshot. No particle simulation or
 * wall-clock age is retained, so pausing and rewinding preserve the exact liquid. */
export class OilSystem {
  readonly group = new T.Group();
  readonly internal = new T.Group();
  readonly head = new T.Group();
  readonly sump: T.Mesh;
  readonly galleries: T.Mesh;
  readonly headGalleries: T.Mesh;
  readonly pistonJets: T.InstancedMesh;
  readonly camJets: T.InstancedMesh;
  readonly film: T.InstancedMesh;
  readonly journalFilm: T.InstancedMesh;
  readonly camFilm: T.InstancedMesh;
  readonly returns: T.InstancedMesh;
  readonly droplets: T.InstancedMesh;
  readonly fountain: T.InstancedMesh;
  readonly sprayDroplets: T.InstancedMesh;
  readonly splashes: T.InstancedMesh;
  readonly puddle: T.Mesh;
  private readonly riser: T.InstancedMesh;
  private readonly dummy = new T.Object3D();
  private readonly start = new T.Vector3();
  private readonly end = new T.Vector3();
  private readonly direction = new T.Vector3();
  private readonly up = new T.Vector3(0, 1, 0);
  private readonly material = new T.MeshPhysicalMaterial({
    color: 0xb97418,
    roughness: 0.19,
    metalness: 0.05,
    clearcoat: 1,
    clearcoatRoughness: 0.07,
    side: T.DoubleSide,
  });
  private view: View = "Normal";

  constructor() {
    this.group.name = "Snapshot-driven wet oil circulation and spills";
    this.internal.name = "Oil sump, pressure galleries and lubrication";
    this.head.name = "Explodable head oil galleries";
    this.group.add(this.internal);
    this.internal.add(this.head);
    this.sump = new T.Mesh(new T.BoxGeometry(3.08, 1, 1.12), this.material);
    this.sump.name = "Measured retained sump oil level";
    this.internal.add(this.sump);
    const galleryPaths: Point[][] = [
      [
        [-1.4, 0.72, 0.15],
        [-1.58, 0.88, 0.29],
        [-1.53, 1.12, 0.4],
        [0.83, 1.14, -0.87],
        [0.83, 1.44, -0.89],
        [1.53, 1.25, 0.44],
      ],
      [
        [-1.68, 1.22, 0.43],
        [0, 1.22, 0.43],
        [1.68, 1.22, 0.43],
      ],
    ];
    for (let i = 0; i < 5; i++) {
      const x = -1.68 + i * 0.84;
      galleryPaths.push([
        [x, 1.22, 0.43],
        [x, 1.16, 0.2],
        [x, 1.04, 0],
      ]);
    }
    for (let i = 0; i < 4; i++) {
      const x = cylinderX(i);
      galleryPaths.push([
        [x, 1.22, 0.43],
        [x + 0.12, 1.3, 0.29],
      ]);
    }
    this.galleries = this.tubes(
      galleryPaths,
      0.038,
      "Oil pump → filter → crank pressure gallery",
    );
    this.internal.add(this.galleries);
    const headPaths: Point[][] = [];
    for (const z of [-0.42, 0.42]) {
      headPaths.push([
        [-1.55, 2.87, z],
        [0, 2.87, z],
        [1.55, 2.87, z],
      ]);
      for (let i = 0; i < 4; i++) {
        const x = cylinderX(i);
        headPaths.push([
          [x, 2.87, z],
          [x, 2.84, z * 0.7],
        ]);
      }
    }
    headPaths.push([
      [1.55, 2.67, 0.42],
      [1.55, 2.87, 0.42],
      [1.55, 2.87, -0.42],
    ]);
    this.headGalleries = this.tubes(
      headPaths,
      0.029,
      "Head pressure rails and cam oil feeds",
    );
    this.head.add(this.headGalleries);
    const streamGeometry = new T.CylinderGeometry(1, 1, 1, 7, 1, false);
    const dropletGeometry = new T.SphereGeometry(1, 7, 5);
    const journalGeometry = new T.TorusGeometry(0.153, 0.009, 5, 20);
    this.riser = this.batch(
      streamGeometry,
      this.material,
      1,
      "Pressurized head riser",
      this.internal,
    );
    this.pistonJets = this.batch(
      streamGeometry,
      this.material,
      32,
      "Four underside piston oil jets",
      this.internal,
    );
    this.camJets = this.batch(
      streamGeometry,
      this.material,
      32,
      "Eight cam lubrication jets",
      this.head,
    );
    this.returns = this.batch(
      streamGeometry,
      this.material,
      52,
      "Sleeve and head gravity oil returns",
      this.internal,
    );
    this.droplets = this.batch(
      dropletGeometry,
      this.material,
      80,
      "Internal heavy oil drops",
      this.internal,
    );
    const filmMaterial = this.material.clone();
    filmMaterial.color.setHex(0x945411);
    this.film = this.batch(
      new T.CylinderGeometry(0.339, 0.339, 0.62, 12, 1, true, 0, 0.48),
      filmMaterial,
      16,
      "Wet partial sleeve films",
      this.internal,
    );
    this.journalFilm = this.batch(
      journalGeometry,
      this.material,
      9,
      "Wet main journals and crankpins",
      this.internal,
    );
    this.camFilm = this.batch(
      journalGeometry,
      this.material,
      8,
      "Wet cam journal films",
      this.head,
    );
    this.fountain = this.batch(
      streamGeometry,
      this.material,
      144,
      "Breather fountain and crankcase breach ribbons",
      this.group,
    );
    this.sprayDroplets = this.batch(
      dropletGeometry,
      this.material,
      160,
      "Ballistic external oil droplets",
      this.group,
    );
    this.splashes = this.batch(
      new T.TorusGeometry(1, 0.09, 4, 14),
      this.material,
      18,
      "Impact splash crowns",
      this.group,
    );
    const poolMaterial = this.material.clone();
    poolMaterial.color.setHex(0x43270b);
    poolMaterial.roughness = 0.085;
    const points: T.Vector2[] = [];
    for (let i = 0; i < 64; i++) {
      const angle = (i / 64) * TAU;
      const radius =
        1 + 0.1 * Math.sin(angle * 5) + 0.045 * Math.cos(angle * 9);
      points.push(
        new T.Vector2(Math.cos(angle) * radius, Math.sin(angle) * radius),
      );
    }
    this.puddle = new T.Mesh(
      new T.ShapeGeometry(new T.Shape(points)),
      poolMaterial,
    );
    this.puddle.rotation.x = -Math.PI / 2;
    this.puddle.name = "Persistent reflective spilled oil pool";
    this.puddle.receiveShadow = true;
    this.group.add(this.puddle);
    this.group.traverse((o) => {
      o.raycast = () => {};
    });
    this.puddle.visible = false;
    this.sump.visible = false;
    this.internal.visible = false;
  }

  private tubes(paths: Point[][], radius: number, name: string) {
    const geometries = paths.map(
      (points) =>
        new T.TubeGeometry(
          new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p))),
          Math.max(8, points.length * 8),
          radius,
          7,
          false,
        ),
    );
    const geometry = mergeGeometries(geometries)!;
    for (const g of geometries) g.dispose();
    const mesh = new T.Mesh(geometry, this.material);
    mesh.name = name;
    return mesh;
  }

  private batch(
    geometry: T.BufferGeometry,
    material: T.Material,
    capacity: number,
    name: string,
    parent: T.Group,
  ) {
    const mesh = new T.InstancedMesh(geometry, material, capacity);
    mesh.name = name;
    mesh.count = 0;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    // Moving ballistic bounds are tiny and fixed; no per-frame bounds pass needed.
    mesh.frustumCulled = false;
    parent.add(mesh);
    return mesh;
  }

  setView(view: View) {
    this.view = view;
    // Only legacy Fluids snapshots expose schematic liquid routes. The three
    // release views inspect actual metal/pipes with a compact grounded spill.
    const legacy = view === "Fluids";
    this.internal.visible = legacy;
    for (const batch of [
      this.galleries,
      this.headGalleries,
      this.riser,
      this.pistonJets,
      this.camJets,
      this.film,
      this.journalFilm,
      this.camFilm,
      this.returns,
      this.droplets,
      this.fountain,
      this.sprayDroplets,
      this.splashes,
    ])
      batch.visible = legacy;
  }

  private updatePuddle(s: EngineState) {
    const spilled = Math.max(0, s.oilSpilled);
    this.puddle.visible = spilled > 0.0005;
    const radius = Math.min(0.65, Math.sqrt(spilled) * 0.45);
    this.puddle.scale.set(radius, radius * 0.64, 1);
    // The dyno foundation is 0.16 high, centered at y=0.18. Oil lands
    // directly below the sump on its y=0.26 top, clear of both outer rails.
    this.puddle.position.set(0, 0.266, 0);
  }

  private place(
    batch: T.InstancedMesh,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy = sx,
    sz = sx,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    this.dummy.position.set(x, y, z);
    this.dummy.scale.set(sx, sy, sz);
    this.dummy.rotation.set(rx, ry, rz);
    this.dummy.updateMatrix();
    batch.setMatrixAt(batch.count++, this.dummy.matrix);
  }

  private segment(
    batch: T.InstancedMesh,
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    radius: number,
  ) {
    this.start.set(ax, ay, az);
    this.end.set(bx, by, bz);
    this.direction.subVectors(this.end, this.start);
    const length = this.direction.length();
    this.dummy.position.copy(this.start).addScaledVector(this.direction, 0.5);
    this.dummy.quaternion.setFromUnitVectors(
      this.up,
      this.direction.multiplyScalar(1 / Math.max(length, 0.00001)),
    );
    this.dummy.scale.set(radius, length * 1.035, radius);
    this.dummy.updateMatrix();
    batch.setMatrixAt(batch.count++, this.dummy.matrix);
  }

  update(s: EngineState, exploded = 0) {
    this.setView(this.view);
    this.updatePuddle(s);
    if (this.view !== "Fluids") {
      this.sump.visible = false;
      for (const batch of [
        this.riser,
        this.pistonJets,
        this.camJets,
        this.returns,
        this.droplets,
        this.film,
        this.journalFilm,
        this.camFilm,
        this.fountain,
        this.sprayDroplets,
        this.splashes,
      ])
        batch.count = 0;
      this.head.position.y = exploded * 1.05;
      return;
    }
    const headOffset = exploded * 1.05,
      coverOffset = exploded * 1.78;
    this.head.position.y = headOffset;
    const hasOil = s.oilLevel > 0.005;
    const pumping =
      hasOil &&
      s.oilFlow > 0.005 &&
      s.rpm > 0 &&
      (s.status === "RUNNING" || s.status === "CRANKING");
    const flow = pumping ? clamp(s.oilFlow) : 0;
    const depth = clamp(s.oilLevel / 5) * 0.3;
    this.sump.visible = hasOil;
    for (const batch of [this.fountain, this.sprayDroplets, this.splashes])
      batch.visible = true;
    this.sump.scale.y = depth;
    this.sump.position.set(0, 0.625 + depth / 2, 0);
    this.galleries.visible = pumping;
    this.headGalleries.visible = pumping;
    for (const batch of [
      this.riser,
      this.pistonJets,
      this.camJets,
      this.returns,
      this.droplets,
      this.film,
      this.journalFilm,
      this.camFilm,
      this.fountain,
      this.sprayDroplets,
      this.splashes,
    ])
      batch.count = 0;
    if (pumping)
      this.segment(
        this.riser,
        1.55,
        1.22,
        0.43,
        1.55,
        2.67 + headOffset,
        0.42,
        0.033,
      );
    let lubrication = 0;
    for (let i = 0; i < 4; i++) {
      const x = cylinderX(i);
      // Pump pressure and the residual bearing film are separate. An empty
      // sump stops jets immediately, but its recorded film can persist briefly.
      const cylinder = s.cylinders[i];
      const wetness = clamp(
        cylinder.oilFilm ?? (hasOil ? cylinder.lubrication : 0),
      );
      lubrication += wetness / 4;
      const phase = s.angle + (i === 0 || i === 3 ? 0 : Math.PI);
      const pinY = 1.04 + Math.cos(phase) * 0.21,
        pinZ = Math.sin(phase) * 0.21;
      const pistonY = pinY + Math.sqrt(0.75 ** 2 - pinZ ** 2);
      if (wetness > 0.025) {
        for (let j = 0; j < 4; j++)
          this.place(
            this.film,
            x,
            1.64,
            0,
            1,
            0.3 + wetness * 0.7,
            1,
            0,
            (j * Math.PI) / 2 + 0.22,
          );
        this.place(
          this.journalFilm,
          x,
          pinY,
          pinZ,
          0.78,
          0.78,
          0.78,
          0,
          Math.PI / 2,
        );
        for (const z of [-0.24, 0.24])
          this.place(
            this.camFilm,
            x,
            2.72,
            z,
            0.39,
            0.39,
            0.39,
            0,
            Math.PI / 2,
          );
      }
      if (!pumping) continue;
      for (let j = 0; j < 8; j++) {
        const u = j / 8,
          v = (j + 1) / 8;
        const ay = 1.3 + (pistonY - 0.2 - 1.3) * u;
        const by = 1.3 + (pistonY - 0.2 - 1.3) * v;
        this.segment(
          this.pistonJets,
          x + 0.12 * (1 - u),
          ay,
          0.29 - 0.22 * u,
          x + 0.12 * (1 - v),
          by,
          0.29 - 0.22 * v,
          (0.013 + flow * 0.018) * (1 - u * 0.22),
        );
      }
      for (const z of [-0.24, 0.24]) {
        for (let j = 0; j < 4; j++) {
          const u = j / 4,
            v = (j + 1) / 4;
          this.segment(
            this.camJets,
            x,
            2.84 - 0.09 * u,
            Math.sign(z) * (0.3 - 0.06 * u),
            x,
            2.84 - 0.09 * v,
            Math.sign(z) * (0.3 - 0.06 * v),
            0.016 + flow * 0.009,
          );
        }
      }
      for (let j = 0; j < 7; j++) {
        const u = j / 7,
          v = (j + 1) / 7;
        this.segment(
          this.returns,
          x + 0.18,
          pistonY - 0.16 - u * (pistonY - 0.95),
          0.3 + 0.04 * u,
          x + 0.18,
          pistonY - 0.16 - v * (pistonY - 0.95),
          0.3 + 0.04 * v,
          0.008 + wetness * 0.008,
        );
      }
      for (let j = 0; j < 20; j++) {
        const t = fraction(s.time * (1.1 + flow) + j / 20 + i * 0.18);
        const size = 0.013 + noise(i * 20 + j) * 0.022;
        this.place(
          this.droplets,
          x - 0.22 + noise(j + i * 7) * 0.44,
          0.85 + (1 - t) * (pistonY - 0.95),
          Math.sin(j * 2.4) * 0.31,
          size,
          size * 1.7,
          size,
        );
      }
    }
    if (lubrication > 0.025)
      for (let i = 0; i < 5; i++)
        this.place(
          this.journalFilm,
          -1.68 + i * 0.84,
          1.04,
          0,
          1,
          1,
          1,
          0,
          Math.PI / 2,
        );
    if (pumping)
      for (const x of [-1.55, 1.55])
        for (const z of [-0.42, 0.42]) {
          for (let j = 0; j < 6; j++) {
            const u = j / 6,
              v = (j + 1) / 6;
            this.segment(
              this.returns,
              x,
              2.61 + headOffset - u * (1.72 + headOffset),
              z,
              x,
              2.61 + headOffset - v * (1.72 + headOffset),
              z,
              0.012 + flow * 0.008,
            );
          }
        }
    const spray = hasOil ? clamp(s.oilSpray) : 0;
    const birth =
      s.oilLeakTime >= 0 ? s.oilLeakTime : (s.failure?.time ?? s.time);
    const age = Math.max(0, s.time - birth);
    if (spray > 0.005) {
      this.emitSpray(s, spray, age, -1.05, 3.03 + coverOffset, 0.56, false);
      if (
        s.failure &&
        (s.failure.type === "rod" || s.failure.type === "piston")
      )
        this.emitSpray(
          s,
          spray,
          Math.max(0, s.time - s.failure.time),
          cylinderX(Math.max(0, s.failure.cylinder)),
          1.38,
          0.73,
          true,
        );
    }
    const spilled = Math.max(0, s.oilSpilled);
    const poolRadius = this.puddle.scale.x;
    if (spray > 0.005 && age > 0.65 && spilled > 0.001) {
      for (let i = 0; i < 18; i++) {
        const t = fraction(s.time * 2.7 + i / 18);
        const a = noise(i) * TAU;
        const r = poolRadius * (0.25 + noise(i + 40) * 0.65);
        this.place(
          this.splashes,
          this.puddle.position.x + Math.cos(a) * r,
          this.puddle.position.y + 0.009 + Math.sin(t * Math.PI) * 0.032,
          this.puddle.position.z + Math.sin(a) * r * 0.64,
          0.025 + t * 0.14 * spray,
          0.025 + t * 0.14 * spray,
          0.025,
          Math.PI / 2,
        );
      }
    }
    for (const batch of [
      this.riser,
      this.pistonJets,
      this.camJets,
      this.returns,
      this.droplets,
      this.film,
      this.journalFilm,
      this.camFilm,
      this.fountain,
      this.sprayDroplets,
      this.splashes,
    ])
      batch.instanceMatrix.needsUpdate = true;
  }

  private emitSpray(
    s: EngineState,
    strength: number,
    age: number,
    x: number,
    y: number,
    z: number,
    breach: boolean,
  ) {
    const ribbons = breach ? 3 : 6;
    for (let i = 0; i < ribbons; i++) {
      const vx = (noise(i + 6) - 0.6) * (breach ? 1.7 : 1.35);
      const vy = breach
        ? 0.9 + strength
        : 2.2 + strength * 2.2 + s.limiterStress * 0.7;
      const vz = 0.7 + noise(i + 31) * (breach ? 2 : 1.2);
      const duration = Math.min(age, breach ? 0.62 : 0.85);
      for (let j = 0; j < 16 && duration > 0; j++) {
        const u = (duration * j) / 16,
          v = (duration * (j + 1)) / 16;
        const wobbleA = Math.sin(s.time * 13 + i * 2 + u * 9) * u * 0.05;
        const wobbleB = Math.sin(s.time * 13 + i * 2 + v * 9) * v * 0.05;
        this.segment(
          this.fountain,
          x + vx * u + wobbleA,
          y + vy * u - 4.9 * u * u,
          z + vz * u,
          x + vx * v + wobbleB,
          y + vy * v - 4.9 * v * v,
          z + vz * v,
          (0.014 + strength * 0.04) * (1 - j / 22),
        );
      }
    }
    const capacity = breach ? 60 : 100;
    for (let i = 0; i < capacity; i++) {
      const t =
        fraction(s.time * (0.65 + noise(i + 62) * 0.16) + i / capacity) * 1.4;
      if (t > age) continue;
      const vx = (noise(i + 16) - 0.55) * (breach ? 2.8 : 2.3);
      const vy = (breach ? 1.4 : 2.7) + strength * 2.0 + noise(i + 71) * 1.5;
      const vz = 0.6 + noise(i + 27) * 2;
      const py = y + vy * t - 4.9 * t * t;
      if (py < 0.27) continue;
      const size = (0.018 + noise(i + 83) * 0.035) * (0.5 + strength * 0.7);
      this.place(
        this.sprayDroplets,
        x + vx * t,
        py,
        z + vz * t,
        size,
        size * (1.2 + Math.abs(vy - 9.8 * t) * 0.15),
        size,
      );
    }
  }
}
