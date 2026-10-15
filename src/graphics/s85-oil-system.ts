import * as T from "three";
import type { EngineState, View } from "../core/types";
import { s85CylinderPoint } from "./s85-engine-model";

/** The V10's actual ten residual films remain visible when pump pressure drops.
 * Fixed 60 samples reconstruct oil jets from snapshot time, not a second sim. */
export class S85OilSystem {
  readonly group = new T.Group();
  readonly film: T.Mesh[] = [];
  readonly sump: T.Mesh;
  readonly jets: T.InstancedMesh;
  private dummy = new T.Object3D();
  private start = new T.Vector3();
  private end = new T.Vector3();
  constructor(parent: T.Group, bearings: T.Mesh[]) {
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
      new T.BoxGeometry(2.95, 0.24, 0.79),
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
    this.sump.position.set(-0.18, 0.47, 0);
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
  }
  update(s: EngineState, view: View, selected: boolean) {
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
    for (let i = 0; i < 60; i++) {
      const cylinder = Math.floor(i / 6),
        age =
          (((s.time * (2 + Math.min(1, s.oilPressure / 5) * 4) + (i % 6) / 6) %
            1) +
            1) %
          1;
      this.start.copy(s85CylinderPoint(cylinder, 0.17));
      this.end.copy(s85CylinderPoint(cylinder, 0.71));
      this.dummy.position.copy(this.start).lerp(this.end, age);
      this.dummy.position.x += Math.sin(i * 2.7 + age * 8) * 0.025 * age;
      this.dummy.scale.set(0.65, 1.8, 0.65);
      this.dummy.updateMatrix();
      this.jets.setMatrixAt(i, this.dummy.matrix);
    }
    this.jets.instanceMatrix.needsUpdate = true;
  }
}
