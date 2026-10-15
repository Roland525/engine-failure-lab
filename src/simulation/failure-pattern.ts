import type {
  EngineState,
  Failure,
  FailureMechanism,
  FailurePattern,
  FailureType,
  Strike,
} from "../core/types";
import { getEngineSpec } from "../data/engines";
import { clamp } from "../core/math";

export const mechanismNames: Record<FailureMechanism, string> = {
  "valve-bend": "Изгиб стержня клапана после контакта с поршнем",
  "valve-burn": "Тепловой прогар кромки выпускного клапана",
  "valve-head-break": "Отрыв тарелки клапана и повреждение камеры",
  "piston-fracture": "Разрушение кромки днища поршня",
  "piston-ring-land": "Трещина межкольцевой перемычки от детонации",
  "piston-scuff": "Тепловой задир и заклинивание юбки поршня",
  "rod-fracture": "Разрыв шатуна под инерционной нагрузкой",
  "rod-buckle": "Потеря устойчивости и изгиб шатуна",
  "bearing-wipe": "Разрушение масляной плёнки и смятие вкладыша",
  "bearing-fatigue": "Усталостное выкрашивание рабочей поверхности вкладыша",
  "gasket-blowout": "Прорыв газов через огневое кольцо прокладки",
  "gasket-warp": "Потеря уплотнения прокладки при тепловом короблении",
  "turbo-blade-break": "Повреждение кромок лопаток компрессора",
  "turbo-bearing-rub":
    "Нарушение центровки турбины и контакт ротора с корпусом",
};
export const mechanismChains: Partial<Record<FailureMechanism, string[]>> = {
  "valve-burn": [
    "Тепловая перегрузка выпускного клапана",
    "Эрозия уплотняющей кромки",
    "Утечка газов и потеря компрессии",
  ],
  "valve-head-break": [
    "Чрезмерные обороты и контакт с поршнем",
    "Отрыв тарелки клапана",
    "Повреждение камеры и блокировка механизма",
  ],
  "piston-ring-land": [
    "Ударные волны детонации",
    "Трещина межкольцевой перемычки",
    "Прорыв газов и потеря компрессии",
  ],
  "piston-scuff": [
    "Перегрев цилиндра",
    "Разрушение плёнки на юбке",
    "Задир и заклинивание поршня",
  ],
  "rod-buckle": [
    "Сжимающая перегрузка",
    "Изгиб шатуна",
    "Нарушение хода поршня и заедание",
  ],
  "bearing-fatigue": [
    "Циклическая контактная нагрузка",
    "Выкрашивание рабочей поверхности",
    "Потеря зазора и повреждение шейки",
  ],
  "gasket-warp": [
    "Перегрев головки",
    "Коробление уплотняемой поверхности",
    "Потеря герметичности",
  ],
  "turbo-bearing-rub": [
    "Недостаточная смазка опоры турбины",
    "Люфт ротора",
    "Контакт лопаток с корпусом",
  ],
};
export function patternNoise(seed: number, index = 0) {
  let x = Math.imul(seed ^ Math.imul(index + 1, 0x9e3779b1), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}
const defaults: Record<FailureType, FailureMechanism> = {
  valve: "valve-bend",
  piston: "piston-fracture",
  rod: "rod-fracture",
  bearing: "bearing-wipe",
  gasket: "gasket-blowout",
  turbo: "turbo-blade-break",
};
export function failurePattern(f: Failure): FailurePattern {
  return (
    f.damage ?? {
      mechanism: defaults[f.type],
      seed: 0,
      azimuth: Math.atan2(-0.012, 0.032),
      severity: 1,
      valve: 2,
    }
  );
}
export function captureFailurePattern(
  s: EngineState,
  type: FailureType,
  cylinder: number,
  seed: number,
  contact?: Strike,
): FailurePattern {
  const c = s.cylinders[cylinder];
  const identity =
    (seed ^
      Math.imul(s.tick, 131) ^
      Math.round(s.rpm * 10) ^
      Math.round(s.angle * 1000) ^
      Math.imul(cylinder + 1, 7907)) >>>
    0;
  let mechanism = defaults[type];
  switch (type) {
    case "valve":
      mechanism =
        s.rpm > 12500 && !contact
          ? "valve-head-break"
          : s.rpm < 8500 && s.exhaustTemp > 950 && c.temp > 170 && !contact
            ? "valve-burn"
            : "valve-bend";
      break;
    case "piston":
      mechanism =
        !contact && c.knock > 0.35 && c.temp < 210
          ? "piston-ring-land"
          : !contact && c.temp > 200
            ? "piston-scuff"
            : "piston-fracture";
      break;
    case "rod":
      mechanism = c.knock > 0.3 && s.rpm < 8500 ? "rod-buckle" : "rod-fracture";
      break;
    case "bearing":
      mechanism =
        contact || c.lubrication < 0.35 || (c.bearingTemp ?? c.temp) > 170
          ? "bearing-wipe"
          : "bearing-fatigue";
      break;
    case "gasket":
      mechanism =
        s.headTemp > 145 && !contact ? "gasket-warp" : "gasket-blowout";
      break;
    case "turbo":
      mechanism =
        (contact && contact.material !== "steel") ||
        (!contact &&
          s.rpm > 500 &&
          (s.oilPressure < 0.8 || c.lubrication < 0.3))
          ? "turbo-bearing-rub"
          : "turbo-blade-break";
      break;
  }
  const cycle =
    (((s.angle - getEngineSpec(s.engineId).firingAngles[cylinder]) %
      (Math.PI * 4)) +
      Math.PI * 4) %
    (Math.PI * 4);
  const intake = cycle > Math.PI * 2;
  const contactedValve = contact?.valve;
  const valve =
    Number.isInteger(contactedValve) &&
    contactedValve! >= 0 &&
    contactedValve! <= 3
      ? contactedValve!
      : mechanism === "valve-burn"
        ? 2 + Math.floor(patternNoise(identity, 1) * 2)
        : (intake ? 0 : 2) + Math.floor(patternNoise(identity, 1) * 2);
  // Valve contact bends away from its seat centre, with small material asymmetry;
  // other parts follow crank/rotor phase. Hammer direction is captured directly.
  const valveDirection = Math.atan2(
    valve < 2 ? -0.24 : 0.24,
    ((valve % 2) - 0.5) * 0.22,
  );
  const direction = contact?.direction;
  const azimuth =
    direction && Math.hypot(direction[0], direction[2]) > 0.1
      ? Math.atan2(direction[2], direction[0])
      : type === "valve"
        ? valveDirection + (patternNoise(identity, 2) - 0.5) * 0.25
        : (type === "turbo" ? (s.turboAngle ?? s.angle) : s.angle) +
          (patternNoise(identity, 2) - 0.5) * 0.7;
  const severity = clamp(
    0.55 +
      s.rpm / 22000 +
      Math.max(0, c.temp - 150) / 300 +
      (contact?.energy ?? 0) / 500,
    0.5,
    1.5,
  );
  const breach = mechanism === "rod-fracture" && Math.sin(azimuth) > 0.2;
  return { mechanism, seed: identity, azimuth, severity, valve, breach };
}
export function failureSeizes(f: Failure) {
  if (!f.damage) return ["bearing", "rod", "piston"].includes(f.type);
  return (
    f.type === "bearing" ||
    f.type === "rod" ||
    (f.type === "piston" && f.damage.mechanism !== "piston-ring-land") ||
    f.damage.mechanism === "valve-head-break"
  );
}
export function opensCrankcase(f: Failure) {
  return !f.damage
    ? f.type === "rod" || f.type === "piston"
    : (f.damage.breach ?? f.damage.mechanism === "rod-fracture");
}
