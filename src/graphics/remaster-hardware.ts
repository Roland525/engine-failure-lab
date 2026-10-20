/// <reference types="vite/client" />
import * as T from "three";
import { AssemblyBuilder, type Point } from "./geometry";
import type { EngineRig } from "./detailing";

/** Attachments explain the mechanical load path; no independent damage or animation state. */
export function remasterHardware(
  b: AssemblyBuilder,
  rig: EngineRig,
  output: T.Group,
) {
  const aluminum = 0x929a94,
    steel = 0x727c79;
  rig.fan.children.forEach((part) => {
    part.userData.impactTarget = "fan";
  });
  const turbineBlade = new T.Shape();
  turbineBlade.moveTo(0.025, 0);
  turbineBlade.quadraticCurveTo(0.13, -0.04, 0.19, 0.01);
  turbineBlade.lineTo(0.18, 0.038);
  turbineBlade.quadraticCurveTo(0.1, 0, 0.025, 0.018);
  turbineBlade.closePath();
  const wheelGeometry = b.geometry(
    "hot-turbine-blade",
    () =>
      new T.ExtrudeGeometry(turbineBlade, {
        depth: 0.032,
        bevelEnabled: false,
        curveSegments: 8,
      }),
  );
  for (let i = 0; i < 11; i++) {
    const blade = b.mesh(
      wheelGeometry,
      [0, 0, 0.61],
      0x8d8777,
      "turbo",
      rig.turboRotor,
      "steel",
      false,
    );
    blade.rotation.z = (-i * Math.PI * 2) / 11;
    blade.name = `Hot turbine wheel blade ${i + 1}`;
  }
  const shaft = b.cylinder(
    0.024,
    0.59,
    [0, 0, 0.295],
    steel,
    "turbo",
    rig.turboRotor,
    "machined",
    false,
  );
  shaft.rotation.x = Math.PI / 2;
  shaft.name = "Common turbine and compressor shaft";
  const turbineBack = b.cylinder(
    0.195,
    0.018,
    [0, 0, 0.6],
    steel,
    "turbo",
    rig.turboRotor,
    "steel",
    false,
  );
  turbineBack.rotation.x = Math.PI / 2;
  turbineBack.name = "Hot turbine wheel back plate";
  const pipe = (
    name: string,
    points: Point[],
    radius: number,
    zone: "turbo" | "exhaust",
    color = steel,
  ) => {
    const mesh = b.pipe(points, radius, color, zone, b.root, "steel", true);
    mesh.name = name;
    return mesh;
  };
  // Collector terminates at a bolted turbine inlet, not a pipe suspended inside a spiral.
  pipe(
    "Exhaust collector into turbine inlet",
    [
      [1.8, 2.14, 1.1],
      [1.9, 2.18, 1.16],
      [2.0, 2.26, 1.19],
    ],
    0.11,
    "exhaust",
    0x766d60,
  );
  b.box(
    [0.26, 0.065, 0.25],
    [1.99, 2.25, 1.19],
    0x8d8879,
    "exhaust",
    b.root,
    "cast",
    true,
    -1,
    0.014,
  ).name = "Turbine inlet flange";
  b.bolts(
    [
      [1.9, 2.29, 1.11],
      [2.08, 2.29, 1.27],
    ],
    b.root,
    "exhaust",
    true,
    [0, 0, 0],
    0.029,
  );
  // A short tangential outlet neck joins the charge hose below the compressor scroll.
  pipe(
    "Compressor tangential outlet neck",
    [
      [2.43, 1.76, 0.7],
      [2.56, 1.59, 0.7],
      [2.56, 1.42, 0.7],
    ],
    0.104,
    "turbo",
    aluminum,
  );
  // Outlet flange around the hot axial mouth; downpipe starts at its centre.
  const outlet = b.ring(
    0.175,
    0.025,
    [2.15, 1.95, 1.335],
    steel,
    "exhaust",
    b.root,
    "machined",
    true,
  );
  outlet.name = "Turbine exhaust outlet flange";
  const reducer = b.mesh(b.geometry("turbine-outlet-reducer", () => new T.LatheGeometry([
    [0.172, 0], [0.187, 0], [0.187, .035], [.122, .18], [.112, .18], [.157, .03], [.157, 0], [.172, 0],
  ].map(([r,y]) => new T.Vector2(r,y)), 48)), [2.15, 1.95, 1.335], steel, "exhaust", b.root, "steel", true);
  reducer.rotation.x = Math.PI/2;
  reducer.name = "Turbine outlet conical reducer";
  const inlet = b.mesh(b.geometry("compressor-inlet-neck", () => new T.LatheGeometry([
    [.172, 0], [.18, 0], [.18, .08], [.153, .125], [.145, .125], [.164, .08], [.172, 0],
  ].map(([r,y]) => new T.Vector2(r,y)), 48)), [2.15, 1.95, .49], aluminum, "turbo", b.root, "machined", true);
  inlet.rotation.x = Math.PI/2;
  inlet.name = "Compressor axial inlet neck";
  // Wastegate actuator cans have brackets reaching the cartridge.
  for (const x of [2.24]) {
    const bracket = b.box(
      [0.05, 0.23, 0.15],
      [x, 2.23, 0.73],
      steel,
      "turbo",
      b.root,
      "steel",
      true,
    );
    bracket.rotation.z = -0.15;
  }
  // Radiator frame is carried on two stanchions on the test bed. Rubber pads isolate it.
  for (const z of [-0.93, 0.93]) {
    b.box(
      [0.34, 0.055, 0.3],
      [-2.65, 0.2875, z],
      steel,
      "other",
      b.root,
      "painted",
      true,
    ).name = "Radiator support foot";
    b.box(
      [0.065, 0.64, 0.095],
      [-2.65, 0.6375, z],
      steel,
      "coolant",
      b.root,
      "painted",
      true,
    ).name = "Radiator frame stanchion";
    b.box(
      [0.3, 0.075, 0.2],
      [-2.65, 0.955, z],
      0x232824,
      "coolant",
      b.root,
      "rubber",
      true,
    );
    b.bolts(
      [
        [-2.76, 0.33, z],
        [-2.54, 0.33, z],
      ],
      b.root,
      "other",
      true,
      [0, 0, 0],
      0.028,
    );
  }
  for (const z of [-0.87, 0.87]) {
    b.box(
      [0.4, 0.055, 0.13],
      [-2.83, 0.99, z],
      steel,
      "other",
      b.root,
      "painted",
      true,
    ).name = "Intercooler mounting bracket";
  }
  b.box(
    [0.14, 0.28, 0.2],
    [1.81, 2.23, -0.65],
    steel,
    "other",
    b.root,
    "painted",
    true,
  ).name = "Air-filter bracket mounting ear";
  b.box(
    [0.55, 0.07, 0.15],
    [2.09, 2.09, -0.66],
    steel,
    "other",
    b.root,
    "painted",
    true,
  ).name = "Air-filter support bracket";
  // Two slender cross braces are clearly stationary, unlike the old three-blade spider.
  for (const z of [-0.36, 0.36]) {
    const brace = b.box(
      [0.03, 0.05, 0.54],
      [-2.255, 1.69, z],
      0x313936,
      "coolant",
      b.root,
      "plastic",
      true,
    );
    brace.name = "Stationary fan motor cross brace";
    brace.userData.impactTarget = "fan";
  }
  const motor = b.cylinder(
    0.09,
    0.11,
    [-2.27, 1.69, 0],
    0x252d29,
    "coolant",
    b.root,
    "plastic",
    true,
  );
  motor.rotation.z = Math.PI / 2;
  motor.name = "Fan motor on stationary cross brace";
  motor.userData.impactTarget = "fan";
  b.pipe(
    [
      [-2.27, 1.69, 0],
      [-2.22, 1.39, 0.3],
      [-2.55, 1.15, 0.87],
    ],
    0.013,
    0x111913,
    "coolant",
    b.root,
    "rubber",
    true,
  ).name = "Fan motor cable";
  b.root.getObjectByName("Fan motor cable")!.userData.impactTarget = "fan";
  // Sump is a pressed pan; the thin wall contract differs from the cast block.
  const sump = b.zones.find((z) => z.mesh.name === "Wet sump oil pan")!;
  sump.mesh.userData.impactMaterial = "thin";
  sump.mesh.userData.impactThickness = 1.2;
  // Satin painted sheet catches the dent's changing normals and folded edges.
  sump.base.setHex(0x596359);
  sump.mesh.material = b.material(0x596359, "oil", "painted", -1, true, false);
  sump.metalness = 0.18;
  sump.roughness = 0.48;
  const plug = b.cylinder(
    0.05,
    0.055,
    [0.9, 0.595, 0.2],
    steel,
    "oil",
    b.root,
    "machined",
    true,
    -1,
    0.05,
    6,
  );
  plug.name = "Sump drain plug";
  // Lower casting pads bridge the engine casting and the rubber mounts.
  for (const x of [-1.2, 1.2])
    for (const z of [-0.63, 0.63]) {
      const web = b.box(
        [0.18, 0.25, 0.13],
        [x, 1.12, z],
        aluminum,
        "block",
        b.root,
        "cast",
        true,
      );
      web.rotation.z = x < 0 ? -0.2 : 0.2;
    }
  // Side cast bosses, with machined core-plug rings, break up the flat slab silhouette.
  for (let i = 0; i < 4; i++) {
    const x = -1.26 + i * 0.84;
    b.ring(
      0.125,
      0.016,
      [x, 1.75, 0.71],
      0x697771,
      "block",
      b.root,
      "cast",
      true,
    ).name = "Cast core plug boss";
  }
  // Cast cover raised lettering rails are attached to the cam humps.
  const plate = b.box(
    [0.68, 0.016, 0.19],
    [0.75, 3.118, 0.4],
    0xd4d3cc,
    "head",
    rig.cover,
    "painted",
    true,
    -1,
    0.004,
  );
  plate.name = "Cam cover specification plate";
  if (typeof document !== "undefined") {
    const material=(plate.material as T.MeshStandardMaterial).clone();
    const map=new T.TextureLoader().load(`${import.meta.env.BASE_URL}assets/labels/engine-spec.svg`);
    map.colorSpace=T.SRGBColorSpace; map.anisotropy=4;
    material.map=map; plate.material=material;
    plate.userData.ownedTexture=map;
  }
  // Rear extension houses the output bearing and seal; the exposed stub has a flange.
  const tailGeometry = b.geometry("gearbox-output-tail", () => {
    const g = new T.LatheGeometry(
      [
        [0.13, -0.24],
        [0.23, -0.24],
        [0.24, -0.19],
        [0.22, -0.04],
        [0.16, 0.2],
        [0.15, 0.25],
        [0.115, 0.25],
        [0.11, 0.2],
        [0.13, -0.24],
      ].map(([r, y]) => new T.Vector2(r, y)),
      32,
    );
    g.rotateZ(-Math.PI / 2);
    return g;
  });
  const tail = b.mesh(
    tailGeometry,
    [4.79, 1.04, 0],
    aluminum,
    "other",
    b.root,
    "cast",
    true,
  );
  tail.name = "Gearbox tapered output extension";
  tail.userData.gearbox = true;
  const seal = b.ring(
    0.119,
    0.018,
    [5.045, 1.04, 0],
    0x262e29,
    "other",
    b.root,
    "rubber",
    true,
  );
  seal.rotation.y = Math.PI / 2;
  seal.userData.gearbox = true;
  seal.name = "Gearbox output lip seal";
  const stub = b.cylinder(
    0.084,
    0.26,
    [1.22, 0, 0],
    steel,
    "other",
    output,
    "machined",
    false,
  );
  stub.rotation.z = Math.PI / 2;
  stub.userData.gearbox = true;
  stub.name = "Exposed gearbox output stub";
  const coupling = b.cylinder(
    0.155,
    0.07,
    [1.37, 0, 0],
    steel,
    "other",
    output,
    "machined",
    false,
  );
  coupling.rotation.z = Math.PI / 2;
  coupling.userData.gearbox = true;
  coupling.name = "Output companion flange";
  b.box(
    [0.58, 0.1, 0.62],
    [4.1, 0.56, -0.25],
    0x252c26,
    "other",
    b.root,
    "rubber",
    true,
  ).name = "Gearbox vibration isolator";
  for (const x of [3.05, 3.7, 4.32]) {
    const plug = b.cylinder(
      0.058,
      0.045,
      [x, 1.12, 0.53],
      steel,
      "other",
      b.root,
      "machined",
      true,
      -1,
      0.058,
      6,
    );
    plug.rotation.x = Math.PI / 2;
    plug.userData.gearbox = true;
    plug.name = "Gearbox threaded casing plug";
  }
}
