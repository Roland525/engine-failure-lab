import * as T from "three";
import type { EngineState } from "../core/types";
import type { Zone } from "./geometry";

/** Snapshot-driven drips start at the actual fracture, including during replay. */
export class ImpactLeaks {
  readonly group = new T.Group();
  private drops: T.InstancedMesh;
  private pose = new T.Object3D();
  private origin = new T.Vector3();
  private color = new T.Color();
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
  }
  update(s: EngineState, root: T.Group) {
    this.drops.count = 0;
    this.drops.visible = false;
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
      const coolant = impact.target === "coolant" || impact.target === "block";
      const gearbox = impact.target === "gearbox";
      const oil = ["oil", "head", "block", "gearbox"].includes(impact.target);
      if (!coolant && !oil) continue;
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
      const mesh = this.zones[impact.mesh]?.mesh;
      if (!mesh || inventory <= 0.01 || !leak) continue;
      selected.add(impact.mesh);
      this.origin
        .set(...impact.point)
        .addScaledVector(new T.Vector3(...impact.normal), -impact.depth)
        .applyMatrix4(mesh.matrixWorld);
      root.worldToLocal(this.origin);
      for (let j = 0; j < 6 && this.drops.count < 96; j++) {
        const age = ((s.time - impact.time) * (0.8 + leak) + j / 6) % 1;
        if (s.time < impact.time) continue;
        this.pose.position.copy(this.origin);
        this.pose.position.y -= age * age * 2.4;
        if (this.pose.position.y < 0.27) continue;
        this.pose.position.x += Math.sin(j * 7 + impact.id) * 0.015;
        this.pose.scale.set(0.013, 0.02 + age * 0.02, 0.013);
        this.pose.updateMatrix();
        this.drops.setMatrixAt(this.drops.count, this.pose.matrix);
        this.color.setHex(coolant ? 0x54acba : 0x69431d);
        this.drops.setColorAt(this.drops.count++, this.color);
      }
    }
    this.drops.visible = this.drops.count > 0;
    this.drops.instanceMatrix.needsUpdate = true;
    if (this.drops.instanceColor) this.drops.instanceColor.needsUpdate = true;
  }
}
