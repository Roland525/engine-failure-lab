import * as T from "three";
import {
  mergeGeometries,
  toCreasedNormals,
} from "three/addons/utils/BufferGeometryUtils.js";
import { AssemblyBuilder, type Point } from "./geometry";
import { connectedPipe } from "./assembly-connections";
import type { EngineRig } from "./detailing";
import {
  shapedPlenumGeometry,
  shapedIntakeRunnerGeometry,
  ventilatedAlternatorBody,
  alternatorEndFrame,
} from "./housing-forms";

const alloy = 0x909b9f,
  steel = 0x6d797d,
  polymer = 0x252d2f;
const boreX = [-1.26, -0.42, 0.42, 1.26];

/** Refine registered surfaces in place: hammer IDs and diagnostic visibility
 * still refer to the original assembly zones, with no extra overlay shell. */
export function refineMechanicalForms(b: AssemblyBuilder) {
  const replace = (mesh: T.Mesh, key: string, make: () => T.BufferGeometry) => {
    mesh.geometry = b.geometry(key, make);
  };
  const plenum = b.root.getObjectByName("Intake plenum") as T.Mesh;
  replace(plenum, "scalloped-cast-intake-reservoir", shapedPlenumGeometry);
  for (let i = 0; i < 4; i++) {
    const runner = b.root.getObjectByName(
      `Cylinder ${i + 1} intake runner`,
    ) as T.Mesh;
    replace(runner, `arched-intake-runner:${i}`, () =>
      shapedIntakeRunnerGeometry(boreX[i]),
    );
  }
  // Reuse the two mould lines as broad sealing beads on the flatter crown.
  for (const zone of b.zones) {
    const m = zone.mesh;
    if (m.position.y === 2.4 && m.position.x === 0.05) {
      m.position.y = 2.388;
      m.position.z = m.position.z < -1.35 ? -1.46 : -1.31;
      m.name = "Intake reservoir mould parting bead";
    }
  }
  const alternator = b.root.children.find(
    (o) =>
      o instanceof T.Group &&
      Math.abs(o.position.x + 1.8) < 1e-6 &&
      Math.abs(o.position.y - 1.27) < 1e-6 &&
      Math.abs(o.position.z + 0.99) < 1e-6,
  );
  if (alternator) {
    alternator.name = "Ventilated alternator assembly";
    alternator.traverse((part) => {
      if (part instanceof T.Mesh) part.userData.impactTarget = "alternator";
    });
    const parts = alternator.children as T.Mesh[];
    const body = parts[0];
    body.rotation.set(0, 0, 0);
    body.name = "Alternator slotted cast housing";
    replace(body, "open-alternator-cast-body", ventilatedAlternatorBody);
    for (const [i, x] of [-0.204, 0.204].entries()) {
      const face = parts[i + 1];
      face.position.x = x;
      face.rotation.set(0, 0, 0);
      face.name = `Alternator ${i === 0 ? "drive" : "rear"} vented endframe`;
      replace(face, "alternator-windowed-endframe", alternatorEndFrame);
      const zone = b.zones.find((z) => z.mesh === face)!;
      face.material = b.material(alloy, "other", "cast", -1, true, true);
      zone.base.setHex(alloy);
      zone.metalness = (face.material as T.MeshStandardMaterial).metalness;
      zone.roughness = (face.material as T.MeshStandardMaterial).roughness;
      face.userData.impactMaterial = "cast";
      face.userData.impactThickness = 5;
    }
    // The old dark vent decals now sit inside the genuine windows as winding
    // bundles. They do not close the apertures or cross the accessory belt.
    for (let i = 3; i < parts.length; i++) {
      const winding = parts[i],
        a = ((i - 3) / 12) * Math.PI * 2;
      replace(
        winding,
        "alternator-copper-winding-bundle",
        () => new T.BoxGeometry(0.24, 0.09, 0.04),
      );
      winding.position.set(0, Math.cos(a) * 0.185, Math.sin(a) * 0.185);
      winding.name = "Alternator internal copper winding";
      const zone = b.zones.find((z) => z.mesh === winding)!;
      winding.material = b.material(
        0x987448,
        "other",
        "bronze",
        -1,
        true,
        true,
      );
      zone.base.setHex(0x987448);
      zone.metalness = (winding.material as T.MeshStandardMaterial).metalness;
      zone.roughness = (winding.material as T.MeshStandardMaterial).roughness;
      winding.userData.impactMaterial = "steel";
    }
  }
  // Port shoulders and the recessed water-jacket waist belong to the head
  // casting itself. The deck and cam-carrier sealing planes remain straight.
  const head = b.root.getObjectByName("Cylinder head casting") as T.Mesh;
  const p = head.geometry.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    if (Math.abs(y) > 0.105 || Math.abs(z) < 0.6) continue;
    const port = Math.exp(
      -Math.pow(Math.sin(((x + 1.26) / 0.84) * Math.PI) * 2.4, 2),
    );
    const waist = Math.max(0, 1 - ((y + 0.015) / 0.12) ** 2);
    p.setZ(i, z + Math.sign(z) * (port * 0.18 - 0.065) * waist);
  }
  head.geometry.computeVertexNormals();
  const headSource = head.geometry;
  head.geometry = toCreasedNormals(headSource, Math.PI / 4);
  if (head.geometry !== headSource) headSource.dispose();

  const block = b.root.getObjectByName("Water-jacket block casting") as T.Mesh;
  const source = block.geometry,
    positions = source.getAttribute("position");
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i),
      y = positions.getY(i),
      z = positions.getZ(i);
    if (z > -0.5) continue;
    const depth =
      0.04 *
      Math.cos(((x + 1.26) / 0.84) * Math.PI * 2) *
      Math.min(1, Math.max(0, 1 - Math.abs(x) / 1.75) * 6) *
      Math.max(0, 1 - (Math.abs(y) / 0.54) ** 4);
    positions.setZ(i, z - depth);
  }
  source.computeVertexNormals();
  block.geometry = toCreasedNormals(source, Math.PI / 4);
  if (block.geometry !== source) source.dispose();
}

/** A scalloped sealing footprint with moulded fastener ears at the four bores. */
function coverFootprint(inset = 0) {
  const s = new T.Shape(),
    end = 1.81 - inset,
    side = 0.7 - inset;
  s.moveTo(-end + 0.17, -side);
  s.lineTo(end - 0.17, -side);
  s.quadraticCurveTo(end, -side, end, -side + 0.17);
  s.lineTo(end, side - 0.17);
  s.quadraticCurveTo(end, side, end - 0.17, side);
  for (const x of boreX.slice().reverse()) {
    s.lineTo(x + 0.2, side);
    s.quadraticCurveTo(x, side + 0.054, x - 0.2, side);
    s.quadraticCurveTo(x - 0.33, side - 0.07, x - 0.42, side - 0.05);
  }
  s.lineTo(-end, side - 0.17);
  s.lineTo(-end, -side + 0.17);
  s.quadraticCurveTo(-end, -side, -end + 0.17, -side);
  s.closePath();
  return s;
}

function horizontalExtrusion(
  shape: T.Shape,
  depth: number,
  y: number,
  bevel = 0.012,
) {
  const g = new T.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: bevel < 0.005 ? 1 : 3,
    curveSegments: bevel < 0.005 ? 8 : 16,
    steps: 1,
  });
  g.rotateX(-Math.PI / 2);
  g.translate(0, y, 0);
  return g;
}

/** Real plug-well apertures, separate cam vaults, rounded end returns and a scalloped flange.
 * Local coordinates match the existing cover origin; the damage owner stays one mesh. */
export function profiledValveCover() {
  const footprint = coverFootprint();
  for (const x of boreX) {
    const hole = new T.Path();
    hole.absarc(x, 0, 0.147, 0, Math.PI * 2, true);
    footprint.holes.push(hole);
  }
  const pieces: T.BufferGeometry[] = [
    horizontalExtrusion(footprint, 0.18, -0.115),
  ];
  for (const side of [-1, 1]) {
    const profile = new T.Shape();
    profile.moveTo(-0.215, 0.032);
    profile.lineTo(-0.215, 0.09);
    profile.bezierCurveTo(-0.215, 0.19, -0.14, 0.247, -0.055, 0.247);
    profile.lineTo(0.055, 0.247);
    profile.bezierCurveTo(0.14, 0.247, 0.215, 0.19, 0.215, 0.09);
    profile.lineTo(0.215, 0.032);
    profile.closePath();
    const vault = new T.ExtrudeGeometry(profile, {
      depth: 3.27,
      steps: 24,
      bevelEnabled: true,
      bevelSize: 0.03,
      bevelThickness: 0.08,
      bevelSegments: 4,
      curveSegments: 16,
    });
    vault.translate(0, 0, -1.635);
    vault.rotateY(Math.PI / 2);
    // Moulded end ramps and narrowed ends leave room for the oil cap and PCV housing.
    const p = vault.getAttribute("position");
    for (let i = 0; i < p.count; i++) {
      const taper = T.MathUtils.smoothstep(Math.abs(p.getX(i)), 1.3, 1.73);
      p.setY(i, 0.035 + (p.getY(i) - 0.035) * (1 - taper * 0.38));
      p.setZ(i, p.getZ(i) * (1 - taper * 0.16) + side * 0.405);
    }
    vault.computeVertexNormals();
    const smoothVault = toCreasedNormals(vault, Math.PI / 4);
    if (smoothVault !== vault) vault.dispose();
    pieces.push(smoothVault);
  }
  const merged = mergeGeometries(pieces)!;
  pieces.forEach((g) => g.dispose());
  return merged;
}

/** A compact cast 4-to-2-to-1 manifold: two merging galleries keep the
 * existing turbo inlet, while leaving the four exhaust runner shoulders legible. */
export function exhaustCollectorGeometry() {
  const galleries: Point[][] = [
    [
      [-0.7, 2.1, 1.16],
      [-0.38, 2.015, 1.2],
      [0.45, 2.0, 1.22],
      [1.22, 2.04, 1.2],
      [1.8, 2.14, 1.1],
    ],
    [
      [0.8, 2.11, 1.16],
      [1.1, 2.17, 1.18],
      [1.45, 2.19, 1.17],
      [1.8, 2.14, 1.1],
    ],
  ];
  const pieces: T.BufferGeometry[] = galleries.map((points, branch) => {
    const curve = new T.CatmullRomCurve3(
      points.map((p) => new T.Vector3(...p)),
    );
    const g = new T.TubeGeometry(curve, 56, 0.123, 24, false);
    const p = g.getAttribute("position");
    for (let i = 0; i < p.count; i++) {
      const t = Math.floor(i / 25) / 56,
        center = curve.getPointAt(t);
      const vertex = new T.Vector3().fromBufferAttribute(p, i).sub(center);
      // Thick cast shoulders ease into a round, shared turbine inlet neck.
      const scale =
        1 +
        Math.sin(t * Math.PI) * (branch === 0 ? 0.045 : 0.035) -
        T.MathUtils.smoothstep(t, 0.75, 1) * 0.09;
      vertex.multiplyScalar(scale).add(center);
      p.setXYZ(i, vertex.x, vertex.y, vertex.z);
    }
    g.computeVertexNormals();
    return g;
  });
  for (const [x, y] of [
    [-0.7, 2.1],
    [0.8, 2.11],
  ]) {
    const shoulder = new T.SphereGeometry(0.133, 24, 12);
    shoulder.scale(1.1, 1, 0.96);
    shoulder.translate(x, y, 1.16);
    pieces.push(shoulder);
  }
  const g = mergeGeometries(pieces)!;
  pieces.forEach((part) => part.dispose());
  return g;
}

/** A cast gusset with a broad deck root and a tapered bearing-saddle foot. */
export function blockButtressGeometry() {
  const s = new T.Shape();
  s.moveTo(-0.11, -0.28);
  s.lineTo(0.02, -0.28);
  s.lineTo(0.11, 0.12);
  s.quadraticCurveTo(0.12, 0.18, 0.22, 0.23);
  s.lineTo(0.22, 0.29);
  s.lineTo(-0.1, 0.29);
  s.lineTo(-0.13, 0.23);
  s.lineTo(-0.1, 0.16);
  s.lineTo(-0.01, -0.18);
  s.quadraticCurveTo(-0.01, -0.22, -0.11, -0.22);
  s.closePath();
  const g = new T.ExtrudeGeometry(s, {
    depth: 0.065,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.014,
    bevelSegments: 2,
    curveSegments: 12,
  });
  g.translate(0, 0, -0.0325);
  return g;
}

/** Wide, machined sealing faces remain thin rings, rather than solid box overlays. */
export function sealingPerimeter(
  width: number,
  depth: number,
  height: number,
  wall = 0.055,
) {
  const rounded = (w: number, d: number) => {
    const s = new T.Shape(),
      r = 0.1;
    s.moveTo(-w / 2 + r, -d / 2);
    s.lineTo(w / 2 - r, -d / 2);
    s.quadraticCurveTo(w / 2, -d / 2, w / 2, -d / 2 + r);
    s.lineTo(w / 2, d / 2 - r);
    s.quadraticCurveTo(w / 2, d / 2, w / 2 - r, d / 2);
    s.lineTo(-w / 2 + r, d / 2);
    s.quadraticCurveTo(-w / 2, d / 2, -w / 2, d / 2 - r);
    s.lineTo(-w / 2, -d / 2 + r);
    s.quadraticCurveTo(-w / 2, -d / 2, -w / 2 + r, -d / 2);
    s.closePath();
    return s;
  };
  const s = rounded(width, depth);
  s.holes.push(
    new T.Path(
      rounded(width - wall * 2, depth - wall * 2)
        .getPoints(16)
        .reverse(),
    ),
  );
  return horizontalExtrusion(s, height, -height / 2, 0.003);
}

function hollowBoss(radius: number, bore: number, height: number) {
  return new T.LatheGeometry(
    [
      [bore, -height / 2],
      [radius, -height / 2],
      [radius, height / 2 - 0.015],
      [radius - 0.01, height / 2],
      [bore, height / 2],
      [bore, -height / 2],
    ].map(([x, y]) => new T.Vector2(x, y)),
    32,
  );
}

/** Render hardware uses existing head/oil/coolant zones only; there is no additional simulation. */
export function buildAttachedCastingHardware(
  b: AssemblyBuilder,
  rig: EngineRig,
) {
  b.mesh(
    sealingPerimeter(3.68, 1.5, 0.034),
    [0, 2.657, 0],
    alloy,
    "head",
    rig.head,
    "machined",
    true,
  ).name = "Cylinder head machined cam-carrier lip";
  b.mesh(
    sealingPerimeter(3.58, 1.45, 0.046, 0.075),
    [0, 2.28, 0],
    alloy,
    "head",
    rig.head,
    "machined",
    true,
  ).name = "Cylinder head machined deck ledge";
  b.mesh(
    sealingPerimeter(3.73, 1.52, 0.035, 0.07),
    [0, 2.705, 0],
    polymer,
    "head",
    rig.cover,
    "rubber",
    true,
  ).name = "Cam cover sealing flange";
  for (let i = 0; i < 4; i++) {
    const x = boreX[i];
    b.mesh(
      b.geometry("cast-plug-well-boss", () => hollowBoss(0.174, 0.138, 0.115)),
      [x, 2.925, 0],
      0x603b33,
      "head",
      rig.cover,
      "painted",
      true,
      i,
    ).name = `Cylinder ${i + 1} recessed plug well`;
    // Raised casting shoulders connect the exhaust pad to the cam carrier.
    const shoulder = b.box(
      [0.34, 0.205, 0.1],
      [x, 2.47, 0.73],
      alloy,
      "head",
      rig.head,
      "cast",
      true,
      i,
      0.04,
    );
    shoulder.name = `Cylinder ${i + 1} exhaust port casting boss`;
    // Each bolt has a cast compression stop below it, not a floating head.
    for (const z of [-0.622, 0.622])
      b.cylinder(
        0.063,
        0.14,
        [x, 2.907, z],
        0x743c31,
        "head",
        rig.cover,
        "painted",
        true,
        i,
      ).name = "Cam-cover bolt compression boss";
  }
  // The rear separator sits on a moulded cover seat, with a serviceable diaphragm cap.
  b.box(
    [0.36, 0.11, 0.38],
    [1.5, 2.959, -0.42],
    0x713b31,
    "head",
    rig.cover,
    "painted",
    true,
    -1,
    0.048,
  ).name = "Crankcase separator cover seat";
  b.cylinder(
    0.17,
    0.105,
    [1.5, 3.05, -0.42],
    polymer,
    "head",
    rig.cover,
    "plastic",
    true,
  ).name = "Integrated crankcase separator";
  b.cylinder(
    0.152,
    0.026,
    [1.5, 3.11, -0.42],
    0x333c3e,
    "head",
    rig.cover,
    "plastic",
    true,
    -1,
    0.152,
    32,
  ).name = "PCV diaphragm service cap";
  const outlet = b.cylinder(
    0.059,
    0.22,
    [1.67, 3.037, -0.42],
    polymer,
    "head",
    rig.cover,
    "plastic",
    true,
  );
  outlet.rotation.z = Math.PI / 2;
  outlet.name = "Crankcase separator breather socket";
  const intakeSocket = b.cylinder(
    0.062,
    0.15,
    [2.18, 2.32, -0.6],
    polymer,
    "other",
    b.root,
    "plastic",
    true,
  );
  intakeSocket.rotation.z = Math.PI / 2;
  intakeSocket.name = "Filtered-air crankcase return socket";
  // The inlet socket physically enters the existing filter housing's cool side.
  const breather = connectedPipe(
    b,
    "Crankcase breather to filtered air",
    [
      [1.77, 3.037, -0.42],
      [1.95, 2.97, -0.44],
      [2.0, 2.56, -0.57],
      [2.12, 2.32, -0.6],
    ],
    0.045,
    "Crankcase separator breather socket",
    "Filtered-air crankcase return socket",
    "head",
  );
  breather.userData.flexible = true;
  // Machined bedplate seam, structural bearing webs and front oil-gallery plugs.
  b.mesh(
    sealingPerimeter(3.54, 1.48, 0.055, 0.07),
    [0, 1.155, 0],
    alloy,
    "block",
    b.root,
    "machined",
    true,
  ).name = "Crankcase bedplate machined split flange";
  for (const x of [-1.63, 1.63]) {
    const pad = b.cylinder(
      0.1,
      0.04,
      [x, 1.96, 0.7],
      alloy,
      "block",
      b.root,
      "cast",
      true,
    );
    pad.rotation.x = Math.PI / 2;
    pad.name = "Oil gallery threaded boss";
    b.bolts(
      [[x, 1.96, 0.735]],
      b.root,
      "block",
      true,
      [Math.PI / 2, 0, 0],
      0.045,
    );
  }
  buildOilCoolerConnections(b);
}

/** Replace the old hidden filter with a service module seated against the block face. */
export function buildOilFilterModule(b: AssemblyBuilder) {
  const firstZone = b.zones.length;
  const center: Point = [-1.05, 1.36, 0.995];
  b.box(
    [0.5, 0.4, 0.32],
    [-1.05, 1.66, 0.805],
    alloy,
    "oil",
    b.root,
    "cast",
    true,
    -1,
    0.07,
  ).name = "Oil filter cast mounting adapter";
  b.box(
    [0.51, 0.21, 0.33],
    [-1.05, 1.64, 1.01],
    alloy,
    "oil",
    b.root,
    "machined",
    true,
    -1,
    0.065,
  ).name = "Oil cooler plate stack";
  for (const y of [1.56, 1.59, 1.62, 1.65, 1.68, 1.71])
    b.box(
      [0.485, 0.009, 0.32],
      [-1.05, y, 1.018],
      0x647276,
      "oil",
      b.root,
      "steel",
      true,
      -1,
      0.007,
    ).name = "Oil cooler brazed plate seam";
  const filter = b.mesh(
    b.geometry(
      "formed-spin-on-filter-can",
      () =>
        new T.LatheGeometry(
          [
            [0, -0.21],
            [0.1, -0.21],
            [0.162, -0.19],
            [0.178, -0.16],
            [0.178, 0.145],
            [0.187, 0.164],
            [0.187, 0.182],
            [0.165, 0.196],
            [0, 0.196],
          ].map(([x, y]) => new T.Vector2(x, y)),
          40,
        ),
    ),
    center,
    0x274650,
    "oil",
    b.root,
    "painted",
    true,
  );
  filter.name = "Spin-on oil filter";
  b.box(
    [0.2, 0.14, 0.006],
    [-1.05, 1.36, 1.175],
    0xc7c6af,
    "oil",
    b.root,
    "plastic",
    true,
    -1,
    0.004,
  ).name = "Oil filter service label";
  const plugs: Point[] = [
    [-1.23, 1.79, 0.72],
    [-0.87, 1.79, 0.72],
  ];
  b.bolts(plugs, b.root, "oil", true, [0, 0, 0], 0.039);
  const sensor = b.cylinder(
    0.045,
    0.15,
    [-0.755, 1.66, 0.835],
    steel,
    "oil",
    b.root,
    "machined",
    true,
    -1,
    0.055,
    6,
  );
  sensor.rotation.z = Math.PI / 2;
  sensor.name = "Oil gallery pressure transducer";
  b.box(
    [0.08, 0.07, 0.07],
    [-0.658, 1.66, 0.835],
    polymer,
    "oil",
    b.root,
    "plastic",
    true,
  ).name = "Oil pressure sensor connector";
  b.pipe(
    [
      [-0.62, 1.66, 0.835],
      [-0.66, 1.15, 0.9],
      [-0.66, 0.56, 0.81],
      [-0.66, 0.53, -0.79],
      [-0.8, 1.25, -0.89],
    ],
    0.012,
    polymer,
    "oil",
    b.root,
    "rubber",
    true,
  ).name = "Oil pressure sensor branch loom";
  for (const zone of b.zones.slice(firstZone)) {
    zone.mesh.userData.rodServiceModule = true;
    if (zone.mesh.name === "Oil pressure sensor branch loom")
      zone.mesh.userData.rodServiceFlex = "first";
  }
}

function buildOilCoolerConnections(b: AssemblyBuilder) {
  // Two short coolant passages join real engine water-jacket bosses and the cooler's end plate.
  for (const [name, point] of [
    ["Cooler supply water-jacket boss", [-1.5, 1.94, 0.75]],
    ["Cooler return water-jacket boss", [-0.59, 1.91, 0.75]],
  ] as [string, Point][]) {
    const port = b.cylinder(
      0.057,
      0.1,
      point,
      alloy,
      "coolant",
      b.root,
      "cast",
      true,
    );
    port.rotation.x = Math.PI / 2;
    port.name = name;
  }
  connectedPipe(
    b,
    "Oil cooler coolant supply",
    [
      [-1.5, 1.94, 0.79],
      [-1.53, 1.82, 0.94],
      [-1.31, 1.69, 1.01],
    ],
    0.033,
    "Cooler supply water-jacket boss",
    "Oil cooler plate stack",
    "coolant",
  );
  connectedPipe(
    b,
    "Oil cooler coolant return",
    [
      [-0.59, 1.91, 0.79],
      [-0.59, 1.77, 1.02],
      [-0.79, 1.64, 1.01],
    ],
    0.033,
    "Cooler return water-jacket boss",
    "Oil cooler plate stack",
    "coolant",
  );
  for (const name of [
    "Oil cooler coolant supply",
    "Oil cooler coolant return",
  ]) {
    const pipe = b.root.getObjectByName(name)!;
    pipe.userData.rodServiceModule = true;
    pipe.userData.rodServiceFlex = "last";
    for (const zone of b.zones)
      if (
        zone.mesh.userData.connectionPipe === name &&
        zone.mesh.userData.connectionEnd === 1
      )
        zone.mesh.userData.rodServiceModule = true;
  }
}
