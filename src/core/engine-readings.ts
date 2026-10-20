import type { EngineState } from "./types";
import { superchargerDrive } from "../simulation/supercharger";

/** A pressure switch can stay open at hot idle; running pressure depends on speed. */
export function lowOilPressure(s: EngineState) {
  return s.oilPressure < (s.rpm > 2000 ? 1.4 : 0.55);
}

/**
 * Integrity is the least healthy component, not an average or wear per second.
 *
 * The list is engine-aware: the inline-four's turbo and the Audi's
 * compressor belt are driven accessories that can be damaged by an impact,
 * and neither of them is in the engine's parts list, so without their own
 * entries their damage never reaches the integrity reading.
 */
export function weakestEnginePart(s: EngineState) {
  const parts: Array<{ label: string; health: number }> = [
    { label: "Коленвал", health: s.health.crank },
    { label: "Масляный насос", health: s.health.oilPump },
    { label: "Охлаждение", health: s.health.cooling },
    { label: "Прокладка ГБЦ", health: s.health.headGasket },
  ];
  if (!s.engineId || s.engineId === "i4-turbo")
    parts.splice(1, 0, { label: "Турбина", health: s.health.turbo });
  // The Audi's belt-driven compressor runs on a belt that an impact can cut.
  // The short label is the one the warning already uses, so the integrity
  // entry and the warning speak the same wording.
  if (s.engineId === "audi-ea837")
    parts.push({
      label: "Ремень компрессора",
      health: superchargerDrive(s),
    });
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
