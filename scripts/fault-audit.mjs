import fs from "node:fs/promises";
import { Engine } from "../src/simulation/engine.ts";
import { defaultSetup } from "../src/data/catalog.ts";
import { experiments } from "../src/game/experiments.ts";

const advance = (e, seconds) => {
  for (let i = 0; i < seconds * 120; i++) e.step(1 / 120);
};
const snapshot = (e) => {
  const s = e.state;
  return {
    status: s.status,
    rpm: Math.round(s.rpm),
    speed: +s.speedKph.toFixed(1),
    battery: +(s.batteryCharge ?? 100).toFixed(3),
    volts: +(s.batteryVoltage ?? 0).toFixed(2),
    batteryAmps: +(s.batteryCurrent ?? 0).toFixed(2),
    generatorAmps: +(s.alternatorCurrent ?? 0).toFixed(2),
    oil: +s.oilLevel.toFixed(3),
    pressure: +s.oilPressure.toFixed(2),
    coolant: +(s.coolantLevel ?? 100).toFixed(2),
    head: +s.headTemp.toFixed(1),
    boost: +s.boost.toFixed(2),
    manifold: +(s.manifoldPressureKpa ?? 0).toFixed(1),
    compression: +s.cylinders[0].compression.toFixed(2),
    oilFilm: +(s.cylinders[0].oilFilm ?? 0).toFixed(2),
    boxOil: +(s.transmission?.oilLevel ?? 0).toFixed(3),
    boxBearing: +(s.transmission?.bearing ?? 0).toFixed(3),
    boxFilm: +(s.transmission?.film ?? 0).toFixed(2),
    selectedGear: s.gear,
    boxFaults: s.transmission?.faults,
    faults: s.faults.map((f) => f.damage?.mechanism ?? f.type),
    warnings: s.warnings,
  };
};
const results = {};
for (const [id, experiment] of Object.entries(experiments)) {
  const e = new Engine({
    ...structuredClone(defaultSetup),
    ...experiment.patch,
    load: 0,
  });
  e.ignition = e.starter = true;
  advance(e, 3);
  e.starter = false;
  e.throttle = 0.55;
  const started = snapshot(e);
  advance(e, 12);
  const warm = snapshot(e);
  // A moving, selected second gear distinguishes gearbox faults from engine faults.
  e.setGear(2);
  advance(e, 45);
  results[id] = { name: experiment.name, started, warm, after: snapshot(e) };
}
for (const type of ["bearing", "rod", "piston", "valve", "gasket", "turbo"]) {
  const e = new Engine();
  e.ignition = e.starter = true;
  advance(e, 3);
  e.starter = false;
  e.throttle = 0.55;
  advance(e, 10);
  const before = snapshot(e);
  e.forceFailure(type);
  advance(e, 10);
  const after = snapshot(e);
  e.ignition = false;
  advance(e, 2);
  e.ignition = e.starter = true;
  advance(e, 3);
  results[`failure:${type}`] = { before, after, restart: snapshot(e) };
}
await fs.mkdir("artifacts/fault-audit", { recursive: true });
await fs.writeFile(
  "artifacts/fault-audit/scenarios.json",
  JSON.stringify(results, null, 2),
);
console.table(
  Object.entries(results).map(([id, result]) => {
    const r = result;
    return {
      id,
      ...r.after,
      boxFaults: r.after.boxFaults?.join(","),
      faults: r.after.faults.join(","),
      warnings: r.after.warnings.join(","),
    };
  }),
);
