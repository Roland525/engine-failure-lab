import { expect, it } from "vitest";
import { Engine } from "../src/simulation/engine";
import { engineSetup } from "../src/data/engines";
import { weakestEnginePart } from "../src/core/engine-readings";
import { damageFocus } from "../src/graphics/damage-camera";

it("does not diagnose a legacy turbo-health field as installed hardware on non-turbo engines", () => {
  for (const id of ["bmw-s85", "audi-ea837"] as const) {
    const state = new Engine(engineSetup(id)).state;
    state.engineId = id;
    state.health.turbo = 0;
    expect(weakestEnginePart(state)).toBeUndefined();
    expect(damageFocus(state)).toBeUndefined();
  }
  const legacy = new Engine().state;
  legacy.health.turbo = 0;
  expect(weakestEnginePart(legacy)?.label).toBe("Турбина");
  expect(damageFocus(legacy)?.type).toBe("turbo");
});
