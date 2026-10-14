import { describe, expect, it } from "vitest";
import { Engine } from "../src/simulation/engine";
import { EngineModel } from "../src/graphics/engine-model";
import { History } from "../src/core/history";
import {
  captureFailurePattern,
  failureSeizes,
  failurePattern,
} from "../src/simulation/failure-pattern";
import type { FailureMechanism, FailureType } from "../src/core/types";

function running(seed = 42) {
  const e = new Engine(undefined, seed);
  e.ignition = true;
  e.throttle = 0.4;
  Object.assign(e.state, {
    status: "RUNNING",
    rpm: 5000,
    time: 2,
    tick: 240,
    angle: 1.4,
    oilPressure: 4,
    headTemp: 95,
    blockTemp: 90,
    oilTemp: 85,
    coolantTemp: 90,
    exhaustTemp: 750,
  });
  e.state.cylinders.forEach((c) =>
    Object.assign(c, { temp: 120, knock: 0, lubrication: 0.95, oilFilm: 0.95 }),
  );
  return e;
}
const scenarios: [
  FailureType,
  FailureMechanism,
  Record<string, number>,
  Record<string, number>,
][] = [
  ["valve", "valve-bend", { rpm: 9500 }, {}],
  ["valve", "valve-burn", { exhaustTemp: 1050 }, { temp: 190 }],
  ["valve", "valve-head-break", { rpm: 13500 }, {}],
  ["piston", "piston-fracture", {}, {}],
  ["piston", "piston-ring-land", {}, { knock: 0.6 }],
  ["piston", "piston-scuff", {}, { temp: 235 }],
  ["rod", "rod-fracture", { rpm: 9500 }, {}],
  ["rod", "rod-buckle", {}, { knock: 0.7 }],
  ["bearing", "bearing-wipe", {}, { lubrication: 0.1 }],
  ["bearing", "bearing-fatigue", {}, {}],
  ["gasket", "gasket-blowout", {}, {}],
  ["gasket", "gasket-warp", { headTemp: 170 }, {}],
  ["turbo", "turbo-blade-break", {}, {}],
  ["turbo", "turbo-bearing-rub", { oilPressure: 0.3 }, {}],
];
describe("situational failure patterns", () => {
  it.each(scenarios)(
    "records %s as %s from actual failure conditions",
    (type, mode, state, cylinder) => {
      const e = running();
      Object.assign(e.state, state);
      Object.assign(e.state.cylinders[0], cylinder);
      const profile = captureFailurePattern(e.state, type, 0, e.seed);
      expect(profile.mechanism).toBe(mode);
      expect(Number.isFinite(profile.azimuth)).toBe(true);
      expect(profile.severity).toBeGreaterThanOrEqual(0.5);
      expect(profile.severity).toBeLessThanOrEqual(1.5);
      expect(profile).toEqual(
        captureFailurePattern(structuredClone(e.state), type, 0, e.seed),
      );
    },
  );
  it("captures the contacted valve slot and impact direction", () => {
    const e = running();
    const hit = {
      mesh: 1,
      target: "valve" as const,
      cylinder: 0,
      valve: 1,
      point: [0, 0, 0] as [number, number, number],
      normal: [0, 0, 1] as [number, number, number],
      direction: [-1, 0, 0] as [number, number, number],
      energy: 100,
    };
    const p = captureFailurePattern(e.state, "valve", 0, e.seed, hit);
    expect(p.valve).toBe(1);
    expect(p.azimuth).toBe(Math.PI);
  });
  it("does not seize on a detonation ring-land fracture or a burnt valve", () => {
    for (const type of ["piston", "valve"] as const) {
      const e = running();
      if (type === "piston") e.state.cylinders[0].knock = 0.6;
      else {
        e.state.exhaustTemp = 1050;
        e.state.cylinders[0].temp = 190;
      }
      e.forceFailure(type);
      expect(e.state.seized).toBe(false);
      expect(e.state.status).toBe("RUNNING");
      expect(e.state.cylinders[0].compression).toBeLessThan(0.5);
      expect(e.state.oilLeak).toBe(0);
      for (let i = 0; i < 120; i++) e.step(1 / 120);
      expect(e.state.seized).toBe(false);
      expect(e.state.faults).toHaveLength(1);
    }
  });
  it("records a real secondary catastrophic fault after a recoverable valve burn", () => {
    const e = running();
    e.state.exhaustTemp = 1050;
    e.state.cylinders[0].temp = 190;
    e.forceFailure("valve");
    expect(e.state.failure!.damage!.mechanism).toBe("valve-burn");
    e.state.rpm = 13500;
    e.forceFailure("valve");
    expect(e.state.failure!.damage!.mechanism).toBe("valve-head-break");
    expect(e.state.faults).toHaveLength(2);
    expect(e.state.seized).toBe(true);
    expect(e.state.cylinders[0].piston).toBeLessThan(0.15);
  });
  it("creates a thermal valve burn through a real simulation step", () => {
    const e = running();
    e.configure({ afr: 18 });
    e.state.exhaustTemp = 1050;
    Object.assign(e.state.cylinders[0], { temp: 190, valve: 0.149 });
    e.step(1 / 120);
    expect(e.state.failure?.damage?.mechanism).toBe("valve-burn");
    expect(e.state.seized).toBe(false);
  });
  it("creates a recoverable ring-land fracture through detonation in a real step", () => {
    const e = running();
    e.configure({ boost: 2.4, afr: 18 });
    e.state.boost = 2.4;
    e.state.cylinders[0].piston = 0.149;
    e.step(1 / 120);
    expect(e.state.failure?.damage?.mechanism).toBe("piston-ring-land");
    expect(e.state.seized).toBe(false);
  });
  it("retains two independently struck valves in one cylinder", () => {
    const e = running();
    e.state.cylinders[0].valve = 0.16;
    for (const valve of [0, 1])
      expect(
        e.strike({
          target: "valve",
          mesh: valve,
          valve,
          cylinder: 0,
          point: [0, 0, 0],
          normal: [0, 0, 1],
          direction: [valve ? 1 : -1, 0, 0],
          energy: 100,
        }),
      ).toBe(true);
    expect(e.state.faults.map((f) => f.damage?.valve)).toEqual([0, 1]);
    const model = new EngineModel();
    e.state.time += 1;
    model.update(e.state);
    expect(model.damage.valveStuck(0, 0, e.state)).toBe(true);
    expect(model.damage.valveStuck(0, 1, e.state)).toBe(true);
    expect(model.damage.valveStuck(0, 2, e.state)).toBe(false);
    model.damage.dispose();
    model.impacts.dispose();
  });
  it("keeps captured shape through replay and repair without reading new temperatures", () => {
    const e = running();
    e.state.rpm = 9200;
    e.forceFailure("valve");
    const history = new History();
    history.record(e.state, true);
    const pattern = structuredClone(e.state.failure!.damage);
    e.state.headTemp = 300;
    e.state.angle = 5;
    e.repair();
    expect(e.state.faults).toHaveLength(0);
    expect(history.at(0).failure!.damage).toEqual(pattern);
  });
  it.each(["valve", "piston", "bearing", "gasket", "turbo", "rod"] as const)(
    "preserves legacy %s replay semantics",
    (type) => {
      const f = {
        type,
        cylinder: 0,
        time: 1,
        rpm: 7000,
        cause: "legacy",
        chain: [],
      };
      expect(failurePattern(f).severity).toBe(1);
      expect(failureSeizes(f)).toBe(
        ["rod", "bearing", "piston"].includes(type),
      );
    },
  );
  it("changes valve direction/slot between contexts while keeping identical frames exact", () => {
    const patterns = new Set<string>();
    for (let i = 0; i < 8; i++) {
      const e = running(42 + i);
      e.state.angle = i * 0.9;
      e.state.rpm = 9000 + i * 100;
      patterns.add(
        JSON.stringify(captureFailurePattern(e.state, "valve", 0, e.seed)),
      );
    }
    expect(patterns.size).toBe(8);
  });
});

describe("variant geometry and restoration", () => {
  it.each(scenarios)(
    "renders finite %s / %s geometry and restores it",
    (type, mode, state, cylinder) => {
      const e = running();
      Object.assign(e.state, state);
      Object.assign(e.state.cylinders[0], cylinder);
      const model = new EngineModel();
      const original = Array.from(
        model.pistons[0].geometry.attributes.position.array,
      );
      const damage = captureFailurePattern(e.state, type, 0, e.seed);
      const f = {
        type,
        cylinder: 0,
        time: 2,
        rpm: e.state.rpm,
        angle: e.state.angle,
        cause: "test",
        chain: [],
        damage,
      };
      e.state.faults = [f];
      e.state.failure = f;
      e.state.seized = failureSeizes(f);
      e.state.time = 3;
      model.update(e.state);
      const event = model.damage.group
        .parent!.getObjectsByProperty(
          "name",
          "Retained authored component damage",
        )
        .find((o) => o.userData.mechanism === mode);
      expect(event).toBeDefined();
      model.group.traverse((o) => {
        const g = (o as any).geometry;
        if (g?.attributes.position)
          expect(
            Array.from(g.attributes.position.array).every(Number.isFinite),
          ).toBe(true);
      });
      const positions = Array.from(
        model.valves[damage.valve].geometry.attributes.position.array,
      );
      model.update(structuredClone(e.state));
      expect(
        Array.from(
          model.valves[damage.valve].geometry.attributes.position.array,
        ),
      ).toEqual(positions);
      e.repair();
      model.update(e.state);
      expect(
        Array.from(model.pistons[0].geometry.attributes.position.array),
      ).toEqual(original);
      model.damage.dispose();
      model.impacts.dispose();
    },
  );
});
