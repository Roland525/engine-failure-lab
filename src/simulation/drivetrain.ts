import type { EngineState } from "../core/types";
import { clamp } from "../core/math";
import { gearRatios, updateTransmission } from "./transmission";
import { engineRpmPerKph } from "./drive-coupling";
import { getEngineSpec } from "../data/engines";

/** Five forward ratios, a 4.1 final drive, 0.31m wheels and a 1400kg vehicle. */
export function stepDrivetrain(
  s: EngineState,
  load: number,
  ambient: number,
  dt: number,
  clutchHealth = 1,
  gearboxLeak = 0,
  freeEngineTorque = 0,
) {
  const velocity = s.speedKph / 3.6;
  const ratio = gearRatios[s.gear] * (s.transmission?.finalDrive ?? 4.1);
  const slipRpm = s.rpm - s.speedKph * engineRpmPerKph(s);
  const shifting = (s.shiftRemaining ?? 0) > 0;
  const box = s.transmission;
  const gearHealth = s.gear > 0 ? (box?.gears[s.gear - 1] ?? 1) : 1;
  const healthyDrive = gearHealth >= 0.12 && (box?.bearing ?? 1) >= 0.12;
  const engagement = ratio > 0 && !shifting && healthyDrive ? 1 - s.clutch : 0;
  const fade = clamp(
    1 - Math.max(0, (s.clutchTemp ?? ambient) - 220) / 400,
    0.15,
    1,
  );
  const capacity =
    (box?.clutchRating ?? 450) *
    clamp(clutchHealth) *
    (box?.clutch ?? 1) *
    fade *
    clamp(gearHealth / 0.6);
  if (
    box &&
    Math.abs(slipRpm) > 800 &&
    engagement > 0.1 &&
    (s.clutchTemp ?? ambient) > 200
  ) {
    box.clutch = clamp(
      (box.clutch ?? 1) -
        Math.max(0, (s.clutchTemp ?? ambient) - 200) * 0.00001 * dt,
    );
  }
  const rolling =
    velocity > 0.02 ? 130 + 0.42 * velocity * velocity + load * 250 : 0;
  const roadForce = rolling + s.brake * 10500;
  // A seated clutch constrains both inertias. The old purely viscous coupling
  // needed permanent slip to transmit any torque, even with healthy friction.
  const rpmPerVelocity = engineRpmPerKph(s) * 3.6;
  const reactionToAcceleration = (ratio * 0.92) / (0.31 * 1400);
  // This inverse inertia must match the crank's response in Engine.step.
  // Otherwise static clutch friction creates artificial slip every step.
  const rpmPerTorqueSecond = getEngineSpec(s.engineId).naturallyAspirated
    ? 42 / 1.8
    : 42;
  const holdingTorque =
    (slipRpm / Math.max(dt, 1e-5) +
      freeEngineTorque * rpmPerTorqueSecond +
      (roadForce / 1400) * rpmPerVelocity) /
    (rpmPerTorqueSecond + reactionToAcceleration * rpmPerVelocity);
  // Static and sliding friction share the same continuous force limit. Partial
  // pedal travel can already hold the shaft if the requested torque fits it;
  // no last-millimetre switch from a viscous coupling to a rigid one is needed.
  const availableTorque = capacity * engagement * engagement;
  const reaction =
    engagement > 0
      ? clamp(holdingTorque, -availableTorque, availableTorque)
      : 0;
  s.driveTorque = reaction * ratio * 0.92;
  if (box) box.inputTorque = reaction;
  const acceleration = (s.driveTorque / 0.31 - roadForce) / 1400;
  s.speedKph = Math.max(0, velocity + acceleration * dt) * 3.6;
  s.drivelineAngle += (s.speedKph / 3.6 / 0.31) * dt;
  const slipPower = Math.abs((reaction * slipRpm * Math.PI * 2) / 60);
  const gearLoss = Math.abs((s.driveTorque * velocity) / 0.31) * 0.025;
  s.clutchTemp =
    (s.clutchTemp ?? ambient) +
    (slipPower / 9000 - ((s.clutchTemp ?? ambient) - ambient) * 0.025) * dt;
  s.gearboxTemp +=
    ((slipPower * 0.3 + gearLoss) / 18000 +
      s.rpm / 500000 -
      (s.gearboxTemp - ambient) * 0.007) *
    dt;
  if (shifting) {
    s.shiftRemaining = Math.max(0, (s.shiftRemaining ?? 0) - dt);
    if (s.shiftRemaining < 1e-8) {
      s.shiftRemaining = 0;
      s.gear = s.pendingGear ?? s.gear;
      s.pendingGear = undefined;
    }
  }
  updateTransmission(s, dt, gearboxLeak);
  return reaction;
}
