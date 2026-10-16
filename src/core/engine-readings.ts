import type { EngineState } from "./types";

/** A pressure switch can stay open at hot idle; running pressure depends on speed. */
export function lowOilPressure(s: EngineState) {
  return s.oilPressure < (s.rpm > 2000 ? 1.4 : 0.55);
}

/** Integrity is the least healthy component, not an average or wear per second. */
export function weakestEnginePart(s: EngineState) {
  const parts: Array<{ label: string; health: number }> = [
    { label: "Коленвал", health: s.health.crank },
    { label: "Масляный насос", health: s.health.oilPump },
    { label: "Охлаждение", health: s.health.cooling },
    { label: "Прокладка ГБЦ", health: s.health.headGasket },
  ];
  if (!s.engineId || s.engineId === "i4-turbo")
    parts.splice(1, 0, { label: "Турбина", health: s.health.turbo });
  s.cylinders.forEach((c, i) => {
    parts.push(
      { label: `Поршень ${i + 1}`, health: c.piston },
      { label: `Шатун ${i + 1}`, health: c.rod },
      { label: `Вкладыш ${i + 1}`, health: c.bearing },
      { label: `Клапаны ${i + 1}`, health: c.valve },
    );
  });
  const worst = parts.reduce((a, b) => (b.health < a.health ? b : a));
  return worst.health < 0.995 ? worst : undefined;
}
