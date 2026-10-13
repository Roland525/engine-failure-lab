import { expect, it } from "vitest";
import { EngineModel } from "../src/graphics/engine-model";
import { Engine } from "../src/simulation/engine";
import { temperatureForObject } from "../src/graphics/thermal";
it("connects the new mechanisms to throttle/thermostat state and restores them on rebuild", () => {
  const model = new EngineModel(),
    state = new Engine().state;
  for (const name of [
    "Air filter housing",
    "Front-mounted charge-air intercooler",
    "Electronic throttle body",
    "Fuel injection rail",
    "Thermostat small-circuit bypass",
    "Alternator fused charging cable",
  ])
    expect(model.group.getObjectByName(name)).toBeDefined();
  model.update({ ...state, throttlePlate: 1, thermostatOpen: 1 });
  expect(model.systems.throttle.rotation.y).toBeCloseTo(Math.PI / 2);
  expect(model.systems.thermostat.position.y).toBeCloseTo(2.42);
  model.update(state);
  expect(model.systems.throttle.rotation.y).toBe(0);
  expect(model.systems.thermostat.position.y).toBe(2.37);
});
it("uses radiator and intake temperatures for their actual surfaces and excludes unmodeled electrical heat", () => {
  const model = new EngineModel(),
    state = {
      ...new Engine().state,
      blockTemp: 100,
      coolantTemp: 90,
      radiatorTemp: 22,
      intakeTemp: 28,
    };
  model.update(state);
  expect(
    temperatureForObject(
      model.group.getObjectByName("Aluminum radiator")!,
      state,
    )?.temperature,
  ).toBe(22);
  expect(
    temperatureForObject(
      model.group.getObjectByName("Air filter housing")!,
      state,
    )?.temperature,
  ).toBe(28);
  expect(
    temperatureForObject(
      model.group.getObjectByName("Alternator fused charging cable")!,
      state,
    ),
  ).toBeUndefined();
});
