import * as T from "three";
import type { EngineState, View } from "../core/types";
import {
  s85BankAngle,
  s85CylinderX,
  s85CylinderPoint,
} from "./s85-engine-model";
import { opensCrankcase } from "../simulation/failure-pattern";
import { s85PinHeight } from "./s85-layout";
import { getEngineSpec } from "../data/engines";

/** Long axis of an instance: the droplets and jets are stretched along their
 * local +Y, so that axis has to be aimed at the direction they travel. */
const UP = new T.Vector3(0, 1, 0);

/** The V10's actual ten residual films remain visible when pump pressure drops.
 * Fixed 60 samples reconstruct oil jets from snapshot time, not a second sim. */
export class S85OilSystem {
  readonly group = new T.Group();
  readonly film: T.Mesh[] = [];
  readonly sump: T.Mesh;
  readonly jets: T.InstancedMesh;
  readonly external = new T.Group();
  readonly puddle: T.Mesh;
  readonly spray: T.InstancedMesh;
  private dummy = new T.Object3D();
  private start = new T.Vector3();
  private end = new T.Vector3();
  private direction = new T.Vector3();
  private axis = new T.Vector3();
  constructor(parent: T.Group, bearings: T.Mesh[], root = parent) {
    this.group.name = "S85 recorded lubrication";
    parent.add(this.group);
    const ring = new T.TorusGeometry(0.101, 0.006, 6, 32);
    for (let i = 0; i < 10; i++) {
      const film = new T.Mesh(
        ring,
        new T.MeshPhysicalMaterial({
          color: 0xca8d29,
          transparent: true,
          opacity: 0.7,
          roughness: 0.22,
          metalness: 0,
          clearcoat: 1,
          depthWrite: false,
        }),
      );
      film.name = `S85 residual oil film cylinder ${i + 1}`;
      film.userData.cylinder = i;
      film.userData.zone = "bearing";
      bearings[i].add(film);
      film.raycast = () => {};
      this.film.push(film);
    }
    this.sump = new T.Mesh(
      // Show the captured inventory level in the deep rear reservoir, clear
      // of the front shelf/crossmember relief in the two-depth sump casting.
      new T.BoxGeometry(1.6, 0.24, 0.79),
      new T.MeshPhysicalMaterial({
        color: 0x985c16,
        transparent: true,
        opacity: 0.7,
        roughness: 0.17,
        metalness: 0,
        clearcoat: 1,
        depthWrite: false,
      }),
    );
    this.sump.position.set(0.3, 0.47, 0);
    this.sump.name = "S85 captured sump oil inventory";
    this.sump.raycast = () => {};
    this.group.add(this.sump);
    this.jets = new T.InstancedMesh(
      new T.SphereGeometry(0.012, 6, 4),
      new T.MeshBasicMaterial({
        color: 0xd5a040,
        transparent: true,
        opacity: 0.7,
        depthWrite: false,
      }),
      60,
    );
    this.jets.name = "S85 ten piston cooling oil jets";
    this.jets.raycast = () => {};
    this.jets.frustumCulled = false;
    this.group.add(this.jets);
    this.external.name = "S85 recorded exterior oil loss";
    root.add(this.external);
    const outline = new T.Shape(
      Array.from({ length: 49 }, (_, i) => {
        const a = (i / 48) * Math.PI * 2,
          r = 1 + Math.sin(a * 5) * 0.07 + Math.cos(a * 9) * 0.04;
        return new T.Vector2(Math.cos(a) * r, Math.sin(a) * r);
      }),
    );
    this.puddle = new T.Mesh(
      new T.ShapeGeometry(outline),
      new T.MeshPhysicalMaterial({
        color: 0x352411,
        roughness: 0.14,
        metalness: 0.05,
        clearcoat: 1,
        transparent: true,
        opacity: 0.86,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
    this.puddle.name = "S85 persistent oil landing pool";
    this.puddle.rotation.x = -Math.PI / 2;
    this.puddle.receiveShadow = true;
    this.puddle.raycast = () => {};
    this.puddle.visible = false;
    this.external.add(this.puddle);
    this.spray = new T.InstancedMesh(
      new T.SphereGeometry(1, 6, 4),
      new T.MeshPhysicalMaterial({
        color: 0x9e6d25,
        roughness: 0.2,
        metalness: 0.02,
        clearcoat: 1,
      }),
      64,
    );
    this.spray.name = "S85 captured oil rupture spray";
    this.spray.raycast = () => {};
    this.spray.frustumCulled = false;
    this.spray.visible = false;
    this.external.add(this.spray);
  }

  /** Aim the shared dummy's long axis (its local +Y) along `direction`.
   * The dummy is shared by the jet and the spray loop and a quaternion written
   * by one loop leaves Euler components the other loop would inherit, so every
   * write here replaces the whole orientation instead of one component. */
  private orientAlong(direction: T.Vector3) {
    const length = direction.length();
    if (length < 1e-6) {
      // Degenerate direction: the spray's velocity vanishes at the apex of the
      // arc, where the stretch direction is undefined, so it falls back to up.
      this.dummy.quaternion.identity();
      return;
    }
    this.axis.copy(direction).divideScalar(length);
    this.dummy.quaternion.setFromUnitVectors(UP, this.axis);
  }

  /** Explicit orientation reset before a loop writes its instances, so a jet
   * can never inherit the spray's rotation and the spray never inherits a
   * jet's. */
  private resetOrientation() {
    this.dummy.quaternion.identity();
  }

  private updateExternal(s: EngineState) {
    const faults = [...(s.faults ?? []), ...(s.failure ? [s.failure] : [])]
        .filter((f) => s.time >= f.time && opensCrankcase(f))
        .sort((a, b) => b.time - a.time),
      failure = faults[0];
    const birth = s.oilLeakTime >= 0 ? s.oilLeakTime : (failure?.time ?? 0),
      elapsed = Math.max(0, s.time - birth),
      sign = failure && failure.cylinder >= 5 ? -1 : 1;
    const origin = failure
      ? new T.Vector3(s85CylinderX(failure.cylinder), 0.6, sign * 0.43)
          .applyAxisAngle(
            new T.Vector3(1, 0, 0),
            s85BankAngle(failure.cylinder),
          )
          .add(new T.Vector3(0, 1.04, 0))
      : new T.Vector3(-2, 2.06, 0.92);
    const velocity = failure
      ? new T.Vector3(-0.12, 0.2, sign * 0.9)
      : new T.Vector3(0, -0.12, -0.08);
    const floor = 0.266,
      gravity = 6,
      flight = Math.max(
        0.02,
        (velocity.y +
          Math.sqrt(
            velocity.y ** 2 + 2 * gravity * Math.max(0, origin.y - floor),
          )) /
          gravity,
      );
    const landed = origin.clone().addScaledVector(velocity, flight);
    landed.y = floor;
    const spilled = Math.max(0, s.oilSpilled),
      radius = Math.min(0.85, Math.sqrt(spilled) * 0.47);
    this.puddle.visible = spilled > 0.0005 && s.time >= birth;
    this.puddle.position.copy(landed);
    this.puddle.scale.set(radius, radius * 0.67, 1);
    const strength =
      s.oilLevel > 0.001 ? Math.max(0, Math.min(1, s.oilSpray)) : 0;
    this.spray.visible = strength > 0.005 && s.time >= birth;
    this.spray.count = 0;
    if (!this.spray.visible) return;
    this.resetOrientation();
    for (let i = 0; i < 64; i++) {
      const age = ((elapsed * 2.8 + i / 64) % 1) / 2.8;
      if (age > elapsed || age > flight) continue;
      this.dummy.position.copy(origin).addScaledVector(velocity, age);
      this.dummy.position.y -= (gravity * age * age) / 2;
      this.dummy.position.x += Math.sin(i * 13.7) * age * 0.13;
      this.dummy.position.z += Math.cos(i * 9.1) * age * 0.1;
      const size = 0.008 + (Math.sin(i * 17.3) * 0.5 + 0.5) * 0.012 * strength;
      // The burst is thrown mostly sideways, so the droplet is stretched along
      // its own instantaneous velocity (gravity included) instead of world up;
      // at the apex of the arc that velocity degenerates and the stretch falls
      // back to up.
      this.direction.copy(velocity);
      this.direction.y -= gravity * age;
      this.orientAlong(this.direction);
      this.dummy.scale.set(size, size * (1.2 + age * 4), size);
      this.dummy.updateMatrix();
      this.spray.setMatrixAt(this.spray.count++, this.dummy.matrix);
    }
    this.spray.instanceMatrix.needsUpdate = true;
  }
  update(s: EngineState, view: View, selected: boolean) {
    this.updateExternal(s);
    const see = view === "X-Ray" || view === "Fluids" || selected;
    this.group.visible = see;
    const inventory = Math.max(0, Math.min(1, s.oilLevel / 9.3));
    this.sump.visible = view === "Fluids" && inventory > 0.001;
    this.sump.scale.y = Math.max(0.001, inventory);
    this.sump.position.y = 0.35 + 0.12 * inventory;
    for (let i = 0; i < 10; i++) {
      const film = s.cylinders[i]?.oilFilm ?? 1;
      this.film[i].visible = see && film > 0.005;
      (this.film[i].material as T.MeshPhysicalMaterial).opacity = Math.min(
        0.8,
        film * 0.8,
      );
      this.film[i].scale.setScalar(0.95 + film * 0.05);
    }
    const pumping = s.oilPressure > 0.15 && s.oilLevel > 0.01 && s.rpm > 100;
    this.jets.visible = see && pumping;
    if (!pumping) return;
    this.resetOrientation();
    for (let i = 0; i < 60; i++) {
      const cylinder = Math.floor(i / 6),
        age =
          (((s.time * (2 + Math.min(1, s.oilPressure / 5) * 4) + (i % 6) / 6) %
            1) +
            1) %
          1;
      this.start.copy(s85CylinderPoint(cylinder, 0.17));
      this.end.copy(
        s85CylinderPoint(
          cylinder,
          s85PinHeight(
            s.angle - getEngineSpec("bmw-s85").firingAngles[cylinder],
          ) - 0.16,
        ),
      );
      this.dummy.position.copy(this.start).lerp(this.end, age);
      this.dummy.position.x += Math.sin(i * 2.7 + age * 8) * 0.025 * age;
      // The jet path already runs along the bore axis; the droplet is stretched
      // along that same bank axis instead of world up, so the streak follows
      // the 45 degree bank instead of staircasing down the bore. A rotation
      // about X by the bank angle sends local +Y to (0, cos, sin), which is the
      // sign convention of s85BankAngle for both banks.
      const bank = s85BankAngle(cylinder);
      this.direction.set(0, Math.cos(bank), Math.sin(bank));
      this.orientAlong(this.direction);
      this.dummy.scale.set(0.65, 1.8, 0.65);
      this.dummy.updateMatrix();
      this.jets.setMatrixAt(i, this.dummy.matrix);
    }
    this.jets.instanceMatrix.needsUpdate = true;
  }
}
