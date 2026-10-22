import type { EngineState, Status, FailureType, Failure } from "../core/types";
import { revMatchTarget } from "../simulation/transmission";
import { accessoryCondition } from "../simulation/electrical";
import { approvedS85Recordings, type S85RecordingBank } from "./s85-recordings";
import {
  S85RecordingPlayer,
  createS85RecordingOutput,
} from "./s85-recording-player";
export type DamageSound =
  | FailureType
  | "gear"
  | "selector"
  | "hammer-sheet"
  | "hammer-cast"
  | "hammer-steel";
export interface DamageSoundEvent {
  kind: DamageSound;
  strength: number;
}
/**
 * A backwards jump past this much simulation time is a replay rewind (Lab
 * replays a recorded window), not the single stale frame the timeline guards
 * against. Only a rewind re-announces the discrete events the replay passes.
 */
const REWIND_THRESHOLD = 0.5;

/**
 * What one forward pass has already announced.
 *
 * The live engine and a replayed window are two different passes over the
 * same events: the live engine announces an event once, a replay announces
 * the events it passes again, and the live engine must not sound them twice
 * when the replay hands control back. Two sets of marks keep that apart.
 */
interface PassMarks {
  /** The time floor: an event older than this belongs to an earlier pass. */
  highWater: number;
  /** Failure identities announced in this pass. */
  failures: Set<string>;
  /** The highest impact id consumed in this pass. */
  hammer: number;
  /** The highest exhaust afterfire sequence consumed in this pass. */
  afterfire: number;
  /** The highest gear-selector rejection counter consumed in this pass. */
  reject: number;
  /** The gearbox fault identities announced in this pass. */
  boxFaults: Set<string>;
}

const freshMarks = (): PassMarks => ({
  highWater: -1,
  failures: new Set(),
  hammer: 0,
  afterfire: 0,
  reject: -1,
  boxFaults: new Set(),
});

export interface AudioFrame {
  /** Runtime S85 recording handoff, 0..1; absent/legacy keeps procedural tone. */
  recordedTone?: number;
  /** Legacy frames default to I4; ten/six-cylinder arrays identify S85/Audi. */
  engineId?: "i4-turbo" | "bmw-s85" | "audi-ea837";
  /** Recorded rotor revolutions/minute; absent/legacy means 0, not crank-derived. */
  superchargerRpm?: number;
  /** Recorded recirculation bypass, 0 closed…1 open; absent/legacy means open. */
  superchargerBypass?: number;
  /** 0…1 escaped flow, from simulation exhaust.outletFraction; default 0. */
  exhaustLeak?: number;
  /** 0…1 dent restriction from recorded impacts, same as simulation; default 0. */
  exhaustRestriction?: number;
  rpm: number;
  throttle: number;
  status: Status;
  boost: number;
  wear: number;
  knock: number;
  dry: number;
  limiter: boolean;
  /** Actual ECU cut; absent on legacy audio frames with a synthetic limiter gate. */
  combustionCut?: boolean;
  volume: number;
  audible: boolean;
  impact: number;
  blowoff: number;
  spray: number;
  failureType?: FailureType;
  starterEdge?: number;
  /** Physical cylinder order, not firing order; zero means no combustion. */
  cylinderPower?: number[];
  /** Fuel-off pumping still produces compression and mechanical sound. */
  overrun?: boolean;
  cylinderCompression?: number[];
  seized?: boolean;
  starterEngaged?: boolean;
  load?: number;
  turboHealth?: number;
  gasketLeak?: number;
  batteryVoltage?: number;
  starterCurrent?: number;
  gearLoad?: number;
  gearMeshHz?: number;
  clutchSlip?: number;
  /** One-frame engagement transient, consumed by AudioTimeline. */
  shift?: number;
  gearDamage?: number;
  damageEvents?: DamageSoundEvent[];
  bearingKnock?: number[];
  valveTick?: number[];
  pistonSlap?: number[];
  gearboxBearingDamage?: number;
  gearRotationHz?: number;
  /** One simulation-owned exhaust combustion event; zero means no event. */
  afterfire?: number;
}

/** Events belong to forward simulation time, rather than render frames. */
export class AudioTimeline {
  private engineKey = "";
  private highWater = -1;
  private throttle = 0;
  private boost = 0;
  private starter = false;
  private eventUntil = -1;
  private shiftHighWater = -1;
  private pendingShift = false;
  /**
   * The live engine's own state object. The coordinator feeds that same
   * object for every live frame and the recorded snapshots (structured
   * clones) for a replay, so the object identity tells a live frame from a
   * recorded one. The simulation time cannot: the live engine is frozen
   * while a replay plays, so the first live frame after a replay carries the
   * same time as the last recorded frame.
   */
  private liveState: EngineState | null = null;
  private wasLive = true;
  /**
   * What the live engine has already announced. A replay never clears it,
   * so handing control back to the live engine cannot sound an event twice.
   */
  private live = freshMarks();
  /** What the current recorded pass has announced; a rewind starts a new one. */
  private pass = freshMarks();
  /** A rewind re-baselines transient detectors when recorded time advances. */
  private primedEdges = false;

  reset() {
    this.engineKey = "";
    this.highWater = -1;
    this.throttle = this.boost = 0;
    this.starter = false;
    this.eventUntil = -1;
    this.shiftHighWater = -1;
    this.pendingShift = false;
    this.liveState = null;
    this.wasLive = true;
    this.live = freshMarks();
    this.pass = freshMarks();
    this.primedEdges = false;
  }

  /**
   * Start a new recorded pass after the simulation time jumps back, which is
   * what a replay start or scrub looks like from here.
   *
   * The recorded pass re-announces the events it passes — a failure, a hammer
   * strike, an afterfire, a selector rejection — exactly once per pass. The
   * live pass keeps its own marks, so the live engine does not sound those
   * events a second time when the replay hands control back. Continuous
   * synthesis state and the shift latch are kept: a shift that was already
   * consumed must not repeat.
   */
  private rewind(s: EngineState) {
    this.pass = freshMarks();
    this.pass.highWater = s.time;
    // Snapshot counters and persistent gearbox faults already belong to the
    // baseline. Only subsequent changes represent events in this window.
    this.pass.afterfire = s.exhaust?.afterfireSequence ?? 0;
    this.pass.reject = s.shiftRejectEvent ?? 0;
    this.pass.boxFaults = new Set(s.transmission?.faults ?? []);
    this.highWater = s.time;
    // The previous pass's event tail must not keep frames audible in the replay.
    this.eventUntil = -1;
    this.primedEdges = true;
  }

  update(
    s: EngineState,
    throttle: number,
    paused: boolean,
    volume: number,
  ): AudioFrame {
    const engineId =
      (s as EngineState & { engineId?: AudioFrame["engineId"] }).engineId ??
      (s.cylinders.length === 10
        ? "bmw-s85"
        : s.cylinders.length === 6
          ? "audi-ea837"
          : "i4-turbo");
    if (this.engineKey && this.engineKey !== engineId) this.reset();
    this.engineKey = engineId;
    // A live frame is the live engine's own state; a recorded frame is one of
    // the replay snapshots. The first frame the timeline sees is the live one.
    if (this.liveState === null) this.liveState = s;
    const live = s === this.liveState;
    const resumingLive = live && !this.wasLive;
    this.wasLive = live;
    // Lab replays a recorded window without rebuilding the timeline, so a
    // replay start or scrub reaches here as a large backwards jump. A jump to
    // the stale OFF/time=0 frame is not a replay and stays silent; only an
    // explicit rebuild starts a new timeline (EngineAudio.reset is called by
    // the coordinator).
    const rewound = s.time > 0 && s.time < this.highWater - REWIND_THRESHOLD;
    if (rewound) this.rewind(s);
    const marks = live ? this.live : this.pass;
    const forward = s.time > this.highWater;
    // Older replay snapshots may predate the explicit starter/fault fields.
    const mechanical = s as EngineState & {
      starterEngaged?: boolean;
      seized?: boolean;
      faults?: Failure[];
      driveTorque?: number;
      batteryVoltage?: number;
      starterCurrent?: number;
      shiftEvent?: number;
      shiftRemaining?: number;
      superchargerRpm?: number;
      superchargerBypass?: number;
    };
    const voltage = Math.max(
      0,
      Math.min(16, mechanical.batteryVoltage ?? 10.8),
    );
    const starter =
      voltage > 2 && (mechanical.starterEngaged ?? s.status === "CRANKING");
    if (resumingLive || (this.primedEdges && forward)) {
      // Source switches rebase immediately, including at equal time, so the
      // next live operator action remains an edge. Rewinds wait for playback.
      this.starter = starter;
      this.throttle = throttle;
      this.boost = s.boost;
      this.primedEdges = false;
    }
    const starterEdge =
      forward && !paused && volume > 0
        ? starter && !this.starter
          ? 1
          : !starter && this.starter && voltage > 2
            ? -1
            : 0
        : 0;
    let impact = 0;
    let shift = 0;
    const damageEvents: DamageSoundEvent[] = [];
    const canEmit = forward && this.highWater >= 0 && !paused && volume > 0;
    const afterfireSequence = s.exhaust?.afterfireSequence ?? 0;
    const afterfire =
      canEmit &&
      afterfireSequence > marks.afterfire &&
      s.time - (s.exhaust?.afterfireTime ?? -10) < 0.25
        ? (s.exhaust?.afterfireStrength ?? 0)
        : 0;
    if (forward) marks.afterfire = Math.max(marks.afterfire, afterfireSequence);
    if (forward) {
      const faults = s.transmission?.faults ?? [];
      for (const fault of faults) {
        if (
          canEmit &&
          !marks.boxFaults.has(fault) &&
          (s.rpm > 50 || s.speedKph > 1)
        ) {
          damageEvents.push({
            kind: fault.startsWith("gear:")
              ? "gear"
              : fault === "selector"
                ? "selector"
                : "bearing",
            strength: 0.8,
          });
        }
      }
      marks.boxFaults = new Set(faults);
      const rejected = s.shiftRejectEvent ?? 0;
      if (canEmit && rejected > marks.reject)
        damageEvents.push({
          kind: "selector",
          strength: s.rpm > 50 ? 0.65 : 0.3,
        });
      marks.reject = Math.max(marks.reject, rejected);
    }
    const shiftEvent = Math.max(0, mechanical.shiftEvent ?? 0);
    if (s.time < this.highWater || paused || volume <= 0)
      this.pendingShift = false;
    if (forward) {
      if (shiftEvent > this.shiftHighWater) {
        this.pendingShift = this.shiftHighWater >= 0 && !paused && volume > 0;
        this.shiftHighWater = shiftEvent;
      }
      if (
        this.pendingShift &&
        s.gear === 0 &&
        (mechanical.shiftRemaining ?? 0) <= 0
      )
        this.pendingShift = false;
      if (
        this.pendingShift &&
        (mechanical.shiftRemaining ?? 0) <= 0 &&
        s.clutch <= 0.3
      ) {
        shift =
          s.rpm > 0 && !mechanical.seized
            ? 0.14 +
              Math.min(1, Math.abs(s.transmission?.inputTorque ?? 0) / 450) *
                0.24 +
              (s.transmission?.shiftShock ?? 0) * 0.45
            : 0;
        this.pendingShift = false;
      }
    }
    let failureType = s.failure?.type;
    const faults = mechanical.faults?.length
      ? mechanical.faults
      : s.failure
        ? [s.failure]
        : [];
    for (const fault of faults) {
      // One identity per pass: a replay re-announces the failure, the live
      // engine does not sound it again when the replay hands control back.
      const key = `${fault.time}:${fault.type}:${fault.cylinder}`;
      if (!marks.failures.has(key)) {
        if (forward && this.highWater >= 0 && !paused && volume > 0) {
          impact = fault.type === "rod" || fault.type === "piston" ? 1 : 0.65;
          failureType = fault.type;
          damageEvents.push({ kind: fault.type, strength: impact });
        }
        marks.failures.add(key);
      }
    }
    for (const hit of s.impacts ?? []) {
      if (hit.id <= marks.hammer) continue;
      if (
        forward &&
        !paused &&
        volume > 0 &&
        hit.time >= (marks.highWater < 0 ? s.time - 0.05 : marks.highWater)
      ) {
        const strength = 0.2 + hit.energy / 250;
        const material =
          hit.material ??
          (["oil", "coolant"].includes(hit.target)
            ? "thin"
            : ["head", "block", "turbo", "gearbox"].includes(hit.target)
              ? "cast"
              : "steel");
        impact = Math.max(impact, strength);
        damageEvents.push({
          kind:
            material === "thin" || material === "plastic"
              ? "hammer-sheet"
              : material === "cast"
                ? "hammer-cast"
                : "hammer-steel",
          strength,
        });
      }
      // A strike exactly at the window boundary remains an event to replay;
      // older strikes are consumed by the baseline without making a sound.
      if (forward || hit.time < s.time) marks.hammer = hit.id;
    }
    if (impact > 0 || damageEvents.length) this.eventUntil = s.time + 0.3;
    if (afterfire > 0)
      this.eventUntil = Math.max(this.eventUntil, s.time + 0.3);
    if (starterEdge) this.eventUntil = Math.max(this.eventUntil, s.time + 0.15);
    const rotating =
      s.rpm > 0 && !mechanical.seized && (s.status !== "CRANKING" || starter);
    const audible =
      !paused &&
      (rotating || (s.time >= this.highWater && s.time < this.eventUntil));
    const blowoff =
      engineId === "i4-turbo" &&
      forward &&
      audible &&
      volume > 0 &&
      this.throttle > 0.45 &&
      throttle < this.throttle - 0.25
        ? Math.min(1.5, this.boost)
        : 0;
    if (forward) {
      this.highWater = s.time;
      marks.highWater = s.time;
      this.throttle = throttle;
      this.boost = s.boost;
      this.starter = starter;
    }
    const engaged =
      rotating &&
      s.status === "RUNNING" &&
      s.gear > 0 &&
      (mechanical.shiftRemaining ?? 0) <= 0 &&
      s.clutch < 0.99;
    const gearLoad = engaged
      ? Math.min(1, Math.abs(mechanical.driveTorque ?? 0) / 1100) *
        (1 - s.clutch)
      : 0;
    const ratio = [0, 3.6, 2.15, 1.45, 1.05, 0.82][s.gear] ?? 0;
    const drivenRpm =
      (((s.speedKph / 3.6 / 0.31) * 60) / (Math.PI * 2)) *
      ratio *
      (s.transmission?.finalDrive ?? 4.1);
    const clutchSlip = engaged
      ? gearLoad * Math.min(1, Math.abs(s.rpm - drivenRpm) / 1800)
      : 0;
    const matching = revMatchTarget(s) !== undefined;
    const shiftingUp =
      (s.shiftRemaining ?? 0) > 0 &&
      (s.pendingGear ?? 0) > s.gear &&
      s.gear > 0;
    return {
      engineId,
      superchargerRpm:
        engineId === "audi-ea837"
          ? Math.max(0, Math.min(50000, mechanical.superchargerRpm ?? 0))
          : 0,
      superchargerBypass:
        engineId === "audi-ea837"
          ? Math.max(0, Math.min(1, mechanical.superchargerBypass ?? 1))
          : 1,
      exhaustLeak: 1 - Math.max(0, Math.min(1, s.exhaust?.outletFraction ?? 1)),
      exhaustRestriction: 1 - accessoryCondition(s, "exhaust"),
      rpm: Math.max(0, Math.min(20000, s.rpm)),
      throttle: Math.max(
        0,
        Math.min(
          1,
          matching || shiftingUp
            ? Math.sqrt(Math.max(0, s.throttlePlate ?? throttle * throttle))
            : throttle,
        ),
      ),
      status: s.status,
      boost: engineId === "bmw-s85" ? 0 : Math.max(0, Math.min(4, s.boost)),
      wear: Math.max(0, Math.min(1, s.wear)),
      knock: Math.max(0, ...s.cylinders.map((c) => c.knock)),
      dry:
        1 -
        Math.max(
          0,
          Math.min(
            1,
            s.cylinders.reduce((a, c) => a + c.lubrication, 0) /
              Math.max(1, s.cylinders.length),
          ),
        ),
      limiter: s.fuelCut && !s.overrunCut && !matching,
      combustionCut: !!s.fuelCut,
      overrun: !!s.overrunCut,
      cylinderCompression: s.cylinders.map((c) =>
        Math.max(0, Math.min(1, c.compression)),
      ),
      volume: Math.max(0, Math.min(1, volume)),
      audible,
      impact,
      blowoff,
      spray: Math.max(0, Math.min(1, s.oilSpray)),
      failureType,
      starterEdge,
      starterEngaged: starter,
      seized:
        mechanical.seized ??
        (s.status === "FAILED" &&
          (s.failure?.type === "bearing" ||
            s.failure?.type === "rod" ||
            s.failure?.type === "piston")),
      cylinderPower: s.cylinders.map((c) =>
        Math.max(
          0,
          Math.min(
            1,
            // Compression already includes the simulation's gasket pressure loss.
            // Multiplying by gasket health again can silence a restartable cylinder.
            c.compression * Math.min(c.piston, c.valve) * (c.combustion ?? 1),
          ),
        ),
      ),
      load: Math.max(
        0,
        Math.min(
          1,
          Math.max(Math.abs(mechanical.driveTorque ?? 0), Math.abs(s.torque)) /
            350,
        ),
      ),
      turboHealth:
        engineId !== "i4-turbo" ? 1 : Math.max(0, Math.min(1, s.health.turbo)),
      gasketLeak: 1 - Math.max(0, Math.min(1, s.health.headGasket)),
      batteryVoltage: voltage,
      starterCurrent: Math.max(
        0,
        Math.min(600, mechanical.starterCurrent ?? 190),
      ),
      gearLoad,
      gearMeshHz: Math.max(
        80,
        Math.min(3800, (s.rpm / 60) * (17 + s.gear * 2)),
      ),
      clutchSlip,
      shift,
      damageEvents: damageEvents.slice(-8),
      afterfire,
      bearingKnock: s.cylinders.map((c) =>
        Math.max(0, Math.min(1, 1 - c.bearing)),
      ),
      valveTick: s.cylinders.map((c) => Math.max(0, Math.min(1, 1 - c.valve))),
      pistonSlap: s.cylinders.map((c) =>
        Math.max(0, Math.min(1, 1 - c.piston)),
      ),
      gearboxBearingDamage:
        rotating && s.clutch < 0.99 && (s.transmission?.bearing ?? 1) >= 0.12
          ? 1 - (s.transmission?.bearing ?? 1)
          : 0,
      gearRotationHz:
        rotating && (s.transmission?.bearing ?? 1) >= 0.12 ? s.rpm / 60 : 0,
      gearDamage:
        rotating &&
        s.status === "RUNNING" &&
        s.gear > 0 &&
        (s.transmission?.bearing ?? 1) >= 0.12
          ? Math.min(
              1,
              Math.max(
                0,
                1 - (s.transmission?.gears[s.gear - 1] ?? 1),
                1 - (s.transmission?.bearing ?? 1),
              ),
            )
          : 0,
    };
  }
}

/** Combustion is a train of short pressure/noise grains, not sustained oscillators.
 * Each firing has its own cylinder, compression, texture and intake response.
 * All runtime dependencies stay inside this factory for worklet serialization. */
function createEngineSynth(sampleRate: number) {
  let frame: AudioFrame = {
    rpm: 0,
    throttle: 0,
    status: "OFF",
    boost: 0,
    wear: 0,
    knock: 0,
    dry: 0,
    limiter: false,
    volume: 0,
    audible: false,
    impact: 0,
    blowoff: 0,
    spray: 0,
  };
  const dt = 1 / sampleRate;
  let seed = 0x51f15e;
  function noise() {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 2147483648 - 1;
  }
  // Finite pressure grains contain a fast exhaust front, a slower return wave,
  // and turbulent gas. No resonance continues after its firing envelope ends.
  const grainLength = Math.ceil(sampleRate * 0.032);
  let ringLength = 1;
  while (ringLength < grainLength * 2) ringLength *= 2;
  const mask = ringLength - 1;
  const exhaustRing = new Float32Array(ringLength);
  const bankARing = new Float32Array(ringLength);
  const bankBRing = new Float32Array(ringLength);
  const intakeRing = new Float32Array(ringLength);
  const damageRing = new Float32Array(ringLength);
  // Short, independently decaying structural modes; never persistent oscillators.
  const damageProfiles: Record<DamageSound, number[]> = {
    rod: [115, 670, 0.045, 0.28, 2.6, 0.5, 0.5],
    piston: [260, 2350, 0.05, 0.28, 1.8, 0.55, 0.65],
    bearing: [420, 1500, 0.075, 0.28, 0.4, 0.15, 1.3],
    valve: [980, 4300, 0.034, 0.2, 0.25, 0.75, 0.35],
    gasket: [200, 1100, 0.11, 0.28, 0.4, 0.05, 1],
    turbo: [1700, 6000, 0.05, 0.28, 0.18, 0.5, 0.8],
    gear: [380, 2700, 0.07, 0.28, 1.1, 0.7, 0.55],
    selector: [900, 3200, 0.048, 0.24, 0.3, 0.55, 0.65],
    "hammer-sheet": [190, 1230, 0.061, 0.25, 1.2, 0.8, 0.18],
    "hammer-cast": [390, 1630, 0.032, 0.19, 1.1, 0.45, 0.35],
    "hammer-steel": [760, 3480, 0.053, 0.26, 0.55, 0.9, 0.15],
  };
  const damageVoices: { age: number; strength: number; profile: number[] }[] =
    [];
  const grains: Float32Array[] = [];
  const intakeGrains: Float32Array[] = [];
  for (let variant = 0; variant < 80; variant++) {
    const grain = new Float32Array(grainLength);
    const intake = new Float32Array(grainLength);
    let body = 0,
      rasp = 0,
      breath = 0;
    const bodyFilter =
      1 - Math.exp(-2 * Math.PI * (180 + (variant % 8) * 13) * dt);
    const raspFilter =
      1 - Math.exp(-2 * Math.PI * (1600 + (variant % 8) * 95) * dt);
    for (let i = 0; i < grainLength; i++) {
      const t = i * dt,
        n = noise();
      body += (n - body) * bodyFilter;
      rasp += (n - rasp) * raspFilter;
      breath += (n - breath) * 0.18;
      const attack = 1 - Math.exp(-t / 0.00018);
      const end = Math.min(1, (grainLength - 1 - i) / (sampleRate * 0.002));
      // A sharp pressure front followed by a signed exhaust return, with
      // cylinder-specific widths; there is no sinusoidal body oscillator.
      const width = 0.0023 + (variant % 8) * 0.00016;
      const pressure = 0.9 * Math.exp(-t / width) - 0.3 * Math.exp(-t / 0.01);
      grain[i] =
        attack *
        end *
        (pressure + (body * 2.1 + (rasp - body) * 0.65) * Math.exp(-t / 0.007));
      intake[i] = attack * end * breath * Math.exp(-t / 0.007);
    }
    grains.push(grain);
    intakeGrains.push(intake);
  }
  const runtimeSeed = seed;
  // The S85 has its own finite impulse response. The I4 grain bank and its
  // random sequence above remain unchanged, including for old replay frames.
  const s85Pressure = new Float32Array(grainLength);
  const s85Front = new Float32Array(grainLength);
  const s85Intake = new Float32Array(grainLength);
  {
    const grain = s85Pressure,
      edge = s85Front,
      intake = s85Intake;
    let grainSum = 0,
      edgeSum = 0,
      intakeSum = 0,
      windowSum = 0;
    for (let j = 0; j < grainLength; j++) {
      const t = j * dt;
      const end = Math.min(1, (grainLength - 1 - j) / (sampleRate * 0.002));
      // Smooth signed compression/expansion fronts. Strong flow steepens the
      // front instead of transposing a collection of ringing metallic grains.
      const bodyPosition = (t - 0.0018) / 0.00045;
      const frontPosition = (t - 0.001) / 0.00011;
      const recoveryPosition = (t - 0.007) / 0.0028;
      grain[j] =
        end *
        (-bodyPosition * Math.exp(-bodyPosition * bodyPosition) * 2.2 -
          recoveryPosition *
            Math.exp(-recoveryPosition * recoveryPosition) *
            0.25);
      edge[j] =
        end *
        (1 - 2 * frontPosition * frontPosition) *
        Math.exp(-frontPosition * frontPosition) *
        2.1;
      // A smooth valve-flow acceleration/deceleration pair excites the airbox.
      // Duration follows crank speed at scheduling, rather than a pitched grain.
      const x = (t - 0.003) / 0.00045;
      // Two compact valve-flow fronts retain upper engine orders under load.
      // They are scheduled by the real cylinder events, never a free-running
      // pitched oscillator or noise layer masking missing combustion.
      const lip = (t - 0.0034) / 0.00016;
      intake[j] =
        end *
        (x * Math.exp(-x * x) * 1.05 +
          (1 - 2 * lip * lip) * Math.exp(-lip * lip) * 0.32);
      grainSum += grain[j];
      edgeSum += edge[j];
      intakeSum += intake[j];
      windowSum += end * (1 - Math.exp(-t / 0.001)) * Math.exp(-t / 0.005);
    }
    for (let j = 0; j < grainLength; j++) {
      const t = j * dt;
      const window =
        (Math.min(1, (grainLength - 1 - j) / (sampleRate * 0.002)) *
          (1 - Math.exp(-t / 0.001)) *
          Math.exp(-t / 0.005)) /
        windowSum;
      grain[j] -= grainSum * window;
      edge[j] -= edgeSum * window;
      intake[j] -= intakeSum * window;
    }
  }
  // A separate broad pressure/return pair for the even-firing V6. No random
  // calls here: adding an engine must not alter legacy grain/runtime sequences.
  const audiPressure = new Float32Array(grainLength);
  const audiIntake = new Float32Array(grainLength);
  for (let j = 0; j < grainLength; j++) {
    const t = j * dt,
      end = Math.min(1, (grainLength - 1 - j) / (sampleRate * 0.002));
    const front = (t - 0.0027) / 0.00125,
      recovery = (t - 0.0072) / 0.0025;
    audiPressure[j] =
      end *
      (-front * Math.exp(-front * front) * 1.5 +
        recovery * Math.exp(-recovery * recovery) * 0.28);
    const flow = (t - 0.004) / 0.0014;
    audiIntake[j] = end * flow * Math.exp(-flow * flow) * 0.6;
  }
  let engineKey = "",
    s85 = false,
    audi = false,
    cylinderCount = 4;
  // BMW Aftersales Training, M3 Complete Vehicle: S85 order and 90/54°
  // alternating ignition spacing. Physical numbering is 1–5 / 6–10.
  const i4Order = [0, 2, 3, 1];
  const s85Order = [0, 5, 4, 9, 1, 6, 2, 7, 3, 8];
  const audiOrder = [0, 3, 2, 5, 1, 4];
  let rotorRpm = 0,
    rotorPhase = 0,
    rotorBypass = 1;
  let recordedTone = 0;
  let ringIndex = 0,
    rpm = 0,
    throttle = 0,
    boost = 0,
    gain = 0,
    load = 0;
  let phase = 0,
    firing = 0,
    clock = 0,
    limiterPhase = 0;
  let noiseBody = 0,
    noiseRasp = 0,
    motorPhase = 0,
    motorBody = 0;
  let outputLeft = 0,
    outputRight = 0,
    dcLeft = 0,
    dcRight = 0;
  let impact = 0,
    damageAge = 1,
    damageType: FailureType = "rod";
  let blowoff = 0,
    starterClunk = 0,
    tailRemaining = 0;
  let shiftClunk = 0,
    gearLoad = 0,
    clutchSlip = 0,
    gearBand = 0,
    gearLow = 0;
  let gearPhase = 0;
  let wasRotating = false;
  let exhaustFlow = 0;
  let exhaustBody = 0,
    structureBody = 0,
    exhaustLeak = 0,
    exhaustRestriction = 0,
    afterfireAge = 1,
    afterfireStrength = 0;
  const pipeReflection = new Float32Array(Math.ceil(sampleRate * 0.022));
  let pipeIndex = 0;
  const reflection = new Float32Array(Math.ceil(sampleRate * 0.009));
  let reflectionIndex = 0;
  const rpmSmooth = 1 - Math.exp(-dt / 0.026);
  const loadSmooth = 1 - Math.exp(-dt / 0.035);
  const gainSmooth = 1 - Math.exp(-dt / 0.009);
  const noiseBodySmooth = 1 - Math.exp(-2 * Math.PI * 450 * dt);
  const noiseRaspSmooth = 1 - Math.exp(-2 * Math.PI * 2800 * dt);
  const dcSmooth = 1 - Math.exp(-2 * Math.PI * 22 * dt);
  const blowDecay = Math.exp(-dt / 0.07);
  const clunkDecay = Math.exp(-dt / 0.012);

  function clearSound() {
    exhaustRing.fill(0);
    bankARing.fill(0);
    bankBRing.fill(0);
    intakeRing.fill(0);
    damageRing.fill(0);
    damageVoices.length = 0;
    reflection.fill(0);
    pipeReflection.fill(0);
    outputLeft = outputRight = dcLeft = dcRight = 0;
    noiseBody = noiseRasp = motorBody = 0;
    exhaustFlow = 0;
    exhaustBody = structureBody = 0;
    afterfireAge = 1;
    afterfireStrength = 0;
    rotorRpm = rotorPhase = 0;
    rotorBypass = 1;
    recordedTone = 0;
    impact = blowoff = starterClunk = shiftClunk = 0;
    gearBand = gearLow = gearLoad = clutchSlip = 0;
    damageAge = 1;
  }

  return {
    setFrame(next: AudioFrame) {
      const nextS85 =
        next.engineId === "bmw-s85" ||
        (next.engineId === undefined && next.cylinderPower?.length === 10);
      const nextAudi =
        next.engineId === "audi-ea837" ||
        (next.engineId === undefined && next.cylinderPower?.length === 6);
      const nextKey = nextS85
        ? "bmw-s85"
        : nextAudi
          ? "audi-ea837"
          : "i4-turbo";
      if (engineKey && nextKey !== engineKey) {
        clearSound();
        seed = runtimeSeed;
        ringIndex = reflectionIndex = pipeIndex = 0;
        rpm = throttle = boost = gain = load = 0;
        phase = firing = clock = limiterPhase = motorPhase = gearPhase = 0;
        exhaustLeak = exhaustRestriction = tailRemaining = 0;
        wasRotating = false;
      }
      s85 = nextS85;
      audi = nextAudi;
      cylinderCount = s85 ? 10 : audi ? 6 : 4;
      engineKey = nextKey;
      frame = next;
      if (!next.audible || next.volume <= 0) {
        // Pausing/rewinding never stores a transient for a later resume.
        impact = blowoff = starterClunk = shiftClunk = 0;
        damageAge = 1;
        damageVoices.length = 0;
        afterfireStrength = 0;
      } else {
        if (next.damageEvents?.length) {
          for (const event of next.damageEvents) {
            const profile = damageProfiles[event.kind];
            if (
              !profile ||
              !Number.isFinite(event.strength) ||
              event.strength <= 0
            )
              continue;
            if (damageVoices.length >= 8) damageVoices.shift();
            damageVoices.push({
              age: 0,
              strength: Math.min(1.3, event.strength),
              profile,
            });
          }
          tailRemaining = 0.3;
        } else if (next.impact > 0) {
          impact = next.impact;
          damageAge = 0;
          damageType = next.failureType ?? "rod";
          tailRemaining = 0.3;
        }
        if (next.starterEdge) {
          starterClunk =
            (next.starterEdge > 0 ? 0.95 : 0.38) *
            Math.min(1, (next.batteryVoltage ?? 10.8) / 10.8) ** 2;
          tailRemaining = 0.3;
        }
        if (next.blowoff > 0 && !s85 && !audi) {
          blowoff = Math.max(blowoff, next.blowoff);
          tailRemaining = 0.3;
        }
        if (next.shift) shiftClunk = next.shift;
        if (next.afterfire && next.afterfire > 0) {
          afterfireStrength = Math.min(1.5, next.afterfire);
          afterfireAge = 0;
          tailRemaining = 0.3;
        }
      }
    },
    render(left: Float32Array, right: Float32Array) {
      for (let i = 0; i < left.length; i++) {
        const rotating =
          frame.rpm > 0 &&
          !frame.seized &&
          (frame.status !== "CRANKING" ||
            ((frame.batteryVoltage ?? 10.8) > 2 &&
              (frame.starterEngaged ?? true)));
        if (wasRotating && !rotating)
          tailRemaining = Math.max(tailRemaining, 0.3);
        wasRotating = rotating;
        if (!rotating) tailRemaining = Math.max(0, tailRemaining - dt);
        const allowed = frame.audible && (rotating || tailRemaining > dt);
        const targetGain = allowed ? frame.volume : 0;
        gain += (targetGain - gain) * gainSmooth;
        if (!rotating && tailRemaining <= dt) {
          // Real sample time bounds the tail even if a frozen simulation keeps
          // reporting audible=true or stale RPM on a seized shaft.
          if (
            gain ||
            rpm ||
            outputLeft ||
            outputRight ||
            impact ||
            starterClunk
          )
            clearSound();
          gain = 0;
          rpm = 0;
        }
        if (gain < 0.00001 && targetGain === 0) {
          gain = 0;
          left[i] = right[i] = 0;
          if (outputLeft || outputRight || impact || starterClunk) clearSound();
          continue;
        }
        rpm += ((rotating ? frame.rpm : 0) - rpm) * rpmSmooth;
        recordedTone +=
          ((s85 ? Math.max(0, Math.min(1, frame.recordedTone ?? 0)) : 0) -
            recordedTone) *
          gainSmooth;
        const tonal = 1 - recordedTone;
        throttle += (frame.throttle - throttle) * loadSmooth;
        boost += ((s85 ? 0 : frame.boost) - boost) * loadSmooth;
        load += ((frame.load ?? 0) - load) * loadSmooth;
        exhaustLeak += ((frame.exhaustLeak ?? 0) - exhaustLeak) * loadSmooth;
        exhaustRestriction +=
          ((frame.exhaustRestriction ?? 0) - exhaustRestriction) * loadSmooth;
        gearLoad +=
          ((rotating ? (frame.gearLoad ?? 0) : 0) - gearLoad) * loadSmooth;
        clutchSlip +=
          ((rotating ? (frame.clutchSlip ?? 0) : 0) - clutchSlip) * loadSmooth;
        clock += dt;
        const n = noise();
        noiseBody += (n - noiseBody) * noiseBodySmooth;
        noiseRasp += (n - noiseRasp) * noiseRaspSmooth;
        const highNoise = n - noiseRasp;
        const idleFlutter =
          rpm < 1200
            ? s85 || audi
              ? 1 + 0.002 * Math.sin(clock * 13.1) + 0.001 * noiseBody
              : 1 + 0.014 * Math.sin(clock * 15.1) + 0.006 * noiseBody
            : 1;
        if (rotating) phase += ((rpm * cylinderCount) / 120) * dt * idleFlutter;
        limiterPhase = (limiterPhase + 12.5 * dt) % 1;
        const gate =
          frame.combustionCut === undefined
            ? !frame.limiter || limiterPhase < 0.43
            : !frame.combustionCut;
        // Phase is measured in average firing slots. For S85 the slot before
        // cylinder 1 is 54°, then 90°, 54°…; ten firings occupy exactly 720°.
        let firingStep = s85 ? (firing % 2 === 0 ? 0.75 : 1.25) : 1;
        while (phase >= firingStep) {
          phase -= firingStep;
          const cylinder = (s85 ? s85Order : audi ? audiOrder : i4Order)[
            firing % cylinderCount
          ];
          const power = frame.cylinderPower?.[cylinder] ?? 1;
          const cranking = frame.starterEngaged ?? frame.status === "CRANKING";
          const running = frame.status === "RUNNING";
          // Marginal compression misses deterministic but irregular firings;
          // a dead cylinder is always absent in its own 720-degree slot.
          const spark =
            power > 0.12 && (power >= 0.75 || noise() < power * 2 - 0.5);
          const cycleNoise = noise();
          const variation =
            s85 || audi
              ? 0.99 + cycleNoise * 0.02 + (cylinder % 5) * 0.002
              : 0.94 + cycleNoise * 0.11 + (cylinder % 5) * 0.018;
          const starterStrength = Math.min(
            1.1,
            (frame.batteryVoltage ?? 10.8) / 10.8,
          );
          const amplitude =
            (s85 ? 0.52 : audi ? 0.82 : 1) *
            (running && gate && spark
              ? (0.34 + throttle * 0.93 + load * 0.13) *
                power *
                variation *
                Math.min(1.2, Math.sqrt(2800 / Math.max(700, rpm)))
              : running && (frame.overrun || frame.combustionCut)
                ? (0.3 + Math.min(0.14, rpm / 40000)) *
                  (frame.cylinderCompression?.[cylinder] ?? 1) *
                  variation
                : cranking
                  ? 0.1 * power * starterStrength
                  : 0);
          const variant = cylinder * 8 + Math.floor((noise() + 1) * 3.999);
          const bank = cylinder < (audi ? 3 : 5) ? 0 : 1;
          const grain = s85
              ? s85Pressure
              : audi
                ? audiPressure
                : grains[variant],
            intake = s85
              ? s85Intake
              : audi
                ? audiIntake
                : intakeGrains[variant];
          const breath = running
            ? amplitude *
              (audi
                ? 0.18 + throttle * 0.32 + load * 0.12
                : s85
                  ? 0.35 + throttle * throttle * 0.85 + load * 0.25
                  : 0.22 + throttle * 0.48)
            : 0;
          const bearing = frame.bearingKnock?.[cylinder] ?? 0;
          const valve = frame.valveTick?.[cylinder] ?? 0;
          const piston = frame.pistonSlap?.[cylinder] ?? 0;
          if (bearing + valve + piston > 0.001) {
            for (let j = 0; j < grainLength; j++) {
              const t = j * dt,
                fade = Math.min(1, (grainLength - j) / (sampleRate * 0.003));
              const metallic = noise();
              damageRing[(ringIndex + j) & mask] +=
                fade *
                (bearing *
                  (0.15 + load * 0.6) *
                  (Math.sin(t * 2 * Math.PI * 240) + metallic * 0.35) *
                  Math.exp(-t / 0.007) +
                  valve *
                    0.17 *
                    (Math.sin(t * 2 * Math.PI * 2900) + metallic * 0.6) *
                    Math.exp(-t / 0.003) +
                  piston *
                    (0.08 + load * 0.25) *
                    metallic *
                    Math.exp(-t / 0.012));
            }
          }
          // Gas velocity shortens the pressure pulse as RPM rises. Low speed
          // keeps separate chuffs; high speed gains crisp pressure fronts.
          const stride = audi
            ? 0.78 + Math.min(0.8, rpm / 8000)
            : s85
              ? 0.68 + Math.min(1.25, rpm / 5600)
              : 0.82 + Math.min(1.2, rpm / 8000) + load * 0.18;
          const travel =
            sampleRate * (0.00135 + bank * 0.00008 + (cylinder % 5) * 0.000012);
          const headerReturn = Math.round(
            sampleRate * (0.0032 + bank * 0.000045),
          );
          const brightness =
            Math.max(throttle * throttle, load) * Math.min(1, rpm / 4500);
          // The firing threshold is crossed between samples. Preserve that
          // fractional time and interpolate the source; rounding every front
          // creates pitch jitter and high-order sidebands during a smooth rev.
          const eventAge =
            s85 || audi
              ? phase /
                Math.max(1e-9, ((rpm * cylinderCount) / 120) * dt * idleFlutter)
              : 0;
          const intakeStride = Math.max(0.55, Math.min(2.7, rpm / 3000));
          const intakeTravel =
            sampleRate * Math.min(0.026, 30 / Math.max(700, rpm));
          for (
            let j = 0;
            j * Math.min(stride, s85 ? intakeStride : stride) < grainLength;
            j++
          ) {
            const index = (ringIndex + j) & mask;
            if (audi) {
              const source =
                (j - sampleRate * (0.0021 + bank * 0.00011) + eventAge) *
                stride;
              if (source >= 0 && source < grainLength - 1) {
                const low = Math.floor(source),
                  fraction = source - low;
                const pressure =
                  (grain[low] + (grain[low + 1] - grain[low]) * fraction) *
                  amplitude;
                const path = bank === 0 ? bankARing : bankBRing;
                path[index] += pressure;
                path[(index + Math.round(sampleRate * 0.0048)) & mask] -=
                  pressure * 0.18;
                intakeRing[index] +=
                  (intake[low] + (intake[low + 1] - intake[low]) * fraction) *
                  breath;
              }
            } else if (s85) {
              const path = bank === 0 ? bankARing : bankBRing;
              const source = (j - travel + eventAge) * stride;
              if (source >= 0 && source < grainLength - 1) {
                const low = Math.floor(source),
                  fraction = source - low;
                const body =
                  grain[low] + (grain[low + 1] - grain[low]) * fraction;
                const edge = s85Front;
                const front =
                  edge[low] + (edge[low + 1] - edge[low]) * fraction;
                const pressure =
                  (body * (1 - brightness * 0.55) + front * brightness) *
                  amplitude;
                path[index] += pressure;
                path[(index + headerReturn) & mask] -= pressure * 0.24;
                path[(index + headerReturn * 2) & mask] += pressure * 0.09;
              }
              const intakeSource = (j - intakeTravel + eventAge) * intakeStride;
              if (intakeSource >= 0 && intakeSource < grainLength - 1) {
                const low = Math.floor(intakeSource),
                  fraction = intakeSource - low;
                intakeRing[index] +=
                  (intake[low] + (intake[low + 1] - intake[low]) * fraction) *
                  breath;
              }
            } else {
              const source = Math.floor(j * stride);
              exhaustRing[index] += grain[source] * amplitude;
              intakeRing[index] += intake[source] * breath;
            }
          }
          exhaustFlow += amplitude * (0.15 + throttle * 0.3 + load * 0.4);
          firing++;
          firingStep = s85 ? (firing % 2 === 0 ? 0.75 : 1.25) : 1;
        }
        const pulsePhase = Math.min(1, phase / firingStep);
        const bankA = bankARing[ringIndex],
          bankB = bankBRing[ringIndex];
        const exhaust = s85 || audi ? bankA + bankB : exhaustRing[ringIndex],
          intake = intakeRing[ringIndex],
          mechanicalDamage = damageRing[ringIndex];
        exhaustRing[ringIndex] =
          intakeRing[ringIndex] =
          damageRing[ringIndex] =
            0;
        bankARing[ringIndex] = bankBRing[ringIndex] = 0;
        ringIndex = (ringIndex + 1) & mask;
        const shaftNoise = rotating
          ? (noiseBody * (frame.overrun ? 0.055 : 0.025) +
              noiseRasp * (frame.overrun ? 0.04 : 0.018)) *
              (0.5 + pulsePhase * 0.5) +
            (noiseRasp - noiseBody) *
              (frame.wear * 0.12 + frame.dry * 0.05) *
              (0.25 + Math.pow(1 - pulsePhase, 5))
          : 0;
        // A narrow compression-load band punctuates the brushed starter gear.
        const starting =
          rotating && (frame.starterEngaged ?? frame.status === "CRANKING");
        motorPhase = (motorPhase + (50 + rpm * 0.38) * dt) % 1;
        const brush =
          motorPhase < 0.5 ? motorPhase * 4 - 1 : 3 - motorPhase * 4;
        motorBody += (brush * 0.45 + noiseRasp * 0.8 - motorBody) * 0.085;
        const crank = starting
          ? motorBody *
            0.18 *
            (0.35 + Math.pow(1 - pulsePhase, 5) * 1.4) *
            Math.min(1.1, (frame.batteryVoltage ?? 10.8) / 10.8) *
            (0.5 + 0.5 * Math.min(1.5, (frame.starterCurrent ?? 190) / 190))
          : 0;
        // Helical mesh and clutch friction are filtered turbulent textures.
        // Tooth speed moves the band; transmitted load controls its amplitude.
        // No sustained gearbox oscillator competes with the combustion pulses.
        const meshHz = frame.gearMeshHz ?? 900;
        gearBand += (n - gearBand) * (1 - Math.exp(-2 * Math.PI * meshHz * dt));
        gearLow +=
          (n - gearLow) * (1 - Math.exp(-2 * Math.PI * meshHz * 0.4 * dt));
        gearPhase = (gearPhase + (frame.gearRotationHz ?? rpm / 60) * dt) % 1;
        const chippedTooth = Math.pow(1 - gearPhase, 24);
        const gearbox = rotating
          ? (gearBand - gearLow) * gearLoad * 0.042 +
            (noiseRasp - noiseBody) * clutchSlip * 0.026 +
            (noiseRasp - noiseBody * 0.7) *
              (frame.gearDamage ?? 0) *
              0.1 *
              (0.35 + gearLoad * 0.65) *
              (0.3 + 2.5 * chippedTooth) +
            (noiseBody * 1.4 + (noiseRasp - noiseBody) * 0.3) *
              (frame.gearboxBearingDamage ?? 0) *
              0.16 *
              (0.75 + 0.25 * Math.sin(gearPhase * Math.PI * 6))
          : 0;
        const engagement =
          shiftClunk * (noiseBody * 0.7 + (noiseRasp - noiseBody) * 0.35);
        const induction =
          rotating && frame.status === "RUNNING"
            ? (noiseRasp - noiseBody) *
              (audi
                ? 0.004 + throttle * throttle * 0.016
                : s85
                  ? 0.003 + throttle * throttle * 0.01
                  : 0.018 + throttle * throttle * 0.09) *
              (1 + Math.sqrt(boost) * 0.45) *
              (0.3 + pulsePhase * 0.7)
            : 0;
        // Turbo air is turbulent rather than an unvarying whistle oscillator.
        const turbineDamage = 1 - (frame.turboHealth ?? 1);
        const turbo =
          rotating && frame.status === "RUNNING" && !s85 && !audi
            ? throttle *
              (highNoise *
                (Math.sqrt(boost) * 0.012 +
                  Math.max(Math.sqrt(boost), Math.min(1, rpm / 4500) * 0.85) *
                    turbineDamage *
                    0.65) +
                (noiseRasp - noiseBody) *
                  turbineDamage *
                  0.2 *
                  (0.3 + pulsePhase * 0.7))
            : 0;
        // Escaping cylinder pressure remains audible after restarting with a
        // failed gasket. Its pulse follows compression, rather than a fault timer.
        const leak =
          rotating && frame.status === "RUNNING"
            ? highNoise *
              (frame.gasketLeak ?? 0) *
              (0.08 + throttle * 0.36) *
              (0.45 + Math.pow(1 - pulsePhase, 3))
            : 0;
        exhaustFlow *= Math.exp(-dt / 0.004);
        const gas =
          rotating && frame.status === "RUNNING"
            ? (noiseRasp - noiseBody + highNoise * (0.25 + load * 0.75)) *
              Math.min(1, exhaustFlow) *
              (0.12 + load * 0.3) *
              (s85 ? 0.055 : audi ? 0.12 : 1)
            : 0;
        const knock =
          rotating && frame.status === "RUNNING"
            ? (noiseRasp - noiseBody + highNoise * 0.12) *
              frame.knock *
              Math.pow(1 - pulsePhase, 18) *
              0.4
            : 0;
        damageAge += dt;
        const eventEnvelope =
          damageAge < 0.28
            ? Math.exp(-damageAge / 0.055) *
              Math.min(1, (0.28 - damageAge) / 0.02)
            : 0;
        let fracture = 0;
        for (let v = damageVoices.length - 1; v >= 0; v--) {
          const voice = damageVoices[v],
            [bodyHz, metalHz, decay, duration, body, metal, scrape] =
              voice.profile;
          const t = voice.age;
          if (t >= duration) {
            damageVoices.splice(v, 1);
            continue;
          }
          const envelope =
            Math.exp(-t / decay) * Math.min(1, (duration - t) / 0.02);
          const bounce =
            t > 0.026 && t < 0.06 ? Math.exp(-(t - 0.026) / 0.009) * 0.2 : 0;
          fracture +=
            voice.strength *
            (envelope + bounce) *
            (noiseBody * body +
              Math.sin(2 * Math.PI * bodyHz * t) * body * 0.12 +
              Math.sin(2 * Math.PI * metalHz * t) * metal * 0.27 +
              (noiseRasp - noiseBody + highNoise * 0.16) * scrape);
          voice.age += dt;
        }
        if (impact && eventEnvelope) {
          switch (damageType) {
            case "bearing":
              fracture =
                (noiseRasp * 1.1 + highNoise * 0.16) *
                (0.35 +
                  Math.abs(Math.sin(damageAge * (900 - damageAge * 2100)))) *
                0.85;
              break;
            case "gasket":
              fracture = (noiseRasp - noiseBody) * 0.7 + highNoise * 0.08;
              break;
            case "turbo":
              fracture =
                highNoise * 0.2 +
                Math.sin(damageAge * (18000 - damageAge * 22000)) * 0.25;
              break;
            case "valve":
              fracture = highNoise * 0.45 + Math.sin(damageAge * 12500) * 0.23;
              break;
            case "piston":
              fracture = noiseBody * 3.5 + highNoise * 0.27;
              break;
            default:
              fracture =
                noiseBody * 4.8 +
                highNoise * 0.3 +
                Math.sin(damageAge * 4800) * 0.25;
          }
          fracture *= impact * eventEnvelope;
        }
        if (!eventEnvelope) impact = 0;
        const solenoid = starterClunk * (noiseBody * 2.8 + noiseRasp * 0.6);
        const burst = (noiseRasp - noiseBody) * blowoff * 0.4;
        const popDuration = 0.23;
        // A recorded afterfire has a finite pressure front, delayed pipe return
        // and turbulent tail. It never schedules additional combustion events.
        const popTime = afterfireAge;
        const popEnvelope =
          popTime < popDuration
            ? Math.min(1, (popDuration - popTime) / 0.025)
            : 0;
        const front =
          (1 - Math.exp(-popTime / 0.00035)) *
          (Math.exp(-popTime / 0.004) - 0.17 * Math.exp(-popTime / 0.034));
        const returnTime = Math.max(0, popTime - 0.009);
        const pipeReturn =
          popTime > 0.009
            ? Math.sin(
                returnTime * Math.PI * 2 * (115 - afterfireStrength * 20),
              ) *
              (1 - Math.exp(-returnTime / 0.001)) *
              Math.exp(-returnTime / 0.043)
            : 0;
        const pop =
          afterfireStrength *
          popEnvelope *
          (front * 1.7 +
            pipeReturn * 0.65 +
            (noiseRasp - noiseBody) * Math.exp(-popTime / 0.037) * 0.6);
        afterfireAge += dt;
        const spray =
          rotating && frame.status === "RUNNING"
            ? (noiseRasp - noiseBody) * frame.spray * 0.035
            : 0;
        starterClunk *= clunkDecay;
        shiftClunk *= Math.exp(-dt / 0.018);
        blowoff *= blowDecay;
        // The dent uses the simulation's accumulated restriction, while the
        // open-mouth bypass uses its escaped-flow fraction. Metal strikes do
        // not pass through the gas muffler and remain audible on a stopped pipe.
        exhaustBody +=
          (exhaust - exhaustBody) *
          (1 -
            Math.exp(-2 * Math.PI * (1900 - exhaustRestriction * 1250) * dt));
        const pipeEcho = pipeReflection[pipeIndex];
        pipeReflection[pipeIndex] =
          exhaust + pipeEcho * (0.18 + exhaustRestriction * 0.17);
        pipeIndex = (pipeIndex + 1) % pipeReflection.length;
        const exhaustVoice =
          exhaust * (1 - exhaustRestriction * 0.75 + exhaustLeak * 0.28) +
          exhaustBody * exhaustRestriction * 0.35 +
          (exhaust - exhaustBody) * exhaustLeak * 0.55 +
          pipeEcho * (exhaustRestriction * 0.42 + exhaustLeak * 0.17);
        const mouth =
          rotating && frame.status === "RUNNING"
            ? (noiseRasp - noiseBody + highNoise * 0.15) *
              exhaustLeak *
              Math.min(1, exhaustFlow) *
              (0.14 + throttle * 0.24 + load * 0.4)
            : 0;
        const structural = mechanicalDamage + fracture + solenoid + engagement;
        structureBody +=
          (structural - structureBody) *
          (1 - Math.exp(-2 * Math.PI * 6200 * dt));
        // SSP 437: permanent four-lobe Roots drive, with intake insulation and
        // silencing. Pitch follows recorded rotor speed, including fuel cut;
        // bypass/load reduce excitation. This is calibrated, not sampled Audi.
        let charger = 0;
        if (audi) {
          rotorRpm +=
            ((rotating
              ? Math.max(0, Math.min(50000, frame.superchargerRpm ?? 0))
              : 0) -
              rotorRpm) *
            rpmSmooth;
          rotorBypass +=
            (Math.max(0, Math.min(1, frame.superchargerBypass ?? 1)) -
              rotorBypass) *
            loadSmooth;
          rotorPhase = (rotorPhase + (rotorRpm / 60) * dt) % 1;
          const speed = Math.min(1, rotorRpm / 12000);
          const excitation =
            (0.08 + 0.92 * (1 - rotorBypass)) *
            (0.12 + 0.5 * throttle + 0.38 * load);
          const lobeHz = (rotorRpm / 60) * 4;
          charger = rotating
            ? (Math.sin(rotorPhase * Math.PI * 8) *
                0.024 *
                speed *
                excitation) /
              (1 + (lobeHz / 2600) ** 2)
            : 0;
        }
        const common =
          exhaustVoice * tonal +
          shaftNoise * (s85 ? 0.6 : 1) +
          crank * tonal +
          knock +
          pop +
          charger;
        const bankSide =
          s85 || audi
            ? (bankA - bankB) *
              (audi ? 0.2 : 0.38) *
              (1 - exhaustRestriction * 0.45) *
              tonal
            : 0;
        const reflected = reflection[reflectionIndex];
        reflection[reflectionIndex] = common;
        reflectionIndex = (reflectionIndex + 1) % reflection.length;
        const rawLeft =
          common +
          bankSide +
          gas * tonal +
          mouth +
          leak +
          intake * 1.2 * tonal +
          induction * tonal +
          turbo +
          burst +
          spray +
          gearbox +
          reflected * 0.11;
        const rawRight =
          common * 0.97 +
          -bankSide +
          intake * (s85 ? 1.15 : 0.67) * tonal +
          induction * 0.65 * tonal +
          turbo * 0.8 +
          gas * 0.9 * tonal +
          mouth * 0.78 +
          leak * 0.73 +
          burst * 0.76 +
          spray * 0.8 +
          gearbox * 0.72 +
          reflected * 0.16;
        dcLeft += (rawLeft - dcLeft) * dcSmooth;
        dcRight += (rawRight - dcRight) * dcSmooth;
        const muffler =
          1 -
          Math.exp(
            -2 *
              Math.PI *
              (audi
                ? 1500 +
                  throttle * 1000 +
                  load * 1500 +
                  Math.min(900, rpm * 0.12)
                : s85
                  ? 2600 +
                    Math.min(1800, rpm * 0.22) +
                    throttle * 600 +
                    load * 1200
                  : 1400 +
                    throttle * 1400 +
                    load * 2600 +
                    Math.min(1400, rpm * 0.13)) *
              dt,
          );
        outputLeft += (rawLeft - dcLeft - outputLeft) * muffler;
        outputRight += (rawRight - dcRight - outputRight) * muffler;
        // Finite envelopes finish naturally; fade the final 20ms of any stopped
        // tail before enforcing exact silence (no hard discontinuity at 300ms).
        const tailFade = rotating ? 1 : Math.min(1, tailRemaining / 0.02);
        left[i] =
          Math.tanh(
            s85 || audi
              ? outputLeft + structureBody * 2.5
              : (outputLeft + structureBody) * 2.5,
          ) *
          0.86 *
          gain *
          tailFade;
        right[i] =
          Math.tanh(
            s85 || audi
              ? outputRight + structureBody * 2.35
              : (outputRight + structureBody * 0.94) * 2.5,
          ) *
          0.86 *
          gain *
          tailFade;
      }
    },
  };
}

export class EngineSynth {
  private synth: ReturnType<typeof createEngineSynth>;
  constructor(sampleRate: number) {
    this.synth = createEngineSynth(sampleRate);
  }
  setFrame(frame: AudioFrame) {
    this.synth.setFrame(frame);
  }
  render(left: Float32Array, right: Float32Array) {
    this.synth.render(left, right);
  }
}

/** This production source is also exercised by the real offline browser test. */
export function engineWorkletSource() {
  return `const createEngineSynth = ${createEngineSynth.toString()};
    class InlineFourProcessor extends AudioWorkletProcessor {
      constructor(options) {
        super(); this.synth = createEngineSynth(sampleRate);
        if (options.processorOptions && options.processorOptions.frame) this.synth.setFrame(options.processorOptions.frame);
        this.port.onmessage = event => this.synth.setFrame(event.data);
      }
      process(inputs, outputs) {
        const channels = outputs[0];
        if (channels && channels.length >= 2) this.synth.render(channels[0], channels[1]);
        return true;
      }
    }
    registerProcessor('inline-four-engine', InlineFourProcessor);`;
}

export class EngineAudio {
  private recordingPlayer?: S85RecordingPlayer;
  private recordingOutput?: GainNode;
  private synthDestination?: AudioNode;
  constructor(
    private recordingBank: S85RecordingBank | undefined = approvedS85Recordings,
  ) {}
  private context?: AudioContext;
  private node?: AudioWorkletNode | ScriptProcessorNode;
  private fallback?: EngineSynth;
  private pending?: Promise<void>;
  private frame?: AudioFrame;
  private timeline = new AudioTimeline();
  volume = 0.35;

  /** Rebuild starts a new event timeline; seeking replay deliberately does not. */
  reset() {
    this.timeline.reset();
    this.recordingPlayer?.reset();
    if (this.frame && this.node)
      this.sendFrame({ ...this.frame, audible: false, impact: 0, blowoff: 0 });
    this.frame = undefined;
  }

  async unlock() {
    if (this.pending) return this.pending;
    this.pending = this.initialize()
      .catch(() => {
        // A later user gesture retries a blocked context without breaking gameplay.
      })
      .finally(() => {
        this.pending = undefined;
      });
    return this.pending;
  }

  private async initialize() {
    if (this.context && this.node) {
      await this.context.resume();
      return;
    }
    const ctx =
      this.context ?? new AudioContext({ latencyHint: "interactive" });
    this.context = ctx;
    const resume = ctx.resume().catch(() => {});
    if (ctx.audioWorklet) {
      const url = URL.createObjectURL(
        new Blob([engineWorkletSource()], { type: "application/javascript" }),
      );
      try {
        await ctx.audioWorklet.addModule(url);
        this.node = new AudioWorkletNode(ctx, "inline-four-engine", {
          numberOfInputs: 0,
          numberOfOutputs: 1,
          outputChannelCount: [2],
        });
      } catch {
        // LAN HTTP and older browsers retain the identical synthesis path.
      } finally {
        URL.revokeObjectURL(url);
      }
    }
    if (!this.node) {
      const synth = new EngineSynth(ctx.sampleRate);
      this.fallback = synth;
      const node = ctx.createScriptProcessor(2048, 0, 2);
      node.onaudioprocess = (event) =>
        synth.render(
          event.outputBuffer.getChannelData(0),
          event.outputBuffer.getChannelData(1),
        );
      this.node = node;
    }
    this.recordingOutput = this.recordingBank
      ? createS85RecordingOutput(ctx, ctx.destination)
      : undefined;
    this.synthDestination = ctx.destination;
    this.node.connect(this.synthDestination);
    if (this.recordingBank) {
      this.recordingPlayer ??= new S85RecordingPlayer(
        ctx,
        this.recordingBank,
        this.recordingOutput!,
      );
      await this.recordingPlayer.load();
    }
    if (this.frame) this.sendFrame(this.frame);
    await resume;
  }

  private sendFrame(frame: AudioFrame) {
    if (this.recordingPlayer) {
      const recorded = this.recordingPlayer.update(frame);
      frame = { ...frame, recordedTone: recorded ? 1 : 0 };
    }
    // A configured S85 bank must not put the I4/Audi paths through the new
    // limiter. Engine changes reset their sound before this graph re-route.
    const destination =
      frame.engineId === "bmw-s85" && this.recordingOutput
        ? this.recordingOutput
        : this.context?.destination;
    if (this.node && destination && this.synthDestination !== destination) {
      if (this.synthDestination) this.node.disconnect(this.synthDestination);
      this.node.connect(destination);
      this.synthDestination = destination;
    }
    if (
      typeof AudioWorkletNode !== "undefined" &&
      this.node instanceof AudioWorkletNode
    )
      this.node.port.postMessage(frame);
    else this.fallback?.setFrame(frame);
  }

  update(s: EngineState, throttle: number, paused: boolean) {
    this.frame = this.timeline.update(s, throttle, paused, this.volume);
    if (this.node) this.sendFrame(this.frame);
  }
}
