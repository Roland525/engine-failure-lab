import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { EngineState, Failure, View } from "../core/types";
import type { EngineRig } from "./detailing";
import { cylinderX } from "./detailing";
import type { Zone } from "./geometry";
import { rupturedCastWall } from "./casting-fracture";

interface DamageRig extends EngineRig {
  group: T.Group;
  powertrain?: T.Group;
  zones: Zone[];
}
interface ChangedPart {
  mesh: T.Mesh;
  original: T.BufferGeometry;
  material: T.Material | T.Material[];
  visible: boolean;
  start: Float32Array;
  end: Float32Array;
  tint?: T.Color;
  geometry: T.BufferGeometry;
  activation: number;
  duration: number;
  amount: number;
  deformed: boolean;
}
const smooth = (x: number) => {
  x = T.MathUtils.clamp(x, 0, 1);
  return x * x * (3 - 2 * x);
};
const fractureY = (x: number, z: number) =>
  0.035 + Math.sin(x * 91) * 0.018 + Math.sin(z * 76) * 0.013;
const rotorAxis = new T.Vector3(0, 0, 1);

/** Clip the actual beam triangles and seal the serrated cut with raw metal.
 * Only constructed once per failure, never during the animation loop. */
function splitBeam(
  source: T.BufferGeometry,
  upper: boolean,
  distance: (p: T.Vector3) => number = (p) => p.y - fractureY(p.x, p.z),
  capAxis: "y" | "x" = "y",
) {
  const flat = source.index ? source.toNonIndexed() : source.clone();
  const p = flat.getAttribute("position"),
    positions: number[] = [],
    edge: T.Vector3[] = [];
  const sign = upper ? 1 : -1;
  for (let i = 0; i < p.count; i += 3) {
    const polygon = [0, 1, 2].map((j) =>
      new T.Vector3().fromBufferAttribute(p, i + j),
    );
    const clipped: T.Vector3[] = [];
    for (let j = 0; j < 3; j++) {
      const a = polygon[j],
        b = polygon[(j + 1) % 3];
      const da = sign * distance(a),
        db = sign * distance(b);
      if (da >= 0) clipped.push(a);
      if (da >= 0 !== db >= 0) {
        const cut = a.clone().lerp(b, da / (da - db));
        clipped.push(cut);
        edge.push(cut);
      }
    }
    for (let j = 1; j < clipped.length - 1; j++)
      for (const v of [clipped[0], clipped[j], clipped[j + 1]])
        positions.push(v.x, v.y, v.z);
  }
  const skinCount = positions.length / 3;
  if (edge.length > 2) {
    const center = edge
      .reduce((sum, v) => sum.add(v), new T.Vector3())
      .divideScalar(edge.length);
    edge.sort((a, b) =>
      capAxis === "y"
        ? Math.atan2(a.z - center.z, a.x - center.x) -
          Math.atan2(b.z - center.z, b.x - center.x)
        : Math.atan2(a.z - center.z, a.y - center.y) -
          Math.atan2(b.z - center.z, b.y - center.y),
    );
    for (let i = 0; i < edge.length; i++) {
      const vertices = [center, edge[i], edge[(i + 1) % edge.length]];
      if (upper) vertices.reverse();
      for (const v of vertices) positions.push(v.x, v.y, v.z);
    }
  }
  flat.dispose();
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute(
    "uv",
    new T.Float32BufferAttribute(
      new Float32Array((positions.length / 3) * 2),
      2,
    ),
  );
  geometry.addGroup(0, skinCount, 0);
  geometry.addGroup(skinCount, positions.length / 3 - skinCount, 1);
  geometry.computeVertexNormals();
  return geometry;
}

function crackGeometry(paths: number[][], radius: number) {
  const parts = paths.map((points) => {
    const vertices: T.Vector3[] = [];
    for (let i = 0; i < points.length; i += 3)
      vertices.push(new T.Vector3(points[i], points[i + 1], points[i + 2]));
    return new T.TubeGeometry(
      new T.CatmullRomCurve3(vertices),
      16,
      radius,
      5,
      false,
    );
  });
  const merged = mergeGeometries(parts)!;
  parts.forEach((g) => g.dispose());
  return merged;
}

/** Authored mechanical failures, bounded to three fragment groups. Geometry
 * edits are private clones; every original is retained for repair and replay. */
class DamageEvent {
  readonly group = new T.Group();
  private parts: ChangedPart[] = [];
  private overlays: T.Object3D[] = [];
  private signature = "";
  private amount = -1;
  private upper?: T.Group;
  private lower?: T.Group;
  private chip?: T.Group;
  private bladeTips: T.Mesh[] = [];
  private wallFragment?: T.Mesh;
  private fracture = new T.MeshStandardMaterial({
    color: 0xc9c2ad,
    metalness: 0.78,
    roughness: 0.63,
    side: T.DoubleSide,
  });
  private soot = new T.MeshStandardMaterial({
    color: 0x171b1c,
    metalness: 0.4,
    roughness: 0.93,
    side: T.DoubleSide,
  });
  private castFracture = new T.MeshStandardMaterial({
    color: 0x8d948b,
    metalness: 0.56,
    roughness: 0.78,
    side: T.DoubleSide,
  });
  private vector = new T.Vector3();
  constructor(private rig: DamageRig) {
    this.group.name = "Retained authored component damage";
    (rig.powertrain ?? rig.group).add(this.group);
  }

  /** The failed mechanism coasts briefly to an authored stop; derived solely
   * from the captured failure timestamp/RPM, including first-frame replay. */
  angle(s: EngineState) {
    const f = s.failure;
    if (!f || s.time < f.time) return s.angle;
    const age = Math.min(0.24, Math.max(0, s.time - f.time));
    const speed = (Math.min(f.rpm, 8500) * Math.PI) / 30;
    return (
      (f.angle ?? (f.time * speed) % (Math.PI * 4)) +
      speed * 0.025 * (1 - (1 - age / 0.24) ** 3)
    );
  }

  private deform(
    mesh: T.Mesh,
    move: (p: T.Vector3, vertex: number) => void,
    tint?: number,
    source = mesh.geometry,
    activation = 0,
    duration = 0.46,
  ) {
    const original = mesh.geometry,
      geometry = source.clone();
    const start = new Float32Array(source.getAttribute("position").array);
    const end = start.slice();
    for (let i = 0; i < end.length; i += 3) {
      this.vector.set(start[i], start[i + 1], start[i + 2]);
      move(this.vector, i / 3);
      end[i] = this.vector.x;
      end[i + 1] = this.vector.y;
      end[i + 2] = this.vector.z;
    }
    const material = mesh.material;
    mesh.geometry = activation > 0 ? original : geometry;
    if (!Array.isArray(material)) mesh.material = material.clone();
    const part = {
      mesh,
      original,
      material,
      visible: mesh.visible,
      start,
      end,
      tint: tint ? new T.Color(tint) : undefined,
      geometry,
      activation,
      duration,
      amount: -1,
      deformed: end.some((value, index) => value !== start[index]),
    };
    this.parts.push(part);
    return part;
  }

  private overlay(
    geometry: T.BufferGeometry,
    name: string,
    parent: T.Object3D,
    material: T.Material = this.soot,
  ) {
    const mesh = new T.Mesh(geometry, material);
    mesh.name = name;
    mesh.raycast = () => {};
    parent.add(mesh);
    this.overlays.push(mesh);
    return mesh;
  }

  private rodImpact(index: number) {
    const r = this.rig,
      x = cylinderX(index),
      impactY = 1.5;
    const block = r.group.getObjectByName(
      "Water-jacket block casting",
    ) as T.Mesh;
    const rupture = rupturedCastWall(
      block.geometry,
      x,
      impactY - block.position.y,
    );
    this.deform(block, () => {}, undefined, rupture.geometry, 0.48, 0.18);
    rupture.geometry.dispose();
    const edge = this.overlay(
      rupture.rawEdge,
      "Torn casting wall and impact scars",
      block,
      this.castFracture,
    );
    edge.userData.appearsAt = 0.48;
    const scars = this.overlay(
      crackGeometry(
        [
          [
            x - 0.27,
            impactY - block.position.y - 0.04,
            0.704,
            x - 0.33,
            impactY - block.position.y - 0.065,
            0.704,
            x - 0.39,
            impactY - block.position.y - 0.02,
            0.704,
          ],
          [
            x + 0.16,
            impactY - block.position.y + 0.21,
            0.704,
            x + 0.21,
            impactY - block.position.y + 0.3,
            0.704,
            x + 0.26,
            impactY - block.position.y + 0.34,
            0.704,
          ],
          [
            x + 0.235,
            impactY - block.position.y - 0.09,
            0.704,
            x + 0.32,
            impactY - block.position.y - 0.15,
            0.704,
            x + 0.36,
            impactY - block.position.y - 0.23,
            0.704,
          ],
        ],
        0.0045,
      ),
      "Casting impact fissures",
      block,
    );
    scars.userData.appearsAt = 0.48;
    this.wallFragment = this.overlay(
      rupture.fragment,
      "Dislodged cast wall fragment",
      this.group,
      this.castFracture,
    );
    this.wallFragment.userData.damageFragment = true;
    this.wallFragment.userData.cylinder = index;
    this.wallFragment.userData.appearsAt = 0.48;

    // The front stiffening ribs are interrupted by the same opening instead
    // of remaining intact across the breached wall.
    for (const zone of r.zones) {
      const rib = zone.mesh,
        dx = rib.position.x - x;
      const support = !!rib.userData.rodRuptureSupport;
      if (
        zone.zone !== "block" ||
        !zone.detail ||
        rib.position.z < 0.69 ||
        (!support && Math.abs(dx) >= 0.245) ||
        (!support && rib.geometry.type !== "RoundedBoxGeometry") ||
        rib.position.y < 1.6
      )
        continue;
      rib.geometry.computeBoundingBox();
      const bounds = rib.geometry.boundingBox!;
      const nearDx = Math.max(
        bounds.min.x + dx,
        Math.min(bounds.max.x + dx, 0),
      );
      if (support && Math.abs(nearDx) >= 0.28) continue;
      // A broad diagonal web can cross the opening while its centre sits
      // outside it. Use the closest edge and a conservative jagged-wall margin.
      const halfHeight = support
        ? 0.25 * Math.sqrt(1 - (nearDx / 0.28) ** 2)
        : 0.215 * Math.sqrt(1 - (dx / 0.245) ** 2);
      const top = splitBeam(
        rib.geometry,
        true,
        (p) => p.y - (impactY + halfHeight - rib.position.y),
      );
      const bottom = splitBeam(
        rib.geometry,
        false,
        (p) => p.y - (impactY - halfHeight - rib.position.y),
      );
      const stubs = mergeGeometries([top, bottom])!;
      this.deform(rib, () => {}, 0x5b6966, stubs, 0.48, 0.18);
      top.dispose();
      bottom.dispose();
      stubs.dispose();
    }

    if (index === 0) {
      // The rod exits behind the relocated filter adapter. Its mounting casting
      // breaks with that wall; the connected service module drops onto the bed.
      // Flexible branches keep their engine-side socket and stretch towards it.
      const displacement = new T.Vector3(-0.55, -0.89, 0.45);
      for (const zone of r.zones) {
        const part = zone.mesh;
        if (!part.userData.rodServiceModule) continue;
        const local = displacement
          .clone()
          .applyQuaternion(part.quaternion.clone().invert());
        const uv = part.geometry.getAttribute("uv"),
          flex = part.userData.rodServiceFlex;
        let length = 0;
        if (flex)
          for (let i = 0; i < uv.count; i++)
            length = Math.max(length, uv.getX(i));
        this.deform(
          part,
          (point, vertex) => {
            const along = flex
              ? T.MathUtils.clamp(
                  uv.getX(vertex) / Math.max(length, 1e-6),
                  0,
                  1,
                )
              : 1;
            const weight = flex === "first" ? 1 - smooth(along) : smooth(along);
            point.addScaledVector(local, weight);
          },
          0x59605d,
          part.geometry,
          0.48,
          0.45,
        );
      }
    }

    const liner = r.sleeves[index];
    this.deform(
      liner,
      (p) => {
        const strike =
          Math.exp(-(((p.y + 0.31) / 0.16) ** 2)) * smooth((p.z - 0.12) / 0.17);
        p.z += strike * 0.105;
        p.y -= strike * 0.048;
        p.x += strike * Math.sin(p.x * 21) * 0.018;
      },
      0x5a686b,
      liner.geometry,
      0.34,
      0.2,
    );
    const scores = this.overlay(
      crackGeometry(
        [
          [
            -0.09, -0.18, 0.366, -0.07, -0.28, 0.427, -0.055, -0.39, 0.397,
            -0.08, -0.48, 0.346,
          ],
          [
            0.05, -0.17, 0.374, 0.08, -0.285, 0.43, 0.09, -0.4, 0.391, 0.06,
            -0.47, 0.349,
          ],
          [-0.08, -0.34, 0.417, 0, -0.38, 0.423, 0.07, -0.365, 0.414],
        ],
        0.005,
      ),
      "Rod gouges on the struck cylinder liner",
      liner,
    );
    scores.userData.appearsAt = 0.54;
  }

  private build(f: Failure) {
    const i = T.MathUtils.clamp(f.cylinder, 0, 3),
      r = this.rig;
    switch (f.type) {
      case "rod": {
        const rod = r.rods[i];
        const bend = (p: T.Vector3) => {
          const t = T.MathUtils.clamp((p.y + 0.375) / 0.75, 0, 1);
          p.x += Math.sin(t * Math.PI) * 0.15;
          p.z += Math.sin(t * Math.PI * 2) * 0.04;
        };
        this.deform(rod, bend, 0x80725a);
        const flanges = rod.children.filter(
          (o) =>
            o instanceof T.Mesh &&
            o.geometry.type === "RoundedBoxGeometry" &&
            Math.abs(o.position.y) < 0.1,
        ) as T.Mesh[];
        for (const flange of flanges) this.deform(flange, bend, 0x968362);
        this.upper = new T.Group();
        this.lower = new T.Group();
        this.upper.name = "Fractured rod upper segment";
        this.lower.name = "Fractured rod lower segment";
        for (const segment of [this.upper, this.lower]) {
          segment.userData.damageFragment = true;
          segment.userData.cylinder = i;
          this.group.add(segment);
          this.overlays.push(segment);
          const top = segment === this.upper;
          for (const beam of [rod, ...flanges]) {
            const part = this.parts.find((p) => p.mesh === beam)!;
            const final = part.original.clone();
            final.setAttribute(
              "position",
              new T.BufferAttribute(part.end.slice(), 3),
            );
            const mesh = new T.Mesh(splitBeam(final, top), [
              beam.material as T.Material,
              this.fracture,
            ]);
            final.dispose();
            if (beam !== rod) {
              mesh.position.copy(beam.position);
              mesh.quaternion.copy(beam.quaternion);
            }
            segment.add(mesh);
          }
          for (const child of rod.children) {
            if (flanges.includes(child as T.Mesh)) continue;
            if (child.position.y > 0.1 !== top) continue;
            segment.add(child.clone());
          }
        }
        this.rodImpact(i);
        break;
      }
      case "piston": {
        const piston = r.pistons[i];
        const crown = piston.children.find(
          (o) => o instanceof T.Mesh && o.geometry.type === "LatheGeometry",
        ) as T.Mesh;
        const cut = (p: T.Vector3) => p.x + p.z + (p.y - 0.16) * 3 - 0.31;
        this.chip = new T.Group();
        this.chip.name = "Detached chipped piston crown";
        this.chip.userData.damageFragment = true;
        this.chip.userData.cylinder = i;
        this.group.add(this.chip);
        this.overlays.push(this.chip);
        const crush = (p: T.Vector3) => {
          const wedge =
            smooth((p.x + p.z - 0.14) / 0.2) * smooth((p.y + 0.025) / 0.12);
          p.y -= wedge * (0.115 + 0.018 * Math.sin(p.x * 89));
          p.x -= wedge * 0.06;
          p.z -= wedge * 0.035;
        };
        for (const mesh of [piston, crown].filter(Boolean)) {
          const kept = splitBeam(mesh.geometry, false, cut);
          const removed = splitBeam(mesh.geometry, true, cut);
          removed.translate(-0.19, -0.12, -0.12);
          this.chip.add(new T.Mesh(removed, this.fracture));
          this.deform(mesh, crush, mesh === piston ? 0x8b8171 : 0x95856f, kept);
          kept.dispose();
        }
        this.overlay(
          crackGeometry(
            [
              [
                -0.22, 0.164, -0.11, -0.07, 0.158, -0.075, 0.04, 0.136, 0.04,
                0.16, 0.155, 0.14,
              ],
              [-0.07, 0.158, -0.075, -0.06, 0.165, 0.09, -0.15, 0.164, 0.23],
              [0.04, 0.136, 0.04, 0.17, 0.165, -0.06, 0.27, 0.159, -0.07],
            ],
            0.007,
          ),
          "Branching fractured piston crown",
          piston,
        );
        break;
      }
      case "bearing": {
        const pin = r.zones.find(
          (z) =>
            z.zone === "bearing" &&
            z.cylinder === i &&
            z.mesh.geometry.type === "CylinderGeometry",
        )!.mesh;
        this.deform(
          pin,
          (p) => {
            const radial = Math.hypot(p.x, p.z);
            if (radial > 0.06) {
              const groove =
                0.014 + 0.006 * Math.sin(p.y * 173 + Math.atan2(p.z, p.x) * 3);
              p.x *= 1 - groove / radial;
              p.z *= 1 - groove / radial;
            }
          },
          0x564e46,
        );
        const grooves: T.BufferGeometry[] = [];
        for (let j = 0; j < 9; j++) {
          const g = new T.TorusGeometry(0.112 - (j % 3) * 0.002, 0.003, 5, 48);
          g.rotateX(Math.PI / 2);
          g.translate(0, -0.14 + j * 0.034, 0);
          grooves.push(g);
        }
        this.overlay(
          mergeGeometries(grooves)!,
          "Circumferential seized journal scoring",
          pin,
        );
        grooves.forEach((g) => g.dispose());
        const cap = r.rods[i].children.find(
          (o) => o instanceof T.Mesh && o.position.y < -0.48,
        ) as T.Mesh;
        if (cap)
          this.deform(
            cap,
            (p) => {
              p.y += Math.abs(p.z) * 0.15;
            },
            0x494158,
          );
        break;
      }
      case "valve": {
        for (const index of [i * 4 + 2]) {
          const valve = r.valves[index];
          this.deform(
            valve,
            (p) => {
              // The guide end stays coaxial. The bend develops below the
              // guide, rather than rotating the entire valve sideways.
              const t = smooth((0.045 - p.y) / 0.235);
              p.x += t * 0.032;
              p.z -= t * 0.012;
            },
            0x8a7975,
          );
          const face = valve.children.find(
            (o) => o instanceof T.Mesh && o.position.y < -0.19,
          ) as T.Mesh;
          if (face)
            this.deform(
              face,
              (p) => {
                p.y += p.x * 0.16;
                p.x += 0.032;
                p.z -= 0.012;
              },
              0x73635d,
            );
        }
        const piston = r.pistons[i];
        const contact = (p: T.Vector3) => {
          if (p.y < 0.11) return;
          const distance =
            ((p.x + 0.07) / 0.083) ** 2 + ((p.z - 0.19) / 0.083) ** 2;
          p.y -= Math.exp(-distance * 1.8) * 0.021;
        };
        this.deform(piston, contact);
        const crown = piston.children.find(
          (o) => o instanceof T.Mesh && o.geometry.type === "LatheGeometry",
        ) as T.Mesh;
        if (crown) this.deform(crown, contact);
        const mark = this.overlay(
          new T.TorusGeometry(0.068, 0.0025, 5, 48),
          "Exhaust valve contact witness on piston crown",
          piston,
        );
        mark.rotation.x = Math.PI / 2;
        mark.position.set(-0.07, 0.153, 0.19);
        break;
      }
      case "gasket": {
        const gasket = r.group.getObjectByName(
          "Multi-layer head gasket",
        ) as T.Mesh;
        const x = cylinderX(i);
        const lift = (p: T.Vector3) => {
          const lift =
            Math.exp(-(((p.x - x) / 0.62) ** 2)) * smooth((p.z + 0.35) / 0.7);
          p.y += lift * 0.17;
          p.z += lift * 0.075;
        };
        this.deform(gasket, lift, 0x76614a);
        const rings = r.group.getObjectByName(
          "Gasket combustion fire rings",
        ) as T.Mesh;
        if (rings) this.deform(rings, lift, 0x9a8253);
        this.overlay(
          crackGeometry(
            [
              [
                x - 0.35,
                2.292,
                0.725,
                x - 0.13,
                2.38,
                0.8,
                x + 0.08,
                2.39,
                0.805,
                x + 0.32,
                2.31,
                0.755,
              ],
            ],
            0.014,
          ),
          "Burnt lifted gasket fire-ring edge",
          r.head,
        );
        break;
      }
      case "turbo": {
        const blades = r.turboRotor.children.filter(
          (o) => o instanceof T.Mesh && o.geometry.type === "ExtrudeGeometry",
        ) as T.Mesh[];
        for (const j of [0, 1, 4, 7]) {
          const blade = blades[j];
          if (!blade) continue;
          const chip = j === 1 || j === 7;
          const cut = (p: T.Vector3) =>
            p.x - 0.145 - Math.sin(p.y * 230) * 0.006;
          const kept = chip
            ? splitBeam(blade.geometry, false, cut, "x")
            : undefined;
          if (chip) {
            const removed = splitBeam(blade.geometry, true, cut, "x");
            removed.translate(-0.16, -0.04, 0);
            const tip = this.overlay(
              removed,
              "Detached compressor blade tip",
              this.group,
              this.fracture,
            );
            tip.userData.damageFragment = true;
            tip.userData.bladeIndex = j;
            this.bladeTips.push(tip);
          }
          this.deform(
            blade,
            (p) => {
              const tip = smooth((p.x - 0.085) / 0.12);
              p.z += tip * (j % 2 ? -0.085 : 0.07);
              p.y -= tip * 0.043;
              if (chip) p.x -= tip * 0.016;
            },
            0x87918e,
            kept,
          );
          kept?.dispose();
        }
        break;
      }
    }
  }

  private reset() {
    const owned = new Set<T.BufferGeometry>();
    for (const part of this.parts) {
      owned.add(part.geometry);
      if (part.mesh.material !== part.material) {
        for (const m of Array.isArray(part.mesh.material)
          ? part.mesh.material
          : [part.mesh.material])
          m.dispose();
      }
      part.mesh.geometry = part.original;
      if (part.mesh instanceof T.InstancedMesh) {
        part.mesh.computeBoundingBox();
        part.mesh.computeBoundingSphere();
      }
      part.mesh.material = part.material;
      part.mesh.visible = part.visible;
    }
    const originals = new Set(this.rig.zones.map((z) => z.mesh.geometry));
    for (const overlay of this.overlays) {
      overlay.traverse((o) => {
        if (o instanceof T.Mesh && !originals.has(o.geometry))
          owned.add(o.geometry);
      });
      overlay.removeFromParent();
    }
    owned.forEach((g) => g.dispose());
    this.parts = [];
    this.overlays = [];
    this.bladeTips = [];
    this.upper = undefined;
    this.lower = undefined;
    this.chip = undefined;
    this.wallFragment = undefined;
    this.amount = -1;
    this.signature = "";
  }

  get changedMeshes() {
    return this.parts.map((part) => part.mesh);
  }

  prepareSuccessor() {
    // A later impact is authored against the completed earlier damage, not
    // whichever fraction happened to be visible on the first rendered frame.
    // This is essential when clipping a piston that already has valve marks.
    for (const part of this.parts) {
      part.geometry.getAttribute("position").array.set(part.end);
      part.geometry.computeVertexNormals();
      part.mesh.geometry = part.geometry;
      part.amount = -1;
    }
  }

  update(
    s: EngineState,
    view: View,
    f = s.failure,
    covered = new Set<T.Mesh>(),
  ) {
    if (!f || s.time < f.time) {
      if (this.signature) {
        this.reset();
        return true;
      }
      return false;
    }
    const signature = `${f.type}:${f.cylinder}:${f.time}:${f.rpm}`;
    if (signature !== this.signature) {
      this.reset();
      this.signature = signature;
      this.build(f);
    }
    const age = Math.max(0, s.time - f.time),
      amount = smooth(age / 0.46);
    let dirty = this.amount !== amount;
    for (const part of this.parts) {
      const active = age >= part.activation;
      const progress = smooth((age - part.activation) / part.duration);
      const geometry = active ? part.geometry : part.original;
      if (!covered.has(part.mesh)) {
        dirty ||= part.mesh.geometry !== geometry;
        part.mesh.geometry = geometry;
      }
      if (part.amount !== progress) {
        dirty = true;
        const p = part.geometry.getAttribute("position");
        for (let i = 0; i < part.start.length; i++)
          p.array[i] = part.start[i] + (part.end[i] - part.start[i]) * progress;
        p.needsUpdate = true;
        if (part.deformed) part.geometry.computeVertexNormals();
        part.geometry.computeBoundingSphere();
        part.geometry.computeBoundingBox();
        part.amount = progress;
      }
      if (!covered.has(part.mesh) && part.mesh instanceof T.InstancedMesh) {
        part.mesh.computeBoundingBox();
        part.mesh.computeBoundingSphere();
      }
    }
    this.amount = amount;
    for (const part of this.parts) {
      if (covered.has(part.mesh)) continue;
      // Pulse only the actual deformed surface. Hardware in the remaining
      // cylinders retains its original material and the thermal hue is kept.
      const damagedMaterial = part.mesh.material as T.MeshStandardMaterial;
      if (
        damagedMaterial.isMeshStandardMaterial &&
        age > part.activation &&
        !(
          part.mesh.userData.zone === "block" && part.mesh.userData.cylinder < 0
        )
      ) {
        damagedMaterial.emissive.setHex(0xb80b03);
        damagedMaterial.emissiveIntensity =
          0.25 + 0.55 * (0.5 + 0.5 * Math.sin(s.time * Math.PI * 4));
      }
      if (
        part.tint &&
        (view === "Normal" || view === "X-Ray" || view === "Fluids")
      ) {
        const m = part.mesh.material as T.MeshStandardMaterial;
        m.color.lerp(part.tint, part.amount * 0.72);
        m.roughness = Math.max(m.roughness, 0.5 * part.amount);
      }
      if (f.type === "gasket" && (view === "X-Ray" || view === "Fluids")) {
        const m = part.mesh.material as T.MeshStandardMaterial;
        m.wireframe = false;
        m.opacity = 0.85;
        m.depthWrite = true;
      }
      if (
        f.type === "rod" &&
        part.mesh === this.rig.sleeves[f.cylinder] &&
        (view === "X-Ray" || view === "Fluids")
      ) {
        const m = part.mesh.material as T.MeshStandardMaterial;
        m.transparent = true;
        m.opacity = age >= part.activation ? 0.56 : 0.075;
        m.depthWrite = false;
      }
    }
    for (const overlay of this.overlays)
      overlay.visible = age >= (overlay.userData.appearsAt ?? 0.12);
    this.fracture.emissive.setHex(0x8e0802);
    this.fracture.emissiveIntensity =
      0.25 + 0.55 * (0.5 + 0.5 * Math.sin(s.time * Math.PI * 4));
    this.castFracture.emissive.copy(this.fracture.emissive);
    this.castFracture.emissiveIntensity = this.fracture.emissiveIntensity;
    const i = T.MathUtils.clamp(f.cylinder, 0, 3);
    if (this.upper && this.lower) {
      const rod = this.rig.rods[i],
        fractured = age >= 0.28;
      rod.visible = !fractured;
      this.upper.visible = this.lower.visible = fractured;
      const t = T.MathUtils.clamp(age - 0.28, 0, 1.1),
        slip = 1 - Math.exp(-t * 4);
      this.upper.position.copy(rod.position);
      this.upper.quaternion.copy(rod.quaternion);
      this.upper.rotation.z += slip * 0.16;
      this.lower.position.copy(rod.position);
      this.lower.quaternion.copy(rod.quaternion);
      const swing = smooth(t / 0.22),
        settle = Math.max(0, t - 0.22);
      this.lower.position.x += slip * 0.17;
      this.lower.position.z += swing * 0.64 + settle * 0.18;
      this.lower.position.y = Math.max(
        0.75,
        rod.position.y - settle * settle * 1.6,
      );
      this.lower.rotation.x += slip * 1.35;
      this.lower.rotation.z -= slip * 0.72;
      dirty ||= age < 1.4;
    }
    if (this.wallFragment) {
      const t = T.MathUtils.clamp(age - 0.48, 0, 0.9);
      this.wallFragment.position.set(
        cylinderX(i) + t * 0.18,
        Math.max(0.37, 1.5 + t * 0.35 - t * t * 2.1),
        0.7 + t * 0.78,
      );
      this.wallFragment.rotation.set(t * 2.6, t * 1.4, t * 1.2);
      dirty ||= age < 1.4;
    }
    if (this.chip) {
      const piston = this.rig.pistons[i],
        t = T.MathUtils.clamp(age - 0.16, 0, 0.85);
      this.chip.position.copy(piston.position);
      this.chip.position.x += 0.19 + t * 0.27;
      this.chip.position.z += 0.12 + t * 0.46;
      this.chip.position.y = Math.max(
        0.8,
        piston.position.y + 0.12 + t * 0.4 - 2.2 * t * t,
      );
      this.chip.rotation.set(t * 3, t * 1.7, t * 2.4);
      dirty ||= age < 1.1;
    }
    if (this.bladeTips.length) {
      this.rig.group.updateMatrixWorld(true);
      for (const tip of this.bladeTips) {
        const t = T.MathUtils.clamp(age - 0.14, 0, 0.7),
          j = tip.userData.bladeIndex as number;
        this.vector
          .set(0.14, 0.04, 0)
          .applyAxisAngle(rotorAxis, (j * Math.PI * 2) / 11);
        this.rig.turboRotor.localToWorld(this.vector);
        this.group.worldToLocal(this.vector);
        tip.position.copy(this.vector);
        tip.position.x += Math.sin(j) * t * 0.4;
        tip.position.z -= t * 0.45;
        tip.position.y -= t * t * 0.5;
        tip.rotation.set(t * 4, t * 2, j + t * 3);
      }
      dirty ||= age < 1;
    }
    return dirty;
  }

  dispose() {
    this.reset();
    this.fracture.dispose();
    this.soot.dispose();
    this.castFracture.dispose();
    this.group.removeFromParent();
  }
}

/** Snapshot fault history owns permanent component damage independently of
 * the latest report. Rebuilds occur only when history/rewind changes; normal
 * running frames retain geometry and animate the healthy mechanism around it. */
export class ComponentDamage {
  readonly group = new T.Group();
  private events: {
    fault: Failure;
    event: DamageEvent;
    covered: Set<T.Mesh>;
  }[] = [];
  private signature = "";
  private activeFaults: Failure[] = [];
  constructor(private rig: DamageRig) {
    this.group.name = "Persistent physical damage history";
    (rig.powertrain ?? rig.group).add(this.group);
  }
  private history(s: EngineState) {
    const faultState = s as EngineState & { faults?: Failure[] };
    const faults = faultState.faults?.length
      ? faultState.faults
      : s.failure
        ? [s.failure]
        : [];
    const unique = new Map<string, Failure>();
    for (const fault of faults)
      if (fault.time <= s.time)
        unique.set(`${fault.type}:${fault.cylinder}`, fault);
    return [...unique.values()].sort((a, b) => a.time - b.time);
  }
  angle(s: EngineState) {
    const extended = s as EngineState & { seized?: boolean };
    if (!extended.seized && s.status !== "FAILED") return s.angle;
    const faults = this.history(s);
    const f =
      [...faults]
        .reverse()
        .find(
          (f) =>
            f.type === "rod" || f.type === "bearing" || f.type === "piston",
        ) ?? faults.at(-1);
    if (!f) return s.angle;
    const age = Math.min(0.24, Math.max(0, s.time - f.time));
    const speed = (Math.min(f.rpm, 8500) * Math.PI) / 30;
    return (
      (f.angle ?? (f.time * speed) % (Math.PI * 4)) +
      speed * 0.025 * (1 - (1 - age / 0.24) ** 3)
    );
  }
  valveStuck(cylinder: number, valve: number, s: EngineState) {
    if (valve !== 2) return false;
    const faults = s.faults?.length ? s.faults : s.failure ? [s.failure] : [];
    return faults.some(
      (f) => f.time <= s.time && f.type === "valve" && f.cylinder === cylinder,
    );
  }
  update(s: EngineState, view: View) {
    const faults = this.history(s);
    const signature = faults
      .map((f) => `${f.type}:${f.cylinder}:${f.time}:${f.rpm}:${f.angle}`)
      .join("|");
    let dirty = signature !== this.signature;
    if (dirty) {
      for (const entry of [...this.events].reverse()) entry.event.dispose();
      this.events = [];
      this.signature = signature;
      for (let index = 0; index < faults.length; index++) {
        const fault = faults[index];
        const event = new DamageEvent(this.rig);
        this.group.add(event.group);
        event.update(s, view, fault);
        if (index < faults.length - 1) event.prepareSuccessor();
        this.events.push({ fault, event, covered: new Set() });
      }
      for (let index = 0; index < this.events.length; index++)
        this.events[index].covered = new Set(
          this.events
            .slice(index + 1)
            .flatMap((entry) => entry.event.changedMeshes),
        );
    }
    this.activeFaults = faults;
    for (let index = 0; index < this.events.length; index++) {
      // Later faults may modify an already damaged piston/casting. Its final
      // composed clone owns that mesh; earlier events retain their own clones
      // for reverse-order restoration without overwriting the newer owner.
      const { fault, event, covered } = this.events[index];
      dirty = event.update(s, view, fault, covered) || dirty;
    }
    return dirty;
  }
  get active() {
    return this.activeFaults.length > 0;
  }
  dispose() {
    for (const entry of [...this.events].reverse()) entry.event.dispose();
    this.events = [];
    this.activeFaults = [];
    this.signature = "";
    this.group.removeFromParent();
  }
}
