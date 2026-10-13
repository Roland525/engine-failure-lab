import * as T from "three";
import { impactTessellation } from "./impact-tessellation";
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
        : impactTessellation(base, hits);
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
      const surfaceMaterial = new T.MeshBasicMaterial({ side: T.DoubleSide });
      const surface = new T.Mesh(base, surfaceMaterial),
        ray = new T.Raycaster();
      for (const hit of hits) {
        const { normal, tangent, across } = impactBasis(hit);
        const material = impactMaterial(hit);
        const conform = (source: T.Vector3) => {
          ray.set(
            source.clone().addScaledVector(normal, 0.6),
            normal.clone().negate(),
          );
          const contact = ray.intersectObject(surface)[0];
          return contact
            ? compose(contact.point).addScaledVector(normal, 0.0015)
            : undefined;
        };
        const point = conform(new T.Vector3(...hit.point));
        if (!point) continue;
        const markShape = new T.Shape();
        for (let j = 0; j < 9; j++) {
          const angle = (j / 8) * Math.PI * 2;
          const radius =
            hit.radius *
            ((hit.crack && material === "cast" ? 0.34 : 0.14) +
              0.04 * Math.sin(j * 7 + hit.id));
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
        const markPositions = mark.geometry.getAttribute(
          "position",
        ) as T.BufferAttribute;
        for (let i = 0; i < markPositions.count; i++) {
          const source = new T.Vector3(...hit.point)
            .addScaledVector(tangent, markPositions.getX(i))
            .addScaledVector(across, markPositions.getY(i));
          const p = conform(source) ?? point;
          markPositions.setXYZ(i, p.x, p.y, p.z);
        }
        mark.geometry.computeVertexNormals();
        mark.name = "Hammer contact chipped surface";
        mark.raycast = () => {};
        scars.add(mark);
        if (!hit.crack) continue;
        const branches = material === "cast" || material === "plastic" ? 3 : 1;
        for (let branch = 0; branch < branches; branch++) {
          const direction = tangent
            .clone()
            .applyAxisAngle(normal, branch * 2.1);
          const points = Array.from({ length: 13 }, (_, j) => {
            const k = branches === 1 ? j / 6 - 1 : j / 12;
            return new T.Vector3(...hit.point)
              .addScaledVector(direction, k * hit.radius * 1.16)
              .addScaledVector(
                across,
                Math.sin(j * 3.7 + hit.id) * hit.radius * 0.08,
              );
          });
          const vertices: number[] = [];
          const bevelVertices: number[] = [];
          for (let j = 0; j < points.length - 1; j++) {
            const width = 0.0015 + 0.008 * (1 - j / points.length);
            const left = conform(
                points[j].clone().addScaledVector(across, -width),
              ),
              right = conform(points[j].clone().addScaledVector(across, width));
            const nextLeft = conform(
                points[j + 1].clone().addScaledVector(across, -width * 0.85),
              ),
              nextRight = conform(
                points[j + 1].clone().addScaledVector(across, width * 0.85),
              );
            const edge = conform(
                points[j].clone().addScaledVector(across, width + 0.004),
              ),
              nextEdge = conform(
                points[j + 1]
                  .clone()
                  .addScaledVector(across, width * 0.85 + 0.004),
              );
            if (
              !left ||
              !right ||
              !nextLeft ||
              !nextRight ||
              !edge ||
              !nextEdge
            )
              continue;
            for (const p of [left, right, nextLeft, right, nextRight, nextLeft])
              vertices.push(p.x, p.y, p.z);
            for (const p of [right, edge, nextRight, edge, nextEdge, nextRight])
              bevelVertices.push(p.x, p.y, p.z);
          }
          const ribbon = (positions: number[]) => {
            const g = new T.BufferGeometry();
            g.setAttribute(
              "position",
              new T.Float32BufferAttribute(positions, 3),
            );
            g.computeVertexNormals();
            return g;
          };
          const crack = new T.Mesh(
            ribbon(vertices),
            new T.MeshStandardMaterial({
              color: 0x131614,
              roughness: 1,
              side: T.DoubleSide,
            }),
          );
          crack.name = "Hammer fracture edge recessed fissure";
          crack.raycast = () => {};
          scars.add(crack);
          const bevel = new T.Mesh(
            ribbon(bevelVertices),
            new T.MeshStandardMaterial({
              color: material === "plastic" ? 0x77796d : 0xa5ab96,
              metalness: material === "plastic" ? 0 : 0.7,
              roughness: 0.65,
              side: T.DoubleSide,
            }),
          );
          bevel.name = "Hammer fracture edge exposed lip";
          bevel.raycast = () => {};
          scars.add(bevel);
        }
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
    for (const id of this.owned.keys()) this.clear(id);
  }
}
