import type { EngineId, Setup } from "../core/types";
import { defaultSetup } from "./catalog";

export interface EngineSpec {
  id: EngineId;
  name: string;
  cylinderCount: number;
  displacementLiters: number;
  /** Degrees; zero denotes an inline layout. */
  bankAngle: number;
  redline: number;
  idleRpm: number;
  /** Nm at peakTorqueRpm. */
  maxTorque: number;
  peakTorqueRpm: number;
  peakPowerKw: number;
  peakPowerRpm: number;
  naturallyAspirated: boolean;
  induction: "turbo" | "natural" | "supercharger";
  /** Laboratory calibration, not sourced ECU fuel cut or valvetrain failure speed. */
  valveLimit: number;
  /** Calibrated relative inertia; shared by crank and static clutch solver. */
  inertiaScale: number;
  frictionScale: number;
  thermalMass: number;
  coolingCapacity: number;
  dynoScale: number;
  stressRpm: number;
  /** Physical zero-based cylinder indices in ignition sequence. */
  firingOrder: readonly number[];
  /** Firing TDC in radians of a 720-degree cycle, indexed by physical cylinder. */
  firingAngles: readonly number[];
  /** Litres of configured inventory; Audi published capacity includes filter, not verified service-change fill. */
  oilCapacity: number;
}

// S85 factory data: BMW ST505 E60 M5, S85 Engine / Engine Management;
// https://bmwrepairguide.com/virtual-library/technical-training/ST505-E60-M5-Complete-Vehicle.pdf
// and BMW's 2004 press release THE NEW BMW M5 (T0018520EN_US).
// Shared crankpins in the 90° V10 give alternating 90° / 54° ignition gaps.
const degrees = (angles: number[]) =>
  angles.map((angle) => (angle * Math.PI) / 180);
export const engineSpecs: Record<EngineId, EngineSpec> = {
  "i4-turbo": {
    id: "i4-turbo",
    name: "Turbo Inline-4",
    cylinderCount: 4,
    displacementLiters: 2,
    bankAngle: 0,
    redline: 7000,
    idleRpm: 850,
    maxTorque: 280,
    peakTorqueRpm: 3500,
    peakPowerKw: 150,
    peakPowerRpm: 6000,
    naturallyAspirated: false,
    induction: "turbo",
    valveLimit: 8500,
    inertiaScale: 1,
    frictionScale: 1,
    thermalMass: 1,
    coolingCapacity: 1,
    dynoScale: 1,
    stressRpm: 8500,
    firingOrder: [0, 2, 3, 1],
    firingAngles: degrees([0, 540, 180, 360]),
    oilCapacity: 4.5,
  },
  "bmw-s85": {
    id: "bmw-s85",
    name: "BMW S85B50 · 5.0 V10",
    cylinderCount: 10,
    displacementLiters: 4.999,
    bankAngle: 90,
    redline: 8250,
    idleRpm: 850,
    maxTorque: 520,
    peakTorqueRpm: 6100,
    peakPowerKw: 373,
    peakPowerRpm: 7750,
    naturallyAspirated: true,
    induction: "natural",
    valveLimit: 9000,
    inertiaScale: 1.8,
    frictionScale: 1.55,
    thermalMass: 1.8,
    coolingCapacity: 2,
    dynoScale: 2,
    stressRpm: 9500,
    firingOrder: [0, 5, 4, 9, 1, 6, 2, 7, 3, 8],
    firingAngles: degrees([0, 288, 432, 576, 144, 90, 378, 522, 666, 234]),
    oilCapacity: 9.3,
  },
  "audi-ea837": {
    id: "audi-ea837",
    name: "Audi EA837 · 3.0 TFSI V6",
    cylinderCount: 6,
    displacementLiters: 2.995,
    bankAngle: 90,
    // July 2010 A7: 440 Nm at 2900–4500, 220 kW at 5250–6500.
    // 7000 rpm is the laboratory limiter, not a documented A7 ECU cut-off.
    redline: 7000,
    idleRpm: 850,
    maxTorque: 440,
    peakTorqueRpm: 2900,
    peakPowerKw: 220,
    peakPowerRpm: 5250,
    naturallyAspirated: false,
    induction: "supercharger",
    valveLimit: 7800,
    inertiaScale: 1.3,
    frictionScale: 1.25,
    thermalMass: 1.4,
    coolingCapacity: 1.5,
    dynoScale: 1.5,
    stressRpm: 8500,
    firingOrder: [0, 3, 2, 5, 1, 4],
    firingAngles: degrees([0, 480, 240, 120, 600, 360]),
    oilCapacity: 8.1,
  },
};

/** Unknown/absent runtime identity uses the legacy I4; save validation rejects unknown ids. */
export const getEngineSpec = (id?: string): EngineSpec =>
  id === "bmw-s85" || id === "audi-ea837"
    ? engineSpecs[id]
    : engineSpecs["i4-turbo"];

/** Fresh experiment defaults; changing parts later never invokes this rebuild helper. */
export function engineSetup(id?: string): Setup {
  const spec = getEngineSpec(id);
  return {
    ...structuredClone(defaultSetup),
    engineId: spec.id,
    ...(spec.id === "audi-ea837"
      ? {
          limiter: spec.redline,
          boost: 0.8,
          oil: spec.oilCapacity,
          gearboxRating: 550,
          clutchRating: 650,
        }
      : {}),
    ...(spec.naturallyAspirated
      ? {
          limiter: spec.redline,
          boost: 0,
          oil: spec.oilCapacity,
          oilGrade: "10W-60",
          gearboxRating: 650,
          clutchRating: 750,
          afr: 12.8,
        }
      : {}),
  };
}
