import * as T from "three";
import { impactTessellation } from "./impact-tessellation";
import { damageSurface } from "./impact-surface";
import type { Impact } from "../core/types";
import type { Zone } from "./geometry";
import {
  impactComposition,
  impactBasis,
  impactMaterial,
} from "./impact-profile";

/** Own geometry only on struck meshes; never mutate shared assembly primitives. */
export class ImpactDamage {
  private worker?: Worker;
  private pending = new Map<number, string>();
  private completed = new Map<
    number,
    {
      signature: string;
      geometry: ReturnType<T.BufferGeometry["toJSON"]>;
      wall: ReturnType<T.BufferGeometry["toJSON"]>;
      lip: ReturnType<T.BufferGeometry["toJSON"]>;
    }
  >();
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
    if (typeof Worker !== "undefined") {
      this.worker = new Worker(new URL("./impact-worker.ts", import.meta.url), {
        type: "module",
      });
      this.worker.onmessage = ({ data }) => {
        if (this.pending.get(data.id) === data.signature)
          this.completed.set(data.id, data);
      };
      this.worker.onerror = () => {
        this.worker?.terminate();
        this.worker = undefined;
        this.pending.clear();
        this.completed.clear();
      };
    }
  }
  restoreSources() {
    for (const [id, old] of this.owned) {
      const mesh = this.zones[id].mesh;
      if (mesh.geometry === old.geometry) mesh.geometry = old.base;
    }
  }
  update(impacts: Impact[] = []) {
    let changed = false;
    const ids = new Set([
      ...this.owned.keys(),
      ...this.pending.keys(),
      ...impacts.map((i) => i.mesh),
    ]);
    for (const id of ids) {
      const mesh = this.zones[id]?.mesh;
      if (!mesh) continue;
      if (mesh.userData.impactElastic) {
        this.clear(id);
        continue;
      }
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
        base.uuid +
        ":" +
        (base.getAttribute("position") as T.BufferAttribute).version;
      if (old?.signature === signature) {
        mesh.geometry = old.geometry;
        continue;
      }
      if (!hits.length) {
        this.pending.delete(id);
        this.completed.delete(id);
        this.clear(id);
        changed = true;
        continue;
      }
      let surfaces: ReturnType<typeof damageSurface>;
      if (this.worker) {
        const ready = this.completed.get(id);
        if (ready?.signature !== signature) {
          // Animated failures can change the source every frame. Keep at most
          // one calculation per mesh in flight, then request the newest state.
          if (ready) {
            this.pending.delete(id);
            this.completed.delete(id);
          }
          if (!this.pending.has(id)) {
            this.pending.set(id, signature);
            this.completed.delete(id);
            this.worker.postMessage({
              id,
              signature,
              base: new T.BufferGeometry().copy(base).toJSON(),
              hits,
              grouped: Array.isArray(mesh.material),
              finPack: mesh.name === "Deformable radiator fin pack",
            });
          }
          // Retain the previous visible dent until the replacement is ready.
          if (old) mesh.geometry = old.geometry;
          continue;
        }
        const loader = new T.BufferGeometryLoader();
        surfaces = {
          geometry: loader.parse(ready.geometry),
          wall: loader.parse(ready.wall),
          lip: loader.parse(ready.lip),
        };
        this.completed.delete(id);
        this.pending.delete(id);
      } else {
        // Authored rod ruptures carry important cut surfaces/material groups.
        const prepared = Array.isArray(mesh.material)
          ? base.clone()
          : impactTessellation(base, hits);
        surfaces = damageSurface(
          prepared,
          hits,
          mesh.name === "Deformable radiator fin pack",
        );
        prepared.dispose();
      }
      this.clear(id);
      const { geometry, wall, lip } = surfaces;
      geometry.computeBoundingSphere();
      geometry.computeBoundingBox();
      mesh.geometry = geometry;
      const scars = new T.Group();
      if (wall.getAttribute("position").count) {
        const plastic = impactMaterial(hits[0]) === "plastic";
        const fracture = new T.Mesh(
          wall,
          new T.MeshStandardMaterial({
            color: plastic ? 0x767c72 : 0x878d85,
            metalness: plastic ? 0 : 0.56,
            roughness: plastic ? 0.84 : 0.76,
            side: T.DoubleSide,
          }),
        );
        fracture.name = "Hammer fracture exposed thickness";
        fracture.raycast = () => {};
        scars.add(fracture);
      } else wall.dispose();
      if (lip.getAttribute("position").count) {
        const plastic = impactMaterial(hits[0]) === "plastic";
        const edge = new T.Mesh(
          lip,
          new T.MeshStandardMaterial({
            color: plastic ? 0x84877b : 0x91978e,
            metalness: plastic ? 0 : 0.58,
            roughness: 0.78,
            side: T.DoubleSide,
          }),
        );
        edge.name = "Hammer fracture edge exposed lip";
        edge.raycast = () => {};
        scars.add(edge);
      } else lip.dispose();
      const compose = impactComposition(hits);
      const surfaceMaterial = new T.MeshBasicMaterial({ side: T.DoubleSide });
      const surface = new T.Mesh(base, surfaceMaterial),
        ray = new T.Raycaster();
      for (const hit of hits) {
        // An open chip is its own contact mark. Never paint across the aperture.
        if (
          hit.crack ||
          hits.some(
            (other) =>
              other.crack &&
              new T.Vector3(...other.point).distanceTo(
                new T.Vector3(...hit.point),
              ) <
                other.radius * 0.8,
          )
        )
          continue;
        const { normal, tangent, across } = impactBasis(hit),
          material = impactMaterial(hit);
        const conform = (source: T.Vector3) => {
          ray.set(
            source.clone().addScaledVector(normal, 0.6),
            normal.clone().negate(),
          );
          const contact = ray.intersectObject(surface)[0];
          return contact
            ? compose(contact.point, normal).addScaledVector(normal, 0.001)
            : undefined;
        };
        const point = conform(new T.Vector3(...hit.point));
        if (!point) continue;
        const shape = new T.Shape();
        for (let j = 0; j < 9; j++) {
          const angle = (j / 8) * Math.PI * 2,
            r = hit.radius * (0.1 + 0.025 * Math.sin(j * 7 + hit.id));
          if (j === 0)
            shape.moveTo(Math.cos(angle) * r, Math.sin(angle) * r * 0.55);
          else shape.lineTo(Math.cos(angle) * r, Math.sin(angle) * r * 0.55);
        }
        const mark = new T.Mesh(
          new T.ShapeGeometry(shape),
          new T.MeshStandardMaterial({
            color: material === "plastic" ? 0x666b66 : 0xaab0a5,
            metalness: material === "plastic" ? 0 : 0.72,
            roughness: material === "cast" ? 0.8 : 0.46,
            side: T.DoubleSide,
            polygonOffset: true,
            polygonOffsetFactor: -2,
          }),
        );
        const positions = mark.geometry.getAttribute(
          "position",
        ) as T.BufferAttribute;
        for (let i = 0; i < positions.count; i++) {
          const source = new T.Vector3(...hit.point)
            .addScaledVector(tangent, positions.getX(i))
            .addScaledVector(across, positions.getY(i));
          const p = conform(source) ?? point;
          positions.setXYZ(i, p.x, p.y, p.z);
        }
        mark.geometry.computeVertexNormals();
        mark.name = "Hammer contact peened surface";
        mark.raycast = () => {};
        scars.add(mark);
      }
      surfaceMaterial.dispose();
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
    this.worker?.terminate();
    this.worker = undefined;
    this.pending.clear();
    this.completed.clear();
    for (const id of this.owned.keys()) this.clear(id);
  }
}
