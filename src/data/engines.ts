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
  /** Physical zero-based cylinder indices in ignition sequence. */
  firingOrder: readonly number[];
  /** Firing TDC in radians of a 720-degree cycle, indexed by physical cylinder. */
  firingAngles: readonly number[];
  /** Litres, service fill; not a pressure or residual film quantity. */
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
    firingOrder: [0, 5, 4, 9, 1, 6, 2, 7, 3, 8],
    firingAngles: degrees([0, 288, 432, 576, 144, 90, 378, 522, 666, 234]),
    oilCapacity: 9.3,
  },
};

/** Unknown/absent runtime identity uses the legacy I4; save validation rejects unknown ids. */
export const getEngineSpec = (id?: string): EngineSpec =>
  id === "bmw-s85" ? engineSpecs["bmw-s85"] : engineSpecs["i4-turbo"];

/** Fresh experiment defaults; changing parts later never invokes this rebuild helper. */
export function engineSetup(id?: string): Setup {
  const spec = getEngineSpec(id);
  return {
    ...structuredClone(defaultSetup),
    engineId: spec.id,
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
