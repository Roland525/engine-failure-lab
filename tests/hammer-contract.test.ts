import { describe, expect, it } from "vitest";
import { resolveHammerImpact, validateContact, type HammerContact } from "../src/core/impact";
const contact = (part: HammerContact["part"] = "oil-pan", energy = 30): HammerContact => ({
  part, energy, point: [0, 0, 0], normal: [0, 1, 0], direction: [0, -1, 0],
});
describe("hammer contact and material response", () => {
  it("rejects malformed, outward and excessive energy contacts", () => {
    for (const patch of [ { energy: NaN }, { energy: 151 }, { energy: 0 },
      { normal: [0, 0, 0] }, { point: [Infinity, 0, 0] }, { direction: [0, 1, 0] },
      { part: "__proto__" } ])
      expect(validateContact({ ...contact(), ...patch } as HammerContact)).toBeNull();
  });
  it("normalizes and copies vectors without mutating the input", () => {
    const input = contact(); input.normal = [0, 3, 0];
    const result = validateContact(input)!;
    expect(result.normal).toEqual([0, 1, 0]);
    result.point[0] = 1;
    expect(input.point).toEqual([0, 0, 0]);
    expect(input.normal).toEqual([0, 3, 0]);
  });
  it("dents thin metal but does not crumple a massive casting", () => {
    const thin = resolveHammerImpact(contact(), 1, 0)!;
    const casting = resolveHammerImpact(contact("block"), 1, 0)!;
    expect(thin.scar.kind).toBe("dent");
    expect(thin.scar.depth).toBeGreaterThan(.001);
    expect(casting.scar.kind).toBe("scuff");
    expect(casting.scar.depth).toBe(0);
    expect(casting.damageDelta).toBe(0);
  });
  it("repeated hits damage a local patch, not distant or opposing surfaces", () => {
    const first = resolveHammerImpact(contact(), 1, 0)!;
    const next = resolveHammerImpact(contact(), 2, .1, first.scar)!;
    expect(next.scar.depth).toBeGreaterThan(first.scar.depth);
    expect(next.scar.damage).toBeGreaterThan(first.scar.damage);
    expect(first.scar.hits).toBe(1);
    expect(next.scar.hits).toBe(2);
    const far = { ...contact(), point: [1, 0, 0] as [number, number, number] };
    expect(resolveHammerImpact(far, 3, .2, next.scar)!.scar.hits).toBe(1);
    expect(resolveHammerImpact({ ...contact(), normal: [0, -1, 0], direction: [0, 1, 0] }, 4, .3, next.scar)!.scar.hits).toBe(1);
  });
  it("glancing blows have less plastic work than head-on hits", () => {
    const straight = resolveHammerImpact(contact(), 1, 0)!;
    const glancing = resolveHammerImpact({ ...contact(), direction: [1, -.1, 0] }, 2, 0)!;
    expect(glancing.normalEnergy).toBeLessThan(straight.normalEnergy * .02);
    expect(glancing.scar.depth).toBe(0);
  });
  it("cast covers crack while radiator metal punctures; depth saturates", () => {
    let cover = resolveHammerImpact(contact("valve-cover", 100), 1, 0)!;
    let radiator = resolveHammerImpact(contact("radiator", 30), 1, 0)!;
    for (let i = 2; i < 100; i++) {
      cover = resolveHammerImpact(contact("valve-cover", 100), i, i, cover.scar)!;
      radiator = resolveHammerImpact(contact("radiator", 30), i, i, radiator.scar)!;
    }
    expect(cover.scar.kind).toBe("crack");
    expect(cover.scar.depth).toBe(0);
    expect(radiator.scar.kind).toBe("puncture");
    expect(radiator.scar.depth).toBeLessThanOrEqual(.022);
    expect(radiator.scar.damage).toBeLessThanOrEqual(1);
    expect(radiator.damageDelta).toBe(0);
    expect(cover.sound.frequency).not.toBe(radiator.sound.frequency);
  });
  it("identical input gives identical replay-safe result", () => {
    expect(resolveHammerImpact(contact(), 5, 4)).toEqual(resolveHammerImpact(contact(), 5, 4));
  });
});
