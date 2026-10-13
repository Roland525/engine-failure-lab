import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { surfaceTextures } from "./surface-textures";

/** Fixed workshop hardware. These parts belong to the test cell, not the engine. */
export function testCellDetails(
  parent: T.Group | T.Scene,
  cable: T.Curve<T.Vector3>,
) {
  const grain = surfaceTextures("steel");
  const steel = new T.MeshStandardMaterial({
    color: 0x778288,
    metalness: 0.9,
    roughness: 0.35,
    normalMap: grain.normalMap,
    normalScale: new T.Vector2(0.05, 0.05),
  });
  const enamel = new T.MeshStandardMaterial({
    color: 0x253238,
    metalness: 0.15,
    roughness: 0.6,
  });
  const rubber = new T.MeshStandardMaterial({
    color: 0x101518,
    roughness: 0.95,
  });
  const add = (
    geometry: T.BufferGeometry,
    material: T.Material,
    position: [number, number, number],
    name: string,
  ) => {
    const mesh = new T.Mesh(geometry, material);
    mesh.position.set(...position);
    mesh.name = name;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const rail = new RoundedBoxGeometry(8.92, 0.09, 0.06, 2, 0.015);
  for (const z of [-1.656, 1.656]) {
    add(rail, steel, [1.1, 0.255, z], "Test-bed channel flange");
    add(rail, enamel, [1.1, 0.035, z], "Test-bed lower channel flange");
  }
  const gussetGeometry = new RoundedBoxGeometry(0.28, 0.21, 0.035, 2, 0.012);
  const fastenerGeometry = new T.CylinderGeometry(0.024, 0.024, 0.02, 6);
  const anchors: T.Vector3[] = [];
  for (const x of [-3.15, -1.2, 1.2, 3.7, 5.35])
    for (const z of [-1.704, 1.704]) {
      add(gussetGeometry, enamel, [x, 0.14, z], "Test-bed welded gusset plate");
      anchors.push(
        new T.Vector3(x - 0.08, 0.18, z + Math.sign(z) * 0.025),
        new T.Vector3(x + 0.08, 0.1, z + Math.sign(z) * 0.025),
      );
    }
  const bolts = new T.InstancedMesh(fastenerGeometry, steel, anchors.length);
  const pose = new T.Object3D();
  pose.rotation.x = Math.PI / 2;
  anchors.forEach((p, i) => {
    pose.position.copy(p);
    pose.updateMatrix();
    bolts.setMatrixAt(i, pose.matrix);
  });
  bolts.name = "Test-bed service fasteners";
  bolts.receiveShadow = true;
  parent.add(bolts);

  // A real screw and sliding T-handle make the existing bench vise recognizable.
  const screw = add(
    new T.CylinderGeometry(0.038, 0.038, 0.43, 20),
    steel,
    [-3.3, 1.52, -3.56],
    "Bench vise lead screw",
  );
  screw.rotation.z = Math.PI / 2;
  const thread = new T.TorusGeometry(0.039, 0.007, 5, 20);
  const rings = new T.InstancedMesh(thread, steel, 18);
  pose.rotation.set(0, Math.PI / 2, 0);
  for (let i = 0; i < 18; i++) {
    pose.position.set(-3.5 + i * 0.023, 1.52, -3.56);
    pose.updateMatrix();
    rings.setMatrixAt(i, pose.matrix);
  }
  rings.name = "Bench vise lead screw threads";
  parent.add(rings);

  // Clip the cable to the floor outside the engine/hammer area.
  const clip = new T.TorusGeometry(0.06, 0.006, 6, 20, Math.PI);
  const clipFoot = new RoundedBoxGeometry(0.035, 0.008, 0.028, 1, 0.003);
  for (const t of [0.38, 0.52, 0.65]) {
    const p = cable.getPoint(t),
      tangent = cable.getTangent(t);
    const clamp = add(
      clip,
      rubber,
      [p.x, -0.025, p.z],
      "Fixed test-cell cable saddle",
    );
    clamp.rotation.y = Math.atan2(tangent.x, tangent.z);
    for (const side of [-1, 1]) {
      const offset = new T.Vector3(side * 0.06, 0, 0).applyQuaternion(
        clamp.quaternion,
      );
      add(
        clipFoot,
        steel,
        [p.x + offset.x, -0.021, p.z + offset.z],
        "Cable saddle mounting foot",
      );
    }
  }
  const strip = add(
    new RoundedBoxGeometry(0.58, 0.08, 0.17, 2, 0.012),
    enamel,
    [4.53, 0.08, -3.15],
    "Test-cell cable junction box",
  );
  strip.castShadow = true;
  add(
    new RoundedBoxGeometry(0.52, 0.018, 0.12, 2, 0.008),
    steel,
    [4.53, 0.13, -3.15],
    "Cable junction service lid",
  );
}
