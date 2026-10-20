import { afterEach, describe, expect, it, vi } from "vitest";
import { Lab } from "../src/game/lab";
import { Engine } from "../src/simulation/engine";
import { History } from "../src/core/history";
import { EngineAudio } from "../src/audio/engine-audio";
import { defaultSetup } from "../src/data/catalog";
import { resolveTunePatch } from "../src/data/tuning";
import { freshSave, validateSave, withChangedSetupFields } from "../src/persistence/save";
import type { EngineId, SaveData, Setup } from "../src/core/types";
import {
  engineDefaults,
  engineSaveFile,
  saveFile,
  v1Defaults,
  v1SaveFixtures,
} from "./helpers/save-v1-fixtures";

const validateOf = (file: unknown) => validateSave(file);

// Only presentation is a sink: the coordinator, the simulation and the record
// are real, so these cases exercise the actual apply point.
vi.mock("../src/ui/lab-ui", () => ({
  LabUI: class {
    syncSetup() {}
    setThrottle() {}
    setGasHeld() {}
    setPedalHeld() {}
    resetGraph() {}
    toast() {}
    el() {
      return new EventTarget();
    }
  },
}));
vi.mock("../src/graphics/scene", () => ({
  LabScene: class {
    preset() {}
    selectCylinder() {}
  },
}));

/** A coordinator over a record that carries values above the engine's bounds. */
function labFixture(setup: Partial<Setup>) {
  const record = { ...structuredClone(defaultSetup), ...structuredClone(setup) } as Setup;
  const lab = Object.assign(Object.create(Lab.prototype), {
    save: { ...freshSave(), setup: record } as unknown as SaveData,
    engine: new Engine({
      ...record,
      ...resolveTunePatch(
        record,
        (record.engineId ?? "i4-turbo") as EngineId,
      ),
    } as Setup),
    history: new History(),
    audio: new EngineAudio(),
    scene: {
      update: vi.fn(),
      setView: vi.fn(),
      setExploded: vi.fn(),
      preset: vi.fn(),
      selectCylinder: vi.fn(),
      model: { view: "Normal", exploded: false },
    },
    ui: {
      syncSetup: vi.fn(),
      toast: vi.fn(),
      el: () => new EventTarget(),
      // the drawer hands over the raw entry; the policy bounds it
      readSetup: (key: string) => ({
        [key]: (record as unknown as Record<string, unknown>)[key],
      }),
    },
    replay: false,
  });
  return lab;
}
afterEach(() => vi.unstubAllGlobals());

describe("SaveData v1 compatibility", () => {
  it("answers every fixture the way the contract says", () => {
    for (const fixture of v1SaveFixtures) {
      const loaded = validateOf(fixture.file);
      if (fixture.expect === "rejected") {
        expect(loaded, fixture.name).toBeNull();
        continue;
      }
      expect(loaded, fixture.name).not.toBeNull();
      for (const [key, value] of Object.entries(fixture.stored ?? {}))
        expect(
          (loaded!.setup as unknown as Record<string, unknown>)[key],
          `${fixture.name}: ${key}`,
        ).toEqual(value);
    }
  });

  it("keeps the per-engine defaults exactly as they are", () => {
    for (const expected of v1Defaults) {
      const loaded = validateOf(engineSaveFile(expected.engineId));
      expect(loaded, expected.engineId).not.toBeNull();
      expect(loaded!.setup.oil, expected.engineId).toBe(expected.oil);
      expect(loaded!.setup.limiter, expected.engineId).toBe(expected.limiter);
    }
  });

  it("does not rewrite a stored value that is out of the engine's own range", () => {
    // The engine's capacity and redline are the physical truth; the file keeps
    // what the player set. Loading must not bring the stored value down.
    const loaded = validateOf(
      saveFile({ engineId: "bmw-s85", oil: 12, limiter: 10000 }),
    );
    expect(loaded).not.toBeNull();
    expect(loaded!.setup.oil).toBe(12);
    expect(loaded!.setup.limiter).toBe(10000);
  });

  it("does not mutate a stored value the user did not edit", () => {
    // The policy is enforced where a value is applied to the engine. The record
    // keeps every other stored value, so the enforcement never rewrites one.
    const stored = saveFile({
      engineId: "bmw-s85",
      oil: 12,
      limiter: 10000,
    }).setup;
    const record = withChangedSetupFields(
      stored,
      { limiter: 8000 },
      ["limiter"],
    );

    expect(record.limiter).toBe(8000);
    expect(record.oil).toBe(12);
    expect(record.engineId).toBe("bmw-s85");
  });

  it("records the value the user set, not the value the engine runs", () => {
    // The clamp is a runtime ceiling, not a data migration: a limiter of 10 000
    // on the S85 is stored as 10 000, and the engine runs it at 8 250.
    const stored = saveFile({ engineId: "bmw-s85", oil: 12 }).setup;
    const record = withChangedSetupFields(
      stored,
      { limiter: 10000 },
      ["limiter"],
    );

    expect(record.limiter).toBe(10000);
    expect(record.oil).toBe(12);
  });

  it("leaves the record untouched when the field did not change", () => {
    const stored = saveFile({ engineId: "bmw-s85", oil: 12 }).setup;
    const applied = resolveTunePatch({ limiter: 8000 }, "bmw-s85");
    const record = withChangedSetupFields(stored, applied, []);

    expect(record).toEqual(stored);
  });
});

/** The engine's own defaults carry the capacity and the redline. */
describe("the engine's own bounds", () => {
  it("are the spec capacity and the redline", () => {
    expect(engineDefaults("i4-turbo").oil).toBe(4.5);
    expect(engineDefaults("bmw-s85").oil).toBe(9.3);
    expect(engineDefaults("audi-ea837").oil).toBe(8.1);
    expect(engineDefaults("bmw-s85").limiter).toBe(8250);
  });
});

describe("the apply point", () => {
  it("bounds what the engine is given, and keeps every stored value the user did not edit", () => {
    // The record carries 12 L and a 10 000 rpm limiter on the S85 - both
    // inside the v1 range, both above the engine's own bounds.
    const lab = labFixture({
      engineId: "bmw-s85",
      oil: 12,
      limiter: 10000,
    } as Partial<Setup>);

    // the engine holds the resolved build
    expect(lab.engine.setup.oil).toBe(9.3);
    expect(lab.engine.setup.limiter).toBe(8250);
    // the record keeps what the file carried
    expect(lab.save.setup.oil).toBe(12);
    expect(lab.save.setup.limiter).toBe(10000);

    // the user edits one field
    lab.action("setup", "limiter");
    // the engine takes the policy's bound for it
    expect(lab.engine.setup.limiter).toBe(8250);
    // the file keeps what the user typed - the clamp is a runtime ceiling, not
    // a data migration - and the field the user did not touch is not rewritten
    expect(lab.save.setup.limiter).toBe(10000);
    expect(lab.save.setup.oil).toBe(12);
  });

  it("does not let the engine hold a limiter past the engine's redline", () => {
    const lab = labFixture({ engineId: "bmw-s85", limiter: 10000 } as Partial<
      Setup
    >);
    expect(lab.engine.setup.limiter).toBe(8250);
  });
});
