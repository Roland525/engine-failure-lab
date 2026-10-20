/**
 * SaveData v1 compatibility fixtures (W4-2).
 *
 * The cases the save contract has to keep working, in a form W5's test file can
 * import and assert against. They live here, next to the contract they pin, so
 * the fixtures are in the repository and not only in a message.
 *
 * The contract these cases describe:
 *
 * - the accepted range is permissive and never narrows: oil 0..8 for the I4 and
 *   0..12 for the S85 and the Audi, limiter 0..12000 with a 3000 lower bound;
 * - a stored value is never rewritten on read: what the file carries is what
 *   the file keeps, even when the engine's own bound is lower;
 * - the policy is enforced where a value is applied to the engine, so the
 *   engine holds the resolved build while the record keeps the player's values.
 */
import type { SaveData, Setup } from "../../src/core/types";
import { defaultSetup } from "../../src/data/catalog";
import { engineSetup } from "../../src/data/engines";
import { freshSave, validateSave } from "../../src/persistence/save";

/** A file as it is written, and what the contract must answer for it. */
export interface SaveV1Fixture {
  name: string;
  /** The file, exactly as it would be on disk. */
  file: unknown;
  /** What `validateSave` must answer. */
  expect: "accepted" | "rejected";
  /** The stored values the case pins, when it is accepted. */
  stored?: Record<string, unknown>;
  /** What the case is about, for the test file's own description. */
  about: string;
}

/** A save file with the given setup, built on the default one. */
export const saveFile = (setup: Partial<Setup> & Record<string, unknown>) => {
  const save = freshSave();
  return {
    ...save,
    setup: { ...structuredClone(defaultSetup), ...structuredClone(setup) },
  } as unknown as SaveData;
};

/**
 * A save file for one engine, built on that engine's own setup.
 *
 * A save written while the S85 or the Audi was selected carries that engine's
 * defaults - its capacity and its redline - not the inline four's.
 */
export const engineSaveFile = (
  engineId: "i4-turbo" | "bmw-s85" | "audi-ea837",
  setup: Partial<Setup> & Record<string, unknown> = {},
) => {
  const save = freshSave();
  return {
    ...save,
    setup: { ...structuredClone(engineSetup(engineId)), ...structuredClone(setup) },
  } as unknown as SaveData;
};

export const v1SaveFixtures: SaveV1Fixture[] = [
  {
    name: "legacy I4 with no engineId and the unrestricted limiter",
    about:
      "A save from before the engine id existed is the inline four, and limiter 0 is the documented unrestricted state - it is not a value above the redline and is not clamped.",
    file: (() => {
      const file = saveFile({ limiter: 0, oil: 8 }) as unknown as Record<
        string,
        unknown
      >;
      delete (file.setup as Record<string, unknown>).engineId;
      return file;
    })(),
    expect: "accepted",
    stored: { limiter: 0, oil: 8 },
  },
  {
    name: "legacy I4 with a fill above the engine's capacity",
    about:
      "8 L is inside the v1 range and above the I4's 4.5 L capacity. The file keeps 8 L; the capacity bounds what the engine is given, not what the file holds.",
    file: saveFile({ oil: 8 }),
    expect: "accepted",
    stored: { oil: 8 },
  },
  {
    name: "S85 with a limiter above the redline",
    about:
      "10 000 is inside the v1 limiter range and above the S85's 8250 redline. The file keeps 10 000.",
    file: engineSaveFile("bmw-s85", { limiter: 10000, oil: 12 }),
    expect: "accepted",
    stored: { engineId: "bmw-s85", limiter: 10000, oil: 12 },
  },
  {
    name: "Audi with a limiter above the redline and a fill above the capacity",
    about:
      "12 000 and 12 L are inside the v1 range and above the Audi's 7000 redline and 8.1 L capacity. The file keeps both.",
    file: engineSaveFile("audi-ea837", { limiter: 12000, oil: 12 }),
    expect: "accepted",
    stored: { engineId: "audi-ea837", limiter: 12000, oil: 12 },
  },
  {
    name: "S85 with the optional fields missing",
    about:
      "A save written before the optional fields existed must still load, with the defaults filled in and the stored values untouched.",
    file: (() => {
      const file = saveFile({ engineId: "bmw-s85" }) as unknown as Record<
        string,
        unknown
      >;
      const setup = file.setup as Record<string, unknown>;
      for (const key of [
        "batteryCharge",
        "spark",
        "ignitionTiming",
        "gasketCondition",
        "pistonCondition",
        "turboOilLeak",
        "coolantLeak",
        "oilLeakRate",
        "gearboxOil",
        "gearCondition",
        "gearboxBearingCondition",
        "synchronizerCondition",
        "damagedGear",
        "gearboxLeak",
        "thermostat",
        "airFilterRestriction",
        "gearboxRating",
        "clutchRating",
        "finalDrive",
        "batteryConnected",
        "alternator",
        "overrunFuel",
      ])
        delete setup[key];
      return file;
    })(),
    expect: "accepted",
    stored: { engineId: "bmw-s85" },
  },
  {
    name: "Audi with the optional fields missing",
    about: "The same for the Audi: the optional fields default, the stored values stay.",
    file: (() => {
      const file = saveFile({ engineId: "audi-ea837" }) as unknown as Record<
        string,
        unknown
      >;
      const setup = file.setup as Record<string, unknown>;
      for (const key of [
        "batteryCharge",
        "spark",
        "ignitionTiming",
        "gasketCondition",
        "pistonCondition",
        "turboOilLeak",
        "coolantLeak",
        "oilLeakRate",
        "gearboxOil",
        "gearCondition",
        "gearboxBearingCondition",
        "synchronizerCondition",
        "damagedGear",
        "gearboxLeak",
        "thermostat",
        "airFilterRestriction",
        "gearboxRating",
        "clutchRating",
        "finalDrive",
      ])
        delete setup[key];
      return file;
    })(),
    expect: "accepted",
    stored: { engineId: "audi-ea837" },
  },
  {
    name: "an unknown key in the file",
    about:
      "The unknown-key policy is forward compatibility: an unknown key is neither rejected nor dropped, it is carried through.",
    file: saveFile({ someFutureField: 7 } as Partial<Setup> &
      Record<string, unknown>),
    expect: "accepted",
    stored: { someFutureField: 7 },
  },
  {
    name: "a fill above the v1 range",
    about: "8.1 L on the I4 is outside the v1 range and is rejected.",
    file: saveFile({ oil: 8.1 }),
    expect: "rejected",
  },
  {
    name: "a fill of 9.3 L on the I4",
    about: "9.3 L is the S85's capacity and the I4's v1 range stops at 8 L.",
    file: saveFile({ oil: 9.3 }),
    expect: "rejected",
  },
  {
    name: "a fill above the v1 range on the S85 and the Audi",
    about: "12.1 L is outside the v1 range for both.",
    file: saveFile({ engineId: "bmw-s85", oil: 12.1 }),
    expect: "rejected",
  },
  {
    name: "a negative fill",
    about: "A negative value is structurally invalid and is rejected.",
    file: saveFile({ oil: -1 }),
    expect: "rejected",
  },
  {
    name: "a limiter under the 3000 lower bound",
    about: "The lower bound is part of the v1 contract and is not relaxed.",
    file: saveFile({ limiter: 2999 }),
    expect: "rejected",
  },
  {
    name: "an unknown engine id",
    about: "An unknown engine is rejected; a missing one means the legacy I4.",
    file: saveFile({ engineId: "unknown" as Setup["engineId"] }),
    expect: "rejected",
  },
  {
    name: "a file that is not a save",
    about: "A file that is not a save at all is rejected - the import is transactional on this.",
    file: { version: 99 },
    expect: "rejected",
  },
  {
    name: "a truncated file",
    about: "A file without a setup is rejected.",
    file: { version: 1, progress: { points: 0, completed: [], unlocked: [] } },
    expect: "rejected",
  },
];

/** The per-engine defaults the contract must not disturb. */
export const v1Defaults = [
  { engineId: "i4-turbo", oil: 4.5, limiter: 7000 },
  { engineId: "bmw-s85", oil: 9.3, limiter: 8250 },
  { engineId: "audi-ea837", oil: 8.1, limiter: 7000 },
] as const;

/** The per-engine build the engine's own defaults produce. */
export const engineDefaults = (engineId: "i4-turbo" | "bmw-s85" | "audi-ea837") =>
  engineSetup(engineId);

/** Validate a fixture file, for the test file's own use. */
export const validateFixture = (fixture: SaveV1Fixture) =>
  validateSave(fixture.file);
