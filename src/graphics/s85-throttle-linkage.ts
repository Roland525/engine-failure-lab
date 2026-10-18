import * as T from "three";
import { AssemblyBuilder, type Point } from "./geometry";

interface BankLinkage {
  levers: T.Group[];
  actuator: T.Group;
  rod: T.Mesh;
  pushrod: T.Mesh;
  rodX: number;
  pushrodRest: T.Vector3;
  rotation: T.Quaternion;
}

/** BMW M Engines, p37: five throttles per bank, an operating linkage and one
 * actuator for each bank. Exterior dimensions are authored from photographs,
 * not BMW CAD. All parts attach to the existing cover/ITB assembly and are
 * appended after the original damage IDs. No actuator failure model is added. */
export class S85ThrottleLinkage {
  private banks: BankLinkage[] = [];
  private leverAxis = new T.Vector3(0, 0, 1);
  private leverRotation = new T.Quaternion();
  private offset = new T.Vector3();
  constructor(b: AssemblyBuilder, root: T.Group, cover: T.Group) {
    const firstZone = b.zones.length;
    const axisY = new T.Vector3(0, 1, 0),
      axisX = new T.Vector3(1, 0, 0);
    const ballGeometry = b.geometry(
      "s85-linkage-ball",
      () => new T.SphereGeometry(0.014, 12, 8),
    );
    const ball = (parent: T.Object3D, p: Point, name: string) => {
      const mesh = b.mesh(
        ballGeometry,
        p,
        0x8b9699,
        "other",
        parent,
        "steel",
        true,
      );
      mesh.name = name;
      mesh.userData.impactTarget = "intake";
      return mesh;
    };
    for (let bank = 0; bank < 2; bank++) {
      const sign = bank ? -1 : 1;
      const throat = root.getObjectByName(
        `S85 individual throttle body ${bank * 5 + 1}`,
      )!;
      const last = root.getObjectByName(
        `S85 individual throttle body ${bank * 5 + 5}`,
      )!;
      const frame = new T.Group();
      frame.position.copy(throat.position);
      frame.position.x = 0;
      frame.quaternion.copy(throat.quaternion);
      frame.name = `S85 bank ${bank + 1} throttle linkage frame`;
      cover.add(frame);
      const levers: T.Group[] = [];
      for (let c = 0; c < 5; c++) {
        const i = bank * 5 + c,
          body = root.getObjectByName(`S85 individual throttle body ${i + 1}`)!;
        const pivot = new T.Group();
        pivot.position.set(body.position.x, 0, -sign * 0.14);
        frame.add(pivot);
        levers.push(pivot);
        const sleeve = b.cylinder(
          0.014,
          0.045,
          [0, 0, 0],
          0x849092,
          "other",
          pivot,
          "steel",
          true,
        );
        sleeve.rotation.x = Math.PI / 2;
        sleeve.name = `S85 throttle spindle coupling ${i + 1}`;
        b.box(
          [0.018, 0.07, 0.016],
          [0, 0.035, 0],
          0x849092,
          "other",
          pivot,
          "steel",
          true,
        ).name = `S85 throttle spindle lever ${i + 1}`;
        ball(pivot, [0, 0.07, 0], `S85 throttle linkage ball ${i + 1}`);
      }
      const rodX = (throat.position.x + last.position.x) / 2;
      const rod = b.cylinder(
        0.008,
        last.position.x - throat.position.x + 0.06,
        [rodX, 0.07, -sign * 0.14],
        0x849092,
        "other",
        frame,
        "steel",
        true,
      );
      rod.rotation.z = Math.PI / 2;
      rod.name = `S85 bank ${bank + 1} throttle operating rod`;
      // Two die-cast actuator modules sit in the valley below the throttles.
      const housing = b.box(
        [0.47, 0.19, 0.21],
        [-0.4, 2.105, sign * 0.2],
        0x899397,
        "other",
        cover,
        "cast",
        true,
        -1,
        0.035,
      );
      housing.name = `S85 bank ${bank + 1} throttle actuator housing`;
      const motor = b.cylinder(
        0.071,
        0.2,
        [-0.065, 2.105, sign * 0.2],
        0x849092,
        "other",
        cover,
        "steel",
        true,
      );
      motor.rotation.z = Math.PI / 2;
      motor.name = `S85 bank ${bank + 1} throttle actuator motor`;
      b.box(
        [0.29, 0.14, 0.018],
        [-0.4, 2.105, sign * 0.086],
        0x1d2529,
        "other",
        cover,
        "plastic",
        true,
      ).name = `S85 bank ${bank + 1} throttle actuator electronics cover`;
      b.box(
        [0.075, 0.055, 0.055],
        [-0.4, 2.105, sign * 0.06],
        0x1d2529,
        "other",
        cover,
        "plastic",
        true,
      ).name = `S85 bank ${bank + 1} actuator connector`;
      b.pipe(
        [
          [-0.4, 2.105, sign * 0.045],
          [-0.8, 2.08, sign * 0.08],
          [-1.8, 2.08, sign * 0.12],
          [-2.08, 2.17, sign * 0.15],
        ],
        0.014,
        0x1d2529,
        "other",
        cover,
        "rubber",
        true,
      ).name = `S85 bank ${bank + 1} actuator wiring branch`;
      // Short cast feet end at the existing inboard head face, not in space.
      for (const x of [-0.58, -0.26]) {
        const a = new T.Vector3(x, 2.105, sign * 0.27);
        const head = root.getObjectByName(`S85 bank ${bank + 1} head`)!;
        head.updateMatrixWorld(true);
        cover.updateMatrixWorld(true);
        const end = cover.worldToLocal(
          head.localToWorld(
            new T.Vector3(x - head.position.x, 1.31, -sign * 0.446),
          ),
        );
        const d = end.clone().sub(a),
          center = a.clone().add(end).multiplyScalar(0.5);
        const foot = b.box(
          [d.length(), 0.02, 0.065],
          center.toArray(),
          0x899397,
          "other",
          cover,
          "cast",
          true,
          -1,
          0.006,
        );
        foot.quaternion.setFromUnitVectors(axisX, d.normalize());
        foot.name = `S85 bank ${bank + 1} throttle actuator head bracket`;
      }
      const actuator = new T.Group();
      actuator.position.set(-0.52, 2.105, sign * 0.32);
      actuator.quaternion.copy(frame.quaternion);
      cover.add(actuator);
      const spindle = b.cylinder(
        0.018,
        0.06,
        [0, 0, 0],
        0x849092,
        "other",
        actuator,
        "steel",
        true,
      );
      spindle.rotation.x = Math.PI / 2;
      b.box(
        [0.024, 0.07, 0.022],
        [0, 0.035, 0],
        0x849092,
        "other",
        actuator,
        "steel",
        true,
      ).name = `S85 bank ${bank + 1} actuator output lever`;
      ball(actuator, [0, 0.07, 0], `S85 bank ${bank + 1} actuator output ball`);
      frame.updateMatrixWorld(true);
      actuator.updateMatrixWorld(true);
      const upper = cover.worldToLocal(
        frame.localToWorld(new T.Vector3(-0.52, 0.07, -sign * 0.14)),
      );
      const lower = cover.worldToLocal(
        actuator.localToWorld(new T.Vector3(0, 0.07, 0)),
      );
      const direction = upper.clone().sub(lower),
        center = upper.clone().add(lower).multiplyScalar(0.5);
      const pushrod = b.cylinder(
        0.01,
        direction.length(),
        center.toArray(),
        0x849092,
        "other",
        cover,
        "steel",
        true,
      );
      pushrod.quaternion.setFromUnitVectors(axisY, direction.normalize());
      pushrod.name = `S85 bank ${bank + 1} throttle actuator pushrod`;
      this.banks.push({
        levers,
        actuator,
        rod,
        pushrod,
        rodX,
        pushrodRest: center,
        rotation: frame.quaternion.clone(),
      });
    }
    for (const zone of b.zones.slice(firstZone)) {
      zone.mesh.userData.impactTarget = "intake";
      zone.mesh.userData.temperatureSystem = "intake";
    }
  }
  update(throttle: number) {
    const angle = throttle * Math.PI * 0.46;
    const rot = this.leverRotation.setFromAxisAngle(this.leverAxis, angle);
    const x = -Math.sin(angle) * 0.07,
      y = Math.cos(angle) * 0.07;
    for (const bank of this.banks) {
      for (const lever of bank.levers) lever.rotation.z = angle;
      // The actuator and spindle levers describe the same lever radius;
      // parallel movement preserves the connecting pushrod's exact length.
      bank.actuator.quaternion.copy(bank.rotation).multiply(rot);
      bank.rod.position.x = bank.rodX + x;
      bank.rod.position.y = y;
      bank.pushrod.position
        .copy(bank.pushrodRest)
        .add(this.offset.set(x, y - 0.07, 0).applyQuaternion(bank.rotation));
    }
  }
}
