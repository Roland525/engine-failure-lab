import { expect, it } from "vitest";
import * as T from "three";
import { Engine } from "../src/simulation/engine";
import { EngineModel } from "../src/graphics/engine-model";
import { AssemblyBuilder } from "../src/graphics/geometry";
import { ImpactLeaks } from "../src/graphics/impact-leaks";

it("a gravity-fed sump fracture makes its own puddle at the actual drop landing", () => {
  const root = new T.Group(),
    b = new AssemblyBuilder(root);
  b.mesh(new T.BoxGeometry(1, 0.4, 1), [1.2, 0.8, 0.7], 0x888888, "oil");
  const e = new Engine();
  e.strike({
    mesh: 0,
    target: "oil",
    cylinder: -1,
    material: "thin",
    thickness: 1.2,
    energy: 150,
    point: [0.35, -0.15, 0.5],
    normal: [0, 0, 1],
  });
  for (let i = 0; i < 5 * 120; i++) e.step(1 / 120);
  const leaks = new ImpactLeaks(b.zones);
  root.add(leaks.group);
  leaks.update(e.state, root);
  const pool = leaks.group.children.find((o) =>
    o.name.startsWith("Impact landing puddle"),
  )!;
  expect(pool).toBeDefined();
  expect(pool.visible).toBe(true);
  expect(pool.position.x).toBeGreaterThan(1.4);
  expect(pool.position.z).toBeGreaterThan(1.0);
  expect(pool.position.y).toBeCloseTo(0.266, 3);
  const stored = pool.position.clone();
  leaks.update(structuredClone(e.state), root);
  expect(pool.position.distanceTo(stored)).toBe(0);
  e.repair();
  leaks.update(e.state, root);
  expect(pool.visible).toBe(false);
});

it("a hot working fan turns its recorded blades while a cold radiator can cool passively", () => {
  const e = new Engine(),
    model = new EngineModel();
  e.ignition = true;
  e.state.status = "RUNNING";
  e.state.rpm = 3000;
  e.state.coolantTemp = 110;
  e.state.headTemp = 150;
  e.throttle = 0.3;
  for (let i = 0; i < 120; i++) e.step(1 / 120);
  expect(e.state.fanRotorSpeed).toBeGreaterThan(0.4);
  model.update(e.state);
  const angle = model.fan.rotation.x;
  for (let i = 0; i < 12; i++) e.step(1 / 120);
  model.update(e.state);
  expect(Math.abs(model.fan.rotation.x - angle)).toBeGreaterThan(0.01);
  expect(model.fan.rotation.x).toBe(e.state.fanAngle);
  model.impacts.dispose();
});
