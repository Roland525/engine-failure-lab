import * as T from "three";
import type { EngineState } from "../core/types";
import { AssemblyBuilder, type Point } from "./geometry";
import type { EngineRig } from "./detailing";

/** An extruded foundry profile: shoulders and returns, rather than a rounded cube. */
export function castingProfile(
  points: number[][],
  length: number,
  bevel = 0.025,
  steps = 1,
) {
  const shape = new T.Shape();
  points.forEach(([z, y], i) => (i ? shape.lineTo(z, y) : shape.moveTo(z, y)));
  shape.closePath();
  const geometry = new T.ExtrudeGeometry(shape, {
    depth: length - bevel * 2,
    steps,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 16,
  });
  geometry.translate(0, 0, -(length - bevel * 2) / 2);
  geometry.rotateY(Math.PI / 2);
  return geometry;
}

/** Large silhouette details take priority over subpixel fasteners. */
export function refineCastings(b: AssemblyBuilder, rig: EngineRig) {
  const replace = (name: string, geometry: T.BufferGeometry) => {
    const mesh = b.root.getObjectByName(name) as T.Mesh;
    if (name === "Water-jacket block casting") {
      const positions = geometry.getAttribute("position");
      for (let i = 0; i < positions.count; i++) {
        const x = positions.getX(i),
          y = positions.getY(i),
          z = positions.getZ(i);
        // Four shallow bore lobes, with relieved webs between them, stay inside the deck.
        const end = Math.max(0, 1 - Math.abs(x) / 1.75);
        const relief =
          0.06 *
          Math.cos(((x + 1.26) / 0.84) * Math.PI * 2) *
          Math.min(1, end * 6) *
          Math.max(0, 1 - (Math.abs(y) / 0.54) ** 4);
        // Keep the front rupture panel planar for the existing rod-through-wall fracture.
        positions.setZ(i, z < 0 ? z - relief : z);
      }
      geometry.computeVertexNormals();
    }
    mesh.geometry = geometry;
  };
  replace(
    "Water-jacket block casting",
    castingProfile(
      [
        [-0.65, -0.54],
        [-0.69, -0.38],
        [-0.69, -0.29],
        [-0.69, 0.23],
        [-0.69, 0.35],
        [-0.65, 0.54],
        [0.69, 0.54],
        [0.69, 0.35],
        [0.6, 0.23],
        [0.58, -0.29],
        [0.69, -0.38],
        [0.69, -0.54],
      ],
      3.5,
      0.01,
      32,
    ),
  );
  replace(
    "Cylinder head casting",
    castingProfile(
      [
        [-0.74, -0.16],
        [-0.74, -0.06],
        [-0.65, 0.02],
        [-0.65, 0.16],
        [-0.43, 0.16],
        [-0.39, 0.12],
        [0.39, 0.12],
        [0.43, 0.16],
        [0.65, 0.16],
        [0.65, 0.02],
        [0.74, -0.06],
        [0.74, -0.16],
      ],
      3.65,
      0.016,
    ),
  );
  replace(
    "Ribbed valve cover",
    castingProfile(
      [
        [-0.72, -0.115],
        [-0.72, -0.02],
        [-0.6, 0.13],
        [-0.45, 0.19],
        [-0.24, 0.19],
        [-0.14, 0.085],
        [0.14, 0.085],
        [0.24, 0.19],
        [0.45, 0.19],
        [0.6, 0.13],
        [0.72, -0.02],
        [0.72, -0.115],
      ],
      3.68,
      0.026,
    ),
  );
  replace(
    "Wet sump oil pan",
    castingProfile(
      [
        [-0.64, 0.23],
        [-0.64, 0.13],
        [-0.55, 0.04],
        [-0.49, -0.19],
        [-0.34, -0.26],
        [0.34, -0.26],
        [0.49, -0.19],
        [0.55, 0.04],
        [0.64, 0.13],
        [0.64, 0.23],
      ],
      3.36,
      0.035,
    ),
  );
  // Powder-coated aluminium cover, with a recessed coil valley and contrasting castings.
  const cover = b.zones.find((z) => z.mesh.name === "Ribbed valve cover")!;
  cover.base.setHex(0x843a2f);
  cover.mesh.material = b.material(
    0x843a2f,
    "head",
    "painted",
    -1,
    true,
    false,
  );
  cover.metalness = 0.18;
  cover.roughness = 0.48;
  cover.mesh.userData.impactMaterial = "cast";
  cover.mesh.userData.impactThickness = 3;
  // Two machined rails on the cam humps and recessed coil valley.
  for (const z of [-0.4, 0.4]) {
    b.box(
      [2.9, 0.026, 0.21],
      [0, 3.022, z],
      0xb7bcb4,
      "head",
      rig.cover,
      "steel",
      true,
      -1,
      0.008,
    ).name = "Painted cam-cover identification rail";
    for (let i = 0; i < 3; i++)
      b.box(
        [0.055, 0.03, 0.22],
        [-1.27 + i * 0.11, 3.039, z],
        0xc5bfb0,
        "head",
        rig.cover,
        "machined",
        true,
      );
  }
  // Diagonal webs connect the bores to bearing saddles, not ornamental vertical bars.
  for (let i = 0; i < 4; i++)
    for (const side of [-1, 1]) {
      const x = -1.26 + i * 0.84;
      const rib = b.box(
        [0.085, 0.5, 0.045],
        [x + 0.19, 1.57, side > 0 ? 0.704 : -0.6],
        0x727e82,
        "block",
        b.root,
        "cast",
        true,
        -1,
        0.018,
      );
      rib.rotation.z = -0.23;
      b.box(
        [0.55, 0.105, 0.065],
        [x, 1.21, side * 0.678],
        0x8a9494,
        "block",
        b.root,
        "cast",
        true,
      );
    }
  const studs: Point[] = [];
  for (let i = 0; i < 4; i++)
    for (const dx of [-0.17, 0.17])
      studs.push([-1.26 + i * 0.84 + dx, 2.39, 0.832]);
  b.bolts(studs, rig.head, "exhaust", true, [Math.PI / 2, 0, 0], 0.03);
  // Pressed sheet with genuine ventilation slots and folded returns.
  const shape = new T.Shape();
  shape.moveTo(-1.07, -0.25);
  shape.lineTo(1.07, -0.25);
  shape.lineTo(1.07, 0.25);
  shape.lineTo(-1.07, 0.25);
  shape.closePath();
  for (let i = 0; i < 6; i++) {
    const x = -0.87 + i * 0.34,
      hole = new T.Path();
    hole.moveTo(x, -0.06);
    hole.lineTo(x + 0.19, -0.06);
    hole.lineTo(x + 0.19, 0.06);
    hole.lineTo(x, 0.06);
    hole.closePath();
    shape.holes.push(hole);
  }
  const shield = new T.ExtrudeGeometry(shape, {
    depth: 0.012,
    bevelEnabled: false,
  });
  shield.rotateX(Math.PI / 2);
  b.mesh(
    shield,
    [-0.35, 2.49, 1.08],
    0x878985,
    "exhaust",
    b.root,
    "steel",
    true,
  ).name = "Folded exhaust heat shield";
  for (const z of [0.83, 1.33])
    b.box(
      [2.14, 0.055, 0.014],
      [-0.35, 2.46, z],
      0x858b80,
      "exhaust",
      b.root,
      "steel",
      true,
      -1,
      0.003,
    ).name = "Heat shield folded return";
  for (const x of [-1.34, 0.64]) {
    b.box(
      [0.055, 0.15, 0.055],
      [x, 2.41, 0.85],
      0x8b9083,
      "exhaust",
      b.root,
      "steel",
      true,
    ).name = "Heat shield stand-off bracket";
    b.bolts([[x, 2.51, 0.85]], b.root, "exhaust", true, [0, 0, 0], 0.025);
  }
  // Visible cast mounting ears and rubber isolators at the lower crankcase.
  for (const x of [-1.2, 1.2])
    for (const z of [-0.63, 0.63]) {
      b.box(
        [0.32, 0.15, 0.26],
        [x, 1.02, z],
        0x6b767b,
        "block",
        b.root,
        "cast",
        true,
      );
      b.cylinder(
        0.11,
        0.1,
        [x, 0.9, z],
        0x181e20,
        "other",
        b.root,
        "rubber",
        true,
      );
      b.bolts([[x, 1.115, z]], b.root, "block", true, [0, 0, 0], 0.048);
    }
  // Turbo V-band and actuator, with a connected rigid control rod.
  b.ring(
    0.32,
    0.016,
    [2.15, 1.95, 1.035],
    0xb1afa3,
    "turbo",
    b.root,
    "machined",
    true,
  ).name = "Turbine V-band clamp";
  const actuator = b.cylinder(
    0.105,
    0.15,
    [2.24, 2.42, 0.73],
    0xa4a8a4,
    "turbo",
    b.root,
    "steel",
    true,
  );
  actuator.rotation.x = Math.PI / 2;
  b.pipe(
    [
      [2.24, 2.42, 0.83],
      [2.33, 2.32, 1.08],
      [2.42, 2.1, 1.09],
    ],
    0.016,
    0xabb0a9,
    "turbo",
    b.root,
    "machined",
    true,
  ).name = "Wastegate actuator linkage";
  // High-contrast dipstick handle and its connected guide tube.
  b.pipe(
    [
      [-0.82, 0.99, 0.55],
      [-0.8, 1.53, 0.82],
      [-0.72, 2.05, 0.83],
    ],
    0.018,
    0x899695,
    "oil",
    b.root,
    "steel",
    true,
  );
  const handle = b.ring(
    0.063,
    0.018,
    [-0.72, 2.12, 0.83],
    0xeab64a,
    "oil",
    b.root,
    "plastic",
    true,
  );
  handle.name = "Oil dipstick loop";
}

/** Render-only sprung engine mounts. Simulation time freezes on pause; rewinds reset inertia. */
export class EnginePresence {
  private time = -1;
  private roll = 0;
  private velocity = 0;
  private torque = 0;
  fanPhase = 0;
  turboPhase = 0;
  private fanSpeed = 0;
  private turboSpeed = 0;
  update(s: EngineState) {
    const delta = s.time - this.time;
    if (this.time < 0 || delta < 0 || delta > 0.25) {
      this.roll = this.velocity = 0;
      this.torque = s.torque;
      this.fanSpeed = s.fanSpeed;
      this.turboSpeed = 0;
    }
    const dt = Math.max(0, Math.min(0.1, delta));
    this.time = s.time;
    this.fanSpeed += (s.fanSpeed - this.fanSpeed) * (1 - Math.exp(-dt * 2.8));
    const turbineTarget = s.seized
      ? 0
      : Math.max(0, s.rpm / 7000) *
        Math.max(0.06, s.boost + 0.08) *
        s.health.turbo *
        110;
    this.turboSpeed +=
      (turbineTarget - this.turboSpeed) * (1 - Math.exp(-dt * 2));
    this.fanPhase = (this.fanPhase + dt * this.fanSpeed * 35) % (Math.PI * 2);
    this.turboPhase = (this.turboPhase + dt * this.turboSpeed) % (Math.PI * 2);
    const loadChange =
      dt > 0 ? (s.torque - this.torque) / Math.max(dt, 0.008) : 0;
    this.torque = s.torque;
    const firing = [0, 3 * Math.PI, Math.PI, 2 * Math.PI].reduce(
      (sum, phase, i) => {
        const cycle =
          (((s.angle - phase) % (4 * Math.PI)) + 4 * Math.PI) % (4 * Math.PI);
        return (
          sum +
          Math.exp(-cycle * 3) *
            (s.cylinders[i].combustion ?? 0) *
            s.cylinders[i].compression
        );
      },
      0,
    );
    const rotating = Math.min(1, s.rpm / 250);
    const irregular = Math.max(0, 1 - s.activeCylinders / 4) + s.wear;
    const pulse =
      (firing - 0.22) * 0.0035 * (0.4 + s.throttle) +
      Math.sin(s.angle * 2) * 0.0005;
    const target = T.MathUtils.clamp(
      -s.torque * 0.000022 - loadChange * 0.000003,
      -0.022,
      0.022,
    );
    // Stable substeps for a damped ~3Hz mount, independent of display refresh.
    for (let t = 0; t < dt; t += 1 / 240) {
      const step = Math.min(1 / 240, dt - t);
      this.velocity += ((target - this.roll) * 340 - this.velocity * 25) * step;
      this.roll += this.velocity * step;
    }
    return {
      roll: this.roll + rotating * pulse * (1 + irregular * 3),
      heave: rotating * Math.sin(s.angle * 2) * (0.0007 + irregular * 0.002),
      yaw: rotating * Math.sin(s.angle * 0.5) * irregular * 0.0015,
    };
  }
}
