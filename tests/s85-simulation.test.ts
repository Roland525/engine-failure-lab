import { describe, expect, it } from "vitest";
import { Engine } from "../src/simulation/engine";
import { defaultSetup, parts } from "../src/data/catalog";
import { History } from "../src/core/history";
import { freshSave, validateSave } from "../src/persistence/save";
import type { Setup, Strike } from "../src/core/types";

const setup = (): Setup => ({
  ...structuredClone(defaultSetup),
  engineId: "bmw-s85",
  limiter: 8250,
  boost: 0,
  oil: 9.3,
  gearboxRating: 650,
  clutchRating: 750,
});
function advance(e: Engine, seconds: number) {
  for (let i = 0; i < seconds * 120; i++) e.step(1 / 120);
}
function warm(rpm = 850) {
  const e = new Engine(setup());
  e.ignition = true;
  e.state.status = "RUNNING";
  e.state.rpm = rpm;
  e.state.oilTemp =
    e.state.coolantTemp =
    e.state.headTemp =
    e.state.blockTemp =
      95;
  return e;
}
const hit = (cylinder: number): Strike => ({
  cylinder,
  mesh: cylinder + 20,
  target: "valve",
  point: [0, 0, 0],
  normal: [0, 1, 0],
  energy: 200,
});

describe("S85 physical engine profile", () => {
  it("starts ten working cylinders and idles without fictitious boost or turbo oil consumption", () => {
    const e = new Engine({ ...setup(), boost: 3, turboOilLeak: 1 });
    expect(e.state.cylinders).toHaveLength(10);
    e.ignition = e.starter = true;
    advance(e, 3);
    e.starter = false;
    advance(e, 15);
    expect(e.state.status).toBe("RUNNING");
    expect(e.state.activeCylinders).toBe(10);
    expect(e.state.rpm).toBeGreaterThan(700);
    expect(e.state.rpm).toBeLessThan(1500);
    expect(e.state.boost).toBe(0);
    expect(e.state.turboRotorSpeed).toBe(0);
    expect(e.state.oilLevel).toBeCloseTo(9.3, 5);
    expect(e.state.exhaust?.oilBurned).toBe(0);
  });

  it.each([
    [6100, 520],
    [7750, (373 * 9549) / 7750],
  ])(
    "produces factory brake torque near %i rpm at full throttle",
    (rpm, torque) => {
      const e = warm(rpm);
      e.throttle = 1;
      e.state.throttlePlate = 1;
      e.state.manifoldPressureKpa = 101;
      e.step(1 / 120);
      expect(e.state.torque).toBeCloseTo(torque, -1);
      expect(e.state.power).toBeGreaterThan(300);
    },
  );

  it("damages and diagnoses a rear cylinder on the second bank with finite local geometry", () => {
    const e = warm();
    const untouched = structuredClone(e.state.cylinders[0]);
    for (let i = 0; i < 3; i++) expect(e.strike(hit(9))).toBe(true);
    expect(e.state.failure?.cylinder).toBe(9);
    expect(e.state.failure?.type).toBe("valve");
    expect(e.state.failure?.damage?.azimuth).toSatisfy(Number.isFinite);
    expect(e.state.activeCylinders).toBe(9);
    expect(e.state.cylinders[0]).toEqual(untouched);
    expect(e.strike(hit(10))).toBe(false);
    advance(e, 1);
    expect(JSON.stringify(e.state)).not.toContain("null");
  });

  it("accumulates real wear in all ten cylinders when oil is removed", () => {
    const e = warm(6000);
    e.configure({ oil: 0 });
    e.throttle = 0.6;
    advance(e, 8);
    expect(e.state.cylinders.every((c) => c.bearing < 0.95)).toBe(true);
    expect(e.state.cylinders[9].bearingTemp).toBeGreaterThan(95);
  });

  it("part selection changes capability without repairing current damage and replay captures old hardware", () => {
    const e = warm();
    const history = new History();
    e.state.cylinders[7].rod = 0.4;
    history.record(e.state);
    e.configure({ parts: { ...e.setup.parts, rods: "billet-rods" } });
    expect(e.state.cylinders[7].rod).toBe(0.4);
    expect(e.state.parts?.rods).toBe("billet-rods");
    expect(history.at(0).engineId).toBe("bmw-s85");
    expect(history.at(0).cylinders).toHaveLength(10);
    expect(history.at(0).parts?.rods).toBe("stock");
    expect(() => e.configure({ engineId: "i4-turbo" })).toThrow();
    expect(e.state.cylinders[7].rod).toBe(0.4);
  });
});

it("round trips S85 oil capacity and new parts while validating engine identifiers", () => {
  const save = freshSave();
  save.setup = setup();
  save.setup.parts.rods = "billet-rods";
  expect(validateSave(JSON.parse(JSON.stringify(save)))?.setup.oil).toBe(9.3);
  expect(validateSave(save)?.setup.engineId).toBe("bmw-s85");
  save.setup.engineId = "unknown" as Setup["engineId"];
  expect(validateSave(save)).toBeNull();
  const legacy = freshSave();
  delete legacy.setup.engineId;
  expect(new Engine(validateSave(legacy)!.setup).state.cylinders).toHaveLength(
    4,
  );
  const invalidI4 = freshSave();
  invalidI4.setup.oil = 9.3;
  expect(validateSave(invalidI4)).toBeNull();
});

it("offers distinct free choices for each of the existing six part slots", () => {
  for (const id of [
    "billet-rods",
    "coated-pistons",
    "high-flow-pump",
    "triple-core-radiator",
    "hybrid-turbo",
    "titanium-springs",
  ]) {
    const part = parts.find((p) => p.id === id);
    expect(part?.factor).toBeGreaterThan(1);
    const existing = parts.find((p) => p.slot === part?.slot && p.id !== id);
    expect(part?.factor).not.toBe(existing?.factor);
  }
});
