import { expect, it } from "vitest";
import * as T from "three";
import { engineSetup } from "../src/data/engines";
import { Engine } from "../src/simulation/engine";
import { S85EngineModel } from "../src/graphics/s85-engine-model";
import { tachometerScale } from "../src/ui/instruments";

it("uses the S85 service oil and published full-load point at 3500 rpm", () => {
  const setup = engineSetup("bmw-s85");
  expect(setup.oilGrade).toBe("10W-60");
  const e = new Engine({ ...setup, load: 0 });
  e.ignition = true;
  Object.assign(e.state, {
    status: "RUNNING",
    rpm: 3500,
    oilTemp: 95,
    coolantTemp: 95,
    headTemp: 95,
    blockTemp: 95,
    throttlePlate: 1,
    manifoldPressureKpa: 101,
  });
  e.throttle = 1;
  e.step(1 / 120);
  expect(e.state.torque).toBeCloseTo(450, 0);
});

it("marks the S85 actual warm redline rather than maximum-power RPM", () => {
  expect(tachometerScale(engineSetup("bmw-s85")).redline).toBe(8250);
});

it("has wide sculpted twin airboxes and the published stroke/bore proportion", () => {
  const model = new S85EngineModel();
  const box = model.group.getObjectByName(
    "S85 bank 1 intake air collector",
  ) as T.Mesh;
  box.geometry.computeBoundingBox();
  expect(box.geometry.boundingBox!.getSize(new T.Vector3()).z).toBeGreaterThan(
    0.85,
  );
  const e = new Engine(engineSetup("bmw-s85"));
  e.state.angle = 0;
  model.update(e.state, 0);
  const top = model.pistons[0].position.y;
  e.state.angle = Math.PI;
  model.update(e.state, 0);
  const stroke = top - model.pistons[0].position.y;
  expect(stroke / 0.56).toBeCloseTo(75.2 / 92, 5);
  model.dispose();
});
