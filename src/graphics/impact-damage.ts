import * as T from "three";
import { TessellateModifier } from "three/addons/modifiers/TessellateModifier.js";
import type { Impact } from "../core/types";
import type { Zone } from "./geometry";

/** Own geometry only on struck meshes; never mutate shared assembly primitives. */
export class ImpactDamage {
  private owned = new Map<
    number,
    {
      base: T.BufferGeometry;
      geometry: T.BufferGeometry;
      scars: T.Group;
      signature: string;
    }
  >();
  constructor(private zones: Zone[]) {
    zones.forEach((z, i) => (z.mesh.userData.impactMesh = i));
  }
  restoreSources() {
    for (const [id, old] of this.owned) {
      const mesh = this.zones[id].mesh;
      if (mesh.geometry === old.geometry) mesh.geometry = old.base;
    }
  }
  update(impacts: Impact[] = []) {
    let changed = false;
    const ids = new Set([...this.owned.keys(), ...impacts.map((i) => i.mesh)]);
    for (const id of ids) {
      const mesh = this.zones[id]?.mesh;
      if (!mesh) continue;
      const hits = impacts.filter((i) => i.mesh === id);
      let old = this.owned.get(id);
      if (old && mesh.geometry !== old.geometry && mesh.geometry !== old.base) {
        this.clear(id, false);
        old = undefined;
      }
      const base = old?.base ?? mesh.geometry;
      const signature =
        JSON.stringify(
          hits.map((i) => [
            i.id,
            i.point,
            i.normal,
            i.depth,
            i.radius,
            i.crack,
          ]),
        ) +
        ":" +
        (base.getAttribute("position") as T.BufferAttribute).version;
      if (old?.signature === signature) {
        mesh.geometry = old.geometry;
        continue;
      }
      this.clear(id);
      if (!hits.length) {
        changed = true;
        continue;
      }
      // Authored fracture meshes already have dense cut surfaces and material groups.
      const geometry = Array.isArray(mesh.material)
        ? base.clone()
        : new TessellateModifier(0.1, 5).modify(base);
      const positions = geometry.getAttribute("position") as T.BufferAttribute;
      const vertex = new T.Vector3();
      for (const hit of hits) {
        const point = new T.Vector3(...hit.point),
          normal = new T.Vector3(...hit.normal);
        for (let i = 0; i < positions.count; i++) {
          vertex.fromBufferAttribute(positions, i);
          const distance = vertex.distanceTo(point);
          if (distance > hit.radius * 2) continue;
          const weight = Math.exp(-3 * (distance / hit.radius) ** 2);
          vertex.addScaledVector(normal, -hit.depth * weight);
          positions.setXYZ(i, vertex.x, vertex.y, vertex.z);
        }
      }
      geometry.computeVertexNormals();
      geometry.computeBoundingSphere();
      geometry.computeBoundingBox();
      mesh.geometry = geometry;
      const scars = new T.Group();
      for (const hit of hits) {
        const normal = new T.Vector3(...hit.normal),
          point = new T.Vector3(...hit.point).addScaledVector(
            normal,
            -hit.depth + 0.003,
          );
        const mark = new T.Mesh(
          new T.CircleGeometry(hit.radius * 0.13, 12),
          new T.MeshStandardMaterial({
            color: 0xa5a7a1,
            metalness: 0.95,
            roughness: 0.32,
            side: T.DoubleSide,
            polygonOffset: true,
            polygonOffsetFactor: -2,
          }),
        );
        mark.position.copy(point);
        mark.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), normal);
        mark.raycast = () => {};
        scars.add(mark);
        if (!hit.crack) continue;
        const tangent = new T.Vector3(0, 1, 0).cross(normal).normalize();
        if (tangent.lengthSq() < 0.1) tangent.set(1, 0, 0);
        const across = normal.clone().cross(tangent);
        const points = [-1, -0.55, 0, 0.45, 1].map((k, i) =>
          point
            .clone()
            .addScaledVector(tangent, k * hit.radius)
            .addScaledVector(across, i % 2 ? 0.024 : -0.016)
            .addScaledVector(normal, 0.004),
        );
        const crack = new T.Line(
          new T.BufferGeometry().setFromPoints(points),
          new T.LineBasicMaterial({ color: 0x171918 }),
        );
        crack.raycast = () => {};
        scars.add(crack);
      }
      mesh.add(scars);
      this.owned.set(id, { base, geometry, scars, signature });
      changed = true;
    }
    return changed;
  }
  private clear(id: number, restore = true) {
    const old = this.owned.get(id);
    if (!old) return;
    const mesh = this.zones[id].mesh;
    if (restore && mesh.geometry === old.geometry) mesh.geometry = old.base;
    mesh.remove(old.scars);
    old.scars.traverse((o) => {
      if (!(o instanceof T.Mesh || o instanceof T.Line)) return;
      o.geometry.dispose();
      (o.material as T.Material).dispose();
    });
    old.geometry.dispose();
    this.owned.delete(id);
  }
  dispose() {
    for (const id of this.owned.keys()) this.clear(id);
  }
}
