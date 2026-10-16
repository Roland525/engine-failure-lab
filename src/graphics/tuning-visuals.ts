import { audiRodLength, audiCompressionHeight } from "./audi-layout";
import { s85CompressionHeight, s85RodLength } from "./s85-layout";
import * as T from "three";
import type { EngineState } from "../core/types";
import { AssemblyBuilder, type Point } from "./geometry";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

interface TuningRig {
  group: T.Group;
  pistons: T.Mesh[];
  rods: T.Mesh[];
  valves: T.Mesh[];
}
interface Variant {
  slot: string;
  ids: string[];
  meshes: T.Object3D[];
}

/** Visible hardware follows captured fitted part IDs, including replay. It never
 * writes simulation health. Kits are allocated once, then toggled by ID. */
export class TuningVisuals {
  private variants: Variant[] = [];
  private turbo?: T.Object3D;
  private turboScale?: T.Vector3;
  private last = "";
  constructor(b: AssemblyBuilder, rig: TuningRig, engineId = "i4-turbo") {
    for (const [i, piston] of rig.pistons.entries()) {
      this.variant(
        "pistons",
        ["forged-pistons"],
        () => [
          b.cylinder(
            0.235,
            0.017,
            [
              0,
              engineId === "audi-ea837"
                ? audiCompressionHeight - 0.0085
                : engineId === "bmw-s85"
                  ? s85CompressionHeight - 0.0085
                  : 0.16,
              0,
            ],
            0xd5d4c3,
            "piston",
            piston,
            "machined",
            false,
            i,
          ),
          b.mesh(
            b.geometry(
              `forged-skirt-coating:${engineId}`,
              () =>
                new T.CylinderGeometry(
                  engineId !== "i4-turbo" ? 0.2799 : 0.302,
                  engineId !== "i4-turbo" ? 0.2799 : 0.302,
                  0.11,
                  40,
                  1,
                  true,
                ),
            ),
            [0, -0.1, 0],
            0x343b3c,
            "piston",
            piston,
            "painted",
            false,
            i,
          ),
        ],
        "Forged piston crown and graphite skirt",
      );
      this.variant(
        "pistons",
        ["coated-pistons"],
        () => [
          b.cylinder(
            engineId === "bmw-s85" ? 0.235 : 0.253,
            0.016,
            [
              0,
              engineId === "audi-ea837"
                ? audiCompressionHeight - 0.008
                : engineId === "bmw-s85"
                  ? s85CompressionHeight - 0.008
                  : 0.168,
              0,
            ],
            0xb7aa86,
            "piston",
            piston,
            "machined",
            false,
            i,
          ),
          b.mesh(
            b.geometry(
              `ceramic-piston-skirt:${engineId}`,
              () =>
                new T.CylinderGeometry(
                  engineId !== "i4-turbo" ? 0.2799 : 0.303,
                  engineId !== "i4-turbo" ? 0.2799 : 0.303,
                  0.16,
                  40,
                  1,
                  true,
                ),
            ),
            [0, -0.08, 0],
            0x222a2d,
            "piston",
            piston,
            "painted",
            false,
            i,
          ),
        ],
        "Ceramic crown and dark friction-reducing skirt",
      );
    }
    for (const [i, rod] of rig.rods.entries()) {
      for (const [id, color, width] of [
        ["forged-rods", 0xa4ada7, 0.115],
        ["billet-rods", 0xc1c6bd, 0.155],
      ] as const) {
        this.variant(
          "rods",
          [id],
          () =>
            [-1, 1].map((sign) =>
              b.box(
                [
                  width,
                  engineId === "audi-ea837"
                    ? audiRodLength - 0.22
                    : engineId === "bmw-s85"
                      ? s85RodLength - 0.22
                      : 0.5,
                  0.016,
                ],
                [0, 0, sign * 0.062],
                color,
                "rod",
                rod,
                "machined",
                false,
                i,
                0.008,
              ),
            ),
          id === "billet-rods"
            ? "Billet machined rod web"
            : "Forged reinforced rod web",
        );
      }
    }
    for (const [i, valve] of rig.valves.entries()) {
      for (const [id, radius, color] of [
        ["race-springs", 0.029, 0xa5ad9b],
        ["titanium-springs", 0.032, 0xb7aaa4],
      ] as const) {
        this.variant(
          "springs",
          [id],
          () => {
            const points = Array.from(
              { length: 73 },
              (_, k) =>
                new T.Vector3(
                  Math.cos((k / 72) * Math.PI * 14) * radius,
                  (k / 72) * 0.135,
                  Math.sin((k / 72) * Math.PI * 14) * radius,
                ),
            );
            const g = b.geometry(
              `tuning-double-spring:${id}`,
              () =>
                new T.TubeGeometry(
                  new T.CatmullRomCurve3(points),
                  72,
                  0.005,
                  5,
                  false,
                ),
            );
            return [
              b.mesh(
                g,
                [0, 0.06, 0],
                color,
                "valve",
                valve,
                "machined",
                false,
                Math.floor(i / 4),
              ),
            ];
          },
          id === "titanium-springs"
            ? "Titanium dual spring inner coil"
            : "Race dual valve spring inner coil",
        );
      }
    }
    const pump =
      rig.group.getObjectByName(
        engineId === "audi-ea837"
          ? "EA837 oil pump housing"
          : engineId === "bmw-s85"
            ? "S85 variable-volume oil pump housing"
            : "Oil pump housing",
      ) ?? rig.group.getObjectByName("Oil pump body");
    const pumpPoint: Point =
      engineId === "bmw-s85" ? [-2.12, 0.73, 0.1] : [-1.97, 0.82, 0.35];
    for (const [id, radius, color] of [
      ["race-pump", 0.18, 0xb7b7a5],
      ["high-flow-pump", 0.215, 0xa3b3ad],
    ] as const) {
      this.variant(
        "pump",
        [id],
        () => {
          const parent = pump ?? rig.group;
          const center: Point = pump ? [0, 0, 0] : pumpPoint;
          const housing = b.cylinder(
            radius,
            0.08,
            center,
            color,
            "oil",
            parent,
            "machined",
            true,
          );
          housing.rotation.z = pump ? 0 : Math.PI / 2;
          const ribs: T.BufferGeometry[] = [];
          for (let k = 0; k < 8; k++) {
            const a = (k / 8) * Math.PI * 2,
              g = new T.BoxGeometry(0.022, 0.045, 0.12);
            g.rotateY(a);
            g.translate(
              Math.cos(a) * radius * 0.65,
              0.07,
              Math.sin(a) * radius * 0.65,
            );
            ribs.push(g);
          }
          const g = mergeGeometries(ribs)!;
          ribs.forEach((r) => r.dispose());
          const web = b.mesh(g, center, color, "oil", parent, "cast", true);
          web.rotation.copy(housing.rotation);
          return [housing, web];
        },
        id === "high-flow-pump"
          ? "High-flow ribbed oil pump cover"
          : "Race oil pump cover",
      );
    }
    const rad = rig.group.getObjectByName(
      engineId === "audi-ea837"
        ? "EA837 aluminum radiator"
        : engineId === "bmw-s85"
          ? "S85 aluminum radiator"
          : "Aluminum radiator",
    );
    if (rad)
      for (const [id, thickness, color] of [
        ["race-radiator", 0.075, 0x7b9493],
        ["triple-core-radiator", 0.17, 0x92aba8],
      ] as const) {
        this.variant(
          "radiator",
          [id],
          () => {
            const core = b.box(
              [thickness, 1.25, 1.5],
              [engineId === "bmw-s85" ? 0.15 : 0.12, 0, 0],
              color,
              "coolant",
              rad,
              "machined",
              true,
              -1,
              0.012,
              false,
            );
            core.userData.temperatureSystem = "radiator";
            core.userData.impactTarget =
              engineId === "audi-ea837" ? "coolant" : "radiator";
            const fins: T.BufferGeometry[] = [];
            for (let k = 0; k < 42; k++) {
              const g = new T.BoxGeometry(thickness + 0.02, 0.008, 1.5);
              g.translate(
                engineId === "bmw-s85" ? 0.15 : 0.12,
                -0.58 + k * 0.028,
                0,
              );
              fins.push(g);
            }
            const g = mergeGeometries(fins)!;
            fins.forEach((f) => f.dispose());
            return [
              core,
              b.mesh(g, [0, 0, 0], 0x47615c, "coolant", rad, "steel", true),
            ];
          },
          id === "triple-core-radiator"
            ? "Triple-core radiator extra rows"
            : "Race radiator extra cooling core",
        );
      }
    if (engineId === "i4-turbo") {
      this.turbo = rig.group.getObjectByName("Compressor scroll housing");
      this.turboScale = this.turbo?.scale.clone();
      if (this.turbo)
        for (const [id, radius, color] of [
          ["race-turbo", 0.255, 0xa4ac9f],
          ["hybrid-turbo", 0.29, 0xb8bcac],
        ] as const)
          this.variant(
            "turbo",
            [id],
            () => {
              const ring = b.ring(
                radius,
                0.017,
                [0, 0, 0.14],
                color,
                "turbo",
                this.turbo!,
                "machined",
                true,
              );
              return [ring];
            },
            id === "hybrid-turbo"
              ? "Hybrid turbo machined compressor ring"
              : "Race turbo compressor ring",
          );
    }
  }
  private variant(
    slot: string,
    ids: string[],
    make: () => T.Object3D[],
    name: string,
  ) {
    const meshes = make();
    for (const mesh of meshes) {
      mesh.name = name;
      mesh.userData.tuningPart = ids[0];
      mesh.userData.tuningSlot = slot;
      mesh.visible = false;
      mesh.castShadow = false;
    }
    this.variants.push({ slot, ids, meshes });
  }
  update(s: EngineState) {
    const parts: Partial<Record<string, string>> = s.parts ?? {};
    const signature = JSON.stringify(parts);
    if (signature === this.last) return false;
    this.last = signature;
    for (const variant of this.variants)
      for (const mesh of variant.meshes)
        mesh.visible =
          variant.ids.includes(parts[variant.slot] ?? "") &&
          (!(mesh instanceof T.Mesh) ||
            (mesh.material as T.Material).opacity >= 0.1);
    if (this.turbo && this.turboScale) {
      const scale =
        parts.turbo === "hybrid-turbo"
          ? 1.13
          : parts.turbo === "race-turbo"
            ? 1.07
            : 1;
      this.turbo.scale.copy(this.turboScale).multiplyScalar(scale);
    }
    return true;
  }
  /** setView may hide exterior details; reapply the fitted IDs afterwards. */
  invalidate() {
    this.last = "";
  }
}
