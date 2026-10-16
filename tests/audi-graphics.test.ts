import { expect, it } from "vitest";
import * as T from "three";
import { AudiEngineModel } from "../src/graphics/audi-engine-model";
import { Engine } from "../src/simulation/engine";
import { engineSetup } from "../src/data/engines";
import {
  audiRodLength,
  audiFiringAngles,
  audiRotorLength,
  audiRotorRadius,
  audiRotorPhase,
  audiRotorSpacing,
} from "../src/graphics/audi-layout";

export const audiState = () => {
  const state = new Engine(engineSetup("bmw-s85")).state;
  state.cylinders = state.cylinders.slice(0, 6);
  Object.assign(state, {
    engineId: "audi-ea837",
    superchargerAngle: 0,
    superchargerRpm: 0,
    superchargerBypass: 1,
  });
  return state;
};
it("builds six mechanisms and split journals with factory dimensions and exact rod eyes through 720 degrees", () => {
  const m = new AudiEngineModel(),
    s = audiState();
  expect(m.pistons).toHaveLength(6);
  expect(m.valves).toHaveLength(24);
  expect(m.cams.children).toHaveLength(4);
  expect(m.pistons[1].position.x - m.pistons[0].position.x).toBeCloseTo(
    (90 / 84.5) * 0.56,
    8,
  );
  expect(m.banks[1].position.x - m.banks[0].position.x).toBeCloseTo(
    (18.5 / 84.5) * 0.56,
    8,
  );
  for (let step = 0; step <= 80; step++) {
    s.angle = (step / 80) * Math.PI * 4;
    m.update(s, 0);
    m.group.updateMatrixWorld(true);
    for (let i = 0; i < 6; i++) {
      const rod = m.rods[i],
        journal = m.group.getObjectByName(
          `EA837 split crank journal ${i + 1}`,
        )!;
      expect(
        rod
          .localToWorld(new T.Vector3(0, -audiRodLength / 2, 0))
          .distanceTo(journal.getWorldPosition(new T.Vector3())),
      ).toBeLessThan(1e-6);
      expect(
        rod
          .localToWorld(new T.Vector3(0, audiRodLength / 2, 0))
          .distanceTo(m.pistons[i].getWorldPosition(new T.Vector3())),
      ).toBeLessThan(1e-6);
      expect(rod.scale.toArray()).toEqual([1, 1, 1]);
    }
  }
  for (let i = 0; i < 6; i++) {
    s.angle = audiFiringAngles[i];
    m.update(s, 0);
    const tdc = m.pistons[i].position.y;
    s.angle += Math.PI;
    m.update(s, 0);
    expect(((tdc - m.pistons[i].position.y) / 0.56) * 84.5).toBeCloseTo(89, 7);
  }
  m.dispose();
});
it("has genuinely meshing counter-helical four-lobe rotors without contact through a full rotation", () => {
  const m = new AudiEngineModel();
  expect(m.rotors).toHaveLength(2);
  let minimum = Infinity;
  for (let step = 0; step <= 90; step++)
    for (let row = 0; row <= 12; row++)
      for (let j = 0; j < 192; j++) {
        const a = ((step / 90) * Math.PI) / 2,
          x = (row / 12 - 0.5) * audiRotorLength,
          theta = (j / 192) * Math.PI * 2;
        const r = audiRotorRadius(theta),
          angle = theta + audiRotorPhase(x, 0) + a;
        const y = Math.cos(angle) * r,
          z = Math.sin(angle) * r - audiRotorSpacing;
        const other = audiRotorRadius(
          Math.atan2(z, y) - audiRotorPhase(x, 1) + a - Math.PI / 4,
        );
        minimum = Math.min(minimum, Math.hypot(y, z) - other);
      }
  expect(minimum).toBeGreaterThan(0.003);
  expect(minimum).toBeLessThan(0.009);
  m.dispose();
});
