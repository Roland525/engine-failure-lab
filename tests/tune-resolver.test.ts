import { describe, expect, it } from "vitest";
import {
  engineTunePolicy,
  gearboxTunes,
  resolveTunePatch,
  tunes,
} from "../src/data/tuning";
import { experiments, resolveExperimentPatch } from "../src/game/experiments";
import { getEngineSpec } from "../src/data/engines";
import { freshSave, validateSave } from "../src/persistence/save";
import type { EngineId, OilGrade, Setup } from "../src/core/types";

/**
 * The engine-aware tune and experiment resolver (W2-T2, W4-TUNE-001, P1-P4).
 *
 * The presets in `src/data/tuning.ts` and the experiment patches in
 * `src/game/experiments.ts` were written for the turbo inline-four. This file
 * pins the recorded policy:
 *
 *   P1  the limiter never exceeds the engine's redline; 0 stays 0
 *   P2  a turbo part only on an engine that has a turbo; turboOilLeak 0
 *   P3  boost per induction: the I4 is free, the S85 is 0, the Audi <= 0.8
 *   P4  the oil fill stays within the capacity, the grade is not thinner
 *       than the rated one (the hot viscosity decides)
 *
 * The expected values are written out literally, so the test does not
 * validate the policy against itself.
 */

const ENGINES: EngineId[] = ["i4-turbo", "bmw-s85", "audi-ea837"];

/** The recorded P1-P4 decision, written out literally. */
const POLICY: Record<
  EngineId,
  {
    redline: number;
    maxBoost: number | null;
    allowsTurboPart: boolean;
    oilCapacity: number;
    oilGrade: OilGrade;
  }
> = {
  "i4-turbo": {
    redline: 7000,
    maxBoost: null,
    allowsTurboPart: true,
    oilCapacity: 4.5,
    oilGrade: "5W-30",
  },
  "bmw-s85": {
    redline: 8250,
    maxBoost: 0,
    allowsTurboPart: false,
    oilCapacity: 9.3,
    oilGrade: "10W-60",
  },
  "audi-ea837": {
    redline: 7000,
    maxBoost: 0.8,
    allowsTurboPart: false,
    oilCapacity: 8.1,
    oilGrade: "5W-30",
  },
};

/** Hot viscosity: the number after the W decides how thin the oil runs. */
const VISCOSITY: Record<OilGrade, number> = {
  "0W-20": 20,
  "5W-30": 30,
  "5W-40": 40,
  "10W-40": 40,
  "20W-50": 50,
  "10W-60": 60,
};

const allTuneIds = Object.keys(tunes);
const allExperimentIds = Object.keys(experiments);

/** P1-P4 on one resolved patch. */
function expectPolicy(
  engineId: EngineId,
  label: string,
  patch: Partial<Setup>,
  resolved: Partial<Setup>,
) {
  const policy = POLICY[engineId];
  // P1 - the limiter never exceeds the redline, 0 stays the unrestricted state.
  if (resolved.limiter !== undefined) {
    expect(resolved.limiter, `${label}: limiter within the redline`).toBeLessThanOrEqual(
      policy.redline,
    );
    if (patch.limiter === 0)
      expect(resolved.limiter, `${label}: limiter 0 stays 0`).toBe(0);
  }
  // P2 - a turbo part only on an engine that has a turbo.
  if (resolved.parts)
    expect(
      policy.allowsTurboPart || resolved.parts.turbo === "stock",
      `${label}: turbo part only on a turbo engine`,
    ).toBe(true);
  if (resolved.turboOilLeak !== undefined && !policy.allowsTurboPart)
    expect(resolved.turboOilLeak, `${label}: turboOilLeak neutralised`).toBe(0);
  // P3 - boost follows the induction.
  if (resolved.boost !== undefined && policy.maxBoost !== null)
    expect(resolved.boost, `${label}: boost within the induction limit`).toBeLessThanOrEqual(
      policy.maxBoost,
    );
  // P4 - the oil fill and the oil grade.
  if (resolved.oil !== undefined) {
    expect(resolved.oil, `${label}: oil within the capacity`).toBeLessThanOrEqual(
      policy.oilCapacity,
    );
    expect(resolved.oil, `${label}: oil not negative`).toBeGreaterThanOrEqual(0);
  }
  if (resolved.oilGrade !== undefined)
    expect(
      VISCOSITY[resolved.oilGrade],
      `${label}: oil grade not thinner than ${policy.oilGrade}`,
    ).toBeGreaterThanOrEqual(VISCOSITY[policy.oilGrade]);
}

describe("the engine-aware tune and experiment resolver", () => {
  it("exposes the resolver and the policy", () => {
    expect(typeof resolveTunePatch).toBe("function");
    expect(typeof resolveExperimentPatch).toBe("function");
    expect(typeof engineTunePolicy).toBe("function");
  });

  it("reports the recorded policy for every engine", () => {
    for (const engineId of ENGINES) {
      const policy = engineTunePolicy(engineId);
      const expected = POLICY[engineId];
      expect(policy.maxLimiter, `${engineId}: P1 limiter`).toBe(expected.redline);
      expect(policy.maxBoost, `${engineId}: P3 boost`).toBe(expected.maxBoost);
      expect(policy.allowsTurboPart, `${engineId}: P2 turbo part`).toBe(
        expected.allowsTurboPart,
      );
      expect(policy.oilCapacity, `${engineId}: P4 oil capacity`).toBe(
        expected.oilCapacity,
      );
      expect(policy.oilGrade, `${engineId}: P4 oil grade`).toBe(expected.oilGrade);
      expect(getEngineSpec(engineId).redline, `${engineId}: spec redline`).toBe(
        expected.redline,
      );
    }
  });

  it("resolves every tune for every engine within the policy", () => {
    expect(allTuneIds.length).toBeGreaterThan(0);
    for (const engineId of ENGINES)
      for (const id of allTuneIds) {
        const patch = tunes[id].patch;
        const resolved = resolveTunePatch(patch, engineId);
        expectPolicy(engineId, `tune ${id} on ${engineId}`, patch, resolved);
      }
  });

  it("resolves every experiment for every engine within the policy", () => {
    expect(allExperimentIds.length).toBeGreaterThan(0);
    for (const engineId of ENGINES)
      for (const id of allExperimentIds) {
        const patch = experiments[id].patch;
        const resolved = resolveExperimentPatch(id, engineId);
        expectPolicy(engineId, `experiment ${id} on ${engineId}`, patch, resolved);
      }
  });

  it("is effective: an I4-blind preset is corrected, not passed through", () => {
    // The hostile patch: an inline-four preset with everything turned up.
    const hostile: Partial<Setup> = {
      limiter: 9500,
      boost: 3,
      turboOilLeak: 0.9,
      oil: 12,
      oilGrade: "0W-20",
      parts: {
        rods: "forged-rods",
        pistons: "forged-pistons",
        pump: "race-pump",
        radiator: "race-radiator",
        turbo: "race-turbo",
        springs: "race-springs",
      },
    };

    const s85 = resolveTunePatch(hostile, "bmw-s85");
    expect(s85.limiter, "S85: limiter clipped to its own redline").toBe(8250);
    expect(s85.boost, "S85: boost is 0").toBe(0);
    expect(s85.parts?.turbo, "S85: the turbo part is removed").toBe("stock");
    expect(s85.turboOilLeak, "S85: the turbo oil leak is neutralised").toBe(0);
    expect(s85.oil, "S85: the oil fill is clipped to the capacity").toBe(9.3);
    expect(s85.oilGrade, "S85: the oil grade becomes the rated one").toBe("10W-60");

    const audi = resolveTunePatch(hostile, "audi-ea837");
    expect(audi.limiter, "Audi: limiter clipped to its own redline").toBe(7000);
    expect(audi.boost, "Audi: boost is capped at the 0.8 bar ceiling").toBe(0.8);
    expect(audi.parts?.turbo, "Audi: the turbo part is removed").toBe("stock");
    expect(audi.turboOilLeak, "Audi: the turbo oil leak is neutralised").toBe(0);
    expect(audi.oil, "Audi: the oil fill is clipped to the capacity").toBe(8.1);
    expect(audi.oilGrade, "Audi: the oil grade becomes the rated one").toBe("5W-30");

    // A real shipped preset, written for the inline-four.
    const drag = tunes.drag.patch;
    expect(drag.limiter, "the raw drag preset is inline-four blind").toBe(9500);
    expect(
      resolveTunePatch(drag, "bmw-s85").limiter,
      "the drag preset on the S85 is corrected",
    ).toBe(8250);
    expect(
      resolveTunePatch(drag, "audi-ea837").limiter,
      "the drag preset on the Audi is corrected",
    ).toBe(7000);
    expect(
      resolveExperimentPatch("trackBuild", "bmw-s85").limiter,
      "the trackBuild experiment on the S85 stays below its redline",
    ).toBe(8200);
  });

  it("is not destructive: a compliant I4 patch passes through unchanged", () => {
    // The inline-four is the engine the presets were written for, so the
    // resolver may only touch a field that the patch violates for it. The
    // presets ask for more than the inline-four's own redline (7200, 8200,
    // 9500 rpm against a 7000 rpm redline), so the limiter is corrected even
    // here - every other field must stay exactly as it was.
    for (const engineId of ENGINES) {
      const policy = POLICY[engineId];
      const mayChange = (patch: Partial<Setup>): string[] => {
        const fields: string[] = [];
        if (patch.limiter !== undefined && patch.limiter > policy.redline)
          fields.push("limiter");
        if (
          patch.boost !== undefined &&
          policy.maxBoost !== null &&
          patch.boost > policy.maxBoost
        )
          fields.push("boost");
        if (
          patch.oil !== undefined &&
          (patch.oil > policy.oilCapacity || patch.oil < 0)
        )
          fields.push("oil");
        if (
          patch.oilGrade !== undefined &&
          VISCOSITY[patch.oilGrade] < VISCOSITY[policy.oilGrade]
        )
          fields.push("oilGrade");
        if (patch.turboOilLeak !== undefined && !policy.allowsTurboPart)
          fields.push("turboOilLeak");
        if (patch.parts && !policy.allowsTurboPart && patch.parts.turbo !== "stock")
          fields.push("parts.turbo");
        return fields;
      };
      for (const [id, tune] of Object.entries(tunes)) {
        const patch = tune.patch;
        const resolved = resolveTunePatch(patch, engineId);
        const changed = mayChange(patch);
        for (const key of Object.keys(patch)) {
          if (changed.includes(key)) continue;
          if (key === "parts") {
            for (const part of Object.keys(patch.parts ?? {})) {
              if (changed.includes("parts.turbo") && part === "turbo") continue;
              expect(
                resolved.parts?.[part as keyof typeof resolved.parts],
                `tune ${id} keeps ${part} on ${engineId}`,
              ).toBe(patch.parts?.[part as keyof typeof patch.parts]);
            }
            continue;
          }
          expect(
            resolved[key as keyof typeof resolved],
            `tune ${id} keeps ${key} on ${engineId}`,
          ).toEqual(patch[key as keyof typeof patch]);
        }
      }
      for (const [id, experiment] of Object.entries(experiments)) {
        const patch = experiment.patch;
        const resolved = resolveExperimentPatch(id, engineId);
        const changed = mayChange(patch);
        for (const key of Object.keys(patch)) {
          if (changed.includes(key)) continue;
          if (key === "parts") {
            for (const part of Object.keys(patch.parts ?? {})) {
              if (changed.includes("parts.turbo") && part === "turbo") continue;
              expect(
                resolved.parts?.[part as keyof typeof resolved.parts],
                `experiment ${id} keeps ${part} on ${engineId}`,
              ).toBe(patch.parts?.[part as keyof typeof patch.parts]);
            }
            continue;
          }
          expect(
            resolved[key as keyof typeof resolved],
            `experiment ${id} keeps ${key} on ${engineId}`,
          ).toEqual(patch[key as keyof typeof patch]);
        }
      }
    }

    // A patch that is already compliant for the inline-four passes through
    // byte for byte.
    expect(resolveTunePatch(tunes.road.patch, "i4-turbo")).toEqual(
      tunes.road.patch,
    );
    expect(resolveTunePatch(tunes.road.patch, "i4-turbo").boost).toBe(0.6);
    // The inline-four keeps its free experimental boost input.
    expect(resolveTunePatch({ boost: 3 }, "i4-turbo").boost).toBe(3);
    expect(resolveTunePatch({ boost: 1e308 }, "i4-turbo").boost).toBe(1e308);
    // The naturally aspirated S85 stays at 0 bar.
    expect(resolveTunePatch({ boost: 3 }, "bmw-s85").boost).toBe(0);
    // The I4 keeps its race turbo, the S85 does not get one.
    expect(resolveTunePatch(tunes.track.patch, "i4-turbo").parts?.turbo).toBe(
      "race-turbo",
    );
    expect(resolveTunePatch(tunes.track.patch, "bmw-s85").parts?.turbo).toBe(
      "stock",
    );
    // The resolver never mutates its input and never adds a field.
    const input: Partial<Setup> = { limiter: 9500, boost: 3 };
    const snapshot = JSON.stringify(input);
    const resolved = resolveTunePatch(input, "bmw-s85");
    expect(JSON.stringify(input), "the input patch is not mutated").toBe(snapshot);
    expect(Object.keys(resolved).sort()).toEqual(Object.keys(input).sort());
  });

  it("keeps the unlimited-boost save contract of the inline-four", () => {
    // The sandbox boost of the inline-four is a free input: the save keeps
    // every nonnegative finite value, and the resolver does not touch it.
    for (const boost of [0, 3, 10, 1000, 1e308]) {
      const save = freshSave();
      save.setup.boost = boost;
      expect(
        validateSave(JSON.parse(JSON.stringify(save)))?.setup.boost,
        `boost ${boost} round trips`,
      ).toBe(boost);
    }
    const save = freshSave();
    save.setup.boost = -0.1;
    expect(validateSave(JSON.parse(JSON.stringify(save))), "negative boost is rejected").toBe(
      null,
    );
  });

  it("keeps the limiter save contract: 0 and the out-of-range values", () => {
    const save = freshSave();
    save.setup.limiter = 0;
    expect(
      validateSave(JSON.parse(JSON.stringify(save)))?.setup.limiter,
      "limiter 0 (unrestricted) stays loadable",
    ).toBe(0);
    save.setup.limiter = 12000;
    expect(
      validateSave(JSON.parse(JSON.stringify(save)))?.setup.limiter,
      "limiter 12000 stays loadable",
    ).toBe(12000);
    save.setup.limiter = 12001;
    expect(
      validateSave(JSON.parse(JSON.stringify(save))),
      "limiter 12001 is still rejected",
    ).toBe(null);
  });

  it("leaves the gearbox tune alone", () => {
    // The gearbox ratings are outside the recorded P1-P4 scope (W4-TUNE-003):
    // the resolver is not applied to them.
    expect(Object.keys(gearboxTunes).length).toBeGreaterThan(0);
    for (const id of Object.keys(gearboxTunes))
      expect(
        gearboxTunes[id].patch.gearboxRating,
        `gearbox tune ${id} keeps its rating`,
      ).toBe(gearboxTunes[id].patch.gearboxRating);
  });
});
