import type { EngineState } from "../core/types";
import { lowOilPressure } from "../core/engine-readings";
import { getEngineSpec } from "../data/engines";

/** The boost gauge covers -1..3 bar. */
export const boostGaugeMaximum = 3;

/**
 * Display policy for the boost reading.
 *
 * A naturally aspirated engine has no boost at all, so the reading is hidden
 * rather than shown as a meaningless zero. The inline-four's boost is a free
 * experimental input - the save contract allows any value, including 1e308 -
 * so the reading is bounded by the gauge instead of being printed in
 * exponential notation ("1e+308" is not a reading).
 */
export function boostReadout(
  value: number,
  induction: "turbo" | "natural" | "supercharger",
) {
  if (induction === "natural") return "";
  if (!Number.isFinite(value)) return "—";
  if (value > boostGaugeMaximum) return `≥${boostGaugeMaximum.toFixed(1)}`;
  return value.toFixed(1);
}

const scales = [
  {
    id: "oil-pressure",
    label: "Давление масла",
    unit: "bar",
    min: 0,
    max: 7,
    marks: [0, 1, 3, 5, 7],
    red: 0.6,
    low: true,
  },
  {
    id: "coolant-temp",
    label: "Охлаждение",
    unit: "°C",
    min: 40,
    max: 130,
    marks: [40, 60, 90, 110, 130],
    red: 112,
  },
  {
    id: "oil-temp",
    label: "Темп. масла",
    unit: "°C",
    min: 40,
    max: 150,
    marks: [40, 60, 90, 120, 150],
    red: 130,
  },
  {
    id: "battery-voltage",
    label: "Аккумулятор",
    unit: "V",
    min: 8,
    max: 16,
    marks: [8, 10, 12, 14, 16],
    red: 11,
    low: true,
  },
  {
    id: "manifold-reading",
    label: "Наддув",
    unit: "bar",
    min: -1,
    max: 3,
    marks: [-1, 0, 1, 2, 3],
    red: 2,
  },
];
const angle = (v: number, min: number, max: number) =>
  -120 + 240 * Math.max(0, Math.min(1, (v - min) / (max - min)));
let shown: number[] | undefined,
  previousTime = -Infinity;
export function auxiliaryInstruments() {
  return scales
    .map((s) => {
      const marks = Array.from({ length: 25 }, (_, i) => {
        const value = s.min + ((s.max - s.min) * i) / 24,
          a = (angle(value, s.min, s.max) * Math.PI) / 180;
        const r = i % 3 === 0 ? 37 : 40;
        return `<line x1="${50 + r * Math.sin(a)}" y1="${50 - r * Math.cos(a)}" x2="${50 + 44 * Math.sin(a)}" y2="${50 - 44 * Math.cos(a)}" stroke="${s.low ? (value < s.red ? "#ed6c51" : "#c8cec8") : value > s.red ? "#ed6c51" : "#c8cec8"}" stroke-width="${i % 3 === 0 ? 1.3 : 0.6}"/>`;
      }).join("");
      const numbers = s.marks
        .map((v) => {
          const a = (angle(v, s.min, s.max) * Math.PI) / 180;
          return `<text x="${50 + 29 * Math.sin(a)}" y="${52 - 29 * Math.cos(a)}">${v}</text>`;
        })
        .join("");
      return `<div class="aux-gauge" data-gauge="${s.id}" role="meter" aria-label="${s.label}" aria-valuemin="${s.min}" aria-valuemax="${s.max}"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="48" class="aux-bezel"/><circle cx="50" cy="50" r="45" class="aux-face"/>${marks}${numbers}<text x="50" y="34" class="aux-unit">${s.unit}</text><g id="${s.id}-needle" transform="rotate(-120 50 50)"><path d="M48 60 L49 12 L51 12 L52 60 Z" fill="#f79257"/><circle cx="50" cy="50" r="4" fill="#abb4b2"/><circle cx="50" cy="50" r="2" fill="#252a2a"/></g></svg><strong id="${s.id}">—</strong><span>${s.label}</span>${s.id === "battery-voltage" ? '<small id="battery-flow" class="battery-flow"></small>' : ""}</div>`;
    })
    .join("");
}

export function updateAuxiliaryInstruments(s: EngineState) {
  const values = [
    s.oilPressure,
    s.coolantTemp,
    s.oilTemp,
    s.batteryVoltage ?? 12.6,
    ((s.manifoldPressureKpa ?? 101) - 101) / 100,
  ];
  // A naturally aspirated engine has no boost: the gauge is hidden instead of
  // showing a meaningless zero.
  const boostGauge = document.querySelector<HTMLElement>(
    '[data-gauge="manifold-reading"]',
  )!;
  const hideBoost = getEngineSpec(s.engineId).induction === "natural";
  if (boostGauge.hidden !== hideBoost) boostGauge.hidden = hideBoost;
  if (!shown || s.time < previousTime) shown = [...values];
  const response =
    1 - Math.exp(-Math.min(0.2, Math.max(0, s.time - previousTime)) * 12);
  previousTime = s.time;
  scales.forEach((scale, i) => {
    const value = values[i],
      gauge = document.querySelector<HTMLElement>(
        `[data-gauge="${scale.id}"]`,
      )!;
    gauge.setAttribute(
      "aria-valuenow",
      Math.max(scale.min, Math.min(scale.max, value)).toFixed(2),
    );
    gauge.setAttribute(
      "aria-valuetext",
      `${value.toFixed(i === 0 || i === 3 || i === 4 ? 1 : 0)} ${scale.unit}`,
    );
    gauge.classList.toggle(
      "alarm",
      i === 0
        ? s.status === "RUNNING" && lowOilPressure(s)
        : i === 1
          ? value > 112
          : i === 2
            ? value > 130
            : i === 3
              ? s.status === "RUNNING" && value < 13
              : value > 2,
    );
    shown![i] += (value - shown![i]) * response;
    document
      .getElementById(`${scale.id}-needle`)!
      .setAttribute(
        "transform",
        `rotate(${angle(shown![i], scale.min, scale.max)} 50 50)`,
      );
    if (i === 4)
      document.getElementById(scale.id)!.textContent = value.toFixed(1);
  });
  const charge = (s.batteryCharge ?? 100).toFixed(1);
  const current = s.batteryCurrent;
  const flow =
    current === undefined
      ? ""
      : `${current >= 0 ? "+" : "−"}${Math.abs(current).toFixed(1)} A`;
  const compactFlow =
    current === undefined
      ? ""
      : ` ${current >= 0 ? "+" : "−"}${Math.abs(current).toFixed(0)}A`;
  document.getElementById("battery-flow")!.textContent =
    `${charge}%${compactFlow}`;
  const battery = document.querySelector<HTMLElement>(
    '[data-gauge="battery-voltage"]',
  )!;
  const mode =
    current === undefined
      ? ""
      : current < -0.1
        ? "Разряд"
        : current > 0.1
          ? "Зарядка"
          : "Генератор питает потребителей";
  battery.title = `АКБ ${charge}% · ${mode} ${flow}. Генератор ${(s.alternatorCurrent ?? 0).toFixed(1)} A · потребление ${(s.electricalLoad ?? 0).toFixed(1)} A`;
  battery.dataset.charging = String((current ?? 0) >= -0.1);
}
