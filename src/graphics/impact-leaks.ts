import * as T from "three";
import type { EngineState } from "../core/types";
import type { Zone } from "./geometry";
import { impactComposition, impactMouthPoint } from "./impact-profile";
import { vaporTexture } from "./vapor";

/** Snapshot-driven drips start at the actual fracture, including during replay. */
export class ImpactLeaks {
  readonly group = new T.Group();
  private drops: T.InstancedMesh;
  private pose = new T.Object3D();
  private origin = new T.Vector3();
  private color = new T.Color();
  private mist: T.Sprite[] = [];
  constructor(private zones: Zone[]) {
    this.drops = new T.InstancedMesh(
      new T.SphereGeometry(1, 6, 4),
      new T.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.18,
        metalness: 0.15,
      }),
      96,
    );
    this.drops.raycast = () => {};
    this.drops.frustumCulled = false;
    this.group.name = "Oil and coolant drips from impact fractures";
    this.group.add(this.drops);
    for (let i = 0; i < 24; i++) {
      const mesh = new T.Sprite(
        new T.SpriteMaterial({
          color: 0xc1d9d4,
          map: vaporTexture(),
          transparent: true,
          opacity: 0,
          depthWrite: false,
        }),
      );
      mesh.raycast = () => {};
      mesh.visible = false;
      this.mist.push(mesh);
      this.group.add(mesh);
    }
  }
  update(s: EngineState, root: T.Group) {
    this.drops.count = 0;
    this.drops.visible = false;
    this.mist.forEach((m) => (m.visible = false));
    let mistCount = 0;
    if (
      !s.impacts?.some((i) => i.crack) ||
      !s.impactLeaks ||
      !Object.values(s.impactLeaks).some((v) => v > 0)
    )
      return;
    root.updateMatrixWorld(true);
    const selected = new Set<number>();
    for (const impact of [...(s.impacts ?? [])].reverse()) {
      if (!impact.crack || selected.has(impact.mesh)) continue;
      const coolingWound =
        impact.target === "coolant" || impact.target === "block";
      const gearbox = impact.target === "gearbox";
      const oil = ["oil", "head", "block", "gearbox"].includes(impact.target);
      if (!coolingWound && !oil) continue;
      const mesh = this.zones[impact.mesh]?.mesh;
      if (!mesh) continue;
      selected.add(impact.mesh);
      // A block breach can expose both galleries. Each recorded fluid channel
      // follows its own inventory; an empty coolant system must not hide oil.
      for (const coolant of [true, false]) {
        if (coolant ? !coolingWound : !oil) continue;
        const inventory = coolant
          ? (s.coolantLevel ?? 100)
          : gearbox
            ? (s.transmission?.oilLevel ?? 0)
            : s.oilLevel;
        const leak = coolant
          ? s.impactLeaks?.coolant
          : gearbox
            ? s.impactLeaks?.gearbox
            : s.impactLeaks?.oil;
        if (inventory <= 0.01 || !leak) continue;
        this.origin
          .copy(
            impactComposition(
              s.impacts.filter((hit) => hit.mesh === impact.mesh),
            )(impactMouthPoint(impact), new T.Vector3(...impact.normal)),
          )
          .applyMatrix4(mesh.matrixWorld);
        root.worldToLocal(this.origin);
        const spray =
          !coolant && !gearbox && s.rpm > 500
            ? Math.min(1, s.oilPressure / 3)
            : 0;
        const normal = new T.Vector3(...impact.normal)
          .transformDirection(mesh.matrixWorld)
          .transformDirection(root.matrixWorld.clone().invert());
        const count = spray > 0.1 ? 12 : 6;
        for (let j = 0; j < count && this.drops.count < 96; j++) {
          const age = ((s.time - impact.time) * (0.8 + leak) + j / count) % 1;
          if (s.time < impact.time) continue;
          this.pose.position.copy(this.origin);
          this.pose.position.addScaledVector(normal, age * spray * 0.6);
          this.pose.position.y -= age * age * 2.4;
          if (this.pose.position.y < 0.27) continue;
          this.pose.position.x += Math.sin(j * 7 + impact.id) * 0.015;
          this.pose.scale.set(0.013, 0.02 + age * 0.02, 0.013);
          this.pose.updateMatrix();
          this.drops.setMatrixAt(this.drops.count, this.pose.matrix);
          this.color.setHex(coolant ? 0x54acba : 0x69431d);
          this.drops.setColorAt(this.drops.count++, this.color);
        }
        if (coolant && s.coolantTemp > 85) {
          const heat = Math.min(1, (s.coolantTemp - 85) / 30);
          for (let j = 0; j < 6 && mistCount < this.mist.length; j++) {
            const age = ((s.time - impact.time) * 0.65 + j / 6) % 1;
            if (s.time < impact.time) continue;
            const puff = this.mist[mistCount++];
            puff.visible = true;
            puff.position.copy(this.origin).addScaledVector(normal, age * 0.15);
            puff.position.y += age * 0.9;
            puff.position.x += Math.sin(j * 8 + impact.id) * age * 0.13;
            puff.scale.set(0.06 + age * 0.3, 0.09 + age * 0.5, 1);
            puff.material.opacity = heat * leak * 0.3 * Math.sin(age * Math.PI);
          }
        }
      }
    }
    this.drops.visible = this.drops.count > 0;
    this.drops.instanceMatrix.needsUpdate = true;
    if (this.drops.instanceColor) this.drops.instanceColor.needsUpdate = true;
  }
}
