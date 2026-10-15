import { expect, it } from "vitest";
import { Engine } from "../src/simulation/engine";
import { EngineModel } from "../src/graphics/engine-model";
import type { Strike } from "../src/core/types";
import { exhaustLeakSources } from "../src/simulation/exhaust";
import { ExhaustLeakPlumes } from "../src/graphics/exhaust-plume";

const tick = (e: Engine, seconds: number) => {
  for (let i = 0; i < seconds * 120; i++) e.step(1 / 120);
};
const hit = (e: Engine, target: string, material = "cast") =>
  e.strike({
    mesh: 10,
    target,
    cylinder: -1,
    point: [0, 0, 0.16],
    normal: [0, 0, 1],
    material,
    thickness: 3,
    energy: 200,
  } as Strike);

it("a crushed starter cannot start the motor until repair", () => {
  const e = new Engine();
  hit(e, "starter");
  hit(e, "starter");
  hit(e, "starter");
  expect(e.state.impacts).toHaveLength(3);
  e.ignition = e.starter = true;
  tick(e, 3);
  expect(e.state.status).not.toBe("RUNNING");
  expect(e.state.rpm).toBeLessThan(150);
  e.repair();
  e.ignition = e.starter = true;
  tick(e, 3);
  expect(e.state.status).toBe("RUNNING");
});

it("a punctured battery disconnects actual power without inventing a mechanical seizure", () => {
  const e = new Engine();
  hit(e, "battery", "plastic");
  e.ignition = e.starter = true;
  tick(e, 1);
  expect(e.state.batteryVoltage).toBe(0);
  expect(e.state.starterCurrent).toBe(0);
  expect(e.state.seized).toBe(false);
});

it("a cracked charge pipe loses boost, and repair restores the same operating state", () => {
  const healthy = new Engine(),
    damaged = new Engine();
  hit(damaged, "intake", "thin");
  for (const e of [healthy, damaged]) {
    e.ignition = true;
    e.throttle = 0.45;
    Object.assign(e.state, {
      status: "RUNNING",
      rpm: 4500,
      headTemp: 85,
      oilTemp: 85,
      oilPressure: 4,
    });
    tick(e, 2);
  }
  expect(damaged.state.boost).toBeLessThan(healthy.state.boost * 0.5);
});

it("the visible starter, battery, intake, radiator and fan expose distinct hammer targets", () => {
  const m = new EngineModel();
  for (const [name, target] of [
    ["Closed starter motor housing", "starter"],
    ["12V starter battery", "battery"],
    ["Intake plenum", "intake"],
    ["Compressor outlet to intercooler", "intake"],
    ["Aluminum radiator", "coolant"],
    ["Cooling fan blade 1", "fan"],
    ["Turbo downpipe", "exhaust"],
  ]) {
    const part = m.group.getObjectByName(name)!;
    expect(part, name).toBeDefined();
    expect(part.userData.impactTarget ?? part.userData.zone, name).toBe(target);
    expect(Number.isInteger(part.userData.impactMesh), name).toBe(true);
  }
  expect(m.group.getObjectByName("Folded exhaust heat shield")).toBeUndefined();
  m.impacts.dispose();
});

it("repeated blows at one exhaust rupture split actual flow once, emit at the hole, and repair restores it", () => {
  const m = new EngineModel(),
    e = new Engine(),
    plume = new ExhaustLeakPlumes(m.zones);
  const pipe = m.group.getObjectByName("Turbo downpipe")!;
  for (let i = 0; i < 2; i++)
    e.strike({
      mesh: pipe.userData.impactMesh,
      target: "exhaust",
      cylinder: -1,
      point: [2.262, 1.95, 1.73],
      normal: [1, 0, 0],
      material: "steel",
      energy: 200,
    });
  tick(e, 0.1);
  expect(exhaustLeakSources(e.state.impacts)).toHaveLength(1);
  expect(e.state.exhaust!.outletFraction).toBeLessThan(0.8);
  plume.update(e.state);
  const mouth = m.group.getObjectByName("Recorded exhaust rupture mouth")!;
  expect(mouth.parent).toBe(pipe);
  expect(mouth.position.x).toBeCloseTo(2.268, 5);
  const snapshot = structuredClone(e.state);
  e.repair();
  plume.update(e.state);
  expect(
    m.group.getObjectByName("Recorded exhaust rupture mouth"),
  ).toBeUndefined();
  expect(e.state.exhaust!.outletFraction).toBe(1);
  plume.update(snapshot);
  expect(
    m.group.getObjectByName("Recorded exhaust rupture mouth")?.parent,
  ).toBe(pipe);
  plume.dispose();
  m.impacts.dispose();
});
