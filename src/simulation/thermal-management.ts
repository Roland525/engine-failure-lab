import type { EngineState, Setup } from "../core/types";
import { approach, clamp } from "../core/math";
import { getEngineSpec } from "../data/engines";
export function stepThermalManagement(
  s: EngineState,
  c: Setup,
  heat: number,
  radiatorFactor: number,
  dt: number,
) {
  const spec = getEngineSpec(s.engineId);
  const thermalMass = spec.naturallyAspirated ? 1.8 : 1;
  const coolingCapacity = spec.naturallyAspirated ? 2 : 1;
  const volume = clamp((s.coolantLevel ?? c.coolant) / 100) * s.health.cooling;
  const thermostatTarget =
    c.thermostat === 1
      ? 1
      : c.thermostat === 2
        ? 0
        : clamp((s.coolantTemp - 86) / 12);
  s.thermostatOpen = approach(s.thermostatOpen ?? 0, thermostatTarget, 1.4, dt);
  s.coolantFlow = s.rpm > 20 ? clamp(s.rpm / 2800) * volume : 0;
  s.radiatorFlow = s.coolantFlow * s.thermostatOpen;
  const fanOn =
    c.fan &&
    (s.batteryVoltage ?? 12.6) > 8 &&
    (s.coolantTemp > 98 || (s.fanSpeed > 0.2 && s.coolantTemp > 93));
  // Damage is reconstructed from recorded impacts; no second fan health/phase model.
  let fanEfficiency = 1;
  if (s.impacts?.length) {
    for (const hit of s.impacts)
      if (hit.target === "fan")
        fanEfficiency -= Math.max(0, hit.energy - 8) / 400;
    fanEfficiency = clamp(fanEfficiency);
  }
  s.fanSpeed = approach(s.fanSpeed, fanOn ? fanEfficiency : 0, 3, dt);
  const headExchange =
    (s.headTemp - s.coolantTemp) * 0.13 * volume * coolingCapacity;
  s.headTemp +=
    ((heat - headExchange - (s.headTemp - c.ambient) * 0.0025 * thermalMass) *
      dt) /
    thermalMass;
  s.blockTemp = approach(
    s.blockTemp,
    Math.max(c.ambient, s.headTemp - 5),
    0.035,
    dt,
  );
  // Air is moved by the actual recorded rotor, including spin-up/coast-down.
  // Natural convection and vehicle airflow still cool with the fan stopped.
  const airflow =
    0.55 +
    (s.fanRotorSpeed ?? s.fanSpeed) * 0.85 +
    clamp(s.speedKph / 100) * 0.6;
  const radiatorTarget =
    c.ambient +
    ((s.coolantTemp - c.ambient) * clamp(s.radiatorFlow * 3)) /
      (1 + airflow * 0.18);
  s.radiatorTemp = approach(
    s.radiatorTemp ?? c.ambient,
    radiatorTarget,
    0.16,
    dt,
  );
  const intakeTarget =
    c.ambient + s.boost * 30 + Math.max(0, s.blockTemp - c.ambient) * 0.05;
  s.intakeTemp = approach(s.intakeTemp ?? c.ambient, intakeTarget, 0.12, dt);
  const radiatorLoss =
    (s.coolantTemp - c.ambient) *
    0.045 *
    s.thermostatOpen *
    airflow *
    radiatorFactor *
    volume *
    coolingCapacity;
  s.coolantTemp +=
    (((volume > 0 ? headExchange * 0.65 : 0) -
      radiatorLoss -
      (s.coolantTemp - c.ambient) * 0.0008) *
      dt) /
    coolingCapacity;
  s.oilTemp = approach(
    s.oilTemp,
    s.blockTemp + (heat > 0 ? 6 + Math.max(0, 1 - s.oilPressure) * 18 : 0),
    0.014 * (4.5 / spec.oilCapacity) * thermalMass,
    dt,
  );
}
