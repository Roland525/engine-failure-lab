import { expect, it } from "vitest";
import * as T from "three";
import { Engine } from "../src/simulation/engine";
import { EngineModel } from "../src/graphics/engine-model";
import { getThermalColor } from "../src/graphics/thermal";

it("uses local gearbox bearing temperature independently of casing temperature", () => {
  const model = new EngineModel(),
    s = new Engine().state;
  s.gearboxTemp = 30;
  s.transmission!.bearingTemp = 230;
  model.setView("Thermal");
  model.update(s);
  const bearing = model.zones.find((z) => z.mesh.userData.boxBearing)!;
  const material = bearing.mesh.material as T.MeshStandardMaterial;
  const expected = new T.Color();
  getThermalColor(bearing.zone, 230, expected);
  expect(material.color.getHex()).toBe(expected.getHex());
  s.transmission!.bearingTemp = 60;
  model.update(s);
  expect(material.color.getHex()).not.toBe(expected.getHex());
});

it("records accessory inertia and reconstructs phases without advancing paused snapshots", () => {
  const engine = new Engine(),
    s = engine.state;
  s.fanSpeed = 1;
  s.rpm = 4000;
  s.boost = 1;
  engine.step(1 / 120);
  expect(s.fanRotorSpeed).toBeGreaterThan(0);
  expect(s.fanRotorSpeed).toBeLessThan(1);
  expect(s.turboRotorSpeed).toBeGreaterThan(0);
  const frame = structuredClone(s),
    model = new EngineModel();
  model.update(frame);
  const phase = model.fan.rotation.x;
  for (let i = 0; i < 10; i++) model.update(frame);
  expect(model.fan.rotation.x).toBe(phase);
  s.fanSpeed = 0;
  const before = s.fanRotorSpeed!;
  engine.step(1 / 120);
  expect(s.fanRotorSpeed).toBeGreaterThan(0);
  expect(s.fanRotorSpeed).toBeLessThan(before);
  model.update(s);
  model.update(frame);
  expect(model.fan.rotation.x).toBe(phase);
});
