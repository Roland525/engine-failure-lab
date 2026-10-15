import type { EngineState } from "../core/types";
import { failures } from "../data/catalog";
import { mechanismNames } from "../simulation/failure-pattern";
export interface Diagnosis {
  level: "good" | "warning" | "danger";
  title: string;
  advice: string;
}
export function diagnoseCylinder(s: EngineState, index: number): Diagnosis {
  const x = s.cylinders[index];
  if (!x) throw new RangeError("Unknown cylinder");
  const fault =
    [...(s.faults ?? [])].reverse().find((f) => f.cylinder === index) ??
    (s.failure?.cylinder === index ? s.failure : undefined);
  if (fault) {
    const f = failures[fault.type];
    return {
      level: "danger",
      title: fault.damage ? mechanismNames[fault.damage.mechanism] : f.title,
      advice: f.fix,
    };
  }
  if (
    x.bearing < 0.65 ||
    ((s.status === "RUNNING" || s.status === "CRANKING") && x.lubrication < 0.4)
  )
    return {
      level: "danger",
      title: "Смазка подшипника недостаточна",
      advice:
        "Проверьте объём масла и масляный насос. Снизьте обороты, пока давление не восстановится.",
    };
  if (x.knock > 0.15)
    return {
      level: "warning",
      title: "Обнаружена детонация",
      advice:
        "Уменьшите наддув, обогатите смесь до AFR 12–13 и проверьте охлаждение головки.",
    };
  if (x.temp > 145)
    return {
      level: "warning",
      title: "Цилиндр перегревается",
      advice:
        "Добавьте охлаждающую жидкость, включите вентилятор и снизьте нагрузку. Горячее масло теряет защитные свойства.",
    };
  if (Math.min(x.piston, x.rod, x.valve) < 0.85)
    return {
      level: "warning",
      title: "Накоплен износ деталей",
      advice:
        "Снизьте наддув и лимит оборотов. Пересоберите двигатель, чтобы сравнить результат со здоровым цилиндром.",
    };
  return {
    level: "good",
    title: s.status === "OFF" ? "Готов к эксперименту" : "Параметры в норме",
    advice:
      s.status === "OFF"
        ? "Запустите двигатель. Затем добавляйте газ и следите за смазкой, температурой и детонацией."
        : "Меняйте один параметр за раз. Сравнивайте цилиндры, чтобы найти начало повреждения.",
  };
}
