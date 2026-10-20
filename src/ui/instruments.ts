import type { EngineState, Setup } from "../core/types";
import { factor } from "../data/catalog";
import { lowOilPressure } from "../core/engine-readings";
import { getEngineSpec } from "../data/engines";
import { engineRpmPerKph } from "../simulation/drive-coupling";

export function gaugeAngle(value: number, maximum: number) {
  return (
    -130 +
    260 * Math.min(1, Math.max(0, Number.isFinite(value) ? value / maximum : 0))
  );
}

export function tachometerScale(setup: Setup) {
  const maximum =
    setup.limiter > 0
      ? Math.max(8000, Math.ceil(setup.limiter / 1000) * 1000 + 1000)
      : 12000;
  const s85 = setup.engineId === "bmw-s85";
  const audi = setup.engineId === "audi-ea837";
  const mechanicalLimit =
    getEngineSpec(setup.engineId).valveLimit * factor(setup, "springs");
  return {
    maximum,
    redline:
      Math.min(setup.limiter || mechanicalLimit, mechanicalLimit) -
      (s85 || audi ? 0 : 500),
  };
}

/**
 * Scale of the speedometer.
 *
 * The dial has to cover the speed the drivetrain can actually reach in top
 * gear at the engine's own limiter. With a fixed 240 km/h scale the needle
 * pegged while the car kept accelerating: the S85 reaches about 287 km/h at
 * its 8250 rpm limiter, so the dial showed "full" at 240 and the needle never
 * moved again. The digital readout was always exact, which made the gauge look
 * broken.
 *
 * The maximum is a multiple of 60, so the 12 dial divisions stay on round
 * 5 km/h steps, and it is never below the previous 240 km/h scale.
 */
export function speedoScale(setup: Setup) {
  const topGear = 5;
  const rpmPerKph = engineRpmPerKph({
    gear: topGear,
    transmission: { finalDrive: setup.finalDrive ?? 4.1 },
  } as unknown as EngineState);
  // With "Без отсечки" the engine may hold its mechanical limit, not just the
  // redline - the same ceiling the tachometer uses.
  const mechanicalLimit =
    getEngineSpec(setup.engineId).valveLimit * factor(setup, "springs");
  const rpmCeiling = setup.limiter > 0 ? setup.limiter : mechanicalLimit;
  const required = rpmPerKph > 0 ? rpmCeiling / rpmPerKph : 0;
  const maximum = 240 + 60 * Math.ceil(Math.max(0, required - 240) / 60);
  return { maximum, divisions: 12, required };
}

/** Short instrument response only; digital readouts and the simulation stay exact. */
export class NeedleDynamics {
  private rpm = 0;
  private speed = 0;
  private time?: number;
  update(
    s: Pick<EngineState, "rpm" | "speedKph" | "time">,
    dt: number,
    instant = false,
  ) {
    const seek =
      this.time === undefined || s.time < this.time || s.time - this.time > 0.5;
    const elapsed = Math.max(0, Math.min(0.1, dt));
    this.rpm =
      instant || seek
        ? s.rpm
        : this.rpm + (s.rpm - this.rpm) * (1 - Math.exp(-elapsed / 0.065));
    this.speed =
      instant || seek
        ? s.speedKph
        : this.speed +
          (s.speedKph - this.speed) * (1 - Math.exp(-elapsed / 0.12));
    this.time = s.time;
    return { rpm: this.rpm, speed: this.speed };
  }
}

export function dashboardState(s: EngineState, ignition: boolean) {
  const keyOn = ignition || s.starterEngaged || s.status === "RUNNING";
  const powered = keyOn && (s.batteryVoltage ?? 12.6) > 3;
  const test = powered && s.status === "OFF";
  return {
    key:
      (s.starterRequested ?? s.starterEngaged) ? "START" : keyOn ? "ON" : "OFF",
    oil: powered && lowOilPressure(s),
    battery:
      powered && (s.status !== "RUNNING" || (s.batteryVoltage ?? 14) < 13),
    check:
      powered &&
      (test ||
        s.seized ||
        !!s.faults?.length ||
        !!s.transmission?.faults.length ||
        s.cylinders.some((c) => c.compression < 0.7) ||
        s.warnings.includes("DETONATION") ||
        s.warnings.includes("IGNITION MISFIRE")),
    coolant: powered && (s.coolantTemp > 112 || (s.coolantLevel ?? 100) < 20),
    brake: s.brake > 0.05,
  };
}

export function dialScale(
  id: string,
  maximum: number,
  divisions: number,
  redline = maximum * 0.75,
) {
  const marks = Array.from({ length: divisions * 5 + 1 }, (_, i) => {
    const a = gaugeAngle(i, divisions * 5),
      r = (a * Math.PI) / 180;
    const major = i % 5 === 0,
      outer = 77,
      inner = major ? 64 : 71;
    const color =
      id === "tach" && (i / (divisions * 5)) * maximum >= redline
        ? "#f47566"
        : "#afbdc7";
    const line = `<line x1="${90 + inner * Math.sin(r)}" y1="${90 - inner * Math.cos(r)}" x2="${90 + outer * Math.sin(r)}" y2="${90 - outer * Math.cos(r)}" stroke="${color}" stroke-width="${major ? 2 : 1}"/>`;
    const value = id === "tach" ? i / 5 : ((i / 5) * maximum) / divisions;
    return (
      line +
      (major
        ? `<text x="${90 + 51 * Math.sin(r)}" y="${94 - 51 * Math.cos(r)}">${value}</text>`
        : "")
    );
  }).join("");
  return marks;
}

export function dial(
  id: string,
  label: string,
  unit: string,
  maximum: number,
  divisions: number,
) {
  const marks = `<g class="dial-scale">${dialScale(id, maximum, divisions)}</g>`;
  // All readouts live in SVG coordinates: resizing cannot move them onto the ticks.
  // ±130° leaves an empty lower wedge (y=147..166); the nearest label ends at y=133.
  return `<div class="dial" aria-label="${label}"><svg viewBox="0 0 180 180" role="img" aria-label="${label}"><circle cx="90" cy="90" r="86" class="dial-rim"/><circle cx="90" cy="90" r="80" class="dial-face"/>${marks}<text x="90" y="69" class="dial-unit">${unit}</text><text x="90" y="113" class="dial-label">${label}</text><g id="${id}-needle" transform="rotate(-130 90 90)"><path d="M88 108 L89 27 L91 27 L92 108 Z" fill="#ff9366"/><circle cx="90" cy="90" r="7" fill="#b8c3c4"/><circle cx="90" cy="90" r="4" fill="#222b2e"/></g><rect x="57" y="144" width="66" height="22" rx="3" class="dial-readout"/><text id="${id === "tach" ? "rpm" : "vehicle-speed"}" x="90" y="160" class="dial-number">0</text></svg></div>`;
}

const lampPaths: Record<string, string> = {
  check: '<path d="M5 9h3l2-3h9v3h4v12H8l-3-4H2v-5h3zM12 3h6M24 11h3v8h-3"/>',
  oil: '<path d="M4 12h14l4 8H9zM10 12V8h6M3 10l-1 7M19 12l6-4 3 2-4 7M26 21c-3 4-3 5 0 5s3-1 0-5z"/>',
  battery:
    '<path d="M4 8h23v16H4zM8 8V5h4v3M19 8V5h4v3M8 16h5M18 16h5M20.5 13.5v5"/>',
  coolant:
    '<path d="M11 4v15a4 4 0 1 0 6 0V4a3 3 0 0 0-6 0zM14 10v12M21 9h5M21 14h5M2 27q3-4 6 0t6 0t6 0t6 0"/>',
  brake:
    '<circle cx="15" cy="15" r="9"/><path d="M4 5q-8 10 0 20M26 5q8 10 0 20M15 9v8M15 20v1"/>',
};
export function warningLamps() {
  const labels: Record<string, string> = {
    check: "CHECK",
    oil: "МАСЛО",
    battery: "АКБ",
    coolant: "ПЕРЕГРЕВ",
    brake: "ТОРМОЗ",
  };
  return `<div class="warning-lamps" aria-label="Контрольные лампы">${Object.keys(
    lampPaths,
  )
    .map(
      (id) =>
        `<div id="lamp-${id}" class="warning-lamp ${id === "check" ? "amber" : ""}" role="img" aria-label="${labels[id]}: выключено"><svg viewBox="0 0 30 30" aria-hidden="true">${lampPaths[id]}</svg><small>${labels[id]}</small></div>`,
    )
    .join("")}</div>`;
}

export function pedal(id: string, label: string, key: string) {
  return `<button id="${id}-hold" class="physical-pedal ${id === "gas" ? "accelerator" : ""}" aria-label="${label}: удерживай кнопку или ${key}" aria-pressed="false"><span class="pedal-arm"></span><span class="pedal-pad"><i></i><i></i><i></i><i></i></span><span class="pedal-caption">${label}<kbd>${key}</kbd></span></button>`;
}
