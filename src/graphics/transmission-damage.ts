import * as T from "three";
import type { EngineState } from "../core/types";
interface GearSurface {
  mesh: T.Mesh;
  original: T.BufferGeometry;
  damaged?: T.BufferGeometry;
  bucket: number;
  gear: number;
}
/** Local tooth chipping reconstructs from snapshot health, never accumulates transforms. */
export class TransmissionDamage {
  private wornColor = new T.Color(0x4d453d);
  private bearingColor = new T.Color(0x594539);
  private wheels: GearSurface[] = [];
  private bearings: T.Mesh[] = [];
  private indicators: T.Mesh<T.TorusGeometry, T.MeshBasicMaterial>[] = [];
  private bearingIndicators: T.Mesh<T.TorusGeometry, T.MeshBasicMaterial>[] =
    [];
  constructor(group: T.Group) {
    group.traverse((object) => {
      if (!(object instanceof T.Mesh)) return;
      const match = /^Gear (\d) (?:output|layshaft) wheel$/.exec(object.name);
      if (match) {
        object.material = (object.material as T.Material).clone();
        this.wheels.push({
          mesh: object,
          original: object.geometry,
          bucket: 0,
          gear: Number(match[1]) - 1,
        });
      }
      if (object.userData.boxBearing) {
        object.material = (object.material as T.Material).clone();
        this.bearings.push(object);
      }
    });
    for (let i = 0; i < 5; i++) {
      const marker = new T.Mesh(
        new T.TorusGeometry(0.2, 0.009, 6, 40),
        new T.MeshBasicMaterial({
          color: 0xff3b24,
          transparent: true,
          depthTest: false,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      const wheel = this.wheels.find((w) => w.gear === i)!;
      marker.name = `Gear ${i + 1} damage locator`;
      marker.rotation.y = Math.PI / 2;
      marker.position.copy(wheel.mesh.position);
      marker.visible = false;
      marker.renderOrder = 50;
      group.add(marker);
      this.indicators.push(marker);
    }
    this.bearings.forEach((bearing, i) => {
      const marker = new T.Mesh(
        new T.TorusGeometry(0.17, 0.008, 6, 40),
        new T.MeshBasicMaterial({
          color: 0xff3b24,
          transparent: true,
          depthTest: false,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      marker.position.copy(bearing.position);
      marker.rotation.y = Math.PI / 2;
      marker.visible = false;
      marker.renderOrder = 50;
      marker.name = `Gearbox bearing damage locator ${i + 1}`;
      group.add(marker);
      this.bearingIndicators.push(marker);
    });
  }
  update(s: EngineState) {
    const box = s.transmission;
    for (const surface of this.wheels) {
      const health = box?.gears[surface.gear] ?? 1;
      const bucket =
        health > 0.85
          ? 0
          : health < 0.12
            ? 4
            : health < 0.35
              ? 3
              : health < 0.6
                ? 2
                : 1;
      if (surface.bucket !== bucket) {
        surface.damaged?.dispose();
        surface.damaged = undefined;
        surface.mesh.geometry = surface.original;
        surface.bucket = bucket;
        if (bucket > 0) {
          const geometry = surface.original.clone(),
            positions = geometry.getAttribute("position");
          surface.original.computeBoundingSphere();
          const radius = surface.original.boundingSphere!.radius;
          const center = 0.55 + surface.gear * 0.35,
            width = 0.06 + bucket * 0.11;
          for (let i = 0; i < positions.count; i++) {
            const y = positions.getY(i),
              z = positions.getZ(i),
              r = Math.hypot(y, z),
              angle = Math.atan2(z, y);
            const delta = Math.atan2(
              Math.sin(angle - center),
              Math.cos(angle - center),
            );
            if (r > radius * 0.61 && Math.abs(delta) < width) {
              const factor = bucket === 4 ? 0.58 : 1 - 0.075 * bucket;
              positions.setY(i, y * factor);
              positions.setZ(i, z * factor);
            }
          }
          geometry.computeVertexNormals();
          surface.damaged = geometry;
          surface.mesh.geometry = geometry;
        }
      }
    }
  }
  highlight(s: EngineState) {
    const box = s.transmission,
      pulse = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(s.time * Math.PI * 4));
    for (const surface of this.wheels) {
      const health = box?.gears[surface.gear] ?? 1,
        material = surface.mesh.material as T.MeshStandardMaterial;
      material.emissiveIntensity = 1;
      if (health < 0.85) {
        material.color.lerp(this.wornColor, (1 - health) * 0.6);
        material.roughness = 0.4 + (1 - health) * 0.35;
      }
      if (health < 0.12) {
        material.emissive.setHex(0xc81706);
        material.emissiveIntensity = pulse;
      }
    }
    this.indicators.forEach((marker, i) => {
      marker.visible = (box?.gears[i] ?? 1) < 0.12;
      marker.material.opacity = pulse;
    });
    this.bearingIndicators.forEach((marker) => {
      marker.visible = (box?.bearing ?? 1) < 0.12;
      marker.material.opacity = pulse;
    });
    for (const mesh of this.bearings) {
      const material = mesh.material as T.MeshStandardMaterial,
        health = box?.bearing ?? 1;
      material.emissiveIntensity = 1;
      material.color.lerp(this.bearingColor, (1 - health) * 0.85);
      if (health < 0.12) {
        material.emissive.setHex(0xc81706);
        material.emissiveIntensity = pulse;
      }
    }
  }
}
