import * as T from "three";
import { AssemblyBuilder, type Point, type ZoneName } from "./geometry";
import type { EngineState } from "../core/types";
import { cylinderX } from "./detailing";
import { connectedPipe } from "./assembly-connections";

/** Connected air, coolant, fuel and control circuits on a longitudinal test installation. */
export class AutomotiveSystems {
  readonly throttle = new T.Group();
  readonly thermostat = new T.Group();
  constructor(b: AssemblyBuilder) {
    const aluminum = 0xb8bab5,
      rubber = 0x202422;
    const start = b.zones.length;
    const hose = (
      name: string,
      points: Point[],
      radius: number,
      zone: ZoneName = "other",
      color = rubber,
    ) => {
      const pipe = b.pipe(points, radius, color, zone, b.root, "rubber", true);
      pipe.name = name;
      for (const end of [points[0], points[points.length - 1]]) {
        const index = end === points[0] ? 1 : points.length - 2;
        const direction = new T.Vector3(...points[index])
          .sub(new T.Vector3(...end))
          .normalize();
        const band = b.ring(
          radius + 0.003,
          0.009,
          end,
          aluminum,
          zone,
          b.root,
          "machined",
          true,
        );
        band.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), direction);
        b.box(
          [0.027, 0.025, 0.04],
          [end[0], end[1] + radius + 0.014, end[2]],
          aluminum,
          zone,
          b.root,
          "steel",
          true,
          -1,
          0.002,
        ).name = "Hose clamp screw";
      }
      return pipe;
    };
    const airbox = b.box(
      [0.63, 0.47, 0.58],
      [2.38, 2.34, -0.52],
      rubber,
      "other",
      b.root,
      "plastic",
      true,
      -1,
      0.06,
      false,
    );
    airbox.name = "Air filter housing";
    b.box(
      [0.66, 0.045, 0.61],
      [2.38, 2.59, -0.52],
      0x3b403b,
      "other",
      b.root,
      "plastic",
      true,
    ).name = "Air filter lid";
    for (const x of [2.07, 2.69])
      for (const z of [-0.72, -0.32])
        b.box(
          [0.035, 0.08, 0.065],
          [x, 2.54, z],
          aluminum,
          "other",
          b.root,
          "steel",
          true,
        ).name = "Filter retaining clip";
    connectedPipe(
      b,
      "Filtered air to compressor inlet",
      [
        [2.38, 2.27, -0.21],
        [2.38, 2.20, 0.02],
        [2.22, 1.98, 0.13],
        [2.15, 1.95, 0.31],
        [2.15, 1.95, 0.51],
      ],
      0.17,
      "Air filter housing",
      "Compressor axial inlet neck",
    );
    b.box(
      [0.06, 0.09, 0.1],
      [2.49, 2.19, -0.05],
      rubber,
      "other",
      b.root,
      "plastic",
      true,
    ).name = "Mass air flow sensor connector";
    // Intercooler sits ahead of the engine radiator, with separate end tanks.
    const cooler = b.box(
      [0.16, 0.56, 1.52],
      [-2.97, 1.29, 0],
      0x969c96,
      "other",
      b.root,
      "machined",
      true,
      -1,
      0.025,
      false,
    );
    cooler.name = "Front-mounted charge-air intercooler";
    for (const z of [-0.87, 0.87])
      b.box(
        [0.25, 0.63, 0.22],
        [-2.97, 1.29, z],
        aluminum,
        "other",
        b.root,
        "cast",
        true,
        -1,
        0.06,
      ).name = z > 0 ? "Intercooler hot end tank" : "Intercooler cold end tank";
    b.bolts(
      [
        [-2.97, 0.94, -0.88],
        [-2.97, 0.94, 0.88],
      ],
      b.root,
      "other",
      true,
    );
    const fins = new T.InstancedMesh(
      b.geometry(
        "intercooler-fins",
        () => new T.BoxGeometry(0.014, 0.008, 1.47),
      ),
      b.material(0xaeb3ab, "other", "steel", -1, true, true),
      36,
    );
    const dummy = new T.Object3D();
    for (let i = 0; i < 36; i++) {
      dummy.position.set(-3.06, 1.03 + i * 0.0145, 0);
      dummy.updateMatrix();
      fins.setMatrixAt(i, dummy.matrix);
    }
    fins.name = "Intercooler fins";
    b.root.add(fins);
    b.zones.push({
      ...b.zones.find((z) => z.mesh === cooler)!,
      mesh: fins,
      detail: true,
    });
    connectedPipe(
      b,
      "Compressor outlet to intercooler",
      [
        [2.56, 1.42, 0.7],
        [2.56, 1.30, 1.10],
        [2.3, 1.0, 1.53],
        [0.2, 0.75, 1.53],
        [-2.15, 0.75, 1.53],
        [-2.58, 1.05, 1.4],
        [-2.97, 1.29, 1.01],
      ],
      0.083,
      "Compressor tangential outlet neck",
      "Intercooler hot end tank",
      "other",
      "steel",
      0x7c8374,
    );
    connectedPipe(
      b,
      "Intercooler outlet to throttle",
      [
        [-2.97, 1.29, -0.97],
        [-3.15, 1.15, -1.17],
        [-2.45, 0.8, -1.63],
        [-0.4, 0.75, -1.63],
        [1.94, 0.85, -1.73],
        [2.45, 1.4, -1.73],
        [2.45, 2.17, -1.73],
        [2.30, 2.17, -1.35],
        [2.08, 2.17, -1.35],
      ],
      0.09,
      "Intercooler cold end tank",
      "Electronic throttle body",
      "other",
      "steel",
      0x7c8374,
    );
    const throttleBody = new T.Group();
    throttleBody.position.set(1.88, 2.17, -1.35);
    b.root.add(throttleBody);
    b.mesh(
      b.geometry("throttle-body-bore", () => {
        const g = new T.LatheGeometry(
          [
            new T.Vector2(0.116, -0.18),
            new T.Vector2(0.144, -0.18),
            new T.Vector2(0.144, 0.18),
            new T.Vector2(0.116, 0.18),
          ],
          48,
        );
        g.rotateZ(Math.PI / 2);
        return g;
      }),
      [0, 0, 0],
      aluminum,
      "other",
      throttleBody,
      "machined",
      true,
    ).name = "Electronic throttle body";
    this.throttle.name = "Throttle butterfly";
    throttleBody.add(this.throttle);
    const plate = b.cylinder(
      0.113,
      0.007,
      [0, 0, 0],
      0xc69e60,
      "other",
      this.throttle,
      "bronze",
      false,
    );
    plate.rotation.z = Math.PI / 2;
    b.box(
      [0.028, 0.25, 0.028],
      [0, 0, 0],
      aluminum,
      "other",
      this.throttle,
      "steel",
      false,
      -1,
      0.003,
    ).name = "Throttle spindle";
    b.box(
      [0.23, 0.18, 0.1],
      [0, 0.03, -0.17],
      rubber,
      "other",
      throttleBody,
      "plastic",
      true,
    ).name = "Throttle motor and position sensor";
    for (const x of [-0.18, 0.18]) {
      const flange = b.ring(
        0.145,
        0.014,
        [x, 0, 0],
        aluminum,
        "other",
        throttleBody,
        "machined",
        true,
      );
      flange.rotation.y = Math.PI / 2;
    }

    // Fuel rail attaches to four injectors at the intake ports, not the exhaust side.
    const fuelSocket = b.cylinder(
      0.055,
      0.1,
      [-2.1, 0.48, -1.3],
      0x8e967f,
      "other",
      b.root,
      "steel",
      true,
    );
    fuelSocket.name = "Test-cell fuel supply socket";
    b.pipe(
      [
        [-2.1, 0.43, -1.3],
        [-2.1, 0.27, -1.3],
      ],
      0.025,
      0x384137,
      "other",
      b.root,
      "rubber",
      true,
    ).name = "Underfloor fuel supply";
    hose(
      "Fuel feed to injection rail",
      [
        [-2.1, 0.5, -1.3],
        [-1.7, 1.5, -1.15],
        [-1.5, 2.59, -0.83],
      ],
      0.025,
      "other",
    );
    b.pipe(
      [
        [-1.48, 2.6, -0.84],
        [1.48, 2.6, -0.84],
      ],
      0.044,
      0xb5aca0,
      "head",
      b.root,
      "machined",
      true,
    ).name = "Fuel injection rail";
    for (let i = 0; i < 4; i++) {
      const x = cylinderX(i);
      b.cylinder(
        0.052,
        0.19,
        [x, 2.48, -0.82],
        0x343a32,
        "head",
        b.root,
        "plastic",
        true,
        i,
      ).name = `Cylinder ${i + 1} fuel injector`;
      const seal = b.ring(
        0.05,
        0.008,
        [x, 2.56, -0.82],
        0x577b57,
        "head",
        b.root,
        "rubber",
        true,
        i,
      );
      seal.rotation.x = Math.PI / 2;
      seal.name = `Cylinder ${i + 1} injector upper seal`;
      b.box(
        [0.078, 0.066, 0.064],
        [x, 2.52, -0.92],
        rubber,
        "head",
        b.root,
        "plastic",
        true,
        i,
      ).name = `Cylinder ${i + 1} injector connector`;
      b.pipe(
        [
          [x, 2.52, -0.95],
          [x, 2.68, -1.0],
          [x - 0.16, 2.75, -0.84],
        ],
        0.012,
        rubber,
        "other",
        b.root,
        "rubber",
        true,
      ).name = "Injector control branch";
    }
    // Thermostat housing connects the upper radiator hose and the pump bypass.
    b.box(
      [0.24, 0.28, 0.31],
      [-1.65, 2.33, -0.42],
      aluminum,
      "coolant",
      b.root,
      "cast",
      true,
      -1,
      0.06,
    ).name = "Thermostat outlet housing";
    this.thermostat.position.set(-1.72, 2.37, -0.42);
    b.root.add(this.thermostat);
    b.cylinder(
      0.088,
      0.012,
      [0, 0, 0],
      0xac9b73,
      "coolant",
      this.thermostat,
      "bronze",
      false,
    ).name = "Thermostat valve";
    hose(
      "Thermostat small-circuit bypass",
      [
        [-1.65, 2.25, -0.42],
        [-1.98, 2.04, -0.57],
        [-1.92, 1.59, -0.62],
        [-1.68, 1.33, 0.36],
      ],
      0.047,
      "coolant",
    );
    const pump = b.cylinder(
      0.14,
      0.15,
      [-1.7, 1.32, 0.49],
      aluminum,
      "coolant",
      b.root,
      "cast",
      true,
    );
    pump.rotation.z = Math.PI / 2;
    pump.name = "Coolant pump housing";
    hose(
      "Expansion tank return",
      [
        [-2.18, 1.43, -1.15],
        [-2.1, 1.15, -0.93],
        [-1.77, 1.28, 0.36],
      ],
      0.021,
      "coolant",
    );
    hose(
      "Radiator degas line",
      [
        [-2.65, 2.43, -0.65],
        [-2.3, 2.25, -1.15],
        [-2.18, 1.95, -1.15],
      ],
      0.018,
      "coolant",
    );
    // Fused power distribution and an engine loom clipped along the cool side.
    const ecu = b.box(
      [0.34, 0.28, 0.1],
      [-1.53, 1.86, -0.82],
      0x868d82,
      "other",
      b.root,
      "cast",
      true,
    );
    ecu.name = "Engine control unit";
    const fuse = b.box(
      [0.28, 0.18, 0.27],
      [-2.08, 0.92, 0.92],
      rubber,
      "other",
      b.root,
      "plastic",
      true,
    );
    fuse.name = "Battery fuse and relay box";
    const loom = b.pipe(
      [
        [-2.07, 0.97, 0.85],
        [-1.85, 1.43, -0.86],
        [-1.55, 1.91, -0.9],
        [-1.58, 2.74, -0.84],
      ],
      0.024,
      rubber,
      "other",
      b.root,
      "rubber",
      true,
    );
    loom.name = "Engine ECU wiring loom";
    loom.userData.electrical = true;
    const mainHarness = b.pipe(
      [
        [-1.58, 2.74, -0.84],
        [1.59, 2.74, -0.84],
      ],
      0.021,
      rubber,
      "other",
      b.root,
      "rubber",
      true,
    );
    mainHarness.name = "Injector and ignition main harness";
    mainHarness.userData.electrical = true;
    for (let i = 0; i < 4; i++) {
      const x = cylinderX(i);
      b.pipe(
        [
          [x, 2.75, -0.84],
          [x, 2.87, -0.45],
          [x, 2.97, 0],
        ],
        0.014,
        rubber,
        "other",
        b.root,
        "rubber",
        true,
      ).name = `Cylinder ${i + 1} coil wiring`;
      b.box(
        [0.057, 0.038, 0.07],
        [x, 2.74, -0.84],
        0x687062,
        "other",
        b.root,
        "steel",
        true,
      ).name = "Harness retaining clip";
    }
    b.pipe(
      [
        [-1.8, 1.29, -1.02],
        [-1.6, 1.4, -1.1],
        [-1.85, 1.08, -0.86],
        [-2.08, 0.98, 0.87],
      ],
      0.018,
      0x773a2b,
      "other",
      b.root,
      "rubber",
      true,
    ).name = "Alternator fused charging cable";
    b.box(
      [0.84, 0.05, 0.58],
      [-1.98, 0.27, 0.91],
      0x64685e,
      "other",
      b.root,
      "steel",
      true,
    ).name = "Battery mounting tray";
    b.bolts(
      [
        [-2.35, 0.31, 0.68],
        [-1.6, 0.31, 1.13],
      ],
      b.root,
      "other",
      true,
    );
    const electricalNames =
      /wiring|connector|ECU|control unit|relay|charging cable|Harness|control branch|mounting tray/i;
    for (const z of b.zones.slice(start)) {
      if (electricalNames.test(z.mesh.name)) z.mesh.userData.electrical = true;
      if (z.zone === "other" && !z.mesh.userData.electrical)
        z.mesh.userData.temperatureSystem = "intake";
    }
    b.root.traverse((o) => {
      if (
        ["Aluminum radiator", "Intercooler fins"].includes(o.name) ||
        (o instanceof T.InstancedMesh && o.count === 54)
      )
        o.userData.temperatureSystem =
          o.name === "Intercooler fins" ? "intake" : "radiator";
    });
  }
  update(s: EngineState) {
    this.throttle.rotation.y = ((s.throttlePlate ?? s.throttle) * Math.PI) / 2;
    this.thermostat.position.y = 2.37 + (s.thermostatOpen ?? 0) * 0.05;
  }
}
