import * as T from "three";
import { surfaceTextures } from "./surface-textures";
import { testCellDetails } from "./test-cell-details";
export function workshop(scene: T.Scene | T.Group) {
  const materials = new Map<string, T.MeshStandardMaterial>();
  const geometry = new Map<string, T.BoxGeometry>();
  const mat = (color: number, metalness = 0.1) => {
    const key = `${color}:${metalness}`;
    if (!materials.has(key)) {
      const finish = surfaceTextures(metalness > 0.6 ? "steel" : "plastic");
      materials.set(
        key,
        new T.MeshStandardMaterial({
          color,
          roughness: metalness > 0.6 ? 0.46 : 0.8,
          metalness,
          normalMap: finish.normalMap,
          normalScale: new T.Vector2(
            finish.normalStrength * 0.4,
            finish.normalStrength * 0.4,
          ),
          roughnessMap: finish.roughnessMap,
          envMapIntensity: 0.55,
        }),
      );
    }
    return materials.get(key)!;
  };
  const box = (size: number[], pos: number[], color: number) => {
    const key = size.join(":");
    if (!geometry.has(key))
      geometry.set(
        key,
        new T.BoxGeometry(...(size as [number, number, number])),
      );
    const m = new T.Mesh(geometry.get(key), mat(color));
    m.position.set(...(pos as [number, number, number]));
    m.castShadow =
      size[1] > 0.12 && size[0] > 0.2 && size[2] > 0.1 && pos[2] > -3.5;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };
  const floor = box([30, 0.15, 30], [0, -0.1, 0], 0x414240);
  const floorCanvas = document.createElement("canvas");
  floorCanvas.width = floorCanvas.height = 256;
  const floorCtx = floorCanvas.getContext("2d")!;
  floorCtx.fillStyle = "#656761";
  floorCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1200; i++) {
    const value =
      105 + Math.floor((((Math.sin(i * 127.1) * 43758.5453) % 1) + 1) * 15);
    floorCtx.fillStyle = `rgba(${value},${value + 4},${value + 7},0.04)`;
    floorCtx.fillRect((i * 73) % 256, (i * 137) % 256, 1 + (i % 5), 1);
  }
  const floorMap = new T.CanvasTexture(floorCanvas);
  floorMap.wrapS = floorMap.wrapT = T.RepeatWrapping;
  floorMap.repeat.set(8, 8);
  floorMap.colorSpace = T.SRGBColorSpace;
  floor.material = (floor.material as T.MeshStandardMaterial).clone();
  (floor.material as T.MeshStandardMaterial).map = floorMap;
  const concrete = surfaceTextures("cast");
  (floor.material as T.MeshStandardMaterial).normalMap = concrete.normalMap;
  (floor.material as T.MeshStandardMaterial).normalScale.setScalar(0);
  (floor.material as T.MeshStandardMaterial).roughnessMap =
    concrete.roughnessMap;
  (floor.material as T.MeshStandardMaterial).roughness = 0.96;
  (floor.material as T.MeshStandardMaterial).metalness = 0;
  // Dyno foundation and rails.
  box([9, 0.285, 3.25], [1.1, 0.1175, 0], 0x273032).name = "Grounded test bed";
  box([9, 0.035, 0.035], [1.1, 0.255, 1.62], 0x95988d);
  box([9, 0.035, 0.035], [1.1, 0.255, -1.62], 0x95988d);
  for (const x of [-1.2, 1.2])
    for (const z of [-0.63, 0.63]) {
      box([0.18, 0.51, 0.18], [x, 0.555, z], 0x51626a);
      box([0.4, 0.08, 0.4], [x, 0.3, z], 0x222b30);
      box([0.26, 0.04, 0.26], [x, 0.83, z], 0x182329);
      for (const dx of [-0.13, 0.13])
        for (const dz of [-0.13, 0.13]) {
          const fastener = new T.Mesh(
            new T.CylinderGeometry(0.023, 0.023, 0.024, 6),
            mat(0x9badaf, 0.8),
          );
          fastener.position.set(x + dx, 0.352, z + dz);
          scene.add(fastener);
        }
    }
  // One painted strip per side, with no overlapping little cubes or intersecting decals.
  const paintCanvas = document.createElement("canvas");
  paintCanvas.width = 256;
  paintCanvas.height = 32;
  const paintContext = paintCanvas.getContext("2d")!;
  paintContext.fillStyle = "#bbaa73";
  paintContext.fillRect(0, 0, 256, 32);
  paintContext.fillStyle = "#343837";
  for (let x = -32; x < 288; x += 64) {
    paintContext.beginPath();
    paintContext.moveTo(x, 0);
    paintContext.lineTo(x + 32, 0);
    paintContext.lineTo(x + 64, 32);
    paintContext.lineTo(x + 32, 32);
    paintContext.fill();
  }
  const paintMap = new T.CanvasTexture(paintCanvas);
  paintMap.colorSpace = T.SRGBColorSpace;
  paintMap.wrapS = T.RepeatWrapping;
  paintMap.repeat.x = 5;
  const paintMaterial = new T.MeshStandardMaterial({
    map: paintMap,
    roughness: 0.96,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  for (const z of [-1.92, 1.92]) {
    const strip = new T.Mesh(new T.PlaneGeometry(9.4, 0.12), paintMaterial);
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(1.1, -0.023, z);
    strip.receiveShadow = true;
    strip.name = "Painted test-cell boundary";
    scene.add(strip);
  }
  // Support the attached transmission from below. The former test-brake
  // coupling occupied the very space now used by the clutch and gear trains.
  box([0.72, 0.25, 0.78], [4.1, 0.385, -0.25], 0x3f555a);
  box([0.85, 0.06, 0.9], [4.1, 0.3, -0.25], 0x222b30);
  box([0.18, 0.1, 0.028], [4.48, 0.35, 0.17], 0x202c35);
  const statusLamp = new T.Mesh(
    new T.SphereGeometry(0.025, 10, 8),
    new T.MeshStandardMaterial({
      color: 0x4bbda2,
      emissive: 0x248568,
      emissiveIntensity: 1.7,
    }),
  );
  statusLamp.position.set(4.48, 0.37, 0.19);
  scene.add(statusLamp);
  const cableCurve = new T.CatmullRomCurve3(
    [
      new T.Vector3(3.25, 0.66, -0.25),
      new T.Vector3(3.8, 0.002, -0.4),
      new T.Vector3(3.55, 0.002, -1.6),
      new T.Vector3(4.1, 0.002, -2.5),
      new T.Vector3(4.9, 0.6, -3.5),
    ],
    false,
    "catmullrom",
    0,
  );
  scene.add(
    new T.Mesh(
      new T.TubeGeometry(cableCurve, 56, 0.027, 8, false),
      new T.MeshStandardMaterial({
        color: 0x111c24,
        metalness: 0,
        roughness: 0.93,
        normalMap: surfaceTextures("rubber").normalMap,
        normalScale: new T.Vector2(0.13, 0.13),
        roughnessMap: surfaceTextures("rubber").roughnessMap,
      }),
    ),
  );
  // Back wall, workbench, drawers, slatted tool board.
  box([30, 5, 0.2], [0, 2.4, -5], 0x303335);
  box([16, 0.12, 0.15], [0, 3.8, -4.84], 0x394a52);
  box([5, 0.18, 1.15], [-3, 1.2, -4.1], 0x87928a);
  box([1.6, 1.1, 1], [-4.4, 0.57, -4.1], 0x3c4f52);
  box([1.6, 1.1, 1], [-1.6, 0.57, -4.1], 0x3c4f52);
  for (const x of [-4.4, -1.6])
    for (let i = 0; i < 3; i++) {
      box([1.5, 0.015, 0.04], [x, 0.3 + i * 0.32, -3.58], 0x182b2e);
      box([0.55, 0.06, 0.06], [x, 0.45 + i * 0.32, -3.54], 0xa4a8a4);
    }
  box([4, 1.7, 0.08], [-3, 2.5, -4.84], 0x253135);
  for (let i = 0; i < 9; i++) {
    box(
      [0.05, 0.45 + (i % 3) * 0.12, 0.04],
      [-4.6 + i * 0.4, 2.5, -4.75],
      0x8c9a9d,
    );
    box([0.18, 0.08, 0.06], [-4.6 + i * 0.4, 2.8, -4.74], 0x8c9a9d);
    const eye = new T.Mesh(
      new T.TorusGeometry(0.074, 0.024, 6, 16),
      mat(0xa0adb3, 0.85),
    );
    eye.position.set(-4.6 + i * 0.4, 2.19 - (i % 3) * 0.06, -4.735);
    scene.add(eye);
  }
  // Bench vise, loose machining parts and diagnostic cases establish scale.
  box([0.56, 0.13, 0.34], [-3.3, 1.39, -3.82], 0x314a57);
  box([0.12, 0.32, 0.25], [-3.48, 1.54, -3.82], 0x485e68);
  box([0.12, 0.32, 0.25], [-3.13, 1.54, -3.82], 0x485e68);
  box([0.4, 0.055, 0.08], [-3.31, 1.72, -3.82], 0x9fadb1);
  const viseHandle = new T.Mesh(
    new T.CylinderGeometry(0.025, 0.025, 0.48, 12),
    mat(0xa6b6bc, 0.9),
  );
  viseHandle.position.set(-3.29, 1.4, -3.48);
  viseHandle.rotation.z = 0.35;
  scene.add(viseHandle);
  for (let i = 0; i < 3; i++) {
    const spare = new T.Mesh(
      new T.CylinderGeometry(0.16, 0.16, 0.21, 24),
      mat(0xb3c0c5, 0.85),
    );
    spare.position.set(-4.6 + i * 0.38, 1.395, -4.02);
    scene.add(spare);
    const ring = new T.Mesh(
      new T.TorusGeometry(0.162, 0.009, 6, 24),
      mat(0x43555f, 0.8),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(-4.6 + i * 0.38, 1.47, -4.02);
    scene.add(ring);
  }
  box([0.55, 0.16, 0.4], [-1.4, 1.37, -4.1], 0x594f3f);
  box([0.59, 0.03, 0.44], [-1.4, 1.47, -4.1], 0x7b6d52);
  box([1.7, 1.8, 1.1], [4.9, 0.9, -4], 0x27393d);
  for (let i = 0; i < 5; i++) {
    box([1.55, 0.04, 0.05], [4.9, 0.3 + i * 0.3, -3.43], 0x111b20);
    box([0.8, 0.04, 0.06], [4.9, 0.45 + i * 0.3, -3.4], 0x9eaaab);
  }
  // Emissive work lights.
  for (const x of [-4, 0, 4]) {
    const m = box([2.4, 0.06, 0.15], [x, 4.4, -2.5], 0xe1f3e9);
    (m.material as T.MeshStandardMaterial).emissive.setHex(0x9ab9ad);
    (m.material as T.MeshStandardMaterial).emissiveIntensity = 2;
  }
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#26282a";
  ctx.fillRect(0, 0, 1024, 256);
  ctx.fillStyle = "#b7bdb9";
  ctx.font = "bold 60px Arial";
  ctx.fillText("ENGINE FAILURE LAB", 50, 115);
  ctx.font = "28px Arial";
  ctx.fillStyle = "#8a918e";
  ctx.fillText("ENGINE TEST CELL 04", 52, 171);
  const sign = new T.Mesh(
    new T.PlaneGeometry(2.5, 0.625),
    new T.MeshBasicMaterial({ map: new T.CanvasTexture(canvas) }),
  );
  sign.position.set(1.1, 3.42, -4.87);
  scene.add(sign);
  testCellDetails(scene, cableCurve);
}
