import { expect, it } from "vitest";
import { boundedInput } from "../src/ui/numeric-controls";
import { diagnoseCylinder } from "../src/ui/diagnosis";
import { Engine } from "../src/simulation/engine";
it("precise controls constrain and quantize values without poisoning the setup", () => {
  expect(boundedInput("3.8", 0, 3, 0.1, 0.6)).toBe(3);
  expect(boundedInput("bad", 0, 8, 0.1, 4.5)).toBe(4.5);
  expect(boundedInput("", 0, 8, 0.1, 4.5)).toBe(4.5);
  expect(boundedInput("7131", 3000, 12000, 250, 7000)).toBe(7250);
});
it("cylinder diagnostics identify lubrication loss and a concrete remedy", () => {
  const e = new Engine();
  e.state.status = "RUNNING";
  e.state.cylinders[0].lubrication = 0;
  e.state.cylinders[0].bearing = 0.4;
  const d = diagnoseCylinder(e.state, 0);
  expect(d.level).toBe("danger");
  expect(d.title).toContain("Смазка");
  expect(d.advice).toContain("масл");
});
it("healthy idle diagnosis does not report damage", () => {
  const e = new Engine();
  e.state.cylinders[0].lubrication = 1;
  expect(diagnoseCylinder(e.state, 0).level).toBe("good");
});
it("keeps a cylinder fault visible after another cylinder reports a fault", () => {
  const e = new Engine();
  const valve = {
    type: "valve" as const,
    time: 1,
    cylinder: 0,
    rpm: 9000,
    cause: "test",
    chain: [],
  };
  const piston = {
    type: "piston" as const,
    time: 2,
    cylinder: 2,
    rpm: 5000,
    cause: "test",
    chain: [],
  };
  e.state.faults = [valve, piston];
  e.state.failure = piston;
  const d = diagnoseCylinder(e.state, 0);
  expect(d.level).toBe("danger");
  expect(d.title.toLowerCase()).toContain("клапан");
});
