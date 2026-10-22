import { describe, expect, it } from "vitest";
import type { EngineId, Setup } from "../src/core/types";
import { engineSetup } from "../src/data/engines";
import { gearboxTunes, resolveTunePatch, tunes } from "../src/data/tuning";
import { resolveExperimentPatch } from "../src/game/experiments";
import { Engine } from "../src/simulation/engine";
import { LabUI } from "../src/ui/lab-ui";

const engineIds: EngineId[] = ["i4-turbo", "bmw-s85", "audi-ea837"];

// Only DOM storage is substituted; syncSetup and preset resolution stay real.
class DisplayNode {
  dataset: { value?: string } = {};
  attributes = new Map<string, string>();
  classes = new Set<string>();
  classList = {
    toggle: (name: string, active: boolean) => {
      if (active) this.classes.add(name);
      else this.classes.delete(name);
    },
  };
  value = "";
  textContent = "";
  innerHTML = "";
  hidden = false;
  disabled = false;
  closest() {
    return this;
  }
  querySelector() {
    return this;
  }
  setAttribute(name: string, value: string) {
    this.attributes.set(name, value);
  }
}

function displayFixture() {
  const buttons = new Map<string, DisplayNode[]>();
  for (const [action, catalog] of [
    ["tune", tunes],
    ["gearbox-tune", gearboxTunes],
  ] as const) {
    buttons.set(
      action,
      Object.keys(catalog).map((id) => {
        const button = new DisplayNode();
        button.dataset.value = id;
        return button;
      }),
    );
  }
  const nodes = new Map<string, DisplayNode>();
  const ui: LabUI = Object.assign(Object.create(LabUI.prototype), {
    selectedCylinder: 0,
    root: {
      querySelectorAll(selector: string) {
        return (
          buttons.get(
            selector.match(/^\[data-action="([^"]+)"\]$/)?.[1] ?? "",
          ) ?? []
        );
      },
      querySelector(selector: string) {
        const match = selector.match(
          /^\[data-action="([^"]+)"\]\[data-value="([^"]+)"\]$/,
        );
        return match
          ? (buttons.get(match[1])?.find((b) => b.dataset.value === match[2]) ??
              null)
          : null;
      },
    },
    el(id: string) {
      if (!nodes.has(id)) nodes.set(id, new DisplayNode());
      return nodes.get(id)!;
    },
  });
  return { ui, buttons };
}

describe("sandbox tuning regression coverage", () => {
  it.each([
    ["sport", 7200],
    ["track", 8200],
    ["drag", 9500],
  ] as const)(
    "installs the I4 %s tune at its advertised %i RPM",
    (id, limiter) => {
      const engine = new Engine(engineSetup("i4-turbo"));
      engine.configure(resolveTunePatch(tunes[id].patch, "i4-turbo"));
      expect(engine.setup.limiter).toBe(limiter);
    },
  );

  it("keeps the I4 track experiment's explicit 8200 RPM limiter", () => {
    expect(resolveExperimentPatch("trackBuild", "i4-turbo").limiter).toBe(8200);
  });

  it.each(engineIds)(
    "preserves deliberate experiment damage inputs on %s",
    (engineId) => {
      expect(resolveExperimentPatch("cold", engineId).oilGrade).toBe("20W-50");
      expect(
        resolveExperimentPatch("torqueAbuse", engineId).gearboxRating,
      ).toBe(320);
      expect(resolveExperimentPatch("overrev", engineId).limiter).toBe(0);
      const abuse: Partial<Setup> = {
        oil: 11,
        oilGrade: "0W-20",
        gearboxRating: 250,
        clutchRating: 350,
        limiter: 11000,
      };
      expect(resolveTunePatch(abuse, engineId, "experiment")).toEqual(abuse);
    },
  );

  it.each([
    ["bmw-s85", 8250, 0, 650, 750],
    ["audi-ea837", 7000, 0.8, 550, 650],
  ] as const)(
    "keeps ordinary %s tunes compatible with installed hardware",
    (engineId, limiter, boost, gearboxRating, clutchRating) => {
      const tune = resolveTunePatch(tunes.drag.patch, engineId);
      expect(tune.limiter).toBe(limiter);
      expect(tune.boost).toBe(boost);
      expect(tune.parts?.turbo).toBe("stock");
      expect(
        resolveTunePatch(gearboxTunes.stock.patch, engineId),
      ).toMatchObject({ gearboxRating, clutchRating });
      const experiment = resolveExperimentPatch("torqueAbuse", engineId);
      expect(experiment.boost).toBe(boost);
      expect(experiment.parts?.turbo).toBe("stock");
      expect(resolveExperimentPatch("oilTurbo", engineId).turboOilLeak).toBe(0);
    },
  );

  it("keeps arbitrary I4 boost and does not mutate its tune patch", () => {
    const patch: Partial<Setup> = {
      boost: 100,
      limiter: 11000,
      parts: { ...engineSetup("i4-turbo").parts, turbo: "race-turbo" },
    };
    const before = structuredClone(patch);
    expect(resolveTunePatch(patch, "i4-turbo").boost).toBe(100);
    expect(patch).toEqual(before);
  });

  it.each(engineIds)(
    "shows the applied engine and gearbox presets as selected on %s",
    (engineId) => {
      const { ui, buttons } = displayFixture();
      const engine = new Engine(engineSetup(engineId));
      engine.configure(resolveTunePatch(tunes.track.patch, engineId));
      engine.configure(resolveTunePatch(gearboxTunes.stock.patch, engineId));
      ui.syncSetup(engine.setup);
      for (const [action, id] of [
        ["tune", "track"],
        ["gearbox-tune", "stock"],
      ]) {
        const button = buttons
          .get(action)!
          .find((node) => node.dataset.value === id)!;
        expect(button.attributes.get("aria-pressed"), `${action} ${id}`).toBe(
          "true",
        );
        expect(button.classes.has("active"), `${action} ${id}`).toBe(true);
      }
    },
  );
});
