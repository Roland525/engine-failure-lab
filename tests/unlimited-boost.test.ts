import { expect, it } from "vitest";
import { freshSave, validateSave } from "../src/persistence/save";
import { boundedInput } from "../src/ui/numeric-controls";

it("round trips nonnegative finite sandbox boost above the old three-bar ceiling", () => {
  for (const boost of [0, 3, 10, 1000, 1e308]) {
    const save = freshSave();
    save.setup.boost = boost;
    expect(validateSave(JSON.parse(JSON.stringify(save)))?.setup.boost).toBe(
      boost,
    );
  }
});
it("keeps very large finite entries finite while quantizing ordinary boost", () => {
  expect(boundedInput("1e308", 0, Number.MAX_VALUE, 0.1, 0.8)).toBe(1e308);
  expect(boundedInput("12.36", 0, Number.MAX_VALUE, 0.1, 0.8)).toBe(12.4);
});
it("continues rejecting negative and nonfinite boost", () => {
  for (const boost of [-0.1, NaN, Infinity]) {
    const save = freshSave();
    save.setup.boost = boost;
    expect(validateSave(save)).toBeNull();
  }
});
