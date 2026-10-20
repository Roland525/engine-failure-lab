import type {
  EngineState,
  Setup,
  LabEvent,
  FailureType,
  Strike,
} from "../core/types";
import { getEngineSpec } from "../data/engines";
import { applyStrike, impactNames } from "./impacts";
import { clamp, approach } from "../core/math";
import { defaultSetup, oilGrades, factor, failures } from "../data/catalog";
import { stepDrivetrain } from "./drivetrain";
import { driveCoupling } from "./drive-coupling";
import {
  captureFailurePattern,
  failureSeizes,
  mechanismNames,
  mechanismChains,
  opensCrankcase,
} from "./failure-pattern";
import { stepElectrical, accessoryCondition } from "./electrical";
import {
  freshTransmission,
  revMatchTarget,
  shiftTransmission,
} from "./transmission";
import { stepAirManagement } from "./air-management";
import { superchargerDrive } from "./supercharger";
import {
  stepThermalManagement,
  BEARING_HEAT_FLOW,
  BEARING_TEMPERATURE_LIMIT,
} from "./thermal-management";
import { lowOilPressure } from "../core/engine-readings";
import { freshExhaust, ignitionEfficiency, stepExhaust } from "./exhaust";

/** Stable per-cylinder ignition dropout for one complete 720-degree cycle. */
function firingSample(seed: number, cycle: number, cylinder: number) {
  let hash =
    (seed ^
      Math.imul(cycle + 1, 0x9e3779b1) ^
      Math.imul(cylinder + 1, 0x85ebca6b)) >>>
    0;
  hash = Math.imul(hash ^ (hash >>> 16), 0x7feb352d);
  hash = Math.imul(hash ^ (hash >>> 15), 0x846ca68b);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296;
}
export class Engine {
  setup: Setup;
  state: EngineState;
  ignition = false;
  starter = false;
  throttle = 0;
  clutch = 0;
  brake = 0;
  events: LabEvent[] = [];
  private warningTimes = new Map<string, number>();
  private starterWasEngaged = false;
  constructor(
    setup: Setup = defaultSetup,
    public seed = 42,
  ) {
    this.setup = {
      ...structuredClone(defaultSetup),
      ...structuredClone(setup),
    };
    this.state = this.fresh();
  }
  private fresh(): EngineState {
    const t = this.setup.ambient,
      spec = getEngineSpec(this.setup.engineId);
    return {
      engineId: spec.id,
      parts: structuredClone(this.setup.parts),
      time: 0,
      runningTime: 0,
      tick: 0,
      status: "OFF",
      seized: false,
      activeCylinders: spec.cylinderCount,
      starterEngaged: false,
      starterRequested: false,
      batteryCharge: this.setup.batteryCharge ?? 100,
      batteryVoltage:
        this.setup.batteryConnected === false
          ? 0
          : 10.8 + (this.setup.batteryCharge ?? 100) * 0.018,
      starterCurrent: 0,
      starterAngle: 0,
      gear: 0,
      speedKph: 0,
      clutch: 0,
      brake: 0,
      gearboxTemp: t,
      driveTorque: 0,
      clutchTemp: t,
      shiftRemaining: 0,
      shiftEvent: 0,
      shiftRejected: false,
      shiftRejectEvent: 0,
      automaticClutch: 0,
      transmission: freshTransmission(this.setup),
      drivelineAngle: 0,
      rpm: 0,
      angle: 0,
      crankCycles: 0,
      torque: 0,
      power: 0,
      boost: 0,
      superchargerRpm: 0,
      superchargerAngle: 0,
      superchargerBypass: 1,
      afr: this.setup.afr,
      oilPressure: 0,
      oilFlow: 0,
      coolantFlow: 0,
      intakeFlow: 0,
      fanSpeed: 0,
      oilTemp: t,
      coolantTemp: t,
      radiatorTemp: t,
      intakeTemp: t,
      blockTemp: t,
      headTemp: t,
      exhaustTemp: t,
      exhaustGasTemp: t,
      exhaust: freshExhaust(),
      coolantLevel: this.setup.coolant,
      coolantSpilled: 0,
      turboTemp: t,
      friction: 0,
      vibration: 0,
      wear: 0,
      stress: 0,
      peakRpm: 0,
      peakStress: 0,
      fuelCut: false,
      throttle: 0,
      throttlePlate: 0,
      manifoldPressureKpa: 101,
      idleTargetRpm: spec.idleRpm,
      idleIntegrator: 0,
      overrunCut: false,
      thermostatOpen: 0,
      radiatorFlow: 0,
      startAttempts: 0,
      startWarmth: 0,
      // The sump holds the engine's own capacity: a fill past it (a legacy
      // save may still carry one) runs with the capacity, while the setup
      // keeps the value the player set.
      oilLevel: clamp(this.setup.oil, 0, spec.oilCapacity),
      oilSpilled: 0,
      oilLeak: 0,
      oilLeakTime: -1,
      oilSpray: 0,
      crankcasePressure: 0,
      limiterStress: 0,
      oilQuality: 1,
      cylinders: Array.from({ length: spec.cylinderCount }, () => ({
        compression: 1,
        temp: t,
        piston: this.setup.pistonCondition ?? 1,
        rod: 1,
        bearing: 1,
        valve: 1,
        knock: 0,
        lubrication: 0,
        oilFilm: this.setup.oil > 0 ? 0.85 : 0.08,
        bearingTemp: t,
        combustion: 0,
      })),
      health: {
        crank: 1,
        turbo: 1,
        oilPump: 1,
        cooling: 1,
        headGasket: this.setup.gasketCondition ?? 1,
      },
      warnings: [],
      faults: [],
    };
  }
  repair() {
    this.state = this.fresh();
    this.ignition = false;
    this.starter = false;
    this.starterWasEngaged = false;
    this.throttle = 0;
    this.clutch = 0;
    this.brake = 0;
    this.events = [];
    this.warningTimes.clear();
  }
  configure(patch: Partial<Setup>) {
    if (
      patch.engineId !== undefined &&
      getEngineSpec(patch.engineId).id !== getEngineSpec(this.state.engineId).id
    )
      throw new Error(
        "Switch engine by creating a new Engine; current damage must not be silently discarded",
      );
    Object.assign(this.setup, structuredClone(patch));
    if (patch.parts) this.state.parts = structuredClone(this.setup.parts);
    const box = this.state.transmission;
    if (box) {
      if (patch.gearboxRating !== undefined) box.rating = patch.gearboxRating;
      if (patch.clutchRating !== undefined)
        box.clutchRating = patch.clutchRating;
      if (patch.finalDrive !== undefined) box.finalDrive = patch.finalDrive;
      if (patch.gearboxOil !== undefined)
        box.oilLevel = clamp(patch.gearboxOil, 0, 3);
      if (patch.gearCondition !== undefined)
        box.gears[clamp(Math.round(this.setup.damagedGear ?? 2), 1, 5) - 1] =
          clamp(patch.gearCondition);
      if (patch.gearboxBearingCondition !== undefined)
        box.bearing = clamp(patch.gearboxBearingCondition);
      if (patch.synchronizerCondition !== undefined)
        box.synchronizer = clamp(patch.synchronizerCondition);
    }
    if (patch.oil !== undefined)
      // The physical ceiling is the engine's own oil capacity, not a fixed
      // litre band: the sump cannot hold more than the spec says.
      this.state.oilLevel = clamp(
        patch.oil,
        0,
        getEngineSpec(this.state.engineId).oilCapacity,
      );
    if (patch.coolant !== undefined)
      this.state.coolantLevel = clamp(patch.coolant, 0, 100);
    if (patch.batteryCharge !== undefined)
      this.state.batteryCharge = clamp(patch.batteryCharge, 0, 100);
    if (patch.gasketCondition !== undefined)
      this.state.health.headGasket = clamp(patch.gasketCondition);
    if (patch.pistonCondition !== undefined)
      this.state.cylinders.forEach((c) => {
        c.piston = clamp(patch.pistonCondition!);
      });
    if (
      patch.ambient !== undefined &&
      this.state.rpm === 0 &&
      !this.state.failure
    ) {
      const s = this.state,
        t = this.setup.ambient;
      s.oilTemp =
        s.headTemp =
        s.blockTemp =
        s.coolantTemp =
        s.radiatorTemp =
        s.intakeTemp =
        s.exhaustTemp =
        s.exhaustGasTemp =
        s.turboTemp =
        s.gearboxTemp =
        s.clutchTemp =
          t;
      for (const cylinder of s.cylinders)
        cylinder.temp = cylinder.bearingTemp = t;
      s.startWarmth = 0;
      s.startAttempts = 0;
      s.thermostatOpen = 0;
      s.radiatorFlow = 0;
      s.idleIntegrator = 0;
      s.throttlePlate = 0;
      s.manifoldPressureKpa = 101;
      this.starterWasEngaged = false;
    }
  }
  setGear(gear: number): void {
    if (!Number.isFinite(gear)) return;
    const s = this.state,
      target = clamp(Math.round(gear), 0, 5);
    if ((s.shiftRemaining ?? 0) > 0 || target === s.gear) return;
    if (target > 0 && (s.transmission?.synchronizer ?? 1) < 0.12) {
      s.shiftRejected = true;
      s.shiftRejectEvent = (s.shiftRejectEvent ?? 0) + 1;
      this.log(
        "Механизм выбора передач повреждён: передача не включается",
        "warning",
      );
      return;
    }
    s.shiftRejected = false;
    s.pendingGear = target;
    s.shiftRemaining = shiftTransmission(s, target);
    s.automaticClutch = 1;
    s.shiftEvent = (s.shiftEvent ?? 0) + 1;
    this.log(`SHIFT ${s.gear} → ${target}`);
  }
  serviceTransmission() {
    this.configure({
      gearboxOil: 2,
      gearboxLeak: 0,
      gearCondition: 1,
      gearboxBearingCondition: 1,
      synchronizerCondition: 1,
      clutchHealth: 1,
    });
    this.state.transmission = freshTransmission(this.setup);
    if (this.state.impactLeaks) this.state.impactLeaks.gearbox = 0;
    this.state.impacts = this.state.impacts?.filter(
      (i) => !["gearbox", "gear", "clutch"].includes(i.target),
    );
    this.state.gear = 0;
    this.state.pendingGear = undefined;
    this.state.shiftRemaining = 0;
    this.state.shiftRejected = false;
    this.state.driveTorque = 0;
    this.state.automaticClutch = 0;
    this.log(
      "Коробка обслужена: масло, шестерни, подшипники и механизм выбора восстановлены",
    );
  }
  log(message: string, kind: LabEvent["kind"] = "info") {
    this.events.push({ time: this.state.time, message, kind });
    if (this.events.length > 60) this.events.shift();
  }
  forceFailure(type: FailureType = "rod") {
    this.fail(type, 0, undefined, true);
  }
  strike(strike: Strike) {
    const result = applyStrike(this.state, strike);
    if (!result) return false;
    const previousFaultCount = this.state.faults.length;
    if (result.failure)
      this.fail(result.failure, Math.max(0, strike.cylinder), strike);
    if (this.state.faults.length > previousFaultCount && this.state.failure) {
      this.state.failure.cause = `Удар молотком: ${impactNames[strike.target]}, ${strike.energy.toFixed(0)} J`;
      this.state.failure.chain = [
        "Местная деформация и трещина",
        "Повреждение рабочего узла",
        "Потеря работоспособности",
      ];
    }
    this.log(
      `${impactNames[strike.target]}: удар ${strike.energy.toFixed(0)} J, вмятина ${(result.impact.depth * 1000).toFixed(1)} мм${result.impact.crack ? ", трещина" : ""}`,
      result.impact.crack ? "warning" : "info",
    );
    return true;
  }
  private fail(
    type: FailureType,
    cylinder: number,
    contact?: Strike,
    forced = false,
  ) {
    const s = this.state;
    if (type === "turbo" && getEngineSpec(s.engineId).induction !== "turbo")
      return;
    const damage = captureFailurePattern(s, type, cylinder, this.seed, contact);
    // This debug/service command has always meant a complete thrown-rod
    // rupture. Naturally accumulated rod faults retain situational variants.
    if (forced && type === "rod") {
      damage.mechanism = "rod-fracture";
      damage.breach = true;
    }
    const previous = [...s.faults]
      .reverse()
      .find((f) => f.type === type && f.cylinder === cylinder);
    const secondarySeizure =
      !previous ||
      (!failureSeizes(previous) &&
        (damage.mechanism === "valve-head-break" ||
          damage.mechanism === "piston-scuff" ||
          (!!contact && failureSeizes({ ...previous, damage }))));
    if (
      previous &&
      !(
        contact?.valve !== undefined &&
        type === "valve" &&
        previous.damage?.valve !== damage.valve
      ) &&
      !secondarySeizure &&
      !(
        previous.damage?.mechanism === "valve-burn" &&
        damage.mechanism === "valve-bend" &&
        (contact || s.rpm > 8500 * factor(this.setup, "springs"))
      )
    )
      return;
    const failure = {
      damage,
      angle: s.angle,
      type,
      time: s.time,
      cylinder,
      rpm: s.rpm,
      cause: `${mechanismNames[damage.mechanism]}. ${Math.round(s.rpm)} RPM · цилиндр ${Math.round(s.cylinders[cylinder].temp)}°C · масло ${s.oilPressure.toFixed(1)} bar`,
      chain: mechanismChains[damage.mechanism] ?? [
        mechanismNames[damage.mechanism],
        ...failures[type].chain,
      ],
    };
    s.faults.push(failure);
    s.failure = failure;
    const x = s.cylinders[cylinder];
    // In this sandbox a broken reciprocating part jams the crankcase; an
    // isolated bent valve, leaking gasket or turbo shaft can be restarted.
    if (failureSeizes(failure)) s.seized = true;
    if (type === "bearing") x.bearing = Math.min(x.bearing, 0.1);
    if (type === "rod") x.rod = Math.min(x.rod, 0.1);
    if (type === "piston") x.piston = Math.min(x.piston, 0.1);
    if (type === "valve") x.valve = Math.min(x.valve, 0.1);
    if (damage.mechanism === "valve-head-break")
      x.piston = Math.min(x.piston, 0.1);
    if (type === "gasket")
      s.health.headGasket = Math.min(s.health.headGasket, 0.1);
    if (type === "turbo") s.health.turbo = Math.min(s.health.turbo, 0.1);
    this.updateCompression();
    if (s.seized) {
      s.status = "FAILED";
      s.torque = 0;
      s.power = 0;
    }
    // A local valve, gasket or turbo fault reduces the next combustion/torque
    // calculation. Only the actual RPM/combustion balance may stall the engine.
    if (opensCrankcase(failure) && s.oilLevel > 0) {
      if (s.oilLeakTime < 0) s.oilLeakTime = s.time;
      s.oilLeak = 1;
      s.oilSpray = clamp(s.oilLevel / 2) * clamp(s.rpm / 4000);
    }
    this.log(failures[type].title, "failure");
    if (type === "bearing") {
      s.cylinders[cylinder].rod = clamp(s.cylinders[cylinder].rod - 0.45);
      s.health.crank = clamp(s.health.crank - 0.5);
    }
  }
  private updateCompression() {
    const s = this.state;
    for (let i = 0; i < s.cylinders.length; i++) {
      const x = s.cylinders[i];
      const valve = [...s.faults]
        .reverse()
        .find((f) => f.type === "valve" && f.cylinder === i);
      const ringLand = s.faults.some(
        (f) => f.cylinder === i && f.damage?.mechanism === "piston-ring-land",
      );
      x.compression = clamp(
        Math.min(1, 0.5 + x.piston, 0.7 + x.valve) *
          (valve
            ? valve.damage?.mechanism === "valve-burn"
              ? 0.42
              : 0.12
            : 1) *
          (ringLand ? 0.38 : 1) *
          (s.health.headGasket < 0.15 ? 0.62 : 1),
        0.05,
        1,
      );
    }
    s.activeCylinders = s.seized
      ? 0
      : s.cylinders.filter((x) => x.compression > 0.25).length;
  }
  step(dt: number) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    const s = this.state,
      c = this.setup,
      spec = getEngineSpec(s.engineId),
      rpmPerTorqueSecond = 42 / spec.inertiaScale,
      displacementScale = spec.displacementLiters / 2,
      valveLimit = spec.valveLimit * factor(c, "springs");
    s.time += dt;
    s.tick++;
    // Accessory inertia is recorded alongside crank phase for exact replay.
    s.fanRotorSpeed =
      (s.fanRotorSpeed ?? 0) +
      (s.fanSpeed - (s.fanRotorSpeed ?? 0)) * (1 - Math.exp(-dt * 2.8));
    s.fanAngle =
      ((s.fanAngle ?? 0) + s.fanRotorSpeed * 35 * dt) % (Math.PI * 2);
    const spool =
      s.seized || spec.induction !== "turbo"
        ? 0
        : Math.max(0, s.rpm / spec.redline) *
          Math.max(0.06, s.boost + 0.08) *
          s.health.turbo *
          110;
    s.turboRotorSpeed =
      (s.turboRotorSpeed ?? 0) +
      (spool - (s.turboRotorSpeed ?? 0)) * (1 - Math.exp(-dt * 2));
    s.turboAngle =
      ((s.turboAngle ?? 0) + s.turboRotorSpeed * dt) % (Math.PI * 2);
    s.afr = c.afr;
    s.throttle = clamp(this.throttle);
    const startingDrive = this.starter;
    const idleDrive = s.gear > 0 && this.throttle < 0.025 && s.speedKph < 9;
    // The controller holds the car against the brake. With the brake released,
    // first and second progressively take up the bite point at idle. RPM feedback
    // backs off before a stall; higher gears still require a deliberate launch.
    let clutchTarget = 0;
    if (idleDrive) {
      clutchTarget =
        this.brake > 0.05 || s.gear > 2 || s.status !== "RUNNING"
          ? 1
          : 1 - clamp((s.rpm - 620) / 850, 0.04, 0.4);
    } else if (s.gear > 0 && s.speedKph < 9) {
      // Build torque before taking up the clutch. Holding both pedals permits
      // the existing gearbox overload experiment and heats the slipping clutch.
      const launchRpm =
        this.brake > 0.5 && this.throttle > 0.8
          ? 4800
          : 1050 + this.throttle * 1500;
      clutchTarget = clamp((launchRpm - s.rpm) / 1800, 0, 0.9);
    }
    s.automaticClutch =
      (s.shiftRemaining ?? 0) > 0 || startingDrive
        ? 1
        : (s.automaticClutch ?? 0) +
          (clutchTarget - (s.automaticClutch ?? 0)) *
            (1 -
              Math.exp(
                -dt * (clutchTarget > (s.automaticClutch ?? 0) ? 30 : 6),
              ));
    s.clutch = Math.max(
      clamp(this.clutch),
      s.automaticClutch,
      (s.transmission?.bearing ?? 1) < 0.12 ? 1 : 0,
    );
    s.brake = clamp(this.brake);
    s.starterRequested = this.ignition && this.starter;
    const oil = oilGrades[c.oilGrade],
      cold = Math.max(0, (20 - s.oilTemp) / 60) * oil.cold;
    const electricalSpeed = stepElectrical(
      s,
      c,
      this.ignition,
      this.starter,
      cold,
      dt,
    );
    const starterEngaged = s.starterEngaged;
    const ignitionPower =
      this.ignition &&
      c.batteryConnected !== false &&
      (s.batteryVoltage ?? 0) > 8;
    if (starterEngaged && !this.starterWasEngaged && s.status !== "RUNNING")
      s.startAttempts++;
    this.starterWasEngaged = starterEngaged;
    if (!s.seized) {
      if (!this.ignition) {
        if (s.status !== "OFF") this.log("Зажигание выключено");
        s.status = "OFF";
      } else if (starterEngaged && s.status !== "RUNNING")
        s.status = "CRANKING";
      else if (s.status === "CRANKING" && !starterEngaged) s.status = "STALLED";
      if (s.status === "CRANKING") {
        // Local combustion-chamber/oil-film warmth is retained between attempts;
        // bulk oil still warms through the existing, slower thermal model.
        s.startWarmth = clamp(
          s.startWarmth + (dt * 0.06) / (1 + oil.cold * 0.5),
        );
        const starterDrag = cold * (1 - s.startWarmth * 0.97);
        const target = (250 * electricalSpeed) / (1 + starterDrag * 1.6);
        s.rpm = approach(s.rpm, target, 4, dt);
        if (
          s.rpm > 185 &&
          (c.spark ?? 100) > 10 &&
          ignitionPower &&
          s.health.crank > 0.2 &&
          s.activeCylinders > 0
        ) {
          s.status = "RUNNING";
          s.runStartTime = s.time;
          this.log(
            `Двигатель запущен. Работают ${s.activeCylinders} цилиндра.`,
          );
        }
      }
    } else s.status = "FAILED";
    if (starterEngaged && !s.seized)
      s.starterAngle =
        (s.starterAngle ?? 0) + (s.rpm / 60) * Math.PI * 2 * 12 * dt;
    const running = s.status === "RUNNING",
      rotating = s.rpm > 20;
    if (s.status !== "CRANKING" && !running)
      s.startWarmth = approach(s.startWarmth, 0, 1 / 90, dt);
    if (running) s.runningTime += dt;
    const oilSupply = clamp(s.oilLevel / ((spec.oilCapacity * 3.5) / 4.5)),
      pump = c.oilPump ? factor(c, "pump") * s.health.oilPump : 0;
    const previousCoolant = s.coolantLevel ?? c.coolant;
    s.coolantLevel = clamp(
      (s.coolantLevel ?? c.coolant) -
        clamp((c.coolantLeak ?? 0) + (s.impactLeaks?.coolant ?? 0)) * 0.7 * dt,
      0,
      100,
    );
    s.coolantSpilled =
      (s.coolantSpilled ?? 0) + previousCoolant - s.coolantLevel;
    const coolant = s.coolantLevel;
    const viscosity = clamp(
      oil.hot * Math.exp((85 - s.oilTemp) * 0.018),
      0.45,
      3.8,
    );
    const pressureTarget = rotating
      ? Math.min(5.5, (0.5 + s.rpm / 1100) * viscosity) *
        oilSupply *
        pump *
        s.oilQuality *
        (1 - s.oilLeak * 0.6)
      : 0;
    s.oilPressure = approach(s.oilPressure, pressureTarget, 7, dt);
    if (s.oilLevel <= 0) s.oilPressure = 0;
    s.oilFlow = rotating
      ? clamp(
          (s.rpm / 3500) *
            oilSupply *
            pump *
            s.oilQuality *
            (1 - s.oilLeak * 0.35),
        )
      : 0;
    s.coolantFlow = rotating
      ? clamp(s.rpm / 3000) * clamp(coolant / 100) * s.health.cooling
      : 0;
    s.intakeFlow = running
      ? clamp((s.rpm / spec.redline) * (0.12 + this.throttle * 0.88))
      : 0;
    const rpmRatio = s.rpm / spec.redline;
    const targetBoost =
      running && spec.induction === "turbo"
        ? c.boost *
          clamp((s.rpm - 1700) / 2800) *
          this.throttle *
          s.health.turbo *
          accessoryCondition(s, "intake")
        : 0;
    if (spec.induction === "supercharger") {
      const demand = running ? clamp((this.throttle - 0.12) / 0.88) : 0;
      s.superchargerBypass = approach(
        s.superchargerBypass ?? 1,
        1 - demand,
        18,
        dt,
      );
      // Positive displacement pressure follows air demand and recirculation,
      // independent of exhaust energy. The 0.8 bar stock ceiling is not tuning.
      const pressure =
        Math.min(0.8, Math.max(0, c.boost)) *
        clamp(s.rpm / 1600) *
        (1 - s.superchargerBypass) *
        superchargerDrive(s) *
        accessoryCondition(s, "intake");
      s.boost = approach(s.boost, pressure, 18, dt);
    } else {
      s.superchargerBypass = 1;
      s.boost =
        spec.induction === "natural"
          ? 0
          : approach(s.boost, targetBoost, 1.8, dt);
    }
    const knock = clamp(
      (s.boost - 1.1) * 0.42 +
        Math.max(0, (c.ignitionTiming ?? 12) - 22) / 55 +
        Math.max(0, c.afr - 13.5) * 0.1 +
        Math.max(0, s.headTemp - 115) / 90,
    );
    s.overrunCut =
      running &&
      !c.overrunFuel &&
      this.throttle < 0.015 &&
      s.rpm > (s.idleTargetRpm ?? 1200) + 450;
    const shiftTargetRpm = revMatchTarget(s);
    const shiftTorqueCut =
      running &&
      shiftTargetRpm !== undefined &&
      s.rpm > Math.max(s.idleTargetRpm ?? 850, shiftTargetRpm) + 80;
    // The stored limiter may be an illegal value (a legacy save, a hand-edited
    // file). The engine can never be commanded past its own mechanical limit,
    // so the effective cut is the redline. A limiter of 0 still means "no cut":
    // the sandbox mode the player chooses, with the over-rev failure reachable.
    // The stored value is not rewritten - the clamp belongs where it is used.
    const limiter = c.limiter > 0 ? Math.min(c.limiter, spec.redline) : 0;
    s.fuelCut =
      shiftTorqueCut ||
      s.overrunCut ||
      (running &&
        limiter > 0 &&
        (s.rpm > limiter || (s.fuelCut && s.rpm > limiter - 250)));
    const abusingLimiter =
      running &&
      limiter >= 6500 &&
      this.throttle > 0.88 &&
      s.rpm >= limiter - 300;
    s.limiterStress = clamp(
      s.limiterStress + (abusingLimiter ? dt / 11 : -dt / 14),
    );
    const blowBy =
      1 -
      s.cylinders.reduce((sum, cylinder) => sum + cylinder.compression, 0) /
        s.cylinders.length;
    s.crankcasePressure = approach(
      s.crankcasePressure,
      running
        ? (0.012 +
            Math.pow(s.rpm / spec.redline, 2) * 0.015 +
            blowBy * 0.4 +
            s.boost * 0.04) *
            (1 - s.oilLeak * 0.4)
        : 0,
      3,
      dt,
    );
    const rupturedBlock = s.failure && opensCrankcase(s.failure);
    const burstAge = rupturedBlock ? s.time - s.failure!.time : Infinity;
    const burst =
      burstAge < 3
        ? Math.exp(-burstAge * 1.3) * clamp(s.failure!.rpm / 4000)
        : 0;
    s.oilSpray =
      oilSupply *
      Math.max(
        burst,
        running
          ? s.oilLeak * clamp(s.rpm / 6500) * clamp(s.crankcasePressure / 0.42)
          : 0,
      );
    const lost = Math.min(
      s.oilLevel,
      (s.oilSpray * 0.32 +
        clamp(c.oilLeakRate ?? 0) * 0.025 +
        (s.impactLeaks?.oil ?? 0) * 0.09) *
        dt,
    );
    s.oilLevel -= lost;
    s.oilSpilled += lost;
    s.friction =
      (17 +
        s.rpm * 0.0018 +
        s.rpm * s.rpm * 0.00000032 +
        cold * 35 * (1 - s.startWarmth * 0.55) +
        Math.max(0, s.oilTemp - 130) * 0.6 +
        (1 - Math.min(...s.cylinders.map((x) => x.bearing))) * 90) *
      spec.frictionScale;
    const spark = clamp((c.spark ?? 100) / 100);
    for (let i = 0; i < s.cylinders.length; i++)
      s.cylinders[i].combustion =
        running &&
        ignitionPower &&
        !s.fuelCut &&
        firingSample(this.seed, s.crankCycles ?? 0, i) < spark
          ? 1
          : 0;
    const combustion =
      s.cylinders.reduce(
        (sum, x) => sum + (x.combustion ?? 0) * x.compression,
        0,
      ) / s.cylinders.length;
    const shiftingUp =
      (s.shiftRemaining ?? 0) > 0 &&
      (s.pendingGear ?? 0) > s.gear &&
      s.gear > 0;
    const air = stepAirManagement(
      s,
      c,
      shiftingUp ? Math.min(0.08, this.throttle) : this.throttle,
      combustion,
      dt,
    );
    const indicated =
      air.indicated *
      (spec.naturallyAspirated ? accessoryCondition(s, "intake") : 1) *
      ignitionEfficiency(c) *
      (0.65 + 0.35 * accessoryCondition(s, "exhaust"));
    s.torque = running
      ? indicated - s.friction - air.pumping - air.accessory
      : 0;
    s.power = (s.torque * s.rpm) / 9549;
    const driveReaction = stepDrivetrain(
      s,
      c.load,
      c.ambient,
      dt,
      c.clutchHealth ?? 1,
      clamp((c.gearboxLeak ?? 0) + (s.impactLeaks?.gearbox ?? 0)),
      running
        ? indicated - s.friction - air.pumping - air.accessory - air.dyno
        : -(350 + s.rpm * 1.8) / rpmPerTorqueSecond,
    );
    if (running) {
      const resistance = s.friction + air.pumping + air.accessory + air.dyno;
      s.rpm = Math.max(
        0,
        s.rpm +
          (indicated - resistance - driveReaction) * rpmPerTorqueSecond * dt,
      );
      if (s.rpm < 350 && s.time - (s.runStartTime ?? -100) > 1.5) {
        s.status = "STALLED";
        this.log("Двигатель заглох", "warning");
      }
    } else if (s.seized) s.rpm = Math.max(0, s.rpm - 50000 * dt);
    else if (s.status !== "CRANKING")
      s.rpm = Math.max(
        0,
        s.rpm -
          (350 + s.rpm * 1.8) * dt -
          driveReaction * rpmPerTorqueSecond * dt,
      );
    s.peakRpm = Math.max(s.peakRpm, s.rpm);
    const previousCycle = s.crankCycles ?? 0;
    const phase = s.angle + (s.rpm / 60) * Math.PI * 2 * dt;
    s.crankCycles = (s.crankCycles ?? 0) + Math.floor(phase / (Math.PI * 4));
    s.angle = phase % (Math.PI * 4);
    s.stress =
      Math.pow(s.rpm / spec.stressRpm, 2) + s.boost * 0.6 + knock * 0.7;
    s.peakStress = Math.max(s.peakStress, s.stress);
    const heat = running
      ? (1.2 +
          this.throttle * 2.6 +
          s.rpm * 0.00006 +
          s.boost * 0.55 +
          knock +
          c.load * this.throttle * 1.3 +
          (Math.abs(driveReaction) / 450) * 0.4) *
        combustion *
        displacementScale
      : 0;
    stepThermalManagement(s, c, heat, factor(c, "radiator"), dt);
    s.exhaustGasTemp = approach(
      s.exhaustGasTemp ?? s.exhaustTemp,
      running
        ? c.ambient +
            (350 +
              this.throttle * 380 +
              s.boost * 90 +
              (c.afr - 12.8) * 20 -
              Math.min(0, (c.ignitionTiming ?? 12) - 12) * 8 -
              c.ambient) *
              combustion
        : c.ambient,
      0.9,
      dt,
    );
    // Exhaust gas reacts in seconds; surface metal stores heat for about a minute.
    s.exhaustTemp = approach(
      s.exhaustTemp,
      c.ambient + (s.exhaustGasTemp - c.ambient) * 0.75,
      0.018,
      dt,
    );
    // Mechanical drive follows the same final crank velocity used for phase,
    // also during cranking, ignition-off coast and fuel cut.
    s.superchargerRpm =
      spec.induction === "supercharger"
        ? s.rpm * 2.5 * superchargerDrive(s)
        : 0;
    s.superchargerAngle =
      spec.induction === "supercharger"
        ? ((s.superchargerAngle ?? 0) +
            (s.superchargerRpm / 60) * Math.PI * 2 * dt) %
          (Math.PI * 2)
        : 0;
    s.turboTemp =
      spec.induction !== "turbo"
        ? c.ambient
        : approach(
            s.turboTemp,
            c.ambient +
              (s.exhaustTemp - c.ambient) * 0.72 +
              Math.max(0, 0.85 - s.health.turbo) * Math.max(0, s.boost) * 90,
            0.1,
            dt,
          );
    const previousAfterfire = s.exhaust?.afterfireSequence ?? 0;
    stepExhaust(s, c, this.ignition, previousCycle, this.seed, dt);
    if (
      s.exhaust!.afterfireSequence > previousAfterfire &&
      s.time - (this.warningTimes.get("EXHAUST EVENT") ?? -100) > 3
    ) {
      this.log("Прострел в выпуске: догорает несгоревшее топливо", "warning");
      this.warningTimes.set("EXHAUST EVENT", s.time);
    }
    s.oilQuality = clamp(
      s.oilQuality - Math.max(0, s.oilTemp - 125) * 0.00006 * dt,
      0.1,
      1,
    );
    for (const x of s.cylinders) {
      const required = 0.8 + clamp(s.rpm / spec.redline) * 1.2;
      const replenishment = rotating
        ? clamp(s.oilPressure / required) *
          s.oilQuality *
          clamp(s.oilLevel / ((spec.oilCapacity * 2.2) / 4.5))
        : 0;
      x.oilFilm = approach(
        x.oilFilm ?? x.lubrication,
        replenishment,
        replenishment > (x.oilFilm ?? x.lubrication)
          ? 3
          : rotating
            ? 0.16 + rpmRatio * 0.3 + c.load * 0.1
            : 0.0005,
        dt,
      );
      x.lubrication = clamp(x.oilFilm);
      const contact = Math.pow(1 - x.lubrication, 2);
      const localHeat = rotating
        ? contact * (14 + Math.max(0, rpmRatio) * 35) + (1 - x.bearing) * 10
        : 0;
      x.bearingTemp = approach(
        x.bearingTemp ?? s.oilTemp,
        // A bearing without an oil film runs metal-to-metal on its shell. The
        // shell survives up to its melting limit; above it the bearing is
        // destroyed, so the temperature settles on that limit instead of
        // running away with the friction heat.
        Math.min(
          BEARING_TEMPERATURE_LIMIT,
          s.oilTemp + localHeat / BEARING_HEAT_FLOW,
        ),
        BEARING_HEAT_FLOW,
        dt,
      );
    }
    if (running) {
      s.health.oilPump = clamp(
        s.health.oilPump -
          (Math.max(0, 1 - oilSupply) * 0.0012 +
            Math.max(0, s.oilTemp - 150) * 0.00001) *
            dt,
      );
      s.health.headGasket = clamp(
        s.health.headGasket - Math.max(0, s.headTemp - 130) * 0.0003 * dt,
      );
      s.health.cooling = clamp(
        s.health.cooling - Math.max(0, s.headTemp - 150) * 0.00008 * dt,
      );
      if (spec.induction === "turbo")
        s.health.turbo = clamp(
          s.health.turbo -
            (Math.max(0, s.turboTemp - 650 * factor(c, "turbo")) * 0.00003 +
              Math.max(0, 0.85 - s.health.turbo) *
                Math.max(0, s.boost) *
                0.004 +
              (s.boost > 0.1 ? Math.max(0, 1 - s.oilPressure) * 0.008 : 0)) *
              dt,
        );
      for (let i = 0; i < s.cylinders.length; i++) {
        const x = s.cylinders[i];
        const asym = 1 + i * 0.018 + Math.sin(this.seed + i) * 0.012;
        x.knock = knock * asym * (x.combustion ?? 0);
        x.temp = approach(
          x.temp,
          s.headTemp +
            this.throttle * 20 * (x.combustion ?? 0) +
            x.knock * 45 +
            (1 - x.lubrication) * 40,
          0.3,
          dt,
        );
        x.bearing = clamp(
          x.bearing -
            (Math.pow(1 - x.lubrication, 2) * (0.018 + rpmRatio * 0.023) +
              Math.max(0, (x.bearingTemp ?? x.temp) - 155) * 0.00015) *
              asym *
              dt,
        );
        x.piston = clamp(
          x.piston -
            ((x.knock * 0.034) / factor(c, "pistons") +
              Math.max(0, x.temp - 185) * 0.0002) *
              dt,
        );
        x.rod = clamp(
          x.rod -
            (Math.max(0, s.stress / factor(c, "rods") - 1.9) * 0.04 +
              (x.bearing < 0.2 ? 0.08 : 0)) *
              dt,
        );
        x.valve = clamp(
          x.valve -
            (Math.max(0, s.rpm - valveLimit) * 0.000035 * asym +
              Math.max(0, s.exhaustTemp - 950) *
                Math.max(0, x.temp - 170) *
                clamp((s.afr - 13) / 5) *
                0.00000012) *
              dt,
        );
        if (x.bearing < 0.12) this.fail("bearing", i);
        else if (x.valve < 0.15) this.fail("valve", i);
        else if (x.piston < 0.15) this.fail("piston", i);
        else if (x.rod < 0.15) this.fail("rod", i);
        if (s.status !== "RUNNING") break;
      }
      if (s.health.headGasket < 0.15) this.fail("gasket", 0);
      if (spec.induction === "turbo" && s.health.turbo < 0.15)
        this.fail("turbo", 0);
      s.health.crank = clamp(
        s.health.crank - Math.max(0, s.stress - 2.2) * 0.002 * dt,
      );
    }
    this.updateCompression();
    if (s.status !== "RUNNING") {
      for (const cylinder of s.cylinders) cylinder.combustion = 0;
      s.torque = s.power = 0;
    }
    s.wear =
      1 -
      Math.min(
        ...s.cylinders.flatMap((x) => [x.piston, x.rod, x.bearing, x.valve]),
        ...Object.values(s.health),
      );
    s.vibration =
      (s.rpm / spec.redline) * 0.15 +
      s.wear * 0.9 +
      knock * 0.3 +
      (running ? (1 - clamp((c.spark ?? 100) / 100)) * 0.4 : 0);
    s.warnings = [];
    if (s.transmission) {
      if (s.transmission.oilLevel < 0.4) s.warnings.push("GEARBOX LOW OIL");
      if (s.transmission.bearingTemp > 150)
        s.warnings.push("GEARBOX OVERHEATING");
      if (s.transmission.faults.length) s.warnings.push("GEARBOX DAMAGE");
    }
    if (s.seized && starterEngaged) s.warnings.push("ENGINE SEIZED");
    if (
      this.ignition &&
      (c.batteryConnected === false || accessoryCondition(s, "battery") <= 0)
    )
      s.warnings.push("BATTERY DISCONNECTED");
    if (accessoryCondition(s, "starter") < 0.65)
      s.warnings.push("STARTER DAMAGE");
    if (spec.induction === "supercharger" && superchargerDrive(s) < 0.9)
      s.warnings.push("SUPERCHARGER BELT DAMAGE");
    if (accessoryCondition(s, "intake") < 0.9) s.warnings.push("BOOST LEAK");
    if (accessoryCondition(s, "exhaust") < 0.8)
      s.warnings.push("EXHAUST RESTRICTION");
    if (this.ignition && (s.batteryCharge ?? 100) < 25)
      s.warnings.push("LOW BATTERY");
    if (running && (s.batteryCurrent ?? 0) < -0.1)
      s.warnings.push("CHARGING FAULT");
    if (running && (c.spark ?? 100) < 85) s.warnings.push("IGNITION MISFIRE");
    if (running && (s.exhaust?.oil ?? 0) > 0.1) s.warnings.push("OIL BURNING");
    if (running && (s.exhaust?.steam ?? 0) > 0.1)
      s.warnings.push("COOLANT IN CYLINDERS");
    if (running && (s.exhaust?.soot ?? 0) > 0.1)
      s.warnings.push("RICH MIXTURE");
    if ((c.coolantLeak ?? 0) + (s.impactLeaks?.coolant ?? 0) > 0.05)
      s.warnings.push("COOLANT LEAK");
    if (running && driveCoupling(s).kind === "slipping")
      s.warnings.push("CLUTCH SLIP");
    if (running && lowOilPressure(s)) s.warnings.push("LOW OIL PRESSURE");
    if (s.headTemp > 145 || s.coolantTemp > 112)
      s.warnings.push("HEAD OVERHEATING");
    if (knock > 0.15 && running) s.warnings.push("DETONATION");
    if (s.rpm > valveLimit) s.warnings.push("VALVE FLOAT");
    if (s.status === "CRANKING" && cold > 0.7)
      s.warnings.push("COLD OIL • STARTER DRAG");
    if (s.oilQuality < 0.7) s.warnings.push("OIL DEGRADED");
    if (s.limiterStress > 0.35 && s.oilLeak < 0.05)
      s.warnings.push("SUSTAINED LIMITER");
    if (s.crankcasePressure > 0.4 && s.oilLevel > 0)
      s.warnings.push("CRANKCASE PRESSURE");
    if (
      s.oilLeak > 0.05 ||
      (c.oilLeakRate ?? 0) + (s.impactLeaks?.oil ?? 0) > 0.05
    )
      s.warnings.push("OIL LEAK");
    if (s.cylinders.some((x) => (x.bearingTemp ?? s.oilTemp) > 160))
      s.warnings.push("BEARING OVERHEATING");
    for (const w of s.warnings) {
      if (s.time - (this.warningTimes.get(w) ?? -100) > 15) {
        this.warningTimes.set(w, s.time);
        this.log(w, "warning");
      }
    }
  }
}
