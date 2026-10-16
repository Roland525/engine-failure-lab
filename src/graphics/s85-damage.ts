import { s85LocalX, s85RodLength } from "./s85-layout";
import * as T from "three";
import type { EngineState, Failure, View } from "../core/types";
import { failurePattern, opensCrankcase } from "../simulation/failure-pattern";
import { s85RupturedWall } from "./s85-casting-fracture";

interface DamageRig {
  group: T.Group;
  pistons: T.Mesh[];
  rods: T.Mesh[];
  valves: T.Mesh[];
  bearings: T.Mesh[];
}
interface Part {
  mesh: T.Mesh;
  base: T.BufferGeometry;
  geometry: T.BufferGeometry;
  kind: "piston" | "rod" | "bearing" | "valve";
  cylinder: number;
  slot: number;
  signature: string;
}
function latestFault(s: EngineState, match: (f: Failure) => boolean) {
  let latest: Failure | undefined;
  for (const f of s.faults ?? [])
    if (f.time <= s.time && match(f) && (!latest || f.time >= latest.time))
      latest = f;
  if (
    s.failure &&
    s.failure.time <= s.time &&
    match(s.failure) &&
    (!latest || s.failure.time >= latest.time)
  )
    latest = s.failure;
  return latest;
}

/** Private deformable sources preserve all ten mechanisms on rewind/repair.
 * Wear and final failures use the recorded cylinder health and failure pattern. */
export interface BankDamageLayout {
  name: string;
  cylindersPerBank: number;
  localX: (cylinder: number) => number;
  rodLength: number;
}
const s85DamageLayout: BankDamageLayout = {
  name: "S85",
  cylindersPerBank: 5,
  localX: s85LocalX,
  rodLength: s85RodLength,
};
export class S85Damage {
  private parts: Part[] = [];
  private castings: {
    mesh: T.Mesh;
    base: T.BufferGeometry;
    geometry?: T.BufferGeometry;
    bank: number;
    signature: string;
  }[] = [];
  private gaskets: {
    mesh: T.Mesh;
    base: T.BufferGeometry;
    geometry: T.BufferGeometry;
    bank: number;
    signature: string;
  }[] = [];
  constructor(
    rig: DamageRig,
    private layout: BankDamageLayout = s85DamageLayout,
  ) {
    for (const kind of ["piston", "rod", "bearing", "valve"] as const) {
      const meshes =
        kind === "piston"
          ? rig.pistons
          : kind === "rod"
            ? rig.rods
            : kind === "bearing"
              ? rig.bearings
              : rig.valves;
      meshes.forEach((mesh, i) =>
        this.parts.push({
          mesh,
          base: mesh.geometry,
          geometry: mesh.geometry.clone(),
          kind,
          cylinder: kind === "valve" ? Math.floor(i / 4) : i,
          slot: i % 4,
          signature: "",
        }),
      );
    }
    for (let bank = 0; bank < 2; bank++) {
      const casting = rig.group.getObjectByName(
        `${layout.name} bored bank ${bank + 1} water jacket`,
      ) as T.Mesh;
      this.castings.push({
        mesh: casting,
        base: casting.geometry,
        bank,
        signature: "",
      });
      const mesh = rig.group.getObjectByName(
        `${layout.name} multilayer gasket bank ${bank + 1}`,
      ) as T.Mesh;
      this.gaskets.push({
        mesh,
        base: mesh.geometry,
        geometry: mesh.geometry.clone(),
        bank,
        signature: "",
      });
    }
  }
  valveStuck(s: EngineState, cylinder: number, slot: number) {
    const f = latestFault(
      s,
      (f) =>
        f.type === "valve" &&
        f.cylinder === cylinder &&
        failurePattern(f).valve === slot,
    );
    if (!f) return false;
    const p = failurePattern(f);
    return p.valve === slot && p.mechanism !== "valve-burn";
  }
  update(s: EngineState, _view: View) {
    let changed = false;
    for (const part of this.castings) {
      const f = latestFault(
          s,
          (f) =>
            opensCrankcase(f) &&
            Math.floor(f.cylinder / this.layout.cylindersPerBank) === part.bank,
        ),
        active = f && s.time - f.time > 0.08,
        signature = active
          ? `${f.time}:${f.cylinder}:${JSON.stringify(f.damage)}`
          : "";
      if (signature === part.signature) {
        if (part.geometry) part.mesh.geometry = part.geometry;
        continue;
      }
      part.signature = signature;
      changed = true;
      if (part.geometry) {
        part.mesh.geometry = part.base;
        part.geometry.dispose();
        part.geometry = undefined;
      }
      if (active) {
        part.geometry = s85RupturedWall(
          part.base,
          this.layout.localX(f.cylinder),
          part.bank ? -1 : 1,
          failurePattern(f).seed,
        );
        part.mesh.geometry = part.geometry;
      }
    }
    for (const part of this.gaskets) {
      const f = latestFault(
          s,
          (f) =>
            f.type === "gasket" &&
            Math.floor(f.cylinder / this.layout.cylindersPerBank) === part.bank,
        ),
        active =
          f &&
          f.type === "gasket" &&
          s.time >= f.time &&
          Math.floor(f.cylinder / this.layout.cylindersPerBank) === part.bank;
      const health = active ? s.health.headGasket : 1,
        amount = 1 - health,
        signature = `${Math.round(amount * 32)}:${active ? JSON.stringify(f.damage) : ""}`;
      if (signature === part.signature) {
        if (amount > 0) part.mesh.geometry = part.geometry;
        continue;
      }
      part.signature = signature;
      changed = true;
      if (!active || amount < 0.01) {
        part.mesh.geometry = part.base;
        continue;
      }
      const source = part.base.attributes.position,
        target = part.geometry.attributes.position,
        x = this.layout.localX(f.cylinder);
      for (let v = 0; v < source.count; v++) {
        const px = source.getX(v),
          py = source.getY(v),
          pz = source.getZ(v),
          local = Math.exp(-((px - x) ** 2) / 0.08);
        target.setXYZ(
          v,
          px,
          py + Math.sin(px * 5 + pz * 3) * local * amount * 0.055,
          pz + Math.sin(px * 75) * local * amount * 0.018,
        );
      }
      target.needsUpdate = true;
      part.geometry.computeVertexNormals();
      part.mesh.geometry = part.geometry;
    }
    for (const part of this.parts) {
      const c = s.cylinders[part.cylinder];
      if (!c) continue;
      const f = latestFault(
        s,
        (f) =>
          f.cylinder === part.cylinder &&
          (f.type === part.kind ||
            (f.type === "bearing" && part.kind === "rod")) &&
          (part.kind !== "valve" || failurePattern(f).valve === part.slot),
      );
      const pattern = f ? failurePattern(f) : undefined;
      const applies =
        !!f &&
        (f.type === part.kind ||
          (f.type === "bearing" && part.kind === "rod")) &&
        (part.kind !== "valve" || pattern?.valve === part.slot);
      const wear = Math.round((1 - c[part.kind]) * 32) / 32;
      const age = f ? Math.min(1, Math.max(0, (s.time - f.time) / 0.42)) : 0;
      const amount = applies ? Math.round(age * 24) / 24 : 0;
      const signature = `${wear}:${amount}:${applies ? JSON.stringify(pattern) : ""}`;
      if (signature === part.signature) {
        if (wear > 0 || applies) part.mesh.geometry = part.geometry;
        continue;
      }
      part.signature = signature;
      changed = true;
      if (wear === 0 && !applies) {
        part.mesh.geometry = part.base;
        continue;
      }
      const source = part.base.attributes.position,
        target = part.geometry.attributes.position;
      const seed = pattern?.seed ?? part.cylinder * 17 + 3,
        azimuth = pattern?.azimuth ?? 0.7;
      for (let v = 0; v < source.count; v++) {
        let x = source.getX(v),
          y = source.getY(v),
          z = source.getZ(v);
        const theta = Math.atan2(z, x),
          sector = Math.cos(theta - azimuth),
          noise = Math.sin(x * 173 + y * 137 + z * 211 + seed);
        if (part.kind === "piston") {
          const scuff =
            wear *
            0.005 *
            (0.5 + 0.5 * Math.sin(theta * 18)) *
            (y < 0.08 ? 1 : 0.2);
          x *= 1 - scuff;
          z *= 1 - scuff;
          if (
            applies &&
            pattern?.mechanism === "piston-fracture" &&
            sector > 0.1 &&
            y > 0.03
          ) {
            y -= amount * (0.17 + noise * 0.018);
            x += amount * 0.035 * sector;
          } else if (
            applies &&
            pattern?.mechanism === "piston-ring-land" &&
            y > 0.055 &&
            y < 0.14 &&
            sector > 0
          ) {
            y -= amount * 0.055;
            x *= 1 - amount * 0.1;
            z *= 1 - amount * 0.1;
          } else if (applies) {
            x += Math.sin(y * 48) * amount * 0.014 * sector;
          }
        } else if (part.kind === "rod") {
          const mid = Math.max(
            0,
            1 - Math.abs(y) / (this.layout.rodLength / 2),
          );
          x += wear * 0.012 * mid;
          if (applies && pattern?.mechanism === "rod-fracture") {
            if (y > 0) {
              x += amount * 0.075;
              y -= amount * 0.06;
            } else {
              x -= amount * 0.04;
              y += amount * 0.025;
            }
            if (Math.abs(y) < 0.055) x += noise * amount * 0.025;
          } else if (applies) {
            x +=
              Math.sin(
                ((y + this.layout.rodLength / 2) / this.layout.rodLength) *
                  Math.PI,
              ) *
              amount *
              0.16;
            z += mid * amount * 0.045;
          }
        } else if (part.kind === "bearing") {
          x *= 1 - wear * 0.11;
          z *= 1 - wear * 0.11;
          y += noise * wear * 0.003;
          if (applies) {
            x += amount * 0.025 * Math.sin(theta * 3);
            y += amount * 0.014 * Math.cos(theta * 5);
          }
        } else {
          if (y < 0) {
            x *= 1 - wear * 0.055;
            z *= 1 - wear * 0.055;
          }
          if (applies && pattern?.mechanism === "valve-bend")
            x += Math.max(0, 0.17 - y) * amount * 0.27;
          else if (
            applies &&
            pattern?.mechanism === "valve-head-break" &&
            y < 0
          ) {
            y -= amount * 0.12;
            x += amount * 0.05;
          } else if (applies && y < 0 && sector > 0.25) {
            y += amount * 0.015 * noise;
            x *= 1 - amount * 0.14;
            z *= 1 - amount * 0.14;
          }
        }
        target.setXYZ(v, x, y, z);
      }
      target.needsUpdate = true;
      part.geometry.computeVertexNormals();
      part.geometry.computeBoundingSphere();
      part.mesh.geometry = part.geometry;
    }
    return changed;
  }
  dispose() {
    for (const part of this.castings) {
      part.mesh.geometry = part.base;
      part.geometry?.dispose();
    }
    for (const part of [...this.parts, ...this.gaskets]) {
      if (part.mesh.geometry === part.geometry) part.mesh.geometry = part.base;
      part.geometry.dispose();
    }
  }
}
