import type { EngineState, Setup } from "../core/types";
import { clamp } from "../core/math";
export interface Challenge {
  id: string;
  name: string;
  description: string;
  reward: number;
  preset: string;
  test: (s: EngineState, c: Setup) => boolean;
}
export const challenges: Challenge[] = [
  {
    id: "first-start",
    name: "Первое зажигание",
    description:
      "Запустите исправный двигатель и дайте ему поработать 10 секунд.",
    reward: 40,
    preset: "NORMAL",
    test: (s) => s.status === "RUNNING" && s.runningTime > 10 && s.wear < 0.05,
  },
  {
    id: "steady",
    name: "Контрольный образец",
    description: "Пусть исправный двигатель проработает 60 секунд.",
    reward: 60,
    preset: "NORMAL",
    test: (s) => s.status === "RUNNING" && s.runningTime > 60 && s.wear < 0.1,
  },
  {
    id: "dry",
    name: "Сухая наука",
    description: "Уберите масло и исследуйте заклинивание подшипника.",
    reward: 80,
    preset: "NO OIL",
    test: (s, c) => s.failure?.type === "bearing" && c.oil === 0,
  },
  {
    id: "heat",
    name: "Точка кипения",
    description: "Нагрейте головку выше 140°C без охлаждающей жидкости.",
    reward: 80,
    preset: "NO COOLANT",
    test: (s, c) => s.headTemp > 140 && c.coolant === 0,
  },
  {
    id: "boost",
    name: "Под давлением",
    description: "Достигните наддува 2,5 bar.",
    reward: 60,
    preset: "MAX BOOST",
    test: (s) => s.boost > 2.5,
  },
  {
    id: "float",
    name: "За красной чертой",
    description: "Отключите отсечку и исследуйте контакт клапана с поршнем.",
    reward: 100,
    preset: "NO LIMITER",
    test: (s, c) => s.failure?.type === "valve" && c.limiter === 0,
  },
  {
    id: "cold",
    name: "Полярный запуск",
    description: "Запустите двигатель при −40°C с маслом 0W-20.",
    reward: 70,
    preset: "ARCTIC START",
    test: (s, c) =>
      s.status === "RUNNING" && c.ambient === -40 && c.oilGrade === "0W-20",
  },
  {
    id: "knock",
    name: "Археология поршня",
    description: "Исследуйте повреждение поршня от детонации.",
    reward: 100,
    preset: "MAX BOOST",
    test: (s) => s.failure?.type === "piston",
  },
  {
    id: "gasket",
    name: "Температурный предел",
    description: "Исследуйте пробой прокладки головки блока.",
    reward: 100,
    preset: "OVERHEAT TORTURE",
    test: (s) => s.failure?.type === "gasket",
  },
  {
    id: "power",
    name: "Клуб пятисот",
    description: "Получите больше 370 kW на работающем двигателе.",
    reward: 100,
    preset: "MAX BOOST",
    test: (s) => s.power > 370 && s.status === "RUNNING",
  },
];

/** Progress explains the selected experiment; earned rewards remain authoritative. */
export function researchProgress(
  id: string,
  s: EngineState,
  c: Setup,
  complete: boolean,
): { fraction: number; label: string } {
  if (complete) return { fraction: 1, label: "Выполнено" };
  const result = (fraction: number, label: string) => ({
    fraction: clamp(fraction),
    label,
  });
  const damage = (part: "bearing" | "valve" | "piston") =>
    1 - Math.min(...s.cylinders.map((cylinder) => cylinder[part]));
  switch (id) {
    case "first-start":
    case "steady": {
      const target = id === "first-start" ? 10 : 60;
      if (s.wear >= (id === "first-start" ? 0.05 : 0.1))
        return result(0, "Нужен исправный двигатель");
      return result(
        s.runningTime / target,
        `${Math.min(target, s.runningTime).toFixed(1)} / ${target} s`,
      );
    }
    case "dry":
      return c.oil === 0
        ? result(
            damage("bearing") / 0.88,
            `Износ ${Math.round(damage("bearing") * 100)}%`,
          )
        : result(0, "Уберите масло");
    case "float":
      return c.limiter === 0
        ? result(
            damage("valve") / 0.85,
            `Износ ${Math.round(damage("valve") * 100)}%`,
          )
        : result(0, "Выключите отсечку");
    case "knock":
      return result(
        damage("piston") / 0.85,
        `Поршень ${Math.round((1 - damage("piston")) * 100)}%`,
      );
    case "gasket":
      return result(
        (1 - s.health.headGasket) / 0.85,
        `Прокладка ${Math.round(s.health.headGasket * 100)}%`,
      );
    case "heat":
      return c.coolant === 0
        ? result(
            (s.headTemp - c.ambient) / (140 - c.ambient),
            `${Math.round(s.headTemp)} / 140°C`,
          )
        : result(0, "Уберите охлаждение");
    case "boost":
      return c.boost >= 2.5
        ? result(s.boost / 2.5, `${s.boost.toFixed(1)} / 2.5 bar`)
        : result(0, "Увеличьте наддув");
    case "power":
      return result(s.power / 370, `${Math.round(s.power)} / 370 kW`);
    case "cold":
      if (c.ambient !== -40) return result(0, "Установите −40°C");
      if (c.oilGrade !== "0W-20") return result(0, "Залейте 0W-20");
      return result(
        s.status === "RUNNING" ? 1 : s.rpm / 230,
        "Запустите двигатель",
      );
    default:
      return result(0, "Выберите исследование");
  }
}
