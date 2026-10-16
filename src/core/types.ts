export type Status = "OFF" | "CRANKING" | "RUNNING" | "STALLED" | "FAILED";
export type OilGrade =
  "0W-20" | "5W-30" | "5W-40" | "10W-40" | "20W-50" | "10W-60";
export type View = "Normal" | "X-Ray" | "Thermal" | "Stress" | "Fluids";
export type PartSlot =
  "rods" | "pistons" | "pump" | "radiator" | "turbo" | "springs";
export type EngineId = "i4-turbo" | "bmw-s85" | "audi-ea837";
export interface Setup {
  /** Optional in v1 saves; absent means the original turbo inline-four. */
  engineId?: EngineId;
  limiter: number;
  boost: number;
  oil: number;
  oilGrade: OilGrade;
  coolant: number;
  ambient: number;
  fan: boolean;
  oilPump: boolean;
  load: number;
  afr: number;
  /** Optional to preserve builds saved before the electrical/fault sandbox. */
  batteryCharge?: number;
  batteryConnected?: boolean;
  alternator?: boolean;
  spark?: number;
  /** Degrees BTDC; negative values fire after TDC. Legacy default: 12. */
  ignitionTiming?: number;
  /** Keep injection on lift-off for tuning experiments; default false. */
  overrunFuel?: boolean;
  gasketCondition?: number;
  pistonCondition?: number;
  /** Normalized internal turbo oil leakage, separate from external oil leaks. */
  turboOilLeak?: number;
  coolantLeak?: number;
  oilLeakRate?: number;
  clutchHealth?: number;
  gearboxOil?: number;
  gearCondition?: number;
  gearboxBearingCondition?: number;
  synchronizerCondition?: number;
  damagedGear?: number;
  gearboxLeak?: number;
  thermostat?: number;
  airFilterRestriction?: number;
  gearboxRating?: number;
  clutchRating?: number;
  finalDrive?: number;
  parts: Record<PartSlot, string>;
}
export interface Cylinder {
  compression: number;
  temp: number;
  piston: number;
  rod: number;
  bearing: number;
  valve: number;
  knock: number;
  lubrication: number;
  /** Residual separating film; not instantaneous pump pressure. */
  oilFilm?: number;
  bearingTemp?: number;
  /** Ignition/fuel firing availability, independent of mechanical compression. */
  combustion?: number;
}
export type FailureType =
  "bearing" | "rod" | "piston" | "valve" | "gasket" | "turbo";
export type FailureMechanism =
  | "valve-bend"
  | "valve-burn"
  | "valve-head-break"
  | "piston-fracture"
  | "piston-ring-land"
  | "piston-scuff"
  | "rod-fracture"
  | "rod-buckle"
  | "bearing-wipe"
  | "bearing-fatigue"
  | "gasket-blowout"
  | "gasket-warp"
  | "turbo-blade-break"
  | "turbo-bearing-rub";
export interface FailurePattern {
  mechanism: FailureMechanism;
  /** Stable material/shape variation, captured once. */
  seed: number;
  /** Local transverse direction, radians; severity is dimensionless, 0.5–1.5. */
  azimuth: number;
  severity: number;
  /** Local valve slot (0–3), not cylinder index. */
  valve: number;
  /** Whether a fragment breached the crankcase wall. */
  breach?: boolean;
}
export interface Failure {
  /** Captured crank phase preserves the mechanical pose at failure onset. */
  angle?: number;
  /** Optional: legacy replay snapshots keep their original failure geometry. */
  damage?: FailurePattern;
  type: FailureType;
  time: number;
  cylinder: number;
  rpm: number;
  cause: string;
  chain: string[];
}
export interface ExhaustState {
  /** Fraction of total flow reaching the intact outlet; legacy snapshots assume 1. */
  outletFraction?: number;
  flow: number;
  fuel: number;
  steam: number;
  oil: number;
  soot: number;
  condensation: number;
  oilBurned: number;
  coolantBurned: number;
  afterfireSequence: number;
  afterfireTime: number;
  afterfireStrength: number;
}
export interface EngineState {
  /** Captured engine identity; legacy replay frames default to i4-turbo. */
  engineId?: EngineId;
  /** Installed hardware captured independently in every replay frame. */
  parts?: Setup["parts"];
  /** Recorded gas composition, inventories and discrete exhaust combustion. */
  exhaust?: ExhaustState;
  time: number;
  runningTime: number;
  tick: number;
  status: Status;
  /** Catastrophic crank/reciprocating damage physically blocks rotation. */
  seized: boolean;
  activeCylinders: number;
  starterEngaged: boolean;
  /** Physical ignition-key START command, even when no current can flow. */
  starterRequested?: boolean;
  batteryVoltage?: number;
  batteryCharge?: number;
  starterCurrent?: number;
  /** Recorded circuit telemetry (A); battery current is positive when charging. */
  batteryCurrent?: number;
  alternatorCurrent?: number;
  electricalLoad?: number;
  /** Integrated motor rotor phase, including the starter reduction ratio. */
  starterAngle?: number;
  /** Live manual drivetrain controls; 0 is neutral, 1–5 forward gears. */
  gear: number;
  speedKph: number;
  clutch: number;
  brake: number;
  gearboxTemp: number;
  driveTorque: number;
  clutchTemp?: number;
  shiftRemaining?: number;
  pendingGear?: number;
  shiftEvent?: number;
  shiftRejected?: boolean;
  shiftRejectEvent?: number;
  automaticClutch?: number;
  transmission?: TransmissionState;
  /** Integrated wheel/output phase for continuous rendering and replay. */
  drivelineAngle: number;
  rpm: number;
  angle: number;
  /** Completed 720-degree cycles; keeps divided shaft phases continuous. */
  crankCycles?: number;
  torque: number;
  power: number;
  boost: number;
  afr: number;
  oilPressure: number;
  oilFlow: number;
  coolantFlow: number;
  intakeFlow: number;
  fanSpeed: number;
  fanAngle?: number;
  fanRotorSpeed?: number;
  turboAngle?: number;
  turboRotorSpeed?: number;
  /** Actual compressor rotor rpm; legacy/non-supercharged frames use 0. */
  superchargerRpm?: number;
  /** Actual compressor phase in radians, wrapped 2π; legacy default 0. */
  superchargerAngle?: number;
  /** Recirculation bypass: 0 closed, 1 fully open; legacy/non-Audi default 1. */
  superchargerBypass?: number;
  oilTemp: number;
  coolantTemp: number;
  blockTemp: number;
  headTemp: number;
  exhaustTemp: number;
  exhaustGasTemp?: number;
  /** Runtime coolant inventory (%), separate from the configured fill. */
  coolantLevel?: number;
  /** External coolant lost (%); excludes coolant consumed inside cylinders. */
  coolantSpilled?: number;
  turboTemp: number;
  friction: number;
  vibration: number;
  wear: number;
  stress: number;
  peakRpm: number;
  peakStress: number;
  fuelCut: boolean;
  throttle: number;
  throttlePlate?: number;
  manifoldPressureKpa?: number;
  idleTargetRpm?: number;
  idleIntegrator?: number;
  runStartTime?: number;
  overrunCut?: boolean;
  thermostatOpen?: number;
  radiatorFlow?: number;
  radiatorTemp?: number;
  intakeTemp?: number;
  /** Starter engagements since rebuild or stopped-engine conditioning. */
  startAttempts: number;
  /** Retained local cranking/ignition warmth, normalized to 0–1. */
  startWarmth: number;
  /** Runtime oil inventory; setup.oil is the amount filled at rebuild. */
  oilLevel: number;
  oilSpilled: number;
  oilLeak: number;
  oilLeakTime: number;
  oilSpray: number;
  crankcasePressure: number;
  limiterStress: number;
  oilQuality: number;
  cylinders: Cylinder[];
  health: {
    crank: number;
    turbo: number;
    oilPump: number;
    cooling: number;
    headGasket: number;
  };
  failure?: Failure;
  /** Unique component failures, retained through restarts until repair. */
  faults: Failure[];
  warnings: string[];
  impacts?: Impact[];
  impactSequence?: number;
  impactLeaks?: { oil: number; coolant: number; gearbox: number };
}
export interface TransmissionState {
  oilLevel: number;
  leakedOil: number;
  film: number;
  bearing: number;
  synchronizer: number;
  gears: number[];
  shock: number;
  bearingTemp: number;
  faults: string[];
  inputTorque?: number;
  rating?: number;
  finalDrive?: number;
  clutchRating?: number;
  debris?: number;
  shiftShock?: number;
  fatigue?: number[];
  clutch?: number;
}
export type ImpactTarget =
  | "supercharger-belt"
  | "starter"
  | "battery"
  | "intake"
  | "exhaust"
  | "alternator"
  | "fan"
  | "oil"
  | "coolant"
  | "block"
  | "head"
  | "turbo"
  | "gearbox"
  | "gear"
  | "clutch"
  | "piston"
  | "rod"
  | "bearing"
  | "valve"
  | "other";
export interface Strike {
  /** Optional local valve slot when the contacted mesh belongs to a valve. */
  valve?: number;
  /** Optional surface contract; absent in legacy snapshots. Thickness is millimetres. */
  material?: "thin" | "cast" | "steel" | "plastic";
  thickness?: number;
  direction?: [number, number, number];
  mesh: number;
  target: ImpactTarget;
  cylinder: number;
  point: [number, number, number];
  normal: [number, number, number];
  energy: number;
  gear?: number;
}
export interface Impact extends Strike {
  id: number;
  time: number;
  depth: number;
  radius: number;
  crack: boolean;
}
export interface LabEvent {
  time: number;
  message: string;
  kind: "info" | "warning" | "failure";
}
export interface SaveData {
  version: 1;
  setup: Setup;
  progress: { points: number; completed: string[]; unlocked: string[] };
  settings: { volume: number; quality: number };
  seed: number;
}
