import { expect, it, vi } from "vitest";
import * as T from "three";
import {
  LabScene,
  assemblyCameraPosition,
  engineCameraPosition,
} from "../src/graphics/scene";

it("keeps the pending close engine camera fitted when switching to portrait", () => {
  const camera = new T.PerspectiveCamera(42, 1440 / 634, 0.1, 100);
  camera.position.copy(engineCameraPosition(camera.aspect));
  const scene = Object.assign(Object.create(LabScene.prototype), {
    host: { clientWidth: 390, clientHeight: 360 },
    renderer: { setSize: vi.fn() },
    controls: { target: new T.Vector3(-0.3, 1.65, 0) },
    camera,
    model: { engineId: "bmw-s85", view: "Normal" },
    imageRenderer: { resize: vi.fn(), render: vi.fn() },
  });
  scene.preset("Engine");
  scene.resize();
  expect(
    scene.targetPosition.distanceTo(engineCameraPosition(390 / 360)),
  ).toBeLessThan(1e-6);
  expect(scene.targetPosition.distanceTo(camera.position)).toBeLessThan(1e-6);
});

it("offers a close engine camera without fitting the entire test-cell exhaust", () => {
  const scene = Object.assign(Object.create(LabScene.prototype), {
    camera: { aspect: 1.6 },
    model: { engineId: "bmw-s85" },
  });
  scene.preset("Engine");
  expect(scene.targetLook.x).toBeLessThan(0);
  expect(scene.targetPosition.distanceTo(scene.targetLook)).toBeLessThan(
    assemblyCameraPosition(1.6, "bmw-s85").distanceTo(
      new T.Vector3(1, 1.6, 0),
    ) * 0.8,
  );
  expect(scene.targetPosition.x).toBeLessThan(-2);
});

it.each(["i4-turbo", "bmw-s85"])(
  "keeps the pending %s overview fitted when resizing during engine change",
  (engineId) => {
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
    expect(
      scene.targetPosition.distanceTo(
        assemblyCameraPosition(390 / 360, engineId),
      ),
    ).toBeLessThan(1e-6);
  },
);
