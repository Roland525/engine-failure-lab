import * as T from "three";
import type { EngineState } from "../core/types";
import { AssemblyBuilder, type Point } from "./geometry";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { TransmissionDamage } from "./transmission-damage";

const ratios = [0, 3.6, 2.15, 1.45, 1.05, 0.82];
const centers = [2.96, 3.29, 3.62, 3.95, 4.28];
const shaftSpacing = 0.56;

function casingProfile() {
  // Cross-section follows the two shafts, with a small selector-rail crown.
  const shape = new T.Shape();
  shape.moveTo(-0.77, 0);
  shape.bezierCurveTo(-0.77, 0.32, -0.58, 0.52, -0.25, 0.52);
  shape.lineTo(-0.08, 0.52);
  shape.quadraticCurveTo(0.01, 0.64, 0.16, 0.64);
  shape.lineTo(0.36, 0.64);
  shape.bezierCurveTo(0.64, 0.64, 0.83, 0.35, 0.83, 0);
  shape.bezierCurveTo(0.83, -0.32, 0.64, -0.49, 0.31, -0.49);
  shape.lineTo(-0.25, -0.49);
  shape.bezierCurveTo(-0.58, -0.49, -0.77, -0.3, -0.77, 0);
  shape.closePath();
  return shape;
}

function castingSection(
  length: number,
  hollow: boolean,
  thickness = 0.09,
  steps = 5,
  curveSegments = 24,
) {
  const shape = casingProfile();
  if (hollow) {
    const hole = new T.Path();
    const points = shape.getPoints(24).reverse();
    points.forEach((point, index) => {
      const x = point.x * (1 - thickness),
        y = point.y * (1 - thickness);
      if (index === 0) hole.moveTo(x, y);
      else hole.lineTo(x, y);
    });
    hole.closePath();
    shape.holes.push(hole);
  } else {
    for (const x of [-0.25, 0.31]) {
      const bore = new T.Path();
      bore.absarc(x, 0, 0.1, 0, Math.PI * 2, true);
      shape.holes.push(bore);
    }
  }
  const geometry = new T.ExtrudeGeometry(shape, {
    depth: length,
    bevelEnabled: false,
    steps,
    curveSegments,
  });
  geometry.rotateY(Math.PI / 2);
  return geometry;
}

/** Average only side-wall normals at coincident extrusion vertices. End lands
 * keep their sharp machined face, and UV seams remain untouched. */
function smoothCastingWall(g: T.BufferGeometry) {
  const p = g.getAttribute("position"),
    n = g.getAttribute("normal");
  const sums = new Map<string, T.Vector3>();
  const key = (i: number) =>
    `${Math.round(p.getX(i) * 1e4)},${Math.round(p.getY(i) * 1e4)},${Math.round(p.getZ(i) * 1e4)}`;
  for (let i = 0; i < p.count; i++) {
    if (Math.abs(n.getX(i)) > 0.8) continue;
    const k = key(i),
      sum = sums.get(k) ?? new T.Vector3();
    sum.add(new T.Vector3().fromBufferAttribute(n, i));
    sums.set(k, sum);
  }
  for (let i = 0; i < p.count; i++) {
    if (Math.abs(n.getX(i)) > 0.8) continue;
    const normal = sums.get(key(i))!.clone().normalize();
    n.setXYZ(i, normal.x, normal.y, normal.z);
  }
  return g;
}

/** Physical constant-mesh manual transmission. All transforms are reconstructed
 * from recorded crank/wheel phase and controls, so seeking cannot accumulate motion. */
export class Gearbox {
  readonly group = new T.Group();
  readonly input = new T.Group();
  readonly output = new T.Group();
  readonly layshaft = new T.Group();
  private outputWheels: T.Mesh[] = [];
  private layWheels: T.Mesh[] = [];
  private sleeves: {
    sleeve: T.Group;
    fork: T.Group;
    center: number;
    gears: number[];
  }[] = [];
  private release: T.Group;
  private drivenPlate: T.Mesh;
  /** Axial travel of the driven friction disc per unit of clutch engagement,
   * in the drivetrain's +x direction. The gearbox owns the disc and is its
   * only writer; a rig whose own castings set a different flywheel face
   * injects the travel it needs instead of writing the transform again. */
  clutchDiscTravel = -0.045;
  private inputTransfer: T.Mesh;
  private layTransfer: T.Mesh;
  readonly damage: TransmissionDamage;
  private leakPuddle: T.Mesh;

  constructor(b: AssemblyBuilder, crank: T.Group) {
    this.group.name = "Five-speed manual gearbox";
    b.root.add(this.group);
    const disc = (
      radius: number,
      length: number,
      position: Point,
      color: number,
      parent: T.Object3D,
      shell = false,
      bottom = radius,
    ) => {
      const geometry = b.geometry(
        `gearbox-disc:${radius}:${bottom}:${length}`,
        () => {
          const g = new T.CylinderGeometry(radius, bottom, length, 40);
          g.rotateZ(Math.PI / 2);
          return g;
        },
      );
      return b.mesh(
        geometry,
        position,
        color,
        "other",
        parent,
        "machined",
        shell,
      );
    };
    const flywheel = new T.Group();
    flywheel.name = "Flywheel and clutch pressure assembly";
    crank.add(flywheel);
    disc(0.49, 0.105, [1.99, 0, 0], 0x89959a, flywheel).name =
      "Crankshaft flywheel";
    disc(0.33, 0.075, [2.24, 0, 0], 0x83949a, flywheel).name =
      "Clutch pressure plate";
    const springs: Point[] = [];
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      springs.push([2.29, Math.cos(a) * 0.25, Math.sin(a) * 0.25]);
    }
    b.bolts(springs, flywheel, "other", false, [0, 0, Math.PI / 2], 0.024);
    this.drivenPlate = disc(
      0.315,
      0.028,
      [2.14, 1.04, 0],
      0x796849,
      this.group,
    );
    this.drivenPlate.name = "Clutch friction disc";
    this.drivenPlate.userData.clutch = true;
    const ringGear = b.mesh(
      b.geometry("flywheel-starter-ring-gear", () => {
        const teeth: T.BufferGeometry[] = [];
        for (let i = 0; i < 72; i++) {
          const angle = (i * Math.PI * 2) / 72;
          const tooth = new T.BoxGeometry(0.055, 0.023, 0.028);
          tooth.rotateX(angle);
          tooth.translate(0, Math.cos(angle) * 0.493, Math.sin(angle) * 0.493);
          teeth.push(tooth);
        }
        const merged = mergeGeometries(teeth)!;
        teeth.forEach((geometry) => geometry.dispose());
        return merged;
      }),
      [1.99, 0, 0],
      0xb4c0c3,
      "other",
      flywheel,
      "steel",
    );
    ringGear.name = "Flywheel starter ring teeth";
    disc(0.13, 0.12, [2.14, 0, 0], 0x919d9e, flywheel);

    const bellGeometry = b.geometry("gearbox-bellhousing", () => {
      const g = new T.LatheGeometry(
        [
          [0.64, -0.35],
          [0.65, -0.29],
          [0.6, -0.21],
          [0.54, -0.1],
          [0.49, 0.04],
          [0.44, 0.25],
          [0.43, 0.35],
          [0.38, 0.35],
          [0.4, 0.25],
          [0.45, 0.04],
          [0.5, -0.1],
          [0.56, -0.21],
          [0.6, -0.29],
          [0.59, -0.35],
        ].map(([r, y]) => new T.Vector2(r, y)),
        48,
      );
      g.rotateZ(-Math.PI / 2);
      return g;
    });
    const bell = b.mesh(
      bellGeometry,
      [2.24, 1.04, 0],
      0x64747a,
      "other",
      this.group,
      "cast",
      true,
      -1,
      false,
    );
    bell.name = "Clutch bellhousing";
    bell.castShadow = true;
    const flange = b.ring(
      0.64,
      0.024,
      [1.9, 1.04, 0],
      0x87969b,
      "other",
      this.group,
      "cast",
      true,
    );
    flange.rotation.y = Math.PI / 2;
    b.mesh(
      b.geometry("rear-engine-adapter-plate", () => {
        const shape = new T.Shape();
        [
          [-0.67, -0.49],
          [-0.67, 0.55],
          [-0.55, 0.67],
          [0.55, 0.67],
          [0.67, 0.55],
          [0.67, -0.49],
          [0.4, -0.62],
          [-0.4, -0.62],
        ].forEach(([z, y], i) => (i ? shape.lineTo(z, y) : shape.moveTo(z, y)));
        shape.closePath();
        // The stationary bench adapter surrounds the crankshaft. It cannot
        // have a solid centre across the rotating shaft's path.
        const crankBore = new T.Path();
        crankBore.absarc(0, 0, 0.13, 0, Math.PI * 2, true);
        shape.holes.push(crankBore);
        const g = new T.ExtrudeGeometry(shape, {
          depth: 0.15,
          bevelEnabled: true,
          bevelThickness: 0.012,
          bevelSize: 0.012,
          bevelSegments: 2,
        });
        g.rotateY(Math.PI / 2);
        return g;
      }),
      [1.76, 1.04, 0],
      0x777f74,
      "other",
      this.group,
      "cast",
      true,
    ).name = "Engine to bellhousing adapter plate";
    const flangeBolts: Point[] = [];
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5;
      flangeBolts.push([1.9, 1.04 + Math.cos(a) * 0.61, Math.sin(a) * 0.61]);
    }
    b.bolts(flangeBolts, this.group, "other", true, [0, 0, Math.PI / 2]);
    for (let i = 0; i < 8; i++) {
      const angle = (i * Math.PI) / 4;
      const rib = b.mesh(
        b.geometry("tapered-bellhousing-web", () => {
          const shape = new T.Shape();
          shape.moveTo(-0.28, 0.61);
          shape.lineTo(0.28, 0.41);
          shape.lineTo(0.28, 0.455);
          shape.lineTo(-0.28, 0.65);
          shape.closePath();
          const g = new T.ExtrudeGeometry(shape, {
            depth: 0.047,
            bevelEnabled: false,
          });
          g.translate(0, 0, -0.0235);
          return g;
        }),
        [2.23, 1.04, 0],
        0x839199,
        "other",
        this.group,
        "cast",
        true,
        -1,
        true,
      );
      rib.rotation.x = angle;
      rib.name = "Bellhousing radial casting rib";
    }
    b.box(
      [0.25, 0.18, 0.055],
      [2.23, 1.12, 0.495],
      0x39494f,
      "other",
      this.group,
      "steel",
      true,
    ).name = "Clutch inspection aperture cover";
    this.input.name = "Gearbox input shaft";
    this.input.position.set(2.54, 1.04, 0);
    this.output.name = "Gearbox output shaft";
    this.output.position.set(3.83, 1.04, 0);
    this.layshaft.name = "Gearbox layshaft";
    this.layshaft.position.set(3.51, 1.04, -shaftSpacing);
    this.group.add(this.input, this.output, this.layshaft);
    disc(0.073, 0.99, [0, 0, 0], 0xa9b7bb, this.input);
    disc(0.078, 2.28, [0, 0, 0], 0x9eaeb3, this.output);
    disc(0.065, 1.92, [0, 0, 0], 0x9eaeb3, this.layshaft);
    const spline = b.box(
      [0.78, 0.018, 0.11],
      [0, 0.061, 0],
      0xc2c9c8,
      "other",
      this.input,
      "steel",
      false,
      -1,
      0,
    );
    spline.name = "Input-shaft clutch spline";
    b.box(
      [1.74, 0.018, 0.13],
      [0, 0.061, 0],
      0xc2c9c8,
      "other",
      this.output,
      "steel",
      false,
      -1,
      0,
    );

    const wheel = (name: string, radius: number, x: number, z: number) => {
      const geometry = b.geometry(`gearbox-wheel:${radius}`, () => {
        // A toothed outline shares one draw with the wheel instead of hundreds
        // of individual tooth meshes. The pitch circles meet on the shaft line.
        const shape = new T.Shape();
        const count = Math.max(18, Math.round(radius / 0.0061));
        for (let j = 0; j < count * 4; j++) {
          const a = (j / (count * 4)) * Math.PI * 2;
          const r = radius + (j % 4 === 1 || j % 4 === 2 ? 0.008 : -0.012);
          const y = Math.cos(a) * r,
            z = Math.sin(a) * r;
          if (j === 0) shape.moveTo(y, z);
          else shape.lineTo(y, z);
        }
        shape.closePath();
        const bore = new T.Path();
        bore.absarc(0, 0, 0.082, 0, Math.PI * 2, true);
        shape.holes.push(bore);
        const g = new T.ExtrudeGeometry(shape, {
          depth: 0.112,
          bevelEnabled: true,
          bevelSize: 0.002,
          bevelThickness: 0.002,
          bevelSegments: 1,
          steps: 1,
          curveSegments: 24,
        });
        g.translate(0, 0, -0.056);
        g.rotateY(Math.PI / 2);
        return g;
      });
      const mesh = b.mesh(
        geometry,
        [x, 1.04, z],
        0xa1adb1,
        "other",
        this.group,
        "machined",
      );
      mesh.name = name;
      return mesh;
    };
    this.inputTransfer = wheel("Input constant-mesh drive gear", 0.28, 2.64, 0);
    this.layTransfer = wheel(
      "Layshaft constant-mesh drive gear",
      0.28,
      2.64,
      -shaftSpacing,
    );
    for (let gear = 1; gear <= 5; gear++) {
      const radius = (shaftSpacing * ratios[gear]) / (1 + ratios[gear]);
      this.outputWheels.push(
        wheel(`Gear ${gear} output wheel`, radius, centers[gear - 1], 0),
      );
      this.layWheels.push(
        wheel(
          `Gear ${gear} layshaft wheel`,
          shaftSpacing - radius,
          centers[gear - 1],
          -shaftSpacing,
        ),
      );
    }
    for (const [gears, center, name] of [
      [[1, 2], 3.125, "1–2"],
      [[3, 4], 3.785, "3–4"],
      [[5], 4.45, "5"],
    ] as [number[], number, string][]) {
      const sleeve = new T.Group(),
        fork = new T.Group();
      sleeve.position.set(center, 1.04, 0);
      fork.position.set(center, 1.04, 0);
      sleeve.name = `${name} synchronizer sleeve`;
      fork.name = `${name} selector fork`;
      this.group.add(sleeve, fork);
      disc(0.14, 0.09, [0, 0, 0], 0xb69a66, sleeve);
      for (const offset of [-0.05, 0.05]) {
        const ring = b.ring(
          0.135,
          0.014,
          [offset, 0, 0],
          0xc7af79,
          "other",
          sleeve,
          "bronze",
        );
        ring.rotation.y = Math.PI / 2;
      }
      const forkGeometry = b.geometry("gearbox-selector-fork", () => {
        const g = new T.TorusGeometry(0.158, 0.016, 6, 24, Math.PI * 1.45);
        g.rotateZ(-Math.PI * 0.23);
        g.rotateY(Math.PI / 2);
        return g;
      });
      b.mesh(forkGeometry, [0, 0, 0], 0x5e747d, "other", fork, "steel");
      b.box(
        [0.032, 0.23, 0.032],
        [0, 0.235, 0],
        0x738a92,
        "other",
        fork,
        "steel",
      );
      disc(0.022, 0.44, [0, 0.36, 0], 0x9eb0b8, fork);
      this.sleeves.push({ sleeve, fork, center, gears });
    }
    this.release = new T.Group();
    this.release.name = "Clutch release bearing and fork";
    this.release.position.set(2.38, 1.04, 0);
    this.group.add(this.release);
    disc(0.12, 0.075, [0, 0, 0], 0x9aa7a9, this.release);
    b.box(
      [0.045, 0.08, 0.46],
      [0, 0, 0.2],
      0x5e7078,
      "other",
      this.release,
      "steel",
    );

    // The casting has an actual wall and cavity, rather than four planar
    // boxes. Its rear taper follows the smaller fifth-gear pair.
    const casing = b.mesh(
      b.geometry("rounded-tapered-gearbox-casting", () => {
        const geometry = castingSection(1.94, true);
        const positions = geometry.getAttribute("position");
        for (let i = 0; i < positions.count; i++) {
          const taper =
            1 - T.MathUtils.clamp(positions.getX(i) / 1.94, 0, 1) * 0.13;
          positions.setY(i, positions.getY(i) * taper);
          positions.setZ(i, positions.getZ(i) * taper);
        }
        geometry.computeVertexNormals();
        return smoothCastingWall(geometry);
      }),
      [2.6, 1.04, -0.25],
      0x7d8279,
      "other",
      this.group,
      "cast",
      true,
      -1,
      false,
    );
    casing.name = "Rounded twin-shaft gearbox casting";
    casing.castShadow = true;
    const inspectionCover = b.box(
      [1.72, 0.065, 0.31],
      [3.5, 1.66, -0.46],
      0x878d81,
      "other",
      this.group,
      "cast",
      true,
      -1,
      0.025,
      true,
    );
    inspectionCover.name = "Gearbox inspection cover";
    inspectionCover.rotation.z = -0.043;
    for (const x of [2.6, 4.55]) {
      const cap = b.mesh(
        b.geometry(`rounded-gearbox-end:${x}`, () => {
          const geometry = castingSection(0.07, false);
          if (x > 4) {
            const positions = geometry.getAttribute("position");
            for (let i = 0; i < positions.count; i++) {
              // Leave the bored shaft apertures coaxial while tapering the rim.
              const y = positions.getY(i),
                z = positions.getZ(i);
              if (Math.abs(y) > 0.13 || z > 0.37 || z < -0.43) {
                positions.setY(i, y * 0.87);
                positions.setZ(i, z * 0.87);
              }
            }
            geometry.computeVertexNormals();
          }
          return geometry;
        }),
        [x, 1.04, -0.25],
        0x81959b,
        "other",
        this.group,
        "cast",
        true,
        -1,
        false,
      );
      cap.name = "Bored gearbox end casting";
      cap.castShadow = false;
      for (const z of [0, -shaftSpacing]) {
        const bearing = b.ring(
          0.118,
          0.025,
          [x, 1.04, z],
          0x939fa2,
          "other",
          this.group,
          "machined",
        );
        bearing.rotation.y = Math.PI / 2;
        bearing.userData.boxBearing = true;
        bearing.name = "Gearbox shaft bearing";
      }
    }
    // Cast rectangular ribs grow from the tapered shell; merged into one draw.
    // A tube on the shell reads as another hose rather than a load-bearing web.
    const profile = casingProfile().getPoints(96);
    const webParts: T.BufferGeometry[] = [];
    for (const fraction of [0.08, 0.23, 0.37, 0.56, 0.7, 0.84]) {
      const index = Math.floor((profile.length - 1) * fraction),
        p = profile[index];
      const radial = new T.Vector2(p.y, -p.x).normalize();
      const g = new T.BoxGeometry(1.84, 0.075, 0.055, 5, 1, 1);
      const pos = g.getAttribute("position");
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i) + 0.92,
          taper = 1 - (x / 1.94) * 0.13,
          outward = pos.getY(i) + 0.012,
          across = pos.getZ(i);
        pos.setXYZ(
          i,
          x,
          p.y * taper + radial.x * outward - radial.y * across,
          -p.x * taper + radial.y * outward + radial.x * across,
        );
      }
      g.computeVertexNormals();
      webParts.push(g);
    }
    b.mesh(
      mergeGeometries(webParts)!,
      [2.65, 1.04, -0.25],
      0x858a7f,
      "other",
      this.group,
      "cast",
      true,
    ).name = "Longitudinal gearbox casting web";
    webParts.forEach((g) => g.dispose());
    for (const x of [3.14, 3.68, 4.18]) {
      const taper = 1 - ((x - 2.6) / 1.94) * 0.13;
      const rib = castingSection(0.048, true, 0.1, 1, 12);
      rib.scale(1, taper * 1.047, taper * 1.047);
      b.mesh(
        smoothCastingWall(rib),
        [x, 1.04, -0.25],
        0x858e89,
        "other",
        this.group,
        "cast",
        true,
      ).name = "Gearbox transverse reinforcing rib";
    }
    // The split flanges follow the same two-shaft casting outline, with wide
    // lands around the fasteners. These are structural section seams, not rings in air.
    for (const x of [2.64, 4.48]) {
      const taper = 1 - ((x - 2.6) / 1.94) * 0.13;
      const flangeGeometry = castingSection(0.065, true, 0.135, 1, 12);
      flangeGeometry.scale(1, taper * 1.062, taper * 1.062);
      b.mesh(
        flangeGeometry,
        [x, 1.04, -0.25],
        0x929b98,
        "other",
        this.group,
        "machined",
        true,
      ).name = "Gearbox machined split flange";
      const fasteners: Point[] = [];
      for (const fraction of [0.02, 0.18, 0.38, 0.57, 0.72, 0.91]) {
        const p = profile[Math.floor((profile.length - 1) * fraction)];
        const position: Point = [
          x + 0.018,
          1.04 + p.y * taper,
          -0.25 - p.x * taper,
        ];
        const boss = b.cylinder(
          0.075,
          0.092,
          position,
          0x858f8c,
          "other",
          this.group,
          "cast",
          true,
        );
        boss.rotation.z = Math.PI / 2;
        boss.name = "Gearbox split-flange fastener boss";
        fasteners.push([x + 0.074, position[1], position[2]]);
      }
      b.bolts(
        fasteners,
        this.group,
        "other",
        true,
        [0, 0, Math.PI / 2],
        0.039,
      ).name = "Gearbox split flange bolts";
    }
    disc(0.19, 0.085, [0.92, 0, 0], 0x8799a2, this.output).name =
      "Gearbox output coupling";
    b.bolts(
      centers.map((x) => [x, 1.714 - 0.043 * (x - 3.5), -0.35]),
      this.group,
      "other",
      true,
    );
    this.group.traverse((object) => {
      object.userData.gearbox = true;
    });
    this.damage = new TransmissionDamage(this.group);
    this.leakPuddle = new T.Mesh(
      new T.CircleGeometry(0.5, 48),
      new T.MeshStandardMaterial({
        color: 0x392c15,
        roughness: 0.18,
        metalness: 0.15,
        transparent: true,
        opacity: 0.87,
        depthWrite: false,
      }),
    );
    this.leakPuddle.name = "Gearbox seal oil puddle";
    this.leakPuddle.rotation.x = -Math.PI / 2;
    this.leakPuddle.position.set(3.65, 0.267, 0.12);
    this.leakPuddle.visible = false;
    this.group.add(this.leakPuddle);
  }

  update(s: EngineState, crankAngle: number) {
    this.damage.update(s);
    const leaked = s.transmission?.leakedOil ?? 0;
    this.leakPuddle.visible = leaked > 0.005;
    this.leakPuddle.scale.set(
      Math.min(1.6, 0.15 + Math.sqrt(leaked) * 0.8),
      Math.min(1.3, 0.1 + Math.sqrt(leaked) * 0.65),
      1,
    );
    const gear = Math.max(0, Math.min(5, s.gear ?? 0));
    const outputAngle =
      (s.drivelineAngle ?? 0) * (s.transmission?.finalDrive ?? 4.1);
    // The clutch decouples the engine. In a selected gear the rolling output
    // backdrives the input; in neutral a released input can rest independently.
    const clutch = T.MathUtils.clamp(s.clutch ?? 0, 0, 1);
    // Keep full engine revolutions before applying fractional gear ratios.
    // A bounded 720° crank phase alone makes free wheels jump at each wrap.
    const continuousCrankAngle =
      crankAngle + (s.crankCycles ?? 0) * Math.PI * 4;
    const inputAngle =
      (s.transmission?.bearing ?? 1) < 0.12
        ? 0
        : gear > 0 &&
            (s.transmission?.gears[gear - 1] ?? 1) >= 0.12 &&
            (s.shiftRemaining ?? 0) <= 0
          ? outputAngle * ratios[gear]
          : continuousCrankAngle * (1 - clutch);
    this.input.rotation.x = this.inputTransfer.rotation.x = inputAngle;
    this.layshaft.rotation.x = this.layTransfer.rotation.x = -inputAngle;
    this.output.rotation.x = outputAngle;
    this.drivenPlate.rotation.x = inputAngle;
    // The only write of the friction disc's position: the disc is clamped
    // against the flywheel at full engagement and withdraws as the clutch
    // releases, by the travel the rig asks for.
    this.drivenPlate.position.x = 2.14 + clutch * this.clutchDiscTravel;
    this.release.position.x = 2.38 - clutch * 0.07;
    for (let i = 0; i < 5; i++) {
      this.layWheels[i].rotation.x = -inputAngle;
      this.outputWheels[i].rotation.x =
        gear === i + 1 && (s.transmission?.gears[i] ?? 1) >= 0.12
          ? outputAngle
          : inputAngle / ratios[i + 1];
    }
    for (const selector of this.sleeves) {
      const selected = selector.gears.indexOf(gear);
      const offset = selected < 0 ? 0 : selected === 0 ? -0.075 : 0.075;
      selector.sleeve.position.x = selector.fork.position.x =
        selector.center + offset;
      selector.sleeve.rotation.x = outputAngle;
      const damage = 1 - (s.transmission?.synchronizer ?? 1);
      selector.fork.rotation.z = damage > 0.5 ? damage * 0.23 : 0;
      selector.fork.position.y = 1.04 + (damage > 0.5 ? damage * 0.025 : 0);
    }
  }
}
