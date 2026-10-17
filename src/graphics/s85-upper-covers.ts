import * as T from "three";
import { AssemblyBuilder } from "./geometry";

/** Moulded upper end covers above the aluminium VANOS chests in the complete
 * S85 photograph. Authored proportions, not factory CAD. Append after old IDs. */
export function addS85UpperCovers(b: AssemblyBuilder, root: T.Group) {
  const section = new T.Shape();
  section.moveTo(-0.405, 1.59);
  section.lineTo(-0.435, 1.81);
  section.quadraticCurveTo(-0.42, 1.9, -0.32, 1.94);
  section.lineTo(-0.19, 1.965);
  section.quadraticCurveTo(-0.13, 1.96, -0.1, 1.91);
  section.lineTo(0.1, 1.91);
  section.quadraticCurveTo(0.13, 1.96, 0.19, 1.965);
  section.lineTo(0.32, 1.94);
  section.quadraticCurveTo(0.42, 1.9, 0.435, 1.81);
  section.lineTo(0.405, 1.59);
  section.lineTo(0.35, 1.59);
  section.lineTo(0.36, 1.8);
  section.quadraticCurveTo(0.36, 1.85, 0.29, 1.87);
  section.lineTo(-0.29, 1.87);
  section.quadraticCurveTo(-0.36, 1.85, -0.36, 1.8);
  section.lineTo(-0.35, 1.59);
  section.closePath();
  for (let bank = 1; bank <= 2; bank++) {
    const parent = root.getObjectByName(`S85 bank ${bank} cover`)!;
    const geometry = b.geometry("s85-upper-end-cover", () => {
      const g = new T.ExtrudeGeometry(section, {
        depth: 0.36,
        bevelEnabled: true,
        bevelSize: 0.015,
        bevelThickness: 0.012,
        bevelSegments: 3,
        curveSegments: 16,
      });
      g.rotateY(Math.PI / 2);
      g.translate(-2.04, 0, 0);
      return g;
    });
    const shell = b.mesh(
      geometry,
      [0, 0, 0],
      0x202426,
      "head",
      parent,
      "plastic",
      true,
    );
    shell.name = `S85 moulded upper timing cover bank ${bank}`;
    shell.userData.impactMaterial = "plastic";
    b.bolts(
      [
        [-2.058, 1.72, -0.385],
        [-2.058, 1.72, 0.385],
      ],
      parent,
      "head",
      true,
      [0, 0, Math.PI / 2],
      0.022,
    );
  }
}
