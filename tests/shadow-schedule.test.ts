import { expect, it } from "vitest";
import * as T from "three";
import { LabScene } from "../src/graphics/scene";
import { EngineModel } from "../src/graphics/engine-model";
import { Engine } from "../src/simulation/engine";

it("reuses stationary engine shadows and refreshes a newly moved pose even after pausing", () => {
  const gpu = {
    shadowMap: { needsUpdate: false },
    render: () => {
      if (gpu.shadowMap.needsUpdate) refreshes++;
      // WebGLShadowMap clears this flag after completing its requested pass.
      gpu.shadowMap.needsUpdate = false;
    },
  };
  let refreshes = 0;
  const scene = Object.assign(Object.create(LabScene.prototype), {
    model: new EngineModel(),
    renderer: gpu,
    imageRenderer: { render: gpu.render },
    scene: new T.Scene(),
    camera: new T.PerspectiveCamera(),
    controls: { update() {}, target: new T.Vector3() },
    shadowAge: 1,
    shadowDirty: true,
    failureAt: -1,
    debris: [],
    plume: { update() {} },
    leakPlumes: { update() {} },
    feedback: { update() {} },
    hammer: new T.Group(),
    hammerAge: 1,
    hammerRest: new T.Quaternion(),
  });
  const state = new Engine().state;
  for (let i = 0; i < 120; i++) scene.update(state, 1 / 60);
  expect(refreshes).toBe(1);
  state.angle = 1;
  for (let i = 0; i < 120; i++) scene.update(state, 1 / 60);
  expect(refreshes).toBe(2);
});
