import { Engine } from "../src/simulation/engine.ts";
import { defaultSetup } from "../src/data/catalog";
import { writeFileSync } from "node:fs";
const advance = (e: Engine, t: number) => {
  for (let i = 0; i < t * 120; i++) e.step(1 / 120);
};
const read = (e: Engine) => ({
  time: +e.state.time.toFixed(1),
  status: e.state.status,
  rpm: Math.round(e.state.rpm),
  speed: +e.state.speedKph.toFixed(1),
  coolant: +e.state.coolantTemp.toFixed(1),
  head: +e.state.headTemp.toFixed(1),
  oil: +e.state.oilTemp.toFixed(1),
  radiator: +(e.state.radiatorTemp ?? 0).toFixed(1),
  pressure: +e.state.oilPressure.toFixed(2),
  map: +(e.state.manifoldPressureKpa ?? 101).toFixed(1),
  thermostat: +(e.state.thermostatOpen ?? 0).toFixed(2),
  fan: +e.state.fanSpeed.toFixed(2),
  cut: e.state.fuelCut,
  warnings: e.state.warnings,
  failure: e.state.failure?.type,
});
const e = new Engine();
e.ignition = e.starter = true;
advance(e, 2);
e.starter = false;
const samples: Record<string, ReturnType<typeof read>> = { startup: read(e) };
for (const seconds of [30, 120, 300, 600]) {
  advance(e, seconds - e.state.time);
  samples["idle" + seconds] = read(e);
}
e.setGear(1);
advance(e, 0.5);
e.throttle = 0.5;
advance(e, 6);
samples.first = read(e);
e.setGear(2);
advance(e, 1);
samples.second = read(e);
advance(e, 3);
e.throttle = 0;
advance(e, 0.4);
samples.overrun = read(e);
const warm = new Engine({ ...defaultSetup, ambient: 90 });
warm.ignition = warm.starter = true;
advance(warm, 2);
warm.starter = false;
advance(warm, 5);
samples.warm = read(warm);
const cold = new Engine({ ...defaultSetup, ambient: -40, oilGrade: "20W-50" });
cold.ignition = true;
for (let i = 0; i < 8 && cold.state.status !== "RUNNING"; i++) {
  cold.starter = true;
  advance(cold, 5);
  cold.starter = false;
  advance(cold, 2);
}
samples.cold = read(cold);
writeFileSync(
  "artifacts/powertrain-behavior.json",
  JSON.stringify(samples, null, 2),
);
console.table(samples);
if (
  samples.startup.status !== "RUNNING" ||
  samples.idle600.status !== "RUNNING" ||
  samples.idle600.coolant < 80 ||
  samples.idle600.coolant > 108 ||
  samples.warm.rpm > 1000 ||
  samples.cold.status !== "RUNNING" ||
  !samples.overrun.cut
)
  throw new Error("Powertrain review failed");
