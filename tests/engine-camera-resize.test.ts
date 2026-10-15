import { expect, it, vi } from "vitest";
import * as T from "three";
import { LabScene, assemblyCameraPosition } from "../src/graphics/scene";

it.each(["i4-turbo", "bmw-s85"])("keeps the pending %s overview fitted when resizing during engine change", (engineId) => {
  const origin = new T.Vector3(1, 1.6, 0);
  const camera = new T.PerspectiveCamera(42, 1440 / 634, 0.1, 100);
  camera.position.copy(assemblyCameraPosition(camera.aspect, engineId));
  const scene = Object.assign(Object.create(LabScene.prototype), {
    host: { clientWidth: 390, clientHeight: 360 },
    renderer: { setSize: vi.fn() },
    controls: { target: origin.clone() },
    camera,
    model: { engineId, view: "Normal" },
    targetPosition: camera.position.clone(),
    targetLook: origin.clone(),
    imageRenderer: { resize: vi.fn(), render: vi.fn() },
  });
  scene.resize();
  expect(scene.targetPosition.distanceTo(camera.position)).toBeLessThan(1e-6);
  expect(scene.targetPosition.distanceTo(assemblyCameraPosition(390 / 360, engineId))).toBeLessThan(1e-6);
});
