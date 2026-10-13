import { Engine } from "../src/simulation/engine";
import { defaultSetup } from "../src/data/catalog";
import type { Setup } from "../src/core/types";
const cases: {
  name: string;
  patch: Partial<Setup>;
  duration: number;
  throttle: number;
}[] = [
  { name: "NORMAL", patch: {}, duration: 180, throttle: 0.6 },
  { name: "NO OIL", patch: { oil: 0 }, duration: 60, throttle: 0.8 },
  { name: "NO COOLANT", patch: { coolant: 0 }, duration: 240, throttle: 0.8 },
  {
    name: "NO LIMITER",
    patch: { limiter: 0, load: 0 },
    duration: 60,
    throttle: 1,
  },
  { name: "MAX BOOST", patch: { boost: 3 }, duration: 60, throttle: 1 },
  {
    name: "ARCTIC THICK",
    patch: { ambient: -40, oilGrade: "20W-50" },
    duration: 15,
    throttle: 0.6,
  },
  {
    name: "ARCTIC THIN",
    patch: { ambient: -40, oilGrade: "0W-20" },
    duration: 15,
    throttle: 0.6,
  },
];
const results = cases.map((c) => {
  const e = new Engine({ ...structuredClone(defaultSetup), ...c.patch });
  e.ignition = true;
  e.starter = true;
  let peakHead = e.state.headTemp;
  for (let i = 0; i < c.duration * 120; i++) {
    if (e.state.status === "RUNNING") {
      e.starter = false;
      e.throttle = c.throttle;
    }
    e.step(1 / 120);
    peakHead = Math.max(peakHead, e.state.headTemp);
  }
  const s = e.state;
  return {
    case: c.name,
    status: s.status,
    rpm: Math.round(s.rpm),
    peakRPM: Math.round(s.peakRpm),
    oil: s.oilPressure.toFixed(2),
    head: peakHead.toFixed(1),
    stress: s.peakStress.toFixed(2),
    bearing: s.cylinders[0].bearing.toFixed(2),
    failure: s.failure?.type ?? "—",
  };
});
console.table(results);
if (
  results[0].status !== "RUNNING" ||
  results[1].failure !== "bearing" ||
  Number(results[2].head) < 130 ||
  results[3].peakRPM < 9500 ||
  Number(results[4].stress) <= Number(results[0].stress) ||
  results[5].status === "RUNNING" ||
  results[6].status !== "RUNNING"
)
  throw new Error("Simulation acceptance failed");
console.log("All seven scenario checks passed.");
