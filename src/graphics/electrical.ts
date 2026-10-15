import * as T from "three";
import type { EngineState } from "../core/types";
import { AssemblyBuilder, type Point } from "./geometry";

/** A cutaway starter keeps the energized mechanism readable in the exterior view. */
export class ElectricalHardware {
  readonly group = new T.Group();
  readonly rotor = new T.Group();
  readonly pinion = new T.Group();
  readonly battery: T.Mesh;
  private batteryParts: T.Object3D[] = [];
  private terminal: T.Mesh;
  private positive: T.Mesh;
  private ground: T.Mesh;
  private solenoid: T.Mesh;
  private barrel: T.Mesh;

  constructor(b: AssemblyBuilder) {
    this.group.name = "Battery and electric starter circuit";
    b.root.add(this.group);
    this.battery = b.box(
      [0.7, 0.44, 0.45],
      [-1.98, 0.51, 0.91],
      0x273741,
      "other",
      this.group,
      "plastic",
      false,
      -1,
      0.025,
    );
    this.battery.name = "12V starter battery";
    b.box(
      [0.74, 0.055, 0.48],
      [-1.98, 0.747, 0.91],
      0x142129,
      "other",
      this.group,
      "plastic",
    ).name = "Battery case lid";
    b.box(
      [0.38, 0.18, 0.008],
      [-1.98, 0.55, 1.141],
      0xdbc487,
      "other",
      this.group,
      "plastic",
    ).name = "Battery identification panel";
    b.box(
      [0.038, 0.29, 0.03],
      [-1.98, 0.7, 0.91],
      0x768b93,
      "other",
      this.group,
      "steel",
    ).name = "Battery retaining strap";
    for (let i = 0; i < 6; i++)
      b.cylinder(
        0.022,
        0.018,
        [-2.22 + i * 0.095, 0.785, 0.99],
        0x63747a,
        "other",
        this.group,
        "plastic",
      );
    this.terminal = b.cylinder(
      0.042,
      0.07,
      [-1.75, 0.795, 0.83],
      0xdeb775,
      "other",
      this.group,
      "bronze",
    );
    this.terminal.name = "Battery positive terminal clamp";
    b.cylinder(
      0.042,
      0.065,
      [-2.22, 0.79, 0.83],
      0xa4b3ba,
      "other",
      this.group,
      "steel",
    ).name = "Battery negative terminal clamp";
    // Embossed polarity markings survive lighting and thermal-view changes.
    for (const size of [
      [0.08, 0.009, 0.018],
      [0.018, 0.009, 0.08],
    ] as Point[])
      b.box(
        size,
        [-1.75, 0.78, 1.025],
        0xee5f45,
        "other",
        this.group,
        "plastic",
        false,
        -1,
        0,
      );
    b.box(
      [0.08, 0.009, 0.018],
      [-2.22, 0.78, 1.025],
      0xcbd6d9,
      "other",
      this.group,
      "plastic",
      false,
      -1,
      0,
    );

    this.batteryParts = [...this.group.children];
    for (const part of this.batteryParts) {
      if (part === this.battery || part.name === "Battery case lid")
        part.userData.impactTarget = "battery";
    }
    const starter = new T.Group();
    starter.name = "Cutaway electric starter motor";
    starter.position.set(1.46, 1.1, 0.79);
    this.group.add(starter);
    const shell = b.mesh(
      b.geometry("cutaway-starter-barrel", () => {
        // Leave a front-facing opening across the full motor length. Both
        // faces of the steel wall remain real geometry rather than alpha glass.
        const geometry = new T.LatheGeometry(
          [
            new T.Vector2(0.148, -0.3),
            new T.Vector2(0.168, -0.3),
            new T.Vector2(0.168, 0.3),
            new T.Vector2(0.148, 0.3),
          ],
          36,
          0.82,
          Math.PI * 1.48,
        );
        geometry.rotateZ(Math.PI / 2);
        return geometry;
      }),
      [0, 0, 0],
      0x71838c,
      "other",
      starter,
      "cast",
    );
    shell.name = "Starter barrel cutaway";
    this.barrel = b.cylinder(
      0.168,
      0.59,
      [0, 0, 0],
      0x65736b,
      "other",
      starter,
      "steel",
      true,
    );
    this.barrel.rotation.z = Math.PI / 2;
    this.barrel.name = "Closed starter motor housing";
    (shell.material as T.MeshStandardMaterial).side = T.DoubleSide;
    this.rotor.name = "Exposed starter armature";
    starter.add(this.rotor);
    const armature = b.cylinder(
      0.092,
      0.49,
      [0, 0, 0],
      0x8b6640,
      "other",
      this.rotor,
      "bronze",
    );
    armature.rotation.z = Math.PI / 2;
    const shaft = b.cylinder(
      0.032,
      0.82,
      [0.02, 0, 0],
      0xc3ced1,
      "other",
      this.rotor,
      "machined",
    );
    shaft.rotation.z = Math.PI / 2;
    for (let i = 0; i < 10; i++) {
      const angle = (i * Math.PI) / 5;
      const winding = b.box(
        [0.38, 0.026, 0.032],
        [0, Math.cos(angle) * 0.104, Math.sin(angle) * 0.104],
        0xb8763d,
        "other",
        this.rotor,
        "bronze",
        false,
        -1,
        0.006,
      );
      winding.rotation.x = angle;
    }
    for (const x of [-0.32, 0.32]) {
      const end = b.cylinder(
        0.156,
        0.045,
        [x, 0, 0],
        0x8b9fa5,
        "other",
        starter,
        "machined",
      );
      end.rotation.z = Math.PI / 2;
    }
    this.pinion.name = "Starter reduction and engagement pinion";
    this.pinion.position.set(0.43, 0.16, -0.25);
    starter.add(this.pinion);
    const gear = b.cylinder(
      0.081,
      0.09,
      [0, 0, 0],
      0xaeb8ba,
      "other",
      this.pinion,
      "machined",
    );
    gear.rotation.z = Math.PI / 2;
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      const tooth = b.box(
        [0.085, 0.022, 0.019],
        [0, Math.cos(a) * 0.084, Math.sin(a) * 0.084],
        0xb7c4c8,
        "other",
        this.pinion,
        "steel",
        false,
        -1,
        0.003,
      );
      tooth.rotation.x = a;
    }
    b.box(
      [0.14, 0.31, 0.12],
      [0.3, 0.08, -0.12],
      0x8799a0,
      "other",
      starter,
      "cast",
    ).name = "Starter reduction nose housing";
    this.solenoid = b.cylinder(
      0.083,
      0.34,
      [-0.025, 0.23, 0.02],
      0x3f515b,
      "other",
      starter,
      "steel",
    );
    this.solenoid.rotation.z = Math.PI / 2;
    this.solenoid.name = "Starter engagement solenoid";
    b.bolts(
      [
        [0.32, 0.12, -0.09],
        [0.32, -0.12, -0.09],
      ],
      starter,
      "other",
      false,
      [0, 0, Math.PI / 2],
      0.032,
    );
    this.positive = b.pipe(
      [
        [-1.75, 0.82, 0.83],
        [-1.65, 0.81, 0.74],
        [-0.5, 0.91, 0.72],
        [0.75, 0.93, 0.72],
        [1.3, 1.33, 0.82],
      ],
      0.029,
      0xaf3428,
      "other",
      this.group,
      "rubber",
      false,
    );
    this.positive.name = "Battery positive starter cable";
    this.ground = b.pipe(
      [
        [-2.22, 0.82, 0.83],
        [-2.28, 0.62, 0.57],
        [-1.75, 0.9, 0.63],
        [-1.46, 1.05, 0.66],
      ],
      0.029,
      0x19242d,
      "other",
      this.group,
      "rubber",
      false,
    );
    this.ground.name = "Battery engine ground cable";
    this.group.traverse((object) => {
      object.userData.electrical = true;
    });
  }

  update(s: EngineState, internal = false) {
    this.barrel.visible = !internal;
    for (const part of this.batteryParts) part.visible = !internal;
    const angle = s.starterAngle ?? (s.starterEngaged ? s.angle * 12 : 0);
    this.rotor.rotation.x = angle;
    this.pinion.rotation.x = -angle / 3;
    const energized = s.starterEngaged && (s.starterCurrent ?? 150) > 0;
    this.pinion.position.x = energized ? 0.51 : 0.43;
    // Voltage zero represents an open battery circuit, visible as a lifted clamp.
    const disconnected = s.batteryVoltage === 0;
    this.terminal.position.y = disconnected ? 0.9 : 0.795;
    this.positive.visible = this.ground.visible = !disconnected && !internal;
    const material = this.solenoid.material as T.MeshStandardMaterial;
    material.emissive.setHex(energized ? 0x2b1608 : 0);
  }
}
