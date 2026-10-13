import { expect, it } from "vitest";
import { History } from "../src/core/history";
import { Engine } from "../src/simulation/engine";
import { validateSave, freshSave } from "../src/persistence/save";
import { evaluateChallenges } from "../src/game/progression";
it("history is bounded and detached from live state", () => {
  const h = new History(10, 20);
  const e = new Engine();
  for (let i = 0; i < 400; i++) {
    e.step(0.05);
    h.record(e.state);
  }
  expect(h.frames.length).toBeLessThanOrEqual(201);
  const frame = h.at(0);
  e.state.rpm = 9999;
  expect(frame.rpm).not.toBe(9999);
  expect(h.frames.at(-1)!.time - h.frames[0].time).toBeLessThanOrEqual(10.1);
});
it("save rejects invalid and unknown part data", () => {
  const s = freshSave();
  expect(validateSave(s)).toBeTruthy();
  s.setup.oil = -1;
  expect(validateSave(s)).toBeNull();
  s.setup.oil = 4;
  s.setup.parts.rods = "hacked";
  expect(validateSave(s)).toBeNull();
  expect(validateSave({ version: 99 })).toBeNull();
});
it("freely selected parts survive save validation without unlock records", () => {
  const save = freshSave();
  save.setup.parts.rods = "forged-rods";
  expect(validateSave(save)?.setup.parts.rods).toBe("forged-rods");
});
it("rewards are granted once", () => {
  const s = freshSave();
  s.setup.oil = 0;
  const e = new Engine(s.setup);
  e.forceFailure("bearing");
  const first = evaluateChallenges(e.state, s);
  const points = s.progress.points;
  expect(first.length).toBeGreaterThan(0);
  expect(evaluateChallenges(e.state, s)).toHaveLength(0);
  expect(s.progress.points).toBe(points);
});
it("replay always captures the exact failure even between sample intervals", () => {
  const e = new Engine(),
    h = new History();
  h.record(e.state);
  e.step(0.008);
  e.forceFailure("rod");
  h.record(e.state, true);
  expect(h.at(1).failure?.type).toBe("rod");
});
it("OFF time does not count toward running-duration research", () => {
  const save = freshSave(),
    e = new Engine();
  for (let i = 0; i < 61 * 120; i++) e.step(1 / 120);
  e.ignition = true;
  e.starter = true;
  for (let i = 0; i < 2 * 120; i++) e.step(1 / 120);
  expect(e.state.status).toBe("RUNNING");
  expect(evaluateChallenges(e.state, save)).not.toContain("first-start");
  expect(save.progress.completed).not.toContain("steady");
  for (let i = 0; i < 11 * 120; i++) e.step(1 / 120);
  expect(evaluateChallenges(e.state, save)).toContain("first-start");
  expect(save.progress.completed).not.toContain("steady");
  for (let i = 0; i < 50 * 120; i++) e.step(1 / 120);
  expect(evaluateChallenges(e.state, save)).toContain("steady");
});
