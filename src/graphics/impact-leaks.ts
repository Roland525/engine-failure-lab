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
  private pools = new Map<string, T.Mesh>();
  private poolGeometry: T.ShapeGeometry;
  hasOilPool = false;
  hasGearboxPool = false;
  constructor(private zones: Zone[]) {
    const points = Array.from({ length: 48 }, (_, i) => {
      const angle = (i / 48) * Math.PI * 2;
      const radius =
        1 + Math.sin(angle * 5) * 0.07 + Math.cos(angle * 9) * 0.035;
      return new T.Vector2(Math.cos(angle) * radius, Math.sin(angle) * radius);
    });
    this.poolGeometry = new T.ShapeGeometry(new T.Shape(points));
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
    this.hasOilPool = this.hasGearboxPool = false;
    for (const pool of this.pools.values()) pool.visible = false;
    if (!s.impacts?.length) {
      for (const pool of this.pools.values()) {
        (pool.material as T.Material).dispose();
        pool.removeFromParent();
      }
      this.pools.clear();
    }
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
        if (!leak) continue;
        this.origin
          .copy(
            impactComposition(
              s.impacts.filter((hit) => hit.mesh === impact.mesh),
            )(impactMouthPoint(impact), new T.Vector3(...impact.normal)),
          )
          .applyMatrix4(mesh.matrixWorld);
        root.worldToLocal(this.origin);
        const spray =
          !coolant && !gearbox && impact.target !== "oil" && s.rpm > 500
            ? Math.min(1, s.oilPressure / 3)
            : 0;
        const normal = new T.Vector3(...impact.normal)
          .transformDirection(mesh.matrixWorld)
          .transformDirection(root.matrixWorld.clone().invert());
        // Ballistic travel and its landing share one velocity and gravity.
        // A wet sump is not under gallery pressure, including at high RPM.
        const velocity = normal.clone().multiplyScalar(spray * 0.7);
        const landing = this.origin.clone();
        const bed =
          landing.x >= -3.4 && landing.x <= 5.6 && Math.abs(landing.z) <= 1.625;
        let floor = bed ? 0.266 : -0.019;
        const g = 6;
        let travel = Math.max(
          0.02,
          (velocity.y +
            Math.sqrt(
              velocity.y ** 2 + 2 * g * Math.max(0, landing.y - floor),
            )) /
            g,
        );
        landing.addScaledVector(velocity, travel);
        if (
          floor > 0 &&
          (landing.x < -3.4 || landing.x > 5.6 || Math.abs(landing.z) > 1.625)
        ) {
          floor = -0.019;
          travel = Math.max(
            0.02,
            (velocity.y +
              Math.sqrt(
                velocity.y ** 2 + 2 * g * Math.max(0, this.origin.y - floor),
              )) /
              g,
          );
          landing.copy(this.origin).addScaledVector(velocity, travel);
        }
        landing.y = floor;
        const spilled = coolant
          ? (s.coolantSpilled ?? 0)
          : gearbox
            ? (s.transmission?.leakedOil ?? 0)
            : s.oilSpilled;
        const channelWounds = new Set(
          s.impacts
            .filter(
              (hit) =>
                hit.crack &&
                (coolant
                  ? ["coolant", "block"].includes(hit.target)
                  : gearbox
                    ? hit.target === "gearbox"
                    : ["oil", "head", "block"].includes(hit.target)),
            )
            .map((hit) => hit.mesh),
        ).size;
        if (spilled > 0.0005 && s.time >= impact.time + travel) {
          const key = `${impact.mesh}:${coolant ? "coolant" : gearbox ? "gearbox" : "oil"}`;
          let pool = this.pools.get(key);
          if (!pool) {
            if (this.pools.size >= 128) continue;
            pool = new T.Mesh(
              this.poolGeometry,
              new T.MeshPhysicalMaterial({
                color: coolant ? 0x345e63 : 0x34220e,
                roughness: 0.12,
                metalness: 0.08,
                clearcoat: 1,
                transparent: true,
                opacity: coolant ? 0.5 : 0.86,
                polygonOffset: true,
                polygonOffsetFactor: -1,
                polygonOffsetUnits: -1,
              }),
            );
            pool.name = `Impact landing puddle ${key}`;
            pool.rotation.x = -Math.PI / 2;
            pool.raycast = () => {};
            pool.receiveShadow = true;
            this.pools.set(key, pool);
            this.group.add(pool);
          }
          const volume =
            (spilled / Math.max(1, channelWounds)) * (coolant ? 0.03 : 1);
          const radius = Math.min(0.55, Math.sqrt(volume) * 0.6);
          pool.position.copy(landing);
          pool.scale.set(radius, radius * 0.72, 1);
          pool.visible = true;
          if (!coolant) {
            if (gearbox) this.hasGearboxPool = true;
            else this.hasOilPool = true;
          }
        }
        if (inventory <= 0.01) continue;
        const count = spray > 0.1 ? 12 : 6;
        for (let j = 0; j < count && this.drops.count < 96; j++) {
          const age = ((s.time - impact.time) * (0.8 + leak) + j / count) % 1;
          if (s.time < impact.time) continue;
          this.pose.position.copy(this.origin);
          const flight = age * travel;
          this.pose.position.addScaledVector(velocity, flight);
          this.pose.position.y -= 0.5 * g * flight * flight;
          if (this.pose.position.y < floor) continue;
          this.pose.position.x += Math.sin(j * 7 + impact.id) * 0.015;
          const size = 0.005 + ((j * 17 + impact.id) % 7) * 0.0008;
          this.pose.scale.set(size, size * (1.2 + age * 1.4), size);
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
  dispose() {
    this.drops.geometry.dispose();
    (this.drops.material as T.Material).dispose();
    for (const pool of this.pools.values()) (pool.material as T.Material).dispose();
    this.poolGeometry.dispose();
    for (const puff of this.mist) puff.material.dispose();
    this.group.removeFromParent();
  }
}
