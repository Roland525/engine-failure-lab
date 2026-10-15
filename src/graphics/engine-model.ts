import * as T from "three";
import type { EngineState, View } from "../core/types";
import { clamp } from "../core/math";
import { OilSystem } from "./oil-system";
import { AssemblyBuilder, type Zone } from "./geometry";
import { ComponentDamage } from "./damage";
import { ImpactDamage } from "./impact-damage";
import { ImpactLeaks } from "./impact-leaks";
import { Gearbox } from "./gearbox";
import { getThermalColor } from "./thermal";
import { ElectricalHardware } from "./electrical";
import { BearingWear } from "./bearing-wear";
import { EnginePresence, refineCastings } from "./presence";
import { AutomotiveSystems } from "./automotive-systems";
import { remasterHardware } from "./remaster-hardware";
import { buildExhaustDestination } from "./assembly-connections";
import { TuningVisuals } from "./tuning-visuals";
import { disposeModelResources } from "./s85-engine-model";
import {
  buildCastings,
  buildInternals,
  buildTimingAndAccessories,
  buildInduction,
  buildCooling,
  cylinderX,
  type EngineRig,
} from "./detailing";
export type { Zone } from "./geometry";
const selectionEmission = new T.Color(0x46300f);
const firingAngles = [0, 3 * Math.PI, Math.PI, 2 * Math.PI];
const valveDuration = (220 / 180) * Math.PI;

export class EngineModel implements EngineRig {
  readonly engineId = "i4-turbo";
  readonly cylinderCount = 4;
  readonly group = new T.Group();
  readonly powertrain = new T.Group();
  readonly oilSystem = new OilSystem();
  readonly head = new T.Group();
  readonly cover = new T.Group();
  readonly crank = new T.Group();
  readonly cams = new T.Group();
  readonly turboRotor = new T.Group();
  readonly fan = new T.Group();
  readonly gears: EngineRig["gears"] = [];
  readonly belts: EngineRig["belts"] = [];
  readonly zones: Zone[];
  readonly pistons: T.Mesh[] = [];
  readonly rods: T.Mesh[] = [];
  readonly valves: T.Mesh[] = [];
  readonly sleeves: T.Mesh[] = [];
  readonly fluids: T.Mesh[] = [];
  readonly damage: ComponentDamage;
  readonly impacts: ImpactDamage;
  readonly impactLeaks: ImpactLeaks;
  readonly gearbox: Gearbox;
  readonly electrical: ElectricalHardware;
  readonly bearingWear: BearingWear;
  readonly systems: AutomotiveSystems;
  readonly tuning: TuningVisuals;
  damageChanged = false;
  private explodedTarget = 0;
  private explodedAmount = 0;
  private selectedCylinder = -1;
  private selectionHalo: T.Mesh;
  private latestState?: EngineState;
  private presence = new EnginePresence();
  view: View = "Normal";

  constructor() {
    this.group.name = "Detailed inline-four powertrain";
    this.head.name = "Explodable cylinder-head assembly";
    this.cover.name = "Explodable ignition and valve-cover assembly";
    this.group.add(this.head, this.cover, this.crank, this.oilSystem.group);
    this.head.add(this.cams);
    const b = new AssemblyBuilder(this.group);
    this.zones = b.zones;
    buildCastings(b, this);
    buildInternals(b, this);
    buildTimingAndAccessories(b, this);
    buildInduction(b, this);
    const moving = new Set(
      this.group.children.filter((o) => o !== this.oilSystem.group),
    );
    buildCooling(b, this);
    const beforeCasting = new Set(this.group.children);
    refineCastings(b, this);
    for (const o of this.group.children)
      if (!beforeCasting.has(o)) moving.add(o);
    this.gearbox = new Gearbox(b, this.crank);
    this.electrical = new ElectricalHardware(b);
    const beforeSystems = new Set(this.group.children);
    this.systems = new AutomotiveSystems(b);
    for (const o of this.group.children) {
      if (beforeSystems.has(o)) continue;
      if (
        /Air filter|Filter retaining|fuel injector|injector connector|injector upper seal|injection rail|Injector control|ignition main harness|Thermostat outlet|Coolant pump|Engine control|Harness retaining|coil wiring/i.test(
          o.name,
        ) ||
        o === this.systems.thermostat
      )
        moving.add(o);
    }
    const beforeHardware = new Set(this.group.children);
    remasterHardware(b, this, this.gearbox.output);
    for (const o of this.group.children) {
      if (beforeHardware.has(o)) continue;
      if (
        o.userData.gearbox ||
        /Turbine|Compressor|Exhaust collector|Air-filter|Sump drain|Cast core/.test(
          o.name,
        )
      )
        moving.add(o);
    }
    buildExhaustDestination(b);
    moving.add(this.gearbox.group);
    const gearboxPuddle = this.gearbox.group.getObjectByName(
      "Gearbox seal oil puddle",
    );
    if (gearboxPuddle) this.group.attach(gearboxPuddle);
    // Radiator, fan and extraction stay on the stand. Only the engine and its
    // mounted parts move on the rubber isolators; hoses accommodate that motion.
    this.powertrain.name = "Engine and transmission on elastic mounts";
    this.group.add(this.powertrain);
    for (const o of moving) this.powertrain.add(o);
    this.powertrain.add(this.oilSystem.internal);
    const starter = this.group.getObjectByName(
      "Cutaway electric starter motor",
    );
    if (starter) this.powertrain.attach(starter);
    const throttle = this.systems.throttle.parent;
    if (throttle) this.powertrain.attach(throttle);
    // Surfaces with different thermal reservoirs need independent materials.
    const thermalMaterials = new Map<string, T.Material>();
    for (const z of this.zones) {
      const system = z.mesh.userData.temperatureSystem;
      if (!system) continue;
      const original = z.mesh.material as T.Material,
        key = system + original.uuid;
      let material = thermalMaterials.get(key);
      if (!material) {
        material = original.clone();
        thermalMaterials.set(key, material);
      }
      z.mesh.material = material;
    }
    this.bearingWear = new BearingWear(b, this);
    // Materials can be shared inside a thermal component, but a matching bolt
    // finish on the gearbox must not reuse the engine block's temperature.
    const diagnosticMaterials = new Map<string, T.Material>();
    for (const z of this.zones) {
      if (!z.mesh.userData.gearbox || z.mesh.userData.clutch) continue;
      const original = z.mesh.material as T.Material;
      const key =
        original.uuid + (z.mesh.userData.boxBearing ? ":bearing" : ":case");
      let material = diagnosticMaterials.get(key);
      if (!material) {
        material = original.clone();
        diagnosticMaterials.set(key, material);
      }
      z.mesh.material = material;
    }
    this.damage = new ComponentDamage(this);
    for (const z of this.zones) {
      let part: T.Object3D | null = z.mesh;
      while (part) {
        if (part.name === "Cutaway electric starter motor") z.mesh.userData.impactTarget = "starter";
        part = part.parent;
      }
      if (/12V starter battery|Battery lid|Battery case/i.test(z.mesh.name)) z.mesh.userData.impactTarget = "battery";
      if (/Intake plenum|intake runner|Electronic throttle|Compressor outlet to|Intercooler outlet to|charge-air intercooler|Intercooler .*tank|reservoir mould/i.test(z.mesh.name)) z.mesh.userData.impactTarget = "intake";
      if (z.zone === "exhaust") z.mesh.userData.impactTarget = "exhaust";
    }
    this.tuning = new TuningVisuals(b, this);
    this.impacts = new ImpactDamage(this.zones);
    this.impactLeaks = new ImpactLeaks(this.zones);
    this.group.add(this.impactLeaks.group);
    for (const z of this.zones) z.castsShadow = z.mesh.castShadow;
    this.selectionHalo = new T.Mesh(
      new T.TorusGeometry(0.35, 0.006, 8, 64),
      new T.MeshBasicMaterial({
        color: 0xffcf75,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      }),
    );
    this.selectionHalo.rotation.x = Math.PI / 2;
    this.selectionHalo.visible = false;
    this.selectionHalo.renderOrder = 5;
    this.selectionHalo.raycast = () => {};
    this.group.add(this.selectionHalo);
    this.setView("Normal");
  }

  setExploded(value: boolean) {
    this.explodedTarget = value ? 1 : 0;
  }
  get exploded() {
    return this.explodedTarget === 1;
  }
  get explosionProgress() {
    return this.explodedAmount;
  }
  selectCylinder(index: number) {
    this.selectedCylinder =
      Number.isInteger(index) && index >= 0 && index < 4 ? index : -1;
    this.selectionHalo.visible = this.selectedCylinder >= 0;
    this.setView(this.view);
    if (this.latestState) {
      this.impacts.restoreSources();
      this.damage.update(this.latestState, this.view);
      this.impacts.update(this.latestState.impacts);
      this.bearingWear.update(this.latestState, this.view);
    }
    this.positionSelection();
  }
  get selected() {
    return this.selectedCylinder;
  }
  cylinderPosition(index: number) { return new T.Vector3(cylinderX(index), 1.85, 0); }
  nearestCylinder(point: T.Vector3) { return T.MathUtils.clamp(Math.round((point.x + 1.26) / .84), 0, 3); }
  private positionSelection() {
    if (this.selectedCylinder < 0) return;
    const piston = this.pistons[this.selectedCylinder];
    this.selectionHalo.position.set(
      cylinderX(this.selectedCylinder),
      piston.position.y + 0.18,
      0,
    );
  }

  setView(view: View) {
    this.view = view;
    this.oilSystem.setView(view);
    const see =
      view === "X-Ray" ||
      view === "Fluids" ||
      (view === "Normal" && this.selectedCylinder >= 0);
    for (const z of this.zones) {
      const m = z.mesh.material as T.MeshStandardMaterial;
      m.transparent = z.shell && see;
      m.opacity = z.shell && see ? (z.detail ? 0.015 : 0.025) : 1;
      m.wireframe = false;
      m.depthWrite = !(z.shell && see);
      z.mesh.castShadow = z.castsShadow && !(z.shell && see);
      // Fine exterior hardware is hidden in diagnostics to leave mechanisms legible.
      z.mesh.visible = !(z.shell && z.detail && see);
      m.needsUpdate = true;
    }
    for (const sleeve of this.sleeves) {
      const m = sleeve.material as T.MeshStandardMaterial;
      sleeve.visible = true;
      m.transparent = true;
      m.wireframe = false;
      m.opacity = see ? 0.075 : 0.06;
      m.depthWrite = false;
      sleeve.castShadow = false;
    }
    if (this.latestState) {
      this.colorZones(this.latestState);
      this.bearingWear.update(this.latestState, this.view);
    }
    this.tuning.invalidate();
    if (this.latestState) this.tuning.update(this.latestState);
  }

  private colorZones(s: EngineState) {
    const updated = new Set<T.Material>();
    for (const z of this.zones) {
      const m = z.mesh.material as T.MeshStandardMaterial;
      if (updated.has(m)) continue;
      updated.add(m);
      const cylinder = s.cylinders[Math.max(0, z.cylinder)];
      let heat = s.blockTemp,
        health = 1;
      switch (z.zone) {
        case "head":
          heat = s.headTemp;
          health = s.health.headGasket;
          break;
        case "block":
          heat = s.blockTemp;
          health = s.health.crank;
          break;
        case "oil":
          heat = s.oilTemp;
          health = s.health.oilPump;
          break;
        case "coolant":
          heat = s.coolantTemp;
          health = s.health.cooling;
          break;
        case "turbo":
          heat = s.turboTemp;
          health = s.health.turbo;
          break;
        case "exhaust":
          heat = s.exhaustTemp;
          break;
        case "piston":
          heat = cylinder.temp;
          health = cylinder.piston;
          break;
        case "rod":
          heat = cylinder.bearingTemp ?? s.oilTemp;
          health = cylinder.rod;
          break;
        case "bearing":
          heat =
            z.cylinder < 0 ? s.oilTemp : (cylinder.bearingTemp ?? s.oilTemp);
          health = z.cylinder < 0 ? s.health.crank : cylinder.bearing;
          break;
        case "valve":
          heat = s.headTemp;
          health = z.cylinder < 0 ? s.health.headGasket : cylinder.valve;
          break;
        case "other":
          heat = z.mesh.userData.boxBearing
            ? (s.transmission?.bearingTemp ?? s.gearboxTemp)
            : z.mesh.userData.clutch
              ? (s.clutchTemp ?? s.gearboxTemp)
              : z.mesh.userData.gearbox
                ? s.gearboxTemp
                : s.blockTemp;
          break;
      }
      if (z.mesh.userData.temperatureSystem === "intake")
        heat = s.intakeTemp ?? s.blockTemp;
      if (z.mesh.userData.temperatureSystem === "radiator")
        heat = s.radiatorTemp ?? s.coolantTemp;
      if (this.view === "Thermal" && !z.mesh.userData.electrical) {
        getThermalColor(z.zone, heat, m.color);
      } else if (z.mesh.userData.electrical) {
        m.color.copy(z.base);
      } else if (this.view === "Stress")
        m.color.setHSL(0.33 * clamp(health - s.stress / 6), 0.82, 0.43);
      else m.color.copy(z.base);
      // Heat tint is driven by recorded temperatures, and disappears when cooled/rewound.
      if (
        this.view === "Normal" &&
        (z.zone === "exhaust" || z.zone === "turbo")
      ) {
        m.color.lerp(new T.Color(0x76604c), clamp((heat - 280) / 550) * 0.3);
      }
      m.emissive.setHex(z.zone === "exhaust" && heat > 700 ? 0x55200c : 0);
      if (this.selectedCylinder >= 0 && z.cylinder === this.selectedCylinder)
        m.emissive.add(selectionEmission);
      // Diagnostic colors remain readable instead of reflecting the whole room.
      m.metalness =
        this.view === "Thermal"
          ? 0.36
          : this.view === "Stress"
            ? 0.2
            : z.metalness;
      m.roughness =
        this.view === "Thermal"
          ? 0.5
          : this.view === "Stress"
            ? 0.6
            : z.roughness;
      if (m instanceof T.MeshPhysicalMaterial)
        m.clearcoat =
          this.view === "Normal" ? (m.userData.baseClearcoat ?? 0) : 0;
    }
  }

  update(s: EngineState, dt = 1 / 60) {
    this.latestState = s;
    this.tuning.update(s);
    const factor = 1 - Math.exp(-Math.max(0, Math.min(dt, 0.1)) * 7);
    this.explodedAmount += (this.explodedTarget - this.explodedAmount) * factor;
    if (Math.abs(this.explodedTarget - this.explodedAmount) < 0.001)
      this.explodedAmount = this.explodedTarget;
    this.head.position.y = this.explodedAmount * 1.05;
    this.cover.position.y = this.explodedAmount * 1.78;
    const belt = this.group.getObjectByName("Toothed timing belt");
    if (belt)
      belt.visible =
        this.explodedAmount < 0.03 &&
        this.view !== "X-Ray" &&
        this.view !== "Fluids";
    const a = this.damage.angle(s);
    for (let i = 0; i < 4; i++) {
      const phase = a + (i === 0 || i === 3 ? 0 : Math.PI),
        crankY = 1.04 + Math.cos(phase) * 0.21,
        crankZ = Math.sin(phase) * 0.21;
      const pistonY = crankY + Math.sqrt(0.75 ** 2 - crankZ ** 2);
      this.pistons[i].position.y = pistonY;
      this.rods[i].position.set(
        cylinderX(i),
        (pistonY + crankY) / 2,
        crankZ / 2,
      );
      this.rods[i].rotation.x = Math.atan2(-crankZ, pistonY - crankY);
      // Cycle zero is firing TDC. Firing order 1-3-4-2 retains the
      // shared crank phases of pairs 1/4 and 2/3. Exhaust rises during
      // 180–360°, intake descends during 360–540°, with 40° overlap.
      const cycle =
        (((a - firingAngles[i]) % (Math.PI * 4)) + Math.PI * 4) % (Math.PI * 4);
      for (let v = 0; v < 4; v++) {
        const center = (v < 2 ? 2.5 : 1.5) * Math.PI;
        const progress = (cycle - center + valveDuration / 2) / valveDuration;
        const lift =
          progress > 0 && progress < 1
            ? Math.sin(progress * Math.PI) * 0.13
            : 0;
        this.valves[i * 4 + v].position.y = this.damage.valveStuck(i, v, s)
          ? 2.415
          : 2.46 - lift;
      }
    }
    this.crank.rotation.x = a;
    for (const cam of this.cams.children) cam.rotation.x = a / 2;
    const movement = this.presence.update(s);
    this.turboRotor.rotation.z = s.turboAngle ?? this.presence.turboPhase;
    this.turboRotor.position.x =
      (1 - s.health.turbo) *
      Math.sin((s.turboAngle ?? 0) * 2) *
      0.007 *
      clamp((s.turboRotorSpeed ?? 0) / 30);
    this.fan.rotation.x = s.fanAngle ?? s.time * s.fanSpeed * 35;
    for (const gear of this.gears) gear.group.rotation.x = a * gear.ratio;
    this.impacts.restoreSources();
    for (const belt of this.belts)
      belt.update((s.crankCycles ?? 0) * Math.PI * 4 + a);
    this.gearbox.update(s, a);
    this.electrical.update(s, this.view === "X-Ray");
    this.systems.update(s);
    this.colorZones(s);
    this.damageChanged = this.damage.update(s, this.view);
    this.damageChanged = this.impacts.update(s.impacts) || this.damageChanged;
    if (this.damageChanged && (!s.failure || s.time < s.failure.time))
      this.setView(this.view);
    this.bearingWear.update(s, this.view);
    this.gearbox.damage.highlight(s);
    this.powertrain.rotation.set(movement.roll, movement.yaw, 0);
    this.powertrain.position.y = movement.heave;
    this.positionSelection();
    this.oilSystem.update(s, this.explodedAmount);
    this.impactLeaks.update(s, this.group);
    if (this.impactLeaks.hasOilPool) this.oilSystem.puddle.visible = false;
    if (this.impactLeaks.hasGearboxPool) {
      const puddle = this.group.getObjectByName("Gearbox seal oil puddle");
      if (puddle) puddle.visible = false;
    }
  }
  dispose() {
    this.damage.dispose(); this.impacts.dispose(); this.impactLeaks.dispose();
    disposeModelResources(this.group);
  }
}
