import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { EngineState, View } from "../core/types";
import type { EngineRig } from "./detailing";
import { AssemblyBuilder } from "./geometry";

/** Real bearing lining, with an opening that exposes its crank journal.
 * Persistent damage still owns fracture geometry; these overlays show the
 * progressive lubrication/wear stage before catastrophic failure. */
export class BearingWear {
  private shells: T.Mesh[] = [];
  private scores: T.Mesh[] = [];
  private locators: T.Mesh<T.TorusGeometry, T.MeshBasicMaterial>[] = [];
  private readonly lining = new T.Color(0xc4b68a);
  private readonly wearTint = new T.Color(0x65505d);
  private readonly heatTint = new T.Color(0x661804);
  private readonly heatEmission = new T.Color();
  constructor(b: AssemblyBuilder, rig: EngineRig) {
    for (let i = 0; i < 4; i++) {
      const shell = b.mesh(
        b.geometry("cutaway-big-end-bearing-shell", () => {
          const geometry = new T.LatheGeometry(
            [
              new T.Vector2(0.117, -0.135),
              new T.Vector2(0.125, -0.135),
              new T.Vector2(0.125, 0.135),
              new T.Vector2(0.117, 0.135),
              new T.Vector2(0.117, -0.135),
            ],
            40,
            0.6,
            Math.PI * 1.42,
          );
          geometry.rotateZ(Math.PI / 2);
          return geometry;
        }),
        [0, -0.375, 0],
        0xc4b68a,
        "bearing",
        rig.rods[i],
        "bronze",
        false,
        i,
      );
      shell.name = `Cylinder ${i + 1} cutaway bearing shell`;
      // Physical big-end caps otherwise occlude the entire bearing in front
      // inspection. They remain present as the rear half of a sectioned ring.
      const bigEnd = rig.rods[i].children.find(
        (object) =>
          object instanceof T.Mesh &&
          object.geometry.type === "TorusGeometry" &&
          object.position.y < -0.3,
      ) as T.Mesh;
      if (bigEnd) {
        bigEnd.geometry = b.geometry(
          "sectioned-rod-big-end",
          () => new T.TorusGeometry(0.133, 0.042, 8, 40, Math.PI * 1.42),
        );
        bigEnd.rotation.x = 0.6;
        bigEnd.name = `Cylinder ${i + 1} sectioned big-end housing`;
      }
      const scoreGeometry = b.geometry("progressive-journal-scoring", () => {
        const rings: T.BufferGeometry[] = [];
        for (let j = 0; j < 7; j++) {
          const geometry = new T.TorusGeometry(
            0.1155,
            0.0017 + (j % 2) * 0.0007,
            4,
            40,
          );
          geometry.rotateX(Math.PI / 2);
          geometry.translate(0, -0.11 + j * 0.037, 0);
          rings.push(geometry);
        }
        const merged = mergeGeometries(rings)!;
        rings.forEach((geometry) => geometry.dispose());
        return merged;
      });
      const pin = b.zones.find(
        (zone) =>
          zone.zone === "bearing" &&
          zone.cylinder === i &&
          zone.mesh.geometry.type === "CylinderGeometry",
      )!.mesh;
      const scores = new T.Mesh(
        scoreGeometry,
        new T.MeshStandardMaterial({
          color: 0x362d25,
          metalness: 0.58,
          roughness: 0.8,
          transparent: true,
        }),
      );
      scores.name = `Cylinder ${i + 1} progressive journal scoring`;
      scores.userData.cylinder = i;
      scores.userData.zone = "bearing";
      scores.visible = false;
      pin.add(scores);
      this.shells.push(shell);
      this.scores.push(scores);
      const locator = new T.Mesh(
        new T.TorusGeometry(0.19, 0.012, 6, 40),
        new T.MeshBasicMaterial({
          color: 0xff3723,
          transparent: true,
          opacity: 0.8,
          depthTest: false,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      locator.name = `Cylinder ${i + 1} failed bearing locator`;
      locator.position.set(0, -0.375, 0.17);
      locator.userData.cylinder = i;
      locator.userData.zone = "bearing";
      locator.renderOrder = 50;
      locator.visible = false;
      rig.rods[i].add(locator);
      this.locators.push(locator);
    }
  }

  update(s: EngineState, view: View) {
    const faults = s.faults?.length ? s.faults : s.failure ? [s.failure] : [];
    for (let i = 0; i < 4; i++) {
      const cylinder = s.cylinders[i];
      const wear = T.MathUtils.clamp((1 - cylinder.bearing) / 0.65, 0, 1);
      const failed = faults.some(
        (f) => f.type === "bearing" && f.cylinder === i && f.time <= s.time,
      );
      const score = this.scores[i];
      const locator = this.locators[i];
      locator.visible = failed;
      locator.material.opacity =
        0.35 + 0.6 * (0.5 + 0.5 * Math.sin(s.time * Math.PI * 4));
      score.visible = wear > 0.08 || failed;
      (score.material as T.MeshStandardMaterial).opacity = failed ? 1 : wear;
      const material = this.shells[i].material as T.MeshStandardMaterial;
      if (view === "Normal" || view === "X-Ray" || view === "Fluids") {
        material.color.copy(this.lining).lerp(this.wearTint, wear * 0.65);
        material.roughness = 0.38 + wear * 0.35;
      }
      const heat = cylinder.bearingTemp ?? s.oilTemp;
      if (failed) {
        material.emissive.setHex(0xc50c03);
        material.emissiveIntensity =
          0.32 + 0.62 * (0.5 + 0.5 * Math.sin(s.time * Math.PI * 4));
      } else {
        material.emissive.add(
          this.heatEmission
            .copy(this.heatTint)
            .multiplyScalar(T.MathUtils.clamp((heat - 115) / 100, 0, 1)),
        );
        material.emissiveIntensity = 1;
      }
    }
  }
}
