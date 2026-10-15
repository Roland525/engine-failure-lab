import type { Setup, PartSlot, FailureType } from "../core/types";
export const defaultSetup: Setup = {
  limiter: 7000,
  boost: 0.6,
  oil: 4.5,
  oilGrade: "5W-30",
  coolant: 100,
  ambient: 20,
  fan: true,
  oilPump: true,
  load: 0.35,
  afr: 12.8,
  batteryCharge: 100,
  batteryConnected: true,
  alternator: true,
  spark: 100,
  ignitionTiming: 12,
  overrunFuel: false,
  gasketCondition: 1,
  pistonCondition: 1,
  turboOilLeak: 0,
  coolantLeak: 0,
  oilLeakRate: 0,
  clutchHealth: 1,
  gearboxOil: 2,
  gearCondition: 1,
  gearboxBearingCondition: 1,
  synchronizerCondition: 1,
  damagedGear: 2,
  gearboxLeak: 0,
  thermostat: 0,
  airFilterRestriction: 0,
  gearboxRating: 320,
  clutchRating: 450,
  finalDrive: 4.1,
  parts: {
    rods: "stock",
    pistons: "stock",
    pump: "stock",
    radiator: "stock",
    turbo: "stock",
    springs: "stock",
  },
};
export const presets: Record<string, Partial<Setup>> = {
  NORMAL: {},
  "NO OIL": { oil: 0 },
  "NO COOLANT": { coolant: 0 },
  "MAX BOOST": { boost: 3 },
  "NO LIMITER": { limiter: 0, load: 0 },
  "ARCTIC START": { ambient: -40, oilGrade: "20W-50" },
  "OVERHEAT TORTURE": { coolant: 15, fan: false, boost: 1.8, afr: 16 },
  "LIMITER ABUSE": { limiter: 7000, boost: 0.8, load: 0.05, afr: 12.6 },
  "WEAK BATTERY": { batteryCharge: 15 },
  "IGNITION MISFIRE": { spark: 55 },
  "COOLANT LEAK": { coolantLeak: 0.6 },
  "OIL LEAK": { oilLeakRate: 0.6 },
  "CHARGING FAULT": { alternator: false },
  "CLUTCH SLIP": { clutchHealth: 0.25 },
};
export const oilGrades = {
  "0W-20": { cold: 0.12, hot: 0.75 },
  "5W-30": { cold: 0.3, hot: 1 },
  "5W-40": { cold: 0.4, hot: 1.2 },
  "10W-40": { cold: 0.65, hot: 1.25 },
  "20W-50": { cold: 1.15, hot: 1.5 },
  "10W-60": { cold: 0.65, hot: 1.7 },
};
export interface Part {
  id: string;
  slot: PartSlot;
  name: string;
  cost: number;
  factor: number;
  description: string;
}
export const parts: Part[] = [
  {
    id: "billet-rods",
    slot: "rods",
    name: "Фрезерованные шатуны",
    cost: 0,
    factor: 2.3,
    description: "На 130% выше запас прочности при инерционной перегрузке",
  },
  {
    id: "coated-pistons",
    slot: "pistons",
    name: "Поршни с защитным покрытием",
    cost: 0,
    factor: 1.4,
    description:
      "На 40% выше стойкость к детонационному износу; существующий задир остаётся",
  },
  {
    id: "high-flow-pump",
    slot: "pump",
    name: "Насос повышенной подачи",
    cost: 0,
    factor: 1.65,
    description: "На 65% больше подача масла при сохранённом его запасе",
  },
  {
    id: "triple-core-radiator",
    slot: "radiator",
    name: "Трёхрядный радиатор",
    cost: 0,
    factor: 1.85,
    description:
      "На 85% эффективнее отдаёт тепло при наличии жидкости и циркуляции",
  },
  {
    id: "hybrid-turbo",
    slot: "turbo",
    name: "Гибридная турбина",
    cost: 0,
    factor: 1.9,
    description:
      "На 90% выше тепловая стойкость турбины I4; для атмосферного S85 не применяется",
  },
  {
    id: "titanium-springs",
    slot: "springs",
    name: "Пружины с титановыми тарелками",
    cost: 0,
    factor: 1.5,
    description:
      "На 50% выше порог всплытия клапанов; погнутые клапаны не восстанавливаются",
  },
  {
    id: "forged-rods",
    slot: "rods",
    name: "Кованые H-образные шатуны",
    cost: 100,
    factor: 1.9,
    description: "На 90% выше допустимая нагрузка на шатун",
  },
  {
    id: "forged-pistons",
    slot: "pistons",
    name: "Кованые поршни",
    cost: 100,
    factor: 1.7,
    description: "На 70% выше стойкость к детонации",
  },
  {
    id: "race-pump",
    slot: "pump",
    name: "Усиленный масляный насос",
    cost: 80,
    factor: 1.4,
    description: "На 40% выше подача. Без масла не помогает",
  },
  {
    id: "race-radiator",
    slot: "radiator",
    name: "Алюминиевый радиатор",
    cost: 80,
    factor: 1.5,
    description: "На 50% эффективнее отводит тепло",
  },
  {
    id: "race-turbo",
    slot: "turbo",
    name: "Турбина на шарикоподшипниках",
    cost: 120,
    factor: 1.6,
    description: "На 60% выше температурная стойкость",
  },
  {
    id: "race-springs",
    slot: "springs",
    name: "Двойные клапанные пружины",
    cost: 100,
    factor: 1.35,
    description: "Порог всплытия клапанов — 11 475 RPM",
  },
];
export const factor = (s: Setup, slot: PartSlot) =>
  parts.find((p) => p.id === s.parts[slot] && p.slot === slot)?.factor ?? 1;
export const failures: Record<
  FailureType,
  { title: string; cause: string; chain: string[]; fix: string }
> = {
  bearing: {
    title: "ЗАКЛИНИВАНИЕ ПОДШИПНИКА",
    cause: "Масляная плёнка разрушилась под нагрузкой.",
    chain: [
      "Недостаточный объём масла или подача насоса",
      "Падает давление и пропадает смазка",
      "Растут трение и температура подшипника",
      "Подшипник заклинивает, шатун получает перегрузку",
    ],
    fix: "Верните 4–5 л масла, включите насос и снизьте температуру.",
  },
  rod: {
    title: "ПОЛОМКА ШАТУНА",
    cause: "Нагрузка в цилиндре превысила прочность шатуна.",
    chain: [
      "Слишком высокий наддув или обороты",
      "Растут нагрузки от горения и инерции",
      "Накапливается усталость шатуна",
      "Шатун изгибается или ломается",
    ],
    fix: "Уменьшите наддув и обороты или установите кованые шатуны.",
  },
  piston: {
    title: "РАЗРУШЕНИЕ ПОРШНЯ",
    cause: "Детонация повредила днище поршня.",
    chain: [
      "Высокий наддув, бедная смесь или горячая головка",
      "Детонация создаёт скачки давления",
      "Днище поршня перегревается",
      "Падает компрессия",
    ],
    fix: "Обогатите смесь, уменьшите наддув и улучшите охлаждение.",
  },
  valve: {
    title: "КОНТАКТ КЛАПАНА С ПОРШНЕМ",
    cause: "Клапанный механизм не выдержал частоту вращения.",
    chain: [
      "Обороты превышают возможности пружин",
      "Клапан перестаёт следовать профилю кулачка",
      "Клапан сталкивается с поршнем",
      "Цилиндр теряет компрессию",
    ],
    fix: "Верните отсечку или установите двойные клапанные пружины.",
  },
  gasket: {
    title: "ПРОБОЙ ПРОКЛАДКИ ГБЦ",
    cause: "Температурная деформация нарушила герметичность цилиндра.",
    chain: [
      "Недостаточно жидкости или обдува радиатора",
      "Температура головки превышает 130°C",
      "Прокладка изнашивается и пропускает газы",
      "Падает компрессия и ухудшается охлаждение",
    ],
    fix: "Верните охлаждающую жидкость, вентилятор и радиатор. Снизьте нагрузку.",
  },
  turbo: {
    title: "ОТКАЗ ПОДШИПНИКА ТУРБИНЫ",
    cause: "Вал турбины перегрелся или остался без смазки.",
    chain: [
      "Растут наддув и температура выхлопа",
      "Масляная плёнка теряет прочность",
      "Изнашивается подшипник турбины",
      "Вал заклинивает, наддув падает",
    ],
    fix: "Восстановите давление масла, обогатите смесь и снизьте наддув.",
  },
};

export const presetNotes: Record<string, string> = {
  NORMAL: "Контрольный запуск: исправный двигатель с маслом и охлаждением.",
  "NO OIL":
    "Без масла давление падает, подшипники перегреваются и заклинивают.",
  "NO COOLANT": "Без охлаждения растут температура головки, детонация и износ.",
  "MAX BOOST":
    "3 bar: высокое давление в цилиндрах. Следите за шатунами и поршнями.",
  "NO LIMITER": "Без отсечки возможны всплытие клапанов и контакт с поршнями.",
  "ARCTIC START":
    "−40°C и густое 20W-50. Для лёгкого запуска попробуйте 0W-20.",
  "OVERHEAT TORTURE":
    "Мало охлаждения, бедная смесь и наддув. Несколько рисков одновременно.",
  "LIMITER ABUSE":
    "7000 RPM, малая нагрузка. Держите полный газ: давление в картере растёт, герметичность нарушается и масло выбрасывается наружу. Короткое касание отсечки безопасно.",
  CUSTOM:
    "Пользовательские параметры. Кнопка ↻ восстанавливает контрольный сценарий NORMAL.",
};
