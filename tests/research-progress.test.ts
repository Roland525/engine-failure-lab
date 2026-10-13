import { expect, it } from "vitest";
import * as Research from "../src/data/challenges";
import { Engine } from "../src/simulation/engine";
import { defaultSetup } from "../src/data/catalog";

it("tracks real running time rather than time spent stopped", () => {
  expect(typeof Research.researchProgress).toBe("function");
  const s = new Engine().state;
  s.time = 120;
  s.runningTime = 4;
  expect(
    Research.researchProgress("first-start", s, defaultSetup, false).fraction,
  ).toBe(0.4);
});
it("tells the player which cold-start prerequisite is missing", () => {
  const setup = { ...defaultSetup, ambient: -40, oilGrade: "20W-50" as const };
  const result = Research.researchProgress(
    "cold",
    new Engine(setup).state,
    setup,
    false,
  );
  expect(result.fraction).toBe(0);
  expect(result.label).toContain("0W-20");
});
it("dry research follows actual bearing damage only under the required setup", () => {
  const s = new Engine().state;
  s.cylinders[0].bearing = 0.56;
  expect(
    Research.researchProgress("dry", s, { ...defaultSetup, oil: 0 }, false)
      .fraction,
  ).toBeCloseTo(0.5);
  expect(
    Research.researchProgress("dry", s, defaultSetup, false).fraction,
  ).toBe(0);
});
it("earned research stays complete after rebuilding the engine", () => {
  expect(
    Research.researchProgress("dry", new Engine().state, defaultSetup, true),
  ).toEqual({ fraction: 1, label: "Выполнено" });
});
