import { turboHousing } from "./turbo-housing";
import { intakePlenumGeometry } from "./assembly-connections";
import { BeltDrive } from "./belt-drive";
import * as T from "three";
import { AssemblyBuilder, type Point } from "./geometry";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export interface EngineRig {
  head: T.Group;
  cover: T.Group;
  crank: T.Group;
  cams: T.Group;
  turboRotor: T.Group;
  fan: T.Group;
  gears: { group: T.Group; ratio: number }[];
  belts: BeltDrive[];
  pistons: T.Mesh[];
  rods: T.Mesh[];
  valves: T.Mesh[];
  sleeves: T.Mesh[];
}
const ALUMINUM = 0xaeb9bd,
  STEEL = 0x75868d,
  BLACK = 0x202c32,
  BRONZE = 0xb29562;
export const cylinderX = (i: number) => -1.26 + i * 0.84;

function gasketGeometry() {
  const deck = new T.Shape();
  deck.moveTo(-1.69, -0.73);
  deck.lineTo(1.69, -0.73);
  deck.quadraticCurveTo(1.775, -0.73, 1.775, -0.645);
  deck.lineTo(1.775, 0.645);
  deck.quadraticCurveTo(1.775, 0.73, 1.69, 0.73);
  deck.lineTo(-1.69, 0.73);
  deck.quadraticCurveTo(-1.775, 0.73, -1.775, 0.645);
  deck.lineTo(-1.775, -0.645);
  deck.quadraticCurveTo(-1.775, -0.73, -1.69, -0.73);
  for (let i = 0; i < 4; i++) {
    const bore = new T.Path();
    bore.absarc(cylinderX(i), 0, 0.337, 0, Math.PI * 2, true);
    deck.holes.push(bore);
  }
  for (let i = 0; i < 8; i++)
    for (const z of [-0.6, 0.6]) {
      const passage = new T.Path();
      passage.absarc(
        -1.5 + i * 0.43,
        z,
        i % 2 ? 0.03 : 0.041,
        0,
        Math.PI * 2,
        true,
      );
      deck.holes.push(passage);
    }
  const geometry = new T.ExtrudeGeometry(deck, {
    depth: 0.038,
    bevelEnabled: true,
    bevelThickness: 0.002,
    bevelSize: 0.003,
    bevelSegments: 1,
    curveSegments: 32,
    steps: 1,
  });
  geometry.translate(0, 0, -0.019);
  geometry.rotateX(Math.PI / 2);
  return geometry;
}

function hollowPistonGeometry() {
  // Closed thin crown, open skirt, three genuine machined ring lands.
  return new T.LatheGeometry(
    [
      [0, 0.108],
      [0.252, 0.108],
      [0.255, -0.16],
      [0.283, -0.16],
      [0.297, -0.143],
      [0.3, -0.025],
      [0.288, -0.025],
      [0.288, -0.012],
      [0.3, -0.012],
      [0.3, 0.028],
      [0.289, 0.028],
      [0.289, 0.043],
      [0.3, 0.043],
      [0.3, 0.081],
      [0.289, 0.081],
      [0.289, 0.099],
      [0.3, 0.099],
      [0.3, 0.149],
      [0.293, 0.157],
      [0.175, 0.151],
      [0.13, 0.124],
      [0, 0.124],
    ].map(([x, y]) => new T.Vector2(x, y)),
    64,
  );
}

export function buildCastings(b: AssemblyBuilder, r: EngineRig) {
  b.box(
    [3.5, 1.12, 1.4],
    [0, 1.66, 0],
    0x707d83,
    "block",
    b.root,
    "cast",
    true,
    -1,
    0.105,
    false,
  ).name = "Water-jacket block casting";
  b.mesh(
    b.geometry("bored-multilayer-gasket", gasketGeometry),
    [0, 2.24, 0],
    0x424448,
    "head",
    r.head,
    "steel",
    true,
    -1,
    false,
  ).name = "Multi-layer head gasket";
  const sealing: T.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++)
    for (const y of [-0.022, 0.022]) {
      const g = new T.TorusGeometry(0.338, 0.009, 6, 64);
      g.rotateX(Math.PI / 2);
      g.translate(cylinderX(i), y, 0);
      sealing.push(g);
    }
  const fireRings = b.mesh(
    mergeGeometries(sealing)!,
    [0, 2.24, 0],
    0xc1b58a,
    "head",
    r.head,
    "steel",
    true,
    -1,
    false,
  );
  fireRings.name = "Gasket combustion fire rings";
  sealing.forEach((g) => g.dispose());
  b.box(
    [3.65, 0.35, 1.5],
    [0, 2.46, 0],
    ALUMINUM,
    "head",
    r.head,
    "cast",
    true,
    -1,
    0.065,
    false,
  ).name = "Cylinder head casting";
  b.box(
    [3.68, 0.23, 1.48],
    [0, 2.81, 0],
    BLACK,
    "head",
    r.cover,
    "plastic",
    true,
    -1,
    0.095,
    false,
  ).name = "Ribbed valve cover";
  b.box(
    [3.62, 0.045, 1.46],
    [0, 2.69, 0],
    0x181f24,
    "head",
    r.cover,
    "rubber",
    true,
    -1,
    0.012,
  );
  b.box(
    [3.36, 0.46, 1.31],
    [0, 0.84, 0],
    0x334248,
    "oil",
    b.root,
    "cast",
    true,
    -1,
    0.12,
    false,
  ).name = "Wet sump oil pan";
  b.box(
    [3.6, 0.07, 1.48],
    [0, 1.095, 0],
    ALUMINUM,
    "oil",
    b.root,
    "machined",
    true,
    -1,
    0.02,
  );
  const boltPoints: Point[] = [],
    coverBolts: Point[] = [],
    headBolts: Point[] = [];
  for (let i = 0; i < 8; i++) {
    const x = -1.5 + i * 0.43;
    for (const z of [-0.72, 0.72]) {
      boltPoints.push([x, 1.14, z * 0.96]);
      coverBolts.push([x, 2.956, z * 0.86]);
      headBolts.push([x, 2.645, z * 0.97]);
    }
    b.box(
      [0.065, 0.15, 1.16],
      [x, 0.76, 0],
      0x415158,
      "oil",
      b.root,
      "cast",
      true,
    );
  }
  b.bolts(boltPoints, b.root, "oil");
  b.bolts(coverBolts, r.cover, "head");
  b.bolts(headBolts, r.head, "head");
  for (const z of [-0.46, -0.32, 0.32, 0.46]) {
    b.box(
      [3.08, 0.028, 0.033],
      [0, 2.932, z],
      0x60757b,
      "head",
      r.cover,
      "machined",
      true,
    );
  }
  for (const z of [-0.723, 0.723]) {
    for (let i = 0; i < 4; i++) {
      const plug = b.cylinder(
        0.11,
        0.025,
        [cylinderX(i), 1.75, z > 0 ? 0.716 : -0.6],
        0x9ba7a9,
        "block",
        b.root,
        "machined",
        true,
      );
      plug.rotation.x = Math.PI / 2;
      b.ring(
        0.098,
        0.009,
        [cylinderX(i), 1.75, z > 0 ? 0.736 : -0.62],
        0x3d5056,
        "block",
        b.root,
        "steel",
        true,
      );
    }
    b.box(
      [3.2, 0.035, 0.045],
      [0, 2.02, z],
      0x738087,
      "block",
      b.root,
      "cast",
      true,
    );
  }
  const drain = b.cylinder(
    0.06,
    0.055,
    [1.34, 0.71, 0.651],
    0xadc0c3,
    "oil",
    b.root,
    "machined",
    true,
    -1,
    0.06,
    6,
  );
  drain.rotation.x = Math.PI / 2;
  for (let i = 0; i < 4; i++) {
    const x = cylinderX(i);
    b.cylinder(
      0.095,
      0.12,
      [x, 2.974, 0],
      0x414c50,
      "head",
      r.cover,
      "rubber",
      true,
      i,
    );
    b.box(
      [0.29, 0.2, 0.3],
      [x, 3.09, 0],
      0x303d44,
      "head",
      r.cover,
      "plastic",
      true,
      i,
      0.045,
    ).name = `Cylinder ${i + 1} ignition coil`;
    b.box(
      [0.105, 0.075, 0.15],
      [x, 3.1, -0.21],
      0x232b30,
      "head",
      r.cover,
      "plastic",
      true,
      i,
    );
    b.box(
      [0.2, 0.018, 0.11],
      [x, 3.197, 0],
      0xc0b58a,
      "head",
      r.cover,
      "plastic",
      true,
      i,
      0.005,
    );
    b.cylinder(
      0.037,
      0.19,
      [x, 2.61, 0],
      0xe1e0d6,
      "valve",
      r.head,
      "plastic",
      false,
      i,
    ).name = `Cylinder ${i + 1} ceramic spark plug`;
    b.cylinder(
      0.042,
      0.085,
      [x, 2.47, 0],
      ALUMINUM,
      "valve",
      r.head,
      "machined",
      false,
      i,
      0.042,
      6,
    );
    b.cylinder(
      0.017,
      0.05,
      [x, 2.405, 0],
      STEEL,
      "valve",
      r.head,
      "steel",
      false,
      i,
    );
  }
  b.cylinder(
    0.145,
    0.085,
    [1.55, 2.985, 0.32],
    0xc6a255,
    "head",
    r.cover,
    "plastic",
    true,
    -1,
    0.145,
    12,
  ).name = "Oil filler cap";
  b.box(
    [0.18, 0.035, 0.055],
    [1.55, 3.04, 0.32],
    BLACK,
    "head",
    r.cover,
    "plastic",
    true,
  );
  b.pipe(
    [
      [-1.55, 3.03, -0.27],
      [-1.4, 3.05, -0.4],
      [1.4, 3.05, -0.4],
      [1.6, 2.9, -0.45],
    ],
    0.032,
    BLACK,
    "head",
    r.cover,
    "rubber",
    true,
  ).name = "Ignition loom";
  for (let i = 0; i < 4; i++)
    b.pipe(
      [
        [cylinderX(i), 3.09, -0.26],
        [cylinderX(i), 3.08, -0.38],
      ],
      0.018,
      0x73675a,
      "head",
      r.cover,
      "rubber",
      true,
      i,
    );
}

function springGeometry() {
  const points: T.Vector3[] = [];
  for (let i = 0; i <= 96; i++) {
    const a = (i / 96) * Math.PI * 12;
    points.push(
      new T.Vector3(Math.cos(a) * 0.065, (i / 96) * 0.22, Math.sin(a) * 0.065),
    );
  }
  return new T.TubeGeometry(new T.CatmullRomCurve3(points), 96, 0.01, 5, false);
}

export function buildInternals(b: AssemblyBuilder, r: EngineRig) {
  r.crank.position.y = 1.04;
  const shaft = b.cylinder(
    0.105,
    3.9,
    [0, 0, 0],
    STEEL,
    "bearing",
    r.crank,
    "machined",
  );
  shaft.rotation.z = Math.PI / 2;
  for (let i = 0; i < 5; i++) {
    const x = -1.68 + i * 0.84;
    const journal = b.cylinder(
      0.15,
      0.19,
      [x, 0, 0],
      ALUMINUM,
      "bearing",
      r.crank,
      "machined",
    );
    journal.rotation.z = Math.PI / 2;
    const saddle = b.ring(
      0.162,
      0.045,
      [x, 1.04, 0],
      0xb3a276,
      "bearing",
      b.root,
      "bronze",
    );
    saddle.rotation.y = Math.PI / 2;
    b.box([0.15, 0.15, 0.45], [x, 0.88, 0], STEEL, "bearing", b.root, "cast");
  }
  for (let i = 0; i < 4; i++) {
    const x = cylinderX(i),
      phase = i === 0 || i === 3 ? 0 : Math.PI;
    const throwGroup = new T.Group();
    throwGroup.rotation.x = phase;
    r.crank.add(throwGroup);
    const pin = b.cylinder(
      0.115,
      0.34,
      [x, 0.21, 0],
      0xb4bfc3,
      "bearing",
      throwGroup,
      "machined",
      false,
      i,
    );
    pin.rotation.z = Math.PI / 2;
    for (const dx of [-0.23, 0.23]) {
      const web = b.cylinder(
        0.265,
        0.105,
        [x + dx, -0.055, 0],
        STEEL,
        "bearing",
        throwGroup,
        "cast",
        false,
        i,
        0.265,
        24,
      );
      web.rotation.z = Math.PI / 2;
      web.scale.z = 0.78;
      const cheek = b.box(
        [0.11, 0.35, 0.27],
        [x + dx, 0.055, 0],
        STEEL,
        "bearing",
        throwGroup,
        "cast",
        false,
        i,
        0.07,
      );
      cheek.name = "Crank counterweight";
    }
    const sleeveGeometry = b.geometry(
      "sleeve",
      () => new T.CylinderGeometry(0.337, 0.337, 0.99, 40, 16, true),
    );
    const sleeve = b.mesh(
      sleeveGeometry,
      [x, 1.81, 0],
      0x627c86,
      "block",
      b.root,
      "machined",
      true,
      i,
      false,
    );
    sleeve.name = `Cylinder ${i + 1} liner`;
    r.sleeves.push(sleeve);
    const piston = b.mesh(
      b.geometry("hollow-piston-skirt-and-ring-lands", hollowPistonGeometry),
      [x, 1.94, 0],
      0xb9c3c8,
      "piston",
      b.root,
      "machined",
      false,
      i,
    );
    piston.castShadow = true;
    piston.name = `Cylinder ${i + 1} piston`;
    r.pistons.push(piston);
    // A machined shallow bowl and two valve reliefs on the crown.
    const bowl = b.geometry(
      "piston-crown",
      () =>
        new T.LatheGeometry(
          [
            new T.Vector2(0, 0.127),
            new T.Vector2(0.13, 0.127),
            new T.Vector2(0.175, 0.156),
            new T.Vector2(0.295, 0.161),
          ],
          40,
        ),
    );
    b.mesh(bowl, [0, 0, 0], 0xcbd3d5, "piston", piston, "machined", false, i);
    for (const z of [-0.13, 0.13])
      b.cylinder(
        0.061,
        0.006,
        [0.105, 0.164, z],
        0x8e9a9f,
        "piston",
        piston,
        "steel",
        false,
        i,
      );
    for (let j = 0; j < 3; j++) {
      const ring = b.ring(
        0.3,
        0.011,
        [0, 0.09 - j * 0.052, 0],
        j === 2 ? 0xa58f63 : 0x425056,
        "piston",
        piston,
        "steel",
        false,
        i,
      );
      ring.rotation.x = Math.PI / 2;
    }
    const wristPin = b.cylinder(
      0.062,
      0.59,
      [0, 0, 0],
      STEEL,
      "piston",
      piston,
      "machined",
      false,
      i,
    );
    wristPin.rotation.z = Math.PI / 2;
    for (const pinX of [-0.2, 0.2]) {
      const boss = b.mesh(
        b.geometry(
          "wrist-pin-boss",
          () =>
            new T.LatheGeometry(
              [
                new T.Vector2(0.063, -0.048),
                new T.Vector2(0.09, -0.048),
                new T.Vector2(0.093, 0.042),
                new T.Vector2(0.063, 0.042),
                new T.Vector2(0.063, -0.048),
              ],
              32,
            ),
        ),
        [pinX, 0, 0],
        0x8b989c,
        "piston",
        piston,
        "cast",
        false,
        i,
      );
      boss.rotation.z = Math.PI / 2;
      boss.name = "Cast wrist-pin support boss";
    }
    const rod = b.box(
      [0.12, 0.62, 0.1],
      [x, 1.42, 0],
      0xa2967c,
      "rod",
      b.root,
      "steel",
      false,
      i,
      0.025,
    );
    rod.castShadow = true;
    rod.name = `Cylinder ${i + 1} connecting rod`;
    r.rods.push(rod);
    // I-beam flanges, bronze small end, split big-end cap and bolt heads.
    for (const z of [-0.065, 0.065])
      b.box(
        [0.15, 0.5, 0.033],
        [0, 0, z],
        0xc1b59b,
        "rod",
        rod,
        "machined",
        false,
        i,
        0.009,
      );
    const small = b.ring(
      0.074,
      0.024,
      [0, 0.375, 0],
      BRONZE,
      "rod",
      rod,
      "bronze",
      false,
      i,
    );
    small.rotation.y = Math.PI / 2;
    const big = b.ring(
      0.133,
      0.042,
      [0, -0.375, 0],
      0xb5a98e,
      "rod",
      rod,
      "steel",
      false,
      i,
    );
    big.rotation.y = Math.PI / 2;
    b.box(
      [0.15, 0.066, 0.28],
      [0, -0.491, 0],
      STEEL,
      "bearing",
      rod,
      "machined",
      false,
      i,
      0.013,
    );
    for (const z of [-0.17, 0.17])
      b.cylinder(
        0.027,
        0.1,
        [0, -0.39, z],
        STEEL,
        "rod",
        rod,
        "machined",
        false,
        i,
        0.027,
        6,
      );
    for (let v = 0; v < 4; v++) {
      const valve = b.mesh(
        b.geometry(
          "subdivided-valve-stem",
          () => new T.CylinderGeometry(0.023, 0.023, 0.4, 24, 12),
        ),
        [x + ((v % 2) - 0.5) * 0.22, 2.46, v < 2 ? -0.24 : 0.24],
        ALUMINUM,
        "valve",
        r.head,
        "machined",
        false,
        i,
      );
      valve.name = `Cylinder ${i + 1} ${v < 2 ? "intake" : "exhaust"} valve`;
      r.valves.push(valve);
      b.cylinder(
        v < 2 ? 0.105 : 0.088,
        0.021,
        [0, -0.202, 0],
        STEEL,
        "valve",
        valve,
        "machined",
        false,
        i,
        v < 2 ? 0.11 : 0.093,
      );
      b.mesh(
        b.geometry("valve-spring", springGeometry),
        [0, -0.014, 0],
        0x687578,
        "valve",
        valve,
        "steel",
        false,
        i,
      );
      b.cylinder(
        0.081,
        0.029,
        [0, 0.208, 0],
        STEEL,
        "valve",
        valve,
        "machined",
        false,
        i,
      );
    }
  }
  for (const z of [-0.24, 0.24]) {
    const camGroup = new T.Group();
    camGroup.position.set(0, 2.72, z);
    r.cams.add(camGroup);
    const cam = b.cylinder(
      0.055,
      3.55,
      [0, 0, 0],
      BRONZE,
      "valve",
      camGroup,
      "machined",
    );
    cam.rotation.z = Math.PI / 2;
    for (let i = 0; i < 8; i++) {
      const lobe = b.cylinder(
        0.095,
        0.085,
        [-1.37 + i * 0.39, 0.028, 0],
        ALUMINUM,
        "valve",
        camGroup,
        "machined",
        false,
        Math.min(3, Math.floor(i / 2)),
      );
      lobe.rotation.z = Math.PI / 2;
      lobe.scale.z = 0.82;
    }
    for (let i = 0; i < 5; i++)
      b.box(
        [0.13, 0.14, 0.22],
        [-1.68 + i * 0.84, 2.75, z],
        STEEL,
        "valve",
        r.head,
        "cast",
      );
  }
}

function gear(
  b: AssemblyBuilder,
  r: EngineRig,
  position: Point,
  radius: number,
  ratio: number,
  zone: "valve" | "bearing" | "other" = "other",
) {
  const group = new T.Group();
  group.position.set(...position);
  b.root.add(group);
  r.gears.push({ group, ratio });
  const wheel = b.cylinder(
    radius,
    0.085,
    [0, 0, 0],
    STEEL,
    zone,
    group,
    "machined",
    true,
  );
  wheel.rotation.z = Math.PI / 2;
  const lip = b.ring(
    radius - 0.024,
    0.022,
    [0.055, 0, 0],
    0xc2c8c8,
    zone,
    group,
    "machined",
    true,
  );
  lip.rotation.y = Math.PI / 2;
  const hub = b.cylinder(
    radius * 0.3,
    0.13,
    [0, 0, 0],
    ALUMINUM,
    zone,
    group,
    "machined",
    true,
  );
  hub.rotation.z = Math.PI / 2;
  const teeth: Point[] = [],
    spokes: Point[] = [];
  const count = Math.max(12, Math.round(radius * 202));
  for (let j = 0; j < count; j++) {
    const a = (j / count) * Math.PI * 2;
    teeth.push([
      0,
      Math.cos(a) * radius * 1.0275,
      Math.sin(a) * radius * 1.0275,
    ]);
  }
  // Teeth and web holes are instanced instead of dozens of individual draws.
  const toothGeo = b.geometry(
    `gear-tooth:${radius}`,
    () => new T.BoxGeometry(0.073, radius * 0.11, 0.017),
  );
  const toothMesh = new T.InstancedMesh(toothGeo, wheel.material, teeth.length),
    dummy = new T.Object3D();
  teeth.forEach((p, i) => {
    dummy.position.set(...p);
    dummy.rotation.x = (i / count) * Math.PI * 2;
    dummy.updateMatrix();
    toothMesh.setMatrixAt(i, dummy.matrix);
  });
  group.add(toothMesh);
  b.zones.push({ ...b.zones.find((z) => z.mesh === wheel)!, mesh: toothMesh });
  for (let j = 0; j < 6; j++) {
    const a = (j / 6) * Math.PI * 2;
    spokes.push([
      0.047,
      Math.cos(a) * radius * 0.63,
      Math.sin(a) * radius * 0.63,
    ]);
  }
  for (const p of spokes) {
    const hole = b.cylinder(
      radius * 0.15,
      0.008,
      p,
      0x1a272c,
      zone,
      group,
      "rubber",
      true,
    );
    hole.rotation.z = Math.PI / 2;
  }
  b.bolts(
    [[0.085, 0, 0]],
    group,
    zone,
    true,
    [0, 0, Math.PI / 2],
    radius * 0.16,
  );
  return group;
}

export function buildTimingAndAccessories(b: AssemblyBuilder, r: EngineRig) {
  gear(b, r, [-1.91, 1.04, 0], 0.109, 1, "bearing");
  for (const z of [-0.24, 0.24]) {
    const camGear = gear(b, r, [-1.91, 2.72, z], 0.218, 0.5, "valve");
    // Head gears rise with the head when the assembly is exploded.
    r.head.attach(camGear);
  }
  r.belts.push(
    new BeltDrive(
      b,
      "Toothed timing belt",
      [
        { y: 1.04, z: 0, radius: 0.115 },
        { y: 2.72, z: 0.24, radius: 0.23 },
        { y: 2.72, z: -0.24, radius: 0.23 },
      ],
      -1.91,
      0.115,
    ),
  );
  b.box(
    [0.11, 0.65, 0.58],
    [-1.82, 1.72, 0],
    0x56676d,
    "block",
    b.root,
    "cast",
    true,
  );
  const alternator = new T.Group();
  alternator.position.set(-1.8, 1.27, -0.99);
  b.root.add(alternator);
  const housing = b.cylinder(
    0.26,
    0.42,
    [0, 0, 0],
    0x9cabaf,
    "other",
    alternator,
    "cast",
    true,
  );
  housing.rotation.z = Math.PI / 2;
  for (const x of [-0.15, 0.15]) {
    const ring = b.ring(
      0.225,
      0.024,
      [x, 0, 0],
      STEEL,
      "other",
      alternator,
      "machined",
      true,
    );
    ring.rotation.y = Math.PI / 2;
  }
  for (let j = 0; j < 12; j++) {
    const a = (j / 12) * Math.PI * 2;
    const slot = b.box(
      [0.3, 0.042, 0.028],
      [0, Math.cos(a) * 0.248, Math.sin(a) * 0.248],
      0x35484d,
      "other",
      alternator,
      "rubber",
      true,
    );
    slot.rotation.x = a;
  }
  gear(b, r, [-2.06, 1.04, 0], 0.231, 1, "bearing");
  gear(b, r, [-2.06, 1.27, -0.99], 0.11, 2.1);
  r.belts.push(
    new BeltDrive(
      b,
      "Accessory serpentine belt",
      [
        { y: 1.04, z: 0, radius: 0.236 },
        { y: 1.27, z: -0.99, radius: 0.115 },
      ],
      -2.06,
      0.231,
      0.068,
    ),
  );
  b.box(
    [0.38, 0.1, 0.45],
    [-1.8, 1.04, -0.9],
    STEEL,
    "block",
    b.root,
    "cast",
    true,
  );
  const filter = b.cylinder(
    0.17,
    0.39,
    [0.83, 1.29, -0.89],
    0x29495b,
    "oil",
    b.root,
    "plastic",
    true,
  );
  filter.rotation.x = -0.22;
  filter.name = "Spin-on oil filter";
  b.box(
    [0.29, 0.14, 0.35],
    [0.83, 1.47, -0.68],
    0x889087,
    "oil",
    b.root,
    "cast",
    true,
  ).name = "Oil filter cast mounting adapter";
  for (const y of [1.11, 1.45]) {
    const rim = b.ring(
      0.168,
      0.012,
      [0.83, y, -0.89],
      STEEL,
      "oil",
      b.root,
      "steel",
      true,
    );
    rim.rotation.x = Math.PI / 2;
  }
  b.box(
    [0.19, 0.13, 0.015],
    [0.83, 1.29, -1.059],
    0xd3cbb8,
    "oil",
    b.root,
    "plastic",
    true,
    -1,
    0.004,
  );
  b.pipe(
    [
      [1.45, 1.13, -0.64],
      [1.6, 1.72, -0.7],
      [1.53, 2.32, -0.72],
    ],
    0.018,
    BRONZE,
    "oil",
    b.root,
    "bronze",
    true,
  ).name = "Dipstick guide";
  const dipstick = b.ring(
    0.084,
    0.024,
    [1.53, 2.43, -0.72],
    0xe4b15e,
    "oil",
    b.root,
    "plastic",
    true,
  );
  dipstick.rotation.y = 0.35;
  b.pipe(
    [
      [-1.37, 1.34, -1.11],
      [-0.8, 1.25, -0.89],
      [0.1, 1.41, -0.81],
      [1.52, 2.4, -0.74],
    ],
    0.021,
    BLACK,
    "other",
    b.root,
    "rubber",
    true,
  ).name = "Engine sensor loom";
}

export function buildInduction(b: AssemblyBuilder, r: EngineRig) {
  for (let i = 0; i < 4; i++) {
    const x = cylinderX(i);
    b.pipe(
      [
        [x, 2.39, 0.74],
        [x, 2.31, 0.92],
        [x + 0.06, 2.14, 1.1],
      ],
      0.082,
      0x747165,
      "exhaust",
      b.root,
      "steel",
      true,
      i,
    ).name = `Cylinder ${i + 1} exhaust runner`;
    b.box(
      [0.35, 0.21, 0.07],
      [x, 2.39, 0.775],
      0xa5a18f,
      "exhaust",
      r.head,
      "machined",
      true,
      i,
      0.035,
    );
    b.pipe(
      [
        [x, 2.39, -0.74],
        [x, 2.36, -0.9],
        [x, 2.15, -1.04],
        [x, 2.12, -1.27],
      ],
      0.104,
      0x93998f,
      "head",
      b.root,
      "cast",
      true,
      i,
    ).name = `Cylinder ${i + 1} intake runner`;
    b.box(
      [0.31, 0.24, 0.055],
      [x, 2.39, -0.765],
      0xa8aca0,
      "head",
      r.head,
      "machined",
      true,
      i,
      0.016,
    ).name = `Cylinder ${i + 1} intake port flange`;
    b.bolts(
      [
        [x - 0.12, 2.39, -0.805],
        [x + 0.12, 2.39, -0.805],
      ],
      r.head,
      "head",
      true,
      [Math.PI / 2, 0, 0],
      0.025,
    );
    const flange = b.ring(
      0.091,
      0.019,
      [x, 2.39, 0.823],
      0xc4c0ae,
      "exhaust",
      r.head,
      "machined",
      true,
      i,
    );
    flange.rotation.y = 0.15;
  }
  b.mesh(
    b.geometry("hollow-oval-intake-plenum", intakePlenumGeometry),
    [0.1, 2.17, -1.35],
    0x91988d,
    "head",
    b.root,
    "cast",
    true,
    -1,
    false,
  ).name = "Intake plenum";
  for (let i = 0; i < 2; i++)
    b.box(
      [2.58, 0.018, 0.025],
      [0.05, 2.4, -1.35 + (i === 0 ? -0.06 : 0.06)],
      0xa4aa9e,
      "head",
      b.root,
      "cast",
      true,
    );
  b.pipe(
    [
      [-1.4, 2.14, 1.1],
      [1.8, 2.14, 1.1],
    ],
    0.12,
    0x747165,
    "exhaust",
    b.root,
    "cast",
    true,
  ).name = "Cast exhaust log collector";
  const cap = b.cylinder(
    0.12,
    0.04,
    [-1.41, 2.14, 1.1],
    0x747165,
    "exhaust",
    b.root,
    "cast",
    true,
  );
  cap.rotation.z = Math.PI / 2;
  const turbo = new T.Group();
  turbo.name = "Turbocharger cartridge and housings";
  turbo.position.set(2.15, 1.95, 0.7);
  b.root.add(turbo);
  b.mesh(
    b.geometry("compressor-volute", () => turboHousing(0.3, 0.13)),
    [0, 0, 0],
    0xa0b4ba,
    "turbo",
    turbo,
    "cast",
    true,
    -1,
    false,
  ).name = "Compressor scroll housing";
  b.mesh(
    b.geometry("turbine-volute", () => turboHousing(0.33, 0.13)),
    [0, 0, 0.49],
    0x74645a,
    "turbo",
    turbo,
    "cast",
    true,
    -1,
    false,
  ).name = "Hot turbine scroll housing";
  const core = b.cylinder(
    0.15,
    0.27,
    [0, 0, 0.25],
    0x465860,
    "turbo",
    turbo,
    "machined",
    true,
  );
  core.rotation.x = Math.PI / 2;
  for (const z of [0.13, 0.38])
    b.ring(0.175, 0.022, [0, 0, z], STEEL, "turbo", turbo, "machined", true);
  // Open inlet, bevel and backing plate expose the machined impeller.
  b.ring(
    0.237,
    0.047,
    [0, 0, -0.11],
    0xc6d0d3,
    "turbo",
    turbo,
    "machined",
    true,
  );
  b.ring(
    0.27,
    0.014,
    [0, 0, -0.145],
    0x829ba4,
    "turbo",
    turbo,
    "machined",
    true,
  );
  const backing = b.cylinder(
    0.224,
    0.026,
    [0, 0, -0.065],
    0x3d535b,
    "turbo",
    turbo,
    "steel",
    true,
  );
  backing.rotation.x = Math.PI / 2;
  r.turboRotor.position.set(0, 0, -0.112);
  turbo.add(r.turboRotor);
  const hub = b.cylinder(
    0.035,
    0.1,
    [0, 0, 0],
    0xcdd7da,
    "turbo",
    r.turboRotor,
    "machined",
    false,
    -1,
    0.064,
  );
  hub.rotation.x = Math.PI / 2;
  const bladeShape = new T.Shape();
  bladeShape.moveTo(0.035, 0);
  bladeShape.quadraticCurveTo(0.17, -0.022, 0.21, 0.075);
  bladeShape.lineTo(0.18, 0.085);
  bladeShape.quadraticCurveTo(0.15, 0.018, 0.035, 0.018);
  bladeShape.closePath();
  const bladeGeo = b.geometry(
    "impeller-blade",
    () =>
      new T.ExtrudeGeometry(bladeShape, {
        depth: 0.027,
        bevelEnabled: true,
        bevelSegments: 1,
        steps: 1,
        bevelSize: 0.004,
        bevelThickness: 0.004,
        curveSegments: 12,
      }),
  );
  for (let i = 0; i < 11; i++) {
    const blade = b.mesh(
      bladeGeo,
      [0, 0, -0.021],
      0xc0d0d6,
      "turbo",
      r.turboRotor,
      "machined",
      false,
    );
    blade.rotation.z = (i * Math.PI * 2) / 11;
  }
  const clampBolts: Point[] = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    clampBolts.push([Math.cos(a) * 0.295, Math.sin(a) * 0.295, -0.13]);
  }
  b.bolts(clampBolts, turbo, "turbo", true, [Math.PI / 2, 0, 0], 0.026);
  b.pipe(
    [
      [2.15, 1.95, 1.34],
      [2.15, 1.95, 1.62],
      [2.73, 1.48, 1.4],
      [3.18, 0.87, 1.18],
    ],
    0.112,
    0x5d605f,
    "exhaust",
    b.root,
    "steel",
    true,
  ).name = "Turbo downpipe";
  b.pipe(
    [
      [2.15, 2.09, 0.93],
      [1.8, 2.13, 0.89],
      [1.65, 1.62, 0.78],
    ],
    0.025,
    0x6c7c80,
    "oil",
    b.root,
    "steel",
    true,
  ).name = "Braided turbo oil feed";
  // Closely spaced alternating metal ferrules suggest braid without a texture asset.
  const oilCurve = new T.CatmullRomCurve3([
    new T.Vector3(2.15, 2.09, 0.93),
    new T.Vector3(1.8, 2.13, 0.89),
    new T.Vector3(1.65, 1.62, 0.78),
  ]);
  const ferrules = new T.InstancedMesh(
    b.geometry("braid-ferrule", () => new T.TorusGeometry(0.026, 0.006, 4, 8)),
    b.material(0xa2adb0, "oil", "steel", -1, true, true),
    44,
  );
  const dummy = new T.Object3D();
  for (let i = 0; i < 44; i++) {
    const t = i / 43;
    dummy.position.copy(oilCurve.getPoint(t));
    dummy.quaternion.setFromUnitVectors(
      new T.Vector3(0, 0, 1),
      oilCurve.getTangent(t),
    );
    dummy.updateMatrix();
    ferrules.setMatrixAt(i, dummy.matrix);
  }
  b.root.add(ferrules);
  b.zones.push({
    ...b.zones.find((z) => z.zone === "oil")!,
    mesh: ferrules,
    base: new T.Color(0xa2adb0),
    detail: true,
    metalness: 0.86,
    roughness: 0.34,
    castsShadow: false,
  });
  b.pipe(
    [
      [2.16, 1.8, 0.91],
      [1.99, 1.3, 0.9],
      [1.57, 1.07, 0.58],
    ],
    0.041,
    BLACK,
    "oil",
    b.root,
    "rubber",
    true,
  );
}

export function buildCooling(b: AssemblyBuilder, r: EngineRig) {
  b.box(
    [0.22, 1.55, 1.9],
    [-2.65, 1.7, 0],
    0x273431,
    "coolant",
    b.root,
    "cast",
    true,
    -1,
    0.04,
    false,
  ).name = "Aluminum radiator";
  for (const y of [0.98, 2.42])
    b.box(
      [0.3, 0.16, 2.0],
      [-2.65, y, 0],
      0x283a43,
      "coolant",
      b.root,
      "plastic",
      true,
    );
  for (const z of [-0.96, 0.96])
    b.box(
      [0.3, 1.5, 0.13],
      [-2.65, 1.7, z],
      STEEL,
      "coolant",
      b.root,
      "cast",
      true,
    );
  // One merged fin pack remains one draw, but a strike bends only local vertices.
  // Instancing the strip geometry would deform all 54 rows together.
  const fins = b.mesh(
    b.geometry("deformable-radiator-fin-pack", () => {
      const rows: T.BufferGeometry[] = [];
      for (let i = 0; i < 54; i++) {
        const row = new T.BoxGeometry(0.027, 0.018, 1.8, 1, 1, 24);
        row.translate(-2.785, 1.06 + i * 0.024, 0);
        rows.push(row);
      }
      const geometry = mergeGeometries(rows)!;
      rows.forEach((row) => row.dispose());
      return geometry;
    }),
    [0, 0, 0],
    0x748c95,
    "coolant",
    b.root,
    "machined",
    true,
  );
  fins.name = "Deformable radiator fin pack";
  fins.userData.impactMaterial = "thin";
  fins.userData.impactThickness = 0.8;
  // Fan axis follows crankshaft axis; open shroud reveals seven swept blades.
  const shroud = b.mesh(
    b.geometry("deep-fan-shroud", () => {
      const g = new T.LatheGeometry(
        [
          [0.605, -0.14],
          [0.649, -0.14],
          [0.66, -0.1],
          [0.65, 0.14],
          [0.605, 0.14],
          [0.605, -0.14],
        ].map((p) => new T.Vector2(...(p as [number, number]))),
        48,
      );
      g.rotateZ(Math.PI / 2);
      return g;
    }),
    [-2.4, 1.69, 0],
    0x1f2a30,
    "coolant",
    b.root,
    "plastic",
    true,
  );
  shroud.name = "Radiator fan duct";
  b.mesh(
    b.geometry("fan-square-mounting-panel", () => {
      const shape = new T.Shape();
      shape.moveTo(-0.87, -0.7);
      shape.lineTo(0.87, -0.7);
      shape.lineTo(0.87, 0.7);
      shape.lineTo(-0.87, 0.7);
      shape.closePath();
      const bore = new T.Path();
      bore.absarc(0, 0, 0.612, 0, Math.PI * 2, true);
      shape.holes.push(bore);
      const g = new T.ExtrudeGeometry(shape, {
        depth: 0.035,
        bevelEnabled: false,
        curveSegments: 40,
      });
      g.rotateY(Math.PI / 2);
      return g;
    }),
    [-2.525, 1.69, 0],
    0x313a34,
    "coolant",
    b.root,
    "plastic",
    true,
  ).name = "Fan shroud radiator mounting panel";
  r.fan.position.set(-2.38, 1.69, 0);
  r.fan.name = "Seven swept radiator fan blades";
  b.root.add(r.fan);
  const fanHub = b.cylinder(
    0.125,
    0.16,
    [0, 0, 0],
    BLACK,
    "coolant",
    r.fan,
    "plastic",
    true,
  );
  fanHub.rotation.z = Math.PI / 2;
  const shape = new T.Shape();
  shape.moveTo(0.1, 0);
  shape.quadraticCurveTo(0.35, -0.17, 0.56, -0.09);
  shape.lineTo(0.53, 0.055);
  shape.quadraticCurveTo(0.28, -0.02, 0.1, 0.06);
  shape.closePath();
  const bladeGeo = b.geometry(
    "cooling-fan-blade",
    () =>
      new T.ExtrudeGeometry(shape, {
        depth: 0.015,
        bevelEnabled: true,
        bevelSegments: 1,
        bevelSize: 0.01,
        bevelThickness: 0.006,
        curveSegments: 10,
      }),
  );
  bladeGeo.rotateY(Math.PI / 2);
  const bladePositions = bladeGeo.getAttribute("position");
  for (let j = 0; j < bladePositions.count; j++)
    bladePositions.setX(
      j,
      bladePositions.getX(j) + bladePositions.getY(j) * 0.45,
    );
  bladeGeo.computeVertexNormals();
  for (let i = 0; i < 7; i++) {
    const blade = b.mesh(
      bladeGeo,
      [0, 0, 0],
      i === 0 ? 0x454d44 : 0x38413b,
      "coolant",
      r.fan,
      "plastic",
      true,
    );
    blade.rotation.x = (i * Math.PI * 2) / 7;
    blade.name = `Cooling fan blade ${i + 1}`;
  }
  b.pipe(
    [
      [-1.6, 2.38, -0.42],
      [-2.13, 2.47, -0.51],
      [-2.65, 2.35, -0.6],
    ],
    0.087,
    0x293e46,
    "coolant",
    b.root,
    "rubber",
    true,
  );
  b.pipe(
    [
      [-2.65, 1.12, 0.6],
      [-2.15, 1.16, 0.64],
      [-1.62, 1.32, 0.56],
    ],
    0.087,
    0x293e46,
    "coolant",
    b.root,
    "rubber",
    true,
  );
  b.cylinder(
    0.083,
    0.057,
    [-2.65, 2.53, 0.69],
    ALUMINUM,
    "coolant",
    b.root,
    "machined",
    true,
    -1,
    0.083,
    8,
  );
  for (const p of [
    [-1.62, 2.38, -0.42],
    [-2.55, 2.37, -0.6],
    [-2.53, 1.12, 0.6],
    [-1.65, 1.31, 0.56],
    [2.15, 1.59, 0.7],
    [1.59, 2.21, -1.16],
  ] as Point[]) {
    const clamp = b.ring(
      0.094,
      0.013,
      p,
      0xa9b6ba,
      "coolant",
      b.root,
      "machined",
      true,
    );
    clamp.rotation.y = Math.PI / 2;
    b.box(
      [0.039, 0.035, 0.055],
      [p[0], p[1] + 0.099, p[2]],
      STEEL,
      "coolant",
      b.root,
      "machined",
      true,
      -1,
      0.004,
    );
  }
  b.box(
    [0.36, 0.58, 0.35],
    [-2.18, 1.7, -1.15],
    0x8fa7a6,
    "coolant",
    b.root,
    "plastic",
    true,
    -1,
    0.06,
  ).name = "Coolant expansion tank";
  b.cylinder(
    0.08,
    0.065,
    [-2.18, 2.04, -1.15],
    BLACK,
    "coolant",
    b.root,
    "plastic",
    true,
    -1,
    0.08,
    10,
  );
}
