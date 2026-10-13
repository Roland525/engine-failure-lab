import * as T from "three";
import { TessellateModifier } from "three/addons/modifiers/TessellateModifier.js";
import type { Impact } from "../core/types";
import type { Zone } from "./geometry";
import {
  impactComposition,
  impactBasis,
  impactMaterial,
} from "./impact-profile";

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
            i.material,
            i.thickness,
            i.direction,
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
        : new TessellateModifier(0.055, 6).modify(base);
      const positions = geometry.getAttribute("position") as T.BufferAttribute;
      const vertex = new T.Vector3();
      const compose = impactComposition(hits);
      for (let i = 0; i < positions.count; i++) {
        vertex.fromBufferAttribute(positions, i);
        vertex.copy(compose(vertex));
        positions.setXYZ(i, vertex.x, vertex.y, vertex.z);
      }
      geometry.computeVertexNormals();
      geometry.computeBoundingSphere();
      geometry.computeBoundingBox();
      mesh.geometry = geometry;
      const scars = new T.Group();
      for (const hit of hits) {
        const { normal, tangent, across } = impactBasis(hit);
        const material = impactMaterial(hit);
        const conform = (source: T.Vector3) => {
          return compose(source).addScaledVector(normal, 0.004);
        };
        const point = conform(new T.Vector3(...hit.point));
        const markShape = new T.Shape();
        for (let j = 0; j < 9; j++) {
          const angle = (j / 8) * Math.PI * 2;
          const radius = hit.radius * (0.14 + 0.03 * Math.sin(j * 7 + hit.id));
          const x = Math.cos(angle) * radius,
            y = Math.sin(angle) * radius * 0.55;
          if (j === 0) markShape.moveTo(x, y);
          else markShape.lineTo(x, y);
        }
        const mark = new T.Mesh(
          new T.ShapeGeometry(markShape),
          new T.MeshStandardMaterial({
            color:
              material === "plastic"
                ? 0x666b66
                : material === "cast"
                  ? 0x939a96
                  : 0xc1c1b2,
            metalness: material === "plastic" ? 0 : 0.8,
            roughness: material === "cast" ? 0.8 : 0.4,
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
        const branches = material === "cast" || material === "plastic" ? 3 : 1;
        for (let branch = 0; branch < branches; branch++) {
          const direction = tangent
            .clone()
            .applyAxisAngle(normal, branch * 2.1);
          const points = Array.from({ length: 9 }, (_, j) => {
            const k = branches === 1 ? j / 4 - 1 : j / 8;
            return conform(
              new T.Vector3(...hit.point)
                .addScaledVector(direction, k * hit.radius * 1.16)
                .addScaledVector(
                  across,
                  Math.sin(j * 3.7 + hit.id) * hit.radius * 0.08,
                ),
            );
          });
          const crack = new T.Mesh(
            new T.TubeGeometry(
              new T.CatmullRomCurve3(points),
              16,
              material === "cast" ? 0.004 : 0.003,
              3,
              false,
            ),
            new T.MeshStandardMaterial({ color: 0x131614, roughness: 1 }),
          );
          crack.raycast = () => {};
          scars.add(crack);
        }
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
