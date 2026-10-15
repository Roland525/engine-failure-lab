import * as T from "three";
import type { EngineState } from "../core/types";
import type { Zone } from "./geometry";
import { vaporTexture } from "./vapor";

/** A few chips and contact dust from recorded hits, including during replay. */
export class ImpactFeedback {
  readonly group = new T.Group();
  private chips = new T.InstancedMesh(
    new T.DodecahedronGeometry(0.012, 0),
    new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75 }),
    48,
  );
  private dust: T.Sprite[] = [];
  private dummy = new T.Object3D();
  private origin = new T.Vector3();
  private normal = new T.Vector3();
  private across = new T.Vector3();
  private along = new T.Vector3();
  private color = new T.Color();
  private grey = new T.Color(0x92918b);
  private dustColor = new T.Color(0xd7d0c3);
  constructor(private zones: Zone[]) {
    this.group.name = "Recorded hammer chips and contact dust";
    this.chips.count = 0;
    this.chips.frustumCulled = false;
    this.group.add(this.chips);
    for (let i = 0; i < 12; i++) {
      const puff = new T.Sprite(
        new T.SpriteMaterial({
          map: vaporTexture(),
          color: 0x9e9a91,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        }),
      );
      this.dust.push(puff);
      this.group.add(puff);
    }
  }
  update(s: EngineState) {
    let count = 0,
      clouds = 0;
    const hits = (s.impacts ?? [])
      .filter((h) => s.time - h.time >= 0 && s.time - h.time < 0.85)
      .slice(-3);
    for (const h of hits) {
      const zone = this.zones[h.mesh];
      if (!zone) continue;
      const age = s.time - h.time;
      zone.mesh.updateWorldMatrix(true, false);
      this.origin.set(...h.point).applyMatrix4(zone.mesh.matrixWorld);
      this.normal.set(...h.normal).transformDirection(zone.mesh.matrixWorld);
      this.across
        .set(
          Math.abs(this.normal.y) < 0.8 ? 0 : 1,
          Math.abs(this.normal.y) < 0.8 ? 1 : 0,
          0,
        )
        .cross(this.normal)
        .normalize();
      this.along.crossVectors(this.normal, this.across);
      this.color.copy(zone.base).lerp(this.grey, h.crack ? 0.55 : 0.2);
      const fragments = h.crack ? 16 : h.depth > 0.001 ? 7 : 0;
      for (let j = 0; j < fragments && count < 48; j++) {
        const angle = j * 2.399 + h.id * 1.73;
        const speed = (0.25 + h.energy / 180) * (0.6 + (j % 5) * 0.13);
        this.dummy.position
          .copy(this.origin)
          .addScaledVector(this.normal, 0.012 + age * speed)
          .addScaledVector(this.across, Math.cos(angle) * age * speed * 0.7)
          .addScaledVector(this.along, Math.sin(angle) * age * speed * 0.7);
        this.dummy.position.y -= 3.5 * age * age;
        this.dummy.rotation.set(j + age * 7, angle + age * 9, age * 11);
        const scale = (h.crack ? 1.4 : 0.6) * (1 - age / 0.85);
        this.dummy.scale.set(scale, scale * 0.35, scale * 0.7);
        this.dummy.updateMatrix();
        this.chips.setMatrixAt(count, this.dummy.matrix);
        this.chips.setColorAt(count++, this.color);
      }
      for (let j = 0; j < 4 && clouds < 12; j++) {
        const puff = this.dust[clouds++];
        puff.visible = age < 0.45;
        puff.position
          .copy(this.origin)
          .addScaledVector(this.normal, 0.025 + age * 0.3)
          .addScaledVector(this.across, Math.sin(j * 7 + h.id) * age * 0.15);
        puff.position.y += age * 0.1;
        puff.scale.setScalar(0.035 + age * (0.45 + h.energy / 500));
        puff.material.color.copy(this.color).lerp(this.dustColor, 0.4);
        puff.material.opacity =
          Math.min(0.55, h.energy / 250) * Math.max(0, 1 - age / 0.45);
      }
    }
    this.chips.count = count;
    this.chips.instanceMatrix.needsUpdate = true;
    if (this.chips.instanceColor) this.chips.instanceColor.needsUpdate = true;
    for (let i = clouds; i < 12; i++) this.dust[i].visible = false;
    this.group.visible = count > 0 || clouds > 0;
  }
  dispose() {
    this.chips.dispose();
    this.chips.geometry.dispose();
    (this.chips.material as T.Material).dispose();
    for (const puff of this.dust) puff.material.dispose();
    this.group.removeFromParent();
  }
}

/** X is the hammer's head axis; its -X face, not its side, meets the surface. */
export function hammerOrientation(normal: T.Vector3, cameraUp: T.Vector3) {
  const x = normal.clone().normalize();
  const y = cameraUp.clone().addScaledVector(x, -cameraUp.dot(x));
  if (y.lengthSq() < 0.01) {
    y.set(Math.abs(x.y) > 0.8 ? 1 : 0, Math.abs(x.y) > 0.8 ? 0 : 1, 0);
    y.addScaledVector(x, -y.dot(x));
  }
  y.normalize();
  return new T.Quaternion().setFromRotationMatrix(
    new T.Matrix4().makeBasis(x, y, new T.Vector3().crossVectors(x, y)),
  );
}
