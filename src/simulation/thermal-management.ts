import type { EngineState, Setup } from "../core/types";
import { approach, clamp } from "../core/math";
import { getEngineSpec } from "../data/engines";

/**
 * Physical temperature limits of the laboratory engine.
 *
 * The thermal model integrates heat into four channels (coolant, head, block,
 * oil). Without a limit the integration is unbounded: with the coolant gone
 * the head, the block and the oil integrate towards four-digit degrees
 * Celsius, which is not a physical state of an engine. Only the failure
 * feedback used to stop that, and only as long as the failure that removes
 * the heat keeps its head above the water.
 *
 * Every channel below therefore has an explicit limit, and the surplus heat
 * is removed from the channel instead of being stored in it. A channel
 * approaches its limit asymptotically and never crosses it; a hard clamp would
 * break the coupling between the channels (the head would keep pushing heat
 * into a coolant that can no longer take it, and the block and the oil would
 * read a value that the heat balance no longer supports).
 *
 * Limits, in °C:
 * - Coolant, 140: the boiling point of a 50/50 glycol mix under the 1.0 bar
 *   (gauge) cap of the laboratory circuit (≈2.0 bar absolute). Above it the
 *   surplus is latent heat: the coolant boils off instead of heating up, and
 *   the inventory drops with it.
 * - Head, 480: a dry head has no coolant path. The casting, the valve seats
 *   and the gasket are scrap long before this and the metal cannot store more
 *   heat. The failure feedback stops a dry engine near 230 °C; this is the
 *   backstop for the case where that feedback does not engage (a repaired
 *   gasket, a stiffened head, a heat input the failures cannot absorb).
 * - Block, 420: the block casting follows the head; with the oil film gone it
 *   is scrap metal far below its melting point.
 * - Oil, 200: the base oil cracks and carbonises; above this the lubricating
 *   film no longer exists. The consequences (oil quality, pump health,
 *   bearing wear) stay with the existing damage feedback.
 * - Bearing, 350: a bearing without a film runs metal-to-metal on its
 *   babbitt/white-metal shell (≈250–450 °C); above this the shell melts.
 */
export const COOLANT_BOIL_POINT = 140;
export const HEAD_TEMPERATURE_LIMIT = 480;
export const BLOCK_TEMPERATURE_LIMIT = 420;
export const OIL_TEMPERATURE_LIMIT = 200;
export const BEARING_TEMPERATURE_LIMIT = 350;

/**
 * Width of the approach to a limit, in °C. Below `limit - scale` a channel
 * behaves exactly as before; inside the band the surplus heat is no longer
 * stored in the channel, so it slows down and settles on the limit.
 */
const HEAD_APPROACH_SCALE = 120;
const COOLANT_APPROACH_SCALE = 8;

/**
 * Latent heat of the coolant column, in model heat units per percent of the
 * inventory. Boiling away the whole circuit therefore takes minutes, not
 * seconds, so a hot engine does not lose its coolant within one step.
 */
const COOLANT_LATENT_HEAT = 8;

/**
 * Thermal expansion of the coolant column, per °C above ambient: a 50/50
 * glycol mix grows by roughly 1.2 % per 10 °C. The expanded column fills more
 * of the head passages, so the head exchange grows with temperature; the
 * surplus above the expansion tank's capacity is vented through the cap and
 * does not change the inventory.
 */
const COOLANT_EXPANSION = 0.0012;

/**
 * Heat flow from a bearing shell into the oil, per second per °C. It is the
 * model's own coefficient: a bearing without an oil film converges to
 * `oilTemp + localHeat / BEARING_HEAT_FLOW`.
 */
export const BEARING_HEAT_FLOW = 0.06;

export function stepThermalManagement(
  s: EngineState,
  c: Setup,
  heat: number,
  radiatorFactor: number,
  dt: number,
) {
  const spec = getEngineSpec(s.engineId);
  const thermalMass = spec.thermalMass;
  const coolingCapacity = spec.coolingCapacity;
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
  // The coolant column expands as it heats up, so the same mass fills more of
  // the head passages and the head exchange grows with the temperature.
  const expansion =
    1 + COOLANT_EXPANSION * Math.max(0, s.coolantTemp - c.ambient);
  const headExchange =
    (s.headTemp - s.coolantTemp) *
    0.13 *
    volume *
    expansion *
    coolingCapacity;
  // The casting only stores heat below its destruction limit. Above it the
  // surplus destroys the casting instead of raising the temperature, so the
  // head approaches the limit asymptotically and never passes it.
  const headroom = Math.max(0, HEAD_TEMPERATURE_LIMIT - s.headTemp);
  const headStorage = Math.min(1, headroom / HEAD_APPROACH_SCALE);
  const netHeadHeat =
    heat - headExchange - (s.headTemp - c.ambient) * 0.0025 * thermalMass;
  s.headTemp +=
    ((Math.max(0, netHeadHeat) * headStorage + Math.min(0, netHeadHeat)) *
      dt) /
    thermalMass;
  s.blockTemp = approach(
    s.blockTemp,
    Math.min(BLOCK_TEMPERATURE_LIMIT, Math.max(c.ambient, s.headTemp - 5)),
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
  // The liquid coolant only absorbs heat below its boiling point. The surplus
  // above it is latent heat: it boils coolant off instead of raising the
  // temperature, so the coolant approaches the boiling point asymptotically
  // and the inventory falls while the heat keeps coming in.
  const coolantHeadroom = Math.max(0, COOLANT_BOIL_POINT - s.coolantTemp);
  const coolantAbsorption = Math.min(
    1,
    coolantHeadroom / COOLANT_APPROACH_SCALE,
  );
  const netCoolantHeat =
    (volume > 0 ? headExchange * 0.65 : 0) -
    radiatorLoss -
    (s.coolantTemp - c.ambient) * 0.0008;
  const coolantHeating = Math.max(0, netCoolantHeat);
  const storedHeat = coolantHeating * coolantAbsorption;
  const latentHeat = coolantHeating - storedHeat;
  s.coolantTemp +=
    ((storedHeat + Math.min(0, netCoolantHeat)) * dt) / coolingCapacity;
  if (latentHeat > 0 && volume > 0) {
    // The boiled coolant leaves the circuit as vapour.
    s.coolantLevel = clamp(
      (s.coolantLevel ?? c.coolant) - (latentHeat * dt) / COOLANT_LATENT_HEAT,
      0,
      100,
    );
  }
  s.oilTemp = approach(
    s.oilTemp,
    Math.min(
      OIL_TEMPERATURE_LIMIT,
      s.blockTemp + (heat > 0 ? 6 + Math.max(0, 1 - s.oilPressure) * 18 : 0),
    ),
    0.014 * (4.5 / spec.oilCapacity) * thermalMass,
    dt,
  );
}
