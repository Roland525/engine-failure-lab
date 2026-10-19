import * as T from "three";
import { addS85CoilCovers } from "./s85-coil-covers";
import { s85FilterHousingGeometry } from "./s85-filter-housing";
import { S85ExhaustMotion } from "./s85-exhaust-motion";
import { S85RearAssembly } from "./s85-rear-assembly";
import { s85RearJacketWall } from "./s85-bank-rear";
import { addS85CloseCatalysts } from "./s85-close-catalysts";
import { addS85UpperCovers } from "./s85-upper-covers";
import { S85ThrottleLinkage } from "./s85-throttle-linkage";
import {
  s85ExhaustPrimaryGeometry,
  s85ExhaustFlangeGeometry,
  addS85ExhaustFasteners,
  roundedExhaustPath,
} from "./s85-exhaust-manifold";
import {
  applyEngineSurfaces,
  applyS85SurfaceResponse,
} from "./engine-surfaces";
import {
  addEngineDressing,
  addS85FrontConnections,
  addS85IntakeConnections,
} from "./engine-dressing";
import {
  s85IntakeNeckGeometry,
  s85ThrottlePlateGeometry,
} from "./s85-intake-detail";
import {
  S85AccessoryDrive,
  s85Pulleys,
  s85PulleyGeometry,
  s85BeltGeometry,
} from "./s85-accessory-drive";
import { s85EmblemGeometry } from "./s85-emblem";
import type { EngineState, View } from "../core/types";
import { AssemblyBuilder, type Point } from "./geometry";
import { buildExhaustDestination, connectedPipe } from "./assembly-connections";
import { Gearbox } from "./gearbox";
import { ImpactDamage } from "./impact-damage";
import { ImpactLeaks } from "./impact-leaks";
import { getThermalColor } from "./thermal";
import {
  mergeGeometries,
  toCreasedNormals,
} from "three/addons/utils/BufferGeometryUtils.js";
import { TuningVisuals } from "./tuning-visuals";
import { S85Damage } from "./s85-damage";
import { getEngineSpec } from "../data/engines";
import { S85OilSystem } from "./s85-oil-system";
import {
  s85AirCollectorGeometry,
  s85CamCoverGeometry,
  s85TimingCoverGeometry,
  s85TimingCoverLandGeometry,
  s85HeadGeometry,
  s85SumpGeometry,
  s85CrankcaseGeometry,
} from "./s85-reference-shapes";
import {
  addS85BankDetail,
  addS85CollectorDetail,
  addS85DriveDetail,
  s85IntakeBellows,
} from "./s85-machined-detail";
import {
  s85Bore,
  s85Pitch,
  s85RodLength,
  s85CompressionHeight,
  s85CrankRadius,
  s85DeckHeight,
  s85HeadGap,
  s85LocalX,
  s85StationX,
  s85WorldX,
  s85BankOffset,
  s85Shortening,
  s85ShellX,
} from "./s85-layout";
export const s85CrankThrow = s85CrankRadius;

/** BMW S85 bank numbering: 1–5 and 6–10. Five shared crankpins, 90° banks
 * and alternating 90°/54° firing follow the simulation's captured profile. */
export const s85FiringOrder = [1, 6, 5, 10, 2, 7, 3, 8, 4, 9] as const;
export const s85FiringPhase = (cylinder: number) =>
  getEngineSpec("bmw-s85").firingAngles[cylinder];
export const s85BankAngle = (cylinder: number) =>
  cylinder < 5 ? Math.PI / 4 : -Math.PI / 4;
export const s85CylinderX = (cylinder: number) => s85WorldX(cylinder);
export function s85CylinderPoint(cylinder: number, height = 1.05) {
  return new T.Vector3(
    s85CylinderX(cylinder),
    height * Math.cos(s85BankAngle(cylinder)) + 1.04,
    height * Math.sin(s85BankAngle(cylinder)),
  );
}
const alloy = 0xa5adb1,
  steel = 0x7d8b8e;

function merge(parts: T.BufferGeometry[]) {
  const result = mergeGeometries(parts)!;
  parts.forEach((g) => g.dispose());
  return result;
}
function pistonGeometry() {
  const geometry = new T.LatheGeometry(
    [
      [0, 0.13],
      [0.23, 0.13],
      [0.25, -0.15],
      [0.277, -0.15],
      [0.2798, -0.07],
      [0.266, -0.07],
      [0.266, -0.05],
      [0.2798, -0.05],
      [0.2798, 0.01],
      [0.265, 0.01],
      [0.265, 0.029],
      [0.2798, 0.029],
      [0.2798, 0.065],
      [0.266, 0.065],
      [0.266, 0.083],
      [0.2798, 0.083],
      [0.2798, 0.155],
      [0.18, 0.155],
      [0.13, 0.13],
      [0, 0.13],
    ].map((p) => new T.Vector2(...(p as [number, number]))),
    48,
  );
  geometry.translate(0, s85CompressionHeight - 0.155, 0);
  return geometry;
}
function rodGeometry() {
  const beam = new T.BoxGeometry(0.075, s85RodLength, 0.08);
  const eye = (radius: number, y: number) => {
    const g = new T.TorusGeometry(radius, 0.033, 8, 28);
    g.translate(0, y, 0);
    return g;
  };
  const webs = [-0.048, 0.048].map((z) => {
    const g = new T.BoxGeometry(0.13, s85RodLength - 0.22, 0.022);
    g.translate(0, 0, z);
    return g;
  });
  return merge([
    beam,
    ...webs,
    eye(0.095, -s85RodLength / 2),
    eye(0.055, s85RodLength / 2),
  ]);
}
function valveGeometry(intake: boolean) {
  const stem = new T.CylinderGeometry(
    (5 / 92) * 0.28,
    (5 / 92) * 0.28,
    0.29,
    12,
  );
  stem.translate(0, 0.1, 0);
  const head = new T.CylinderGeometry(
    ((intake ? 35 : 30.5) / 92) * 0.28 * 0.94,
    ((intake ? 35 : 30.5) / 92) * 0.28,
    0.023,
    24,
  );
  head.translate(0, -0.05, 0);
  return merge([stem, head]);
}
function bankCasting(depth = s85DeckHeight - 0.45, height = 0.45) {
  // Bored cross-section with open bore apertures; never fill the mechanism
  // with five solid boxes pretending to be cylinders.
  const shape = new T.Shape();
  shape.moveTo(-1.91, -0.31);
  shape.quadraticCurveTo(-1.91, -0.43, -1.79, -0.43);
  for (let c = 0; c < 5; c++) {
    const x = s85LocalX(c);
    shape.lineTo(x - 0.22, -0.43);
    shape.quadraticCurveTo(x, -0.53, x + 0.22, -0.43);
  }
  shape.lineTo(1.68 - s85Shortening, -0.43);
  shape.quadraticCurveTo(
    1.82 - s85Shortening,
    -0.43,
    1.82 - s85Shortening,
    -0.29,
  );
  shape.lineTo(1.82 - s85Shortening, 0.29);
  shape.quadraticCurveTo(
    1.82 - s85Shortening,
    0.43,
    1.68 - s85Shortening,
    0.43,
  );
  for (let c = 4; c >= 0; c--) {
    const x = s85LocalX(c);
    shape.lineTo(x + 0.22, 0.43);
    shape.quadraticCurveTo(x, 0.53, x - 0.22, 0.43);
  }
  shape.lineTo(-1.79, 0.43);
  shape.quadraticCurveTo(-1.91, 0.43, -1.91, 0.31);
  shape.closePath();
  for (let i = 0; i < 5; i++) {
    const hole = new T.Path();
    hole.absarc(s85LocalX(i), 0, s85Bore / 2, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }
  const g = new T.ExtrudeGeometry(shape, {
    depth,
    steps: depth > 0.1 ? 8 : 1,
    bevelEnabled: false,
    curveSegments: 32,
  });
  g.rotateX(-Math.PI / 2);
  g.translate(0, height, 0);
  // BMW's Alusil crankcase has a common lower land and a profiled water jacket
  // around the bores (M Engines p18). Keep the apertures circular: only the
  // external side wall changes. Gasket depth uses the matching upper outline.
  const positions = g.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const z = positions.getZ(i),
      y = positions.getY(i);
    if (Math.abs(z) > 0.425) {
      // Keep the lower skirt planar through the complete recorded rod-breach
      // envelope (~0.50..0.94). Its established through-wall fracture builder
      // replaces that panel; profiling it would leave intact faces over a hole.
      const t = T.MathUtils.clamp((y - 0.96) / 0.12, 0, 1),
        fade = t * t * (3 - 2 * t);
      positions.setZ(i, Math.sign(z) * (0.43 + (Math.abs(z) - 0.43) * fade));
    }
  }
  const sculpted =
    depth > 0.1
      ? s85RearJacketWall(g, 1.82 - s85Shortening, height, height + depth)
      : g;
  const result = toCreasedNormals(sculpted, Math.PI / 5);
  if (sculpted !== g) sculpted.dispose();
  g.dispose();
  return result;
}

/** Separate authored V10 assembly. Animation and damage read the same ten
 * cylinder states; no duplicated inline-four rig or independent visual health. */
export class S85EngineModel {
  private throttleLinkage: S85ThrottleLinkage;
  readonly engineId = "bmw-s85";
  readonly group = new T.Group();
  readonly powertrain = new T.Group();
  readonly head = new T.Group();
  readonly cover = new T.Group();
  readonly crank = new T.Group();
  readonly cams = new T.Group();
  readonly fan = new T.Group();
  readonly pistons: T.Mesh[] = [];
  readonly rods: T.Mesh[] = [];
  readonly valves: T.Mesh[] = [];
  readonly sleeves: T.Mesh[] = [];
  readonly bearings: T.Mesh[] = [];
  readonly throttles: T.Mesh[] = [];
  readonly banks: T.Group[] = [];
  readonly zones;
  readonly gearbox: Gearbox;
  readonly impacts: ImpactDamage;
  readonly impactLeaks: ImpactLeaks;
  readonly damage: S85Damage;
  readonly tuning: TuningVisuals;
  readonly oilSystem: S85OilSystem;
  readonly cylinderCount = 10;
  private accessoryDrive = new S85AccessoryDrive();
  private camSpindles: { group: T.Group; direction: number }[] = [];
  private readonly selectionHalo: T.Mesh;
  private explodedTarget = 0;
  private explodedAmount = 0;
  private selectedCylinder = -1;
  private latestState?: EngineState;
  private rearAssembly: S85RearAssembly;
  private exhaustMotion: S85ExhaustMotion;
  view: View = "Normal";
  damageChanged = false;

  constructor() {
    this.group.name = "BMW S85 · 90° V10 · 5.0 litre";
    this.powertrain.name = "S85 engine and transmission on elastic mounts";
    this.group.add(this.powertrain);
    this.powertrain.add(this.head, this.cover, this.crank);
    this.head.add(this.cams);
    this.crank.position.y = 1.04;
    const b = new AssemblyBuilder(this.group);
    this.zones = b.zones;
    this.buildCrank(b);
    for (let bank = 0; bank < 2; bank++) this.buildBank(b, bank);
    this.buildIntake(b);
    this.buildAccessories(b);
    this.buildExhaust(b);
    this.gearbox = new Gearbox(b, this.crank);
    this.powertrain.add(this.gearbox.group);
    this.tuning = new TuningVisuals(b, this, "bmw-s85");
    this.oilSystem = new S85OilSystem(
      this.powertrain,
      this.bearings,
      this.group,
    );
    this.damage = new S85Damage(this);
    // Append zones: saved impacts use numeric mesh IDs from the original rig.
    addEngineDressing(b, this.group, this.engineId);
    addS85FrontConnections(b, this.group);
    b.mesh(
      s85BeltGeometry("ac"),
      [0, 0, 0],
      0x182320,
      "other",
      this.powertrain,
      "rubber",
      true,
    ).name = "S85 A/C accessory belt";
    addS85IntakeConnections(b, this.group);
    addS85UpperCovers(b, this.group);
    this.throttleLinkage = new S85ThrottleLinkage(b, this.group, this.cover);
    addS85ExhaustFasteners(b, this.powertrain);
    this.rearAssembly = new S85RearAssembly(b, this.crank, this.gearbox);
    addS85CloseCatalysts(b, this.powertrain);
    this.exhaustMotion = new S85ExhaustMotion(b, this.powertrain);
    addS85CoilCovers(b);
    for (const z of this.zones) {
      z.castsShadow = z.mesh.castShadow;
      if (z.zone === "exhaust") z.mesh.userData.impactTarget = "exhaust";
    }
    this.impacts = new ImpactDamage(this.zones);
    this.impactLeaks = new ImpactLeaks(this.zones);
    this.group.add(this.impactLeaks.group);
    this.selectionHalo = new T.Mesh(
      new T.TorusGeometry(0.32, 0.007, 8, 48),
      new T.MeshBasicMaterial({
        color: 0xffd17d,
        transparent: true,
        opacity: 0.7,
        depthWrite: false,
      }),
    );
    this.selectionHalo.name = "S85 selected cylinder locator";
    this.selectionHalo.raycast = () => {};
    this.selectionHalo.visible = false;
    this.group.add(this.selectionHalo);
    applyEngineSurfaces(this.zones);
    applyS85SurfaceResponse(this.zones);
    this.setView("Normal");
  }

  private buildCrank(b: AssemblyBuilder) {
    const shaft = b.cylinder(
      0.09,
      4.04,
      [0, 0, 0],
      steel,
      "bearing",
      this.crank,
      "machined",
    );
    shaft.rotation.z = Math.PI / 2;
    shaft.name = "S85 five-throw crankshaft";
    for (let pin = 0; pin < 5; pin++) {
      const pair = [pin, pin + 5];
      for (const c of pair) {
        const phase = s85FiringPhase(c) + s85BankAngle(c);
        const y = s85CrankThrow * Math.cos(phase),
          z = s85CrankThrow * Math.sin(phase),
          x = s85CylinderX(c);
        const journal = b.cylinder(
          0.086,
          0.14,
          [x, y, z],
          0xc4c8bd,
          "bearing",
          this.crank,
          "machined",
          false,
          c,
        );
        journal.rotation.z = Math.PI / 2;
        journal.name = `S85 shared crankpin ${pin + 1} journal ${c + 1}`;
        const web = b.box(
          [0.075, 0.32, 0.23],
          [x - 0.085, y * 0.45, z * 0.45],
          0x647173,
          "bearing",
          this.crank,
          "steel",
          false,
          c,
          0.04,
          false,
        );
        web.rotation.x = phase;
        web.name = `S85 forged crank web ${c + 1}`;
      }
      const counter = b.box(
        [0.1, 0.36, 0.29],
        [
          s85CylinderX(pin) - 0.18,
          -0.15 * Math.cos(s85FiringPhase(pin) + Math.PI / 4),
          -0.15 * Math.sin(s85FiringPhase(pin) + Math.PI / 4),
        ],
        steel,
        "bearing",
        this.crank,
        "steel",
        false,
        -1,
        0.08,
        false,
      );
      counter.name = `S85 counterweight ${pin + 1}`;
    }
    for (let i = 0; i < 6; i++) {
      const cap = b.box(
        [0.17, 0.15, 0.49],
        [s85StationX(i) - s85Pitch / 2, 0.89, 0],
        0x687779,
        "block",
        this.powertrain,
        "cast",
        true,
        -1,
        0.035,
        false,
      );
      cap.name = `S85 main bearing bridge ${i + 1}`;
      b.bolts(
        [
          [s85StationX(i) - s85Pitch / 2, 0.8, -0.2],
          [s85StationX(i) - s85Pitch / 2, 0.8, 0.2],
        ],
        this.powertrain,
        "block",
        true,
        [Math.PI, 0, 0],
        0.03,
      );
    }
    b.mesh(
      b.geometry("s85-hollow-deep-skirt-crankcase", s85CrankcaseGeometry),
      [-0.04 - s85Shortening / 2, 0.75, 0],
      0x8a9697,
      "block",
      this.powertrain,
      "cast",
      true,
      -1,
      false,
    ).name = "S85 deep skirt bedplate";
    b.mesh(
      b.geometry("s85-stepped-wet-sump", s85SumpGeometry),
      [0, 0, 0],
      0x747f83,
      "oil",
      this.powertrain,
      "cast",
      true,
      -1,
      false,
    ).name = "S85 dual-chamber wet sump";
    for (let i = 0; i < 6; i++)
      b.box(
        [0.065, 0.03, 1.03],
        [-0.55 + i * 0.33, 0.28, 0],
        0x858f91,
        "oil",
        this.powertrain,
        "cast",
        true,
      ).name = "S85 sump cooling rib";
  }

  private buildBank(b: AssemblyBuilder, bank: number) {
    const first = bank * 5,
      angle = s85BankAngle(first),
      offset = s85BankOffset(bank);
    const body = new T.Group(),
      head = new T.Group(),
      cover = new T.Group();
    for (const g of [body, head, cover]) {
      g.position.set(offset, 1.04, 0);
      g.rotation.x = angle;
      g.name = `S85 bank ${bank + 1} ${g === body ? "mechanisms" : g === head ? "head" : "cover"}`;
    }
    this.powertrain.add(body);
    this.head.add(head);
    this.cover.add(cover);
    this.banks.push(body);
    b.mesh(
      b.geometry("s85-bored-bank", bankCasting),
      [0, 0, 0],
      alloy,
      "block",
      body,
      "cast",
      true,
      -1,
      false,
    ).name = `S85 bored bank ${bank + 1} water jacket`;
    const h = b.mesh(
      b.geometry("s85-scalloped-chamber-head", s85HeadGeometry),
      [0, 0, 0],
      0xb1b9ba,
      "head",
      head,
      "cast",
      true,
      -1,
      false,
    );
    h.name = `S85 cylinder head bank ${bank + 1}`;
    const gasket = b.mesh(
      b.geometry("s85-bored-head-gasket", () =>
        bankCasting(s85HeadGap, s85DeckHeight),
      ),
      [0, 0, 0],
      0x494e4f,
      "head",
      head,
      "steel",
      true,
      -1,
      false,
    );
    gasket.name = `S85 multilayer gasket bank ${bank + 1}`;
    const lid = b.mesh(
      b.geometry("s85-contoured-cast aluminum-cover", s85CamCoverGeometry),
      [0, 1.63, 0],
      0x9aa3a7,
      "head",
      cover,
      "cast",
      true,
      -1,
      false,
    );
    lid.name = `S85 cast aluminum cam cover bank ${bank + 1}`;
    lid.userData.impactMaterial = "cast";
    // Factory complete-engine photograph: exposed silver casting around the
    // black central coil carrier, distinct from the black composite collectors.
    b.pipe(
      [
        [s85ShellX(-1.68), 1.75, 0.27],
        [s85ShellX(1.42), 1.75, 0.27],
      ],
      0.025,
      0x222829,
      "head",
      cover,
      "plastic",
      true,
    ).name = "S85 recessed coil wiring rail";
    for (const z of [-0.22, 0.22]) {
      const vanos = b.cylinder(
        0.135,
        0.12,
        [-2.18, 1.59, z],
        0xaab2b2,
        "head",
        head,
        "machined",
        true,
      );
      vanos.rotation.z = Math.PI / 2;
      vanos.name = "S85 front double-VANOS actuator cap";
      const boltPoints: Point[] = Array.from({ length: 6 }, (_, i) => [
        -2.255,
        1.59 + Math.cos((i / 6) * Math.PI * 2) * 0.104,
        z + Math.sin((i / 6) * Math.PI * 2) * 0.104,
      ]);
      b.bolts(boltPoints, head, "head", true, [0, 0, Math.PI / 2], 0.018);
    }
    const bolts: Point[] = [];
    for (let c = 0; c < 5; c++) {
      const i = first + c,
        x = s85LocalX(c);
      bolts.push([x, 1.67, -0.36], [x, 1.67, 0.36]);
      const piston = b.mesh(
        b.geometry("s85-ring-land-piston", pistonGeometry),
        [x, 1.04, 0],
        0xb8c1bf,
        "piston",
        body,
        "machined",
        false,
        i,
        false,
      );
      piston.name = `S85 piston ${i + 1}`;
      piston.castShadow = true;
      this.pistons.push(piston);
      const pin = b.cylinder(
        0.04,
        0.49,
        [0, 0, 0],
        0xb8c1b9,
        "piston",
        piston,
        "machined",
        false,
        i,
      );
      pin.rotation.x = Math.PI / 2;
      pin.name = `S85 hollow wrist pin ${i + 1}`;
      const rod = b.mesh(
        b.geometry("s85-fracture-split-rod", rodGeometry),
        [x, 0.6, 0],
        0x828b85,
        "rod",
        body,
        "steel",
        false,
        i,
        false,
      );
      rod.castShadow = true;
      rod.name = `S85 fracture-split rod ${i + 1}`;
      this.rods.push(rod);
      const cap = b.box(
        [0.25, 0.055, 0.13],
        [0, -s85RodLength / 2 - 0.04, 0],
        0x748080,
        "rod",
        rod,
        "steel",
        false,
        i,
        0.012,
      );
      cap.name = `S85 rod cap ${i + 1}`;
      b.bolts(
        [
          [-0.09, -s85RodLength / 2 - 0.06, 0],
          [0.09, -s85RodLength / 2 - 0.06, 0],
        ],
        rod,
        "rod",
        false,
        [Math.PI, 0, 0],
        0.025,
      ).userData.cylinder = i;
      const bearing = b.ring(
        0.097,
        0.012,
        [0, -s85RodLength / 2, 0],
        0xc5ad82,
        "bearing",
        rod,
        "bronze",
        false,
        i,
      );
      bearing.name = `S85 big-end bearing ${i + 1}`;
      this.bearings.push(bearing);
      const sleeve = b.mesh(
        b.geometry(
          "s85-alusil-bore-surface",
          () =>
            new T.CylinderGeometry(
              s85Bore / 2,
              s85Bore / 2,
              s85DeckHeight - 0.45,
              48,
              1,
              true,
            ),
        ),
        [x, (s85DeckHeight + 0.45) / 2, 0],
        0x7f939c,
        "block",
        body,
        "machined",
        false,
        i,
      );
      sleeve.name = `S85 integral Alusil cylinder bore ${i + 1}`;
      this.sleeves.push(sleeve);
      for (let v = 0; v < 4; v++) {
        const valve = b.mesh(
          b.geometry(`s85-tulip-valve-${v < 2 ? "intake" : "exhaust"}`, () =>
            valveGeometry(v < 2),
          ),
          [
            x + (v % 2 === 0 ? -0.11 : 0.11),
            s85DeckHeight + 0.125,
            (v < 2 ? -0.13 : 0.13) * (bank ? -1 : 1),
          ],
          v < 2 ? 0xb9c2b9 : 0x9a9180,
          "valve",
          head,
          "machined",
          false,
          i,
          false,
        );
        valve.name = `S85 ${v < 2 ? "intake" : "exhaust"} valve ${i + 1}.${(v % 2) + 1}`;
        valve.userData.valveSlot = v;
        this.valves.push(valve);
        const spring = b.mesh(
          b.geometry("s85-valve-spring", () => {
            const pts = Array.from(
              { length: 89 },
              (_, k) =>
                new T.Vector3(
                  Math.cos((k / 88) * Math.PI * 12) *
                    (0.041 - (k / 88) * 0.012),
                  (k / 88) * 0.14,
                  Math.sin((k / 88) * Math.PI * 12) *
                    (0.041 - (k / 88) * 0.012),
                ),
            );
            return new T.TubeGeometry(
              new T.CatmullRomCurve3(pts),
              88,
              0.006,
              5,
              false,
            );
          }),
          [0, 0.06, 0],
          0x8d9999,
          "valve",
          valve,
          "steel",
          false,
          i,
        );
        spring.name = `S85 valve spring ${i + 1}.${v}`;
        b.cylinder(
          0.049,
          0.015,
          [0, 0.21, 0],
          0x9ca7a6,
          "valve",
          valve,
          "machined",
          false,
          i,
        ).name = "S85 valve spring retainer";
      }
      const coil = b.box(
        [0.13, 0.035, 0.17],
        [x, 1.73, 0],
        0x2c3439,
        "head",
        cover,
        "plastic",
        true,
        i,
        0.028,
      );
      coil.name = `S85 individual ignition coil ${i + 1}`;
      const plug = b.cylinder(
        0.024,
        0.33,
        [x, 1.53, 0],
        0xe5ded0,
        "head",
        head,
        "machined",
        false,
        i,
      );
      plug.name = `S85 spark plug ${i + 1}`;
      b.pipe(
        [
          [x, 1.75, 0.04],
          [x, 1.76, 0.12],
          [x + 0.08, 1.75, 0.27],
        ],
        0.012,
        0x22292b,
        "head",
        cover,
        "rubber",
        true,
        i,
      ).name = "S85 coil loom branch";
      // Distinct coolant passages and external ribbing along each casting.
      for (const z of [-0.45, 0.45])
        b.box(
          [0.42, 0.028, 0.07],
          [x, 0.7, z],
          0x9aa5a6,
          "block",
          body,
          "cast",
          true,
          i,
          0.012,
        ).name = "S85 cylinder jacket stiffener";
    }
    addS85BankDetail(b, body, head, cover, bank);
    for (const z of [-0.22, 0.22]) {
      const intake = z * (bank ? -1 : 1) < 0;
      const direction = intake ? -1 : 1;
      const pivot = new T.Group();
      pivot.position.copy(
        new T.Vector3(-0.02, 1.59, z).applyAxisAngle(
          new T.Vector3(1, 0, 0),
          angle,
        ),
      );
      pivot.position.y += 1.04;
      pivot.position.x += offset;
      pivot.rotation.x = angle;
      pivot.name = `S85 bank ${bank + 1} ${intake ? "intake" : "exhaust"} camshaft`;
      const spindle = new T.Group();
      pivot.add(spindle);
      this.cams.add(pivot);
      this.camSpindles.push({ group: spindle, direction });
      const shaft = b.cylinder(
        0.037,
        3.76 - s85Shortening,
        [0, 0, 0],
        steel,
        "valve",
        spindle,
        "machined",
      );
      shaft.rotation.z = Math.PI / 2;
      shaft.position.x = -s85Shortening / 2;
      for (let c = 0; c < 5; c++)
        for (const shift of [-0.11, 0.11]) {
          const lobePhase =
            -direction *
              (s85FiringPhase(first + c) / 2 +
                (intake ? 1.25 : 0.75) * Math.PI) +
            Math.PI;
          const lobe = b.cylinder(
            0.069,
            0.033,
            [
              s85LocalX(c) + 0.02 + shift,
              0.018 * Math.cos(lobePhase),
              0.018 * Math.sin(lobePhase),
            ],
            0xa6b1ac,
            "valve",
            spindle,
            "machined",
            false,
            first + c,
          );
          lobe.scale.z = 0.78;
          lobe.rotation.z = Math.PI / 2;
          lobe.name = `S85 eccentric cam lobe ${first + c + 1}`;
        }
      const sprocket = b.cylinder(
        0.207,
        0.055,
        [-1.94, 0, 0],
        0xa6aaa2,
        "valve",
        spindle,
        "machined",
      );
      sprocket.rotation.z = Math.PI / 2;
      sprocket.name = "S85 double VANOS cam phaser";
      const teeth = b.geometry("s85-phaser-teeth", () =>
        merge(
          Array.from({ length: 40 }, (_, tooth) => {
            const t = (tooth / 40) * Math.PI * 2,
              g = new T.BoxGeometry(0.067, 0.026, 0.014);
            g.rotateX(t);
            g.translate(-1.94, Math.cos(t) * 0.218, Math.sin(t) * 0.218);
            return g;
          }),
        ),
      );
      const gearRim = b.mesh(
        teeth,
        [0, 0, 0],
        0x7b8582,
        "valve",
        spindle,
        "steel",
      );
      // Mesh the opposing gear into the gap, independently of valve lobe phase.
      gearRim.rotation.x = intake ? 0 : Math.PI / 40;
      gearRim.name = "S85 cam phaser toothed rim";
    }
    // BMW S85 training manual, p20: each primary chain drives only its
    // inlet cam; the adjacent exhaust cam is driven by the meshing gear pair.
    const side = bank ? 1 : -1,
      chainPoints: Point[] = [];
    for (let j = 0; j <= 12; j++) {
      const a = -Math.PI / 2 + (j / 12) * Math.PI;
      chainPoints.push([
        -1.96,
        -0.115 * Math.cos(a),
        side * 0.115 * Math.sin(a),
      ]);
    }
    for (let j = 0; j <= 16; j++) {
      const a = Math.PI / 2 - (j / 16) * Math.PI;
      chainPoints.push([
        -1.96,
        1.59 + 0.232 * Math.cos(a),
        side * (0.22 + 0.232 * Math.sin(a)),
      ]);
    }
    chainPoints.push(chainPoints[0]);
    b.pipe(chainPoints, 0.012, 0x646d6b, "valve", body, "steel", false).name =
      `S85 bank ${bank + 1} intake timing chain`;
    const drive = b.cylinder(
      0.108,
      0.055,
      [-1.96, 0, 0],
      0x7b8582,
      "valve",
      body,
      "steel",
    );
    drive.rotation.z = Math.PI / 2;
    drive.name = `S85 bank ${bank + 1} primary crank chain sprocket`;
    b.mesh(
      b.geometry("s85-contoured-timing-chest", s85TimingCoverGeometry),
      [0, 0, 0],
      0x9aa6a8,
      "block",
      body,
      "cast",
      true,
      -1,
      false,
    ).name = `S85 timing chest bank ${bank + 1}`;
    b.mesh(
      b.geometry("s85-cast-timing-perimeter", s85TimingCoverLandGeometry),
      [0, 0, 0],
      0x747f7e,
      "block",
      body,
      "cast",
      true,
    ).name = "S85 timing chest raised perimeter land";
    const fasteners: Point[] = [];
    for (const y of [0.35, 0.78, 1.2])
      for (const z of [-0.18, 0.18]) {
        const boss = b.cylinder(
          0.058,
          0.06,
          [-2.165, y, z],
          0x657271,
          "block",
          body,
          "cast",
          true,
        );
        boss.rotation.z = Math.PI / 2;
        boss.name = "S85 timing chest cast fastener boss";
        fasteners.push([-2.205, y, z]);
      }
    b.bolts(fasteners, body, "block", true, [0, 0, Math.PI / 2], 0.023);
    for (const z of [-0.13, 0.13]) {
      b.pipe(
        [
          [-2.15, 0.25, z],
          [-2.15, 0.9, z],
          [-2.15, 1.35, z * 1.5],
        ],
        0.022,
        0x8d999b,
        "block",
        body,
        "cast",
        true,
      ).name = "S85 timing chest oil gallery relief";
    }
  }

  private coverBadge(parent: T.Group, bank: number) {
    const canvas =
      typeof document !== "undefined"
        ? document.createElement("canvas")
        : undefined;
    if (!canvas) return;
    canvas.width = 512;
    canvas.height = 256;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.scale(2, 2);
    context.clearRect(0, 0, 256, 128);
    if (bank === 0)
      for (const [k, color] of ["#75bfe8", "#2750a9", "#d14950"].entries()) {
        context.fillStyle = color;
        context.beginPath();
        context.moveTo(32 + k * 26, 24);
        context.lineTo(52 + k * 26, 24);
        context.lineTo(18 + k * 26, 100);
        context.lineTo(-2 + k * 26, 100);
        context.fill();
      }
    context.fillStyle = "#d2d7d7";
    context.font = "italic bold 75px Arial";
    context.fillText(bank === 0 ? "M" : "V10", bank === 0 ? 107 : 0, 96);
    const texture = new T.CanvasTexture(canvas);
    texture.colorSpace = T.SRGBColorSpace;
    const badge = new T.Mesh(
      s85EmblemGeometry(
        parent.getObjectByName(
          `S85 bank ${bank + 1} intake air collector`,
        ) as T.Mesh,
        bank,
      ),
      new T.MeshStandardMaterial({
        map: texture,
        transparent: true,
        metalness: 0.8,
        roughness: 0.34,
        alphaTest: 0.25,
      }),
    );
    badge.raycast = () => {};
    badge.name = `S85 ${bank === 0 ? "M" : "V10"} air collector emblem`;
    badge.userData.zone = "head";
    parent.add(badge);
    // Cover plaques follow the shell in internal views.
    badge.userData.exteriorBadge = true;
  }

  private buildIntake(b: AssemblyBuilder) {
    for (let bank = 0; bank < 2; bank++) {
      const sign = bank ? -1 : 1;
      const plenum = b.mesh(
        b.geometry("s85-sculpted-air-collector", s85AirCollectorGeometry),
        [0, 2.48, 0],
        0x282a2b,
        "other",
        this.cover,
        "plastic",
        true,
        -1,
        false,
      );
      plenum.name = `S85 bank ${bank + 1} intake air collector`;
      plenum.userData.impactTarget = "intake";
      plenum.userData.temperatureSystem = "intake";
      plenum.scale.z = sign;
      addS85CollectorDetail(b, this.cover, bank);
      this.coverBadge(this.cover, bank);
      b.pipe(
        [
          [-1.71, 2.51, sign * 0.048],
          [s85ShellX(1.53), 2.51, sign * 0.048],
        ],
        0.012,
        0x555b5b,
        "other",
        this.cover,
        "plastic",
        true,
      ).name = "S85 air collector central clamshell seam";
      const neck = b.cylinder(
        0.17,
        0.3,
        [-1.18, 2.54, sign * 1.19],
        0x252b2c,
        "other",
        this.cover,
        "plastic",
        true,
      );
      neck.rotation.x = Math.PI / 2;
      neck.geometry = b.geometry("s85-open-intake-neck", () =>
        s85IntakeNeckGeometry(),
      );
      neck.name = `S85 lateral intake neck bank ${bank + 1}`;
      for (let c = 0; c < 5; c++) {
        const i = bank * 5 + c,
          x = s85CylinderX(i),
          end = new T.Vector3(x, 1.31, -sign * 0.46).applyAxisAngle(
            new T.Vector3(1, 0, 0),
            s85BankAngle(i),
          );
        end.y += 1.04;
        const throat = b.cylinder(
          0.115,
          0.18,
          [x, 2.37, sign * 0.54],
          0xaab3b1,
          "other",
          this.cover,
          "machined",
          true,
          i,
        );
        throat.rotation.x = -sign * 0.38;
        throat.geometry = b.geometry("s85-open-throttle-body", () =>
          s85IntakeNeckGeometry(true),
        );
        throat.name = `S85 individual throttle body ${i + 1}`;
        throat.userData.impactTarget = "intake";
        const butterfly = b.cylinder(
          0.104,
          0.008,
          [0, 0, 0],
          0xbca06d,
          "other",
          throat,
          "bronze",
          false,
          i,
        );
        butterfly.name = `S85 throttle butterfly ${i + 1}`;
        butterfly.geometry = b.geometry(
          "s85-throttle-plate-and-spindle",
          s85ThrottlePlateGeometry,
        );
        this.throttles.push(butterfly);
        b.pipe(
          [
            [x, 2.5, sign * 0.58],
            [x, 2.42, sign * 0.52],
            [x, 2.34, sign * 0.55],
            [end.x, end.y, end.z],
          ],
          0.105,
          0x4d585a,
          "other",
          this.cover,
          "plastic",
          true,
          i,
        ).name = `S85 tuned intake runner ${i + 1}`;
        const injector = b.cylinder(
          0.027,
          0.16,
          [x + 0.12, 2.32, sign * 0.71],
          0x425945,
          "other",
          this.cover,
          "plastic",
          true,
          i,
        );
        injector.name = `S85 port injector ${i + 1}`;
      }
      b.pipe(
        [
          [-1.68, 2.41, sign * 0.72],
          [s85ShellX(1.43), 2.41, sign * 0.72],
        ],
        0.027,
        0xabb6b4,
        "other",
        this.cover,
        "machined",
        true,
      ).name = `S85 bank ${bank + 1} fuel rail`;
      const filter = b.mesh(
        b.geometry("s85-hollow-bench-air-filter", s85FilterHousingGeometry),
        [-2.3, 2.08, sign * 2.11],
        0x252e2d,
        "other",
        this.group,
        "plastic",
        true,
        -1,
        false,
      );
      filter.name = `S85 bank ${bank + 1} air filter`;
      filter.userData.impactTarget = "intake";
      const intakePoints: Point[] = [
        [-2.3, 2.345, sign * 2.11],
        [-2.3, 2.72, sign * 2.11],
        [-1.18, 2.72, sign * 1.83],
        [-1.18, 2.54, sign * 1.58],
        [-1.18, 2.54, sign * 1.32],
      ];
      const air = connectedPipe(
        b,
        `S85 filtered air bank ${bank + 1}`,
        // Retain the historical socket frames used by saved local impacts.
        // s85IntakeBellows relocates their surfaces onto the new bench route.
        [
          [-1.49, 2.29, sign * 1.61],
          [-1.25, 2.46, sign * 1.59],
          [-1.18, 2.54, sign * 1.32],
        ],
        0.16,
        filter.name,
        `S85 bank ${bank + 1} intake air collector`,
        "other",
        "rubber",
        0x293131,
      );
      air.userData.impactTarget = "intake";
      air.userData.connection.from.point = intakePoints[0];
      air.userData.connection.to.point = intakePoints.at(-1);
      s85IntakeBellows(
        b,
        air,
        bank,
        roundedExhaustPath(
          intakePoints.map((p) => new T.Vector3(...p)),
          0.26,
        ),
      );
    }
  }

  private buildAccessories(b: AssemblyBuilder) {
    b.pipe(
      [
        [-2, 2.25, -0.68],
        [-2.08, 2.19, -0.33],
        [-2.1, 2.17, 0],
        [-2.08, 2.19, 0.33],
        [-2, 2.25, 0.68],
      ],
      0.07,
      0x2d3436,
      "other",
      this.powertrain,
      "plastic",
      true,
    ).name = "S85 front throttle actuator and harness bridge";
    for (const sign of [-1, 1])
      b.pipe(
        [
          [-2.16, 2.03, sign * 0.85],
          [-2.22, 1.92, sign * 0.63],
          [-2.23, 1.77, sign * 0.47],
          [-2.2, 1.67, sign * 0.18],
        ],
        0.075,
        0x222d2e,
        "coolant",
        this.powertrain,
        "rubber",
        true,
      ).name = "S85 sculpted front coolant crossover";
    const pump = b.cylinder(
      0.16,
      0.2,
      [-2.03, 0.73, 0.1],
      0x9ba5a3,
      "oil",
      this.powertrain,
      "cast",
      true,
    );
    pump.rotation.z = Math.PI / 2;
    pump.name = "S85 variable-volume oil pump housing";
    const filter = b.cylinder(
      0.13,
      0.43,
      [-2.0, 2.28, 0.92],
      0x283238,
      "oil",
      this.powertrain,
      "painted",
      true,
    );
    filter.name = "S85 cartridge oil filter canister";
    b.cylinder(
      0.145,
      0.07,
      [-2.0, 2.52, 0.92],
      0x141e22,
      "oil",
      this.powertrain,
      "plastic",
      true,
    ).name = "S85 cartridge filter cap";
    b.cylinder(
      0.083,
      0.035,
      [-2, 2.57, 0.92],
      0x253032,
      "oil",
      this.powertrain,
      "plastic",
      true,
      -1,
      0.083,
      6,
    ).name = "S85 oil filter cap hex";
    const filler = new T.Group();
    filler.position.set(-1.58, 2.01, 1.49);
    filler.rotation.x = Math.PI / 4;
    this.cover.add(filler);
    b.cylinder(
      0.088,
      0.16,
      [0, -0.035, 0],
      0x273034,
      "oil",
      filler,
      "plastic",
      true,
    ).name = "S85 oil filler neck seated in cam cover";
    const oilcap = b.cylinder(
      0.105,
      0.065,
      [0, 0.07, 0],
      0x1b252a,
      "oil",
      filler,
      "plastic",
      true,
    );
    oilcap.name = "S85 oil filler cap";
    b.pipe(
      [
        [-2, 2.11, 0.92],
        [-2.16, 1.5, 0.92],
        [-2.18, 0.92, 0.5],
        [-2.01, 0.74, 0.1],
      ],
      0.037,
      0x7c8682,
      "oil",
      this.powertrain,
      "steel",
      true,
    ).name = "S85 filtered oil feed";
    for (const z of [-0.55, 0.55])
      b.pipe(
        [
          [-1.9, 0.75, z],
          [-1.9, 1.04, z * 1.5],
          [-1.6, 1.76, z * 1.7],
        ],
        0.025,
        0x8a9696,
        "oil",
        this.powertrain,
        "steel",
        true,
      ).name = "S85 bank oil gallery riser";
    const wp = b.cylinder(
      0.17,
      0.18,
      [-2.09, 1.63, 0],
      0xa3adad,
      "coolant",
      this.powertrain,
      "cast",
      true,
    );
    wp.rotation.z = Math.PI / 2;
    wp.name = "S85 coolant pump housing";
    const alternator = b.cylinder(
      0.2,
      0.32,
      [-1.79, 0.95, 0.75],
      0x8b9595,
      "other",
      this.powertrain,
      "cast",
      true,
    );
    alternator.rotation.z = Math.PI / 2;
    alternator.name = "S85 vented alternator";
    alternator.userData.impactTarget = "alternator";
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      b.box(
        [0.25, 0.022, 0.06],
        [-1.8, 0.95 + Math.cos(a) * 0.2, 0.75 + Math.sin(a) * 0.2],
        0x2e3839,
        "other",
        this.powertrain,
        "rubber",
        true,
      ).rotation.x = a;
    }
    const starter = b.cylinder(
      0.115,
      0.45,
      [1.48, 0.93, 0.72],
      0x6a7474,
      "other",
      this.powertrain,
      "steel",
      true,
    );
    starter.rotation.z = Math.PI / 2;
    starter.name = "S85 starter motor housing";
    starter.userData.impactTarget = "starter";
    const solenoid = b.cylinder(
      0.062,
      0.25,
      [1.46, 1.1, 0.75],
      0x343e40,
      "other",
      this.powertrain,
      "painted",
      true,
    );
    solenoid.rotation.z = Math.PI / 2;
    solenoid.name = "S85 starter solenoid";
    solenoid.userData.impactTarget = "starter";
    const rad = b.box(
      [0.21, 1.4, 1.82],
      [-2.63, 1.16, 0],
      0x929e9f,
      "coolant",
      this.group,
      "machined",
      true,
      -1,
      0.025,
      false,
    );
    rad.name = "S85 aluminum radiator";
    rad.userData.impactTarget = "radiator";
    rad.userData.temperatureSystem = "radiator";
    const finParts: T.BufferGeometry[] = [];
    for (let i = 0; i < 48; i++) {
      const g = new T.BoxGeometry(0.23, 0.008, 1.73);
      g.translate(-2.63, 0.51 + i * 0.0275, 0);
      finParts.push(g);
    }
    b.mesh(
      b.geometry("s85-radiator-fins", () => merge(finParts)),
      [0, 0, 0],
      0x526164,
      "coolant",
      this.group,
      "steel",
      true,
    ).name = "S85 radiator fin matrix";
    for (const z of [-0.96, 0.96])
      b.box(
        [0.29, 1.47, 0.13],
        [-2.63, 1.16, z],
        0x263b36,
        "coolant",
        this.group,
        "plastic",
        true,
      ).name = "S85 radiator end tank";
    this.fan.position.set(-2.37, 1.16, 0);
    this.group.add(this.fan);
    const hub = b.cylinder(
      0.11,
      0.16,
      [0, 0, 0],
      0x273230,
      "coolant",
      this.fan,
      "plastic",
      true,
    );
    hub.rotation.z = Math.PI / 2;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const blade = b.box(
        [0.055, 0.5, 0.17],
        [0, Math.cos(a) * 0.31, Math.sin(a) * 0.31],
        i === 0 ? 0x789d88 : 0x26342e,
        "coolant",
        this.fan,
        "plastic",
        true,
        -1,
        0.035,
      );
      blade.rotation.x = a;
      blade.rotation.y = 0.28;
      blade.name = "S85 cooling fan blade";
      blade.userData.impactTarget = "fan";
    }
    connectedPipe(
      b,
      "S85 coolant upper radiator hose",
      [
        [-2.63, 1.78, 0.9],
        [-2.35, 1.95, 1.25],
        [-1.7, 1.97, 1.23],
        [-1.48, 1.91, 1.06],
      ],
      0.068,
      "S85 aluminum radiator",
      "S85 head bank 1",
      "coolant",
    );
    connectedPipe(
      b,
      "S85 coolant lower return",
      [
        [-2.63, 0.52, -0.9],
        [-2.28, 0.49, -1.12],
        [-2.13, 0.94, -0.55],
        [-2.08, 1.63, -0.15],
      ],
      0.064,
      "S85 aluminum radiator",
      "S85 coolant pump housing",
      "coolant",
    );
    const tank = b.box(
      [0.37, 0.44, 0.38],
      [-2.15, 2.05, -1.15],
      0xc2cabb,
      "coolant",
      this.group,
      "plastic",
      true,
      -1,
      0.06,
      false,
    );
    tank.name = "S85 coolant expansion tank";
    b.cylinder(
      0.07,
      0.05,
      [-2.15, 2.3, -1.15],
      0x22312c,
      "coolant",
      this.group,
      "plastic",
      true,
    ).name = "S85 expansion tank cap";
    for (const [index, { x, y, z, radius }] of s85Pulleys.entries()) {
      const pulley = b.cylinder(
        radius,
        0.065,
        [x, y, z],
        0x273330,
        "other",
        this.powertrain,
        "painted",
        true,
      );
      pulley.geometry = b.geometry(`s85-pulley-${index}`, () =>
        s85PulleyGeometry(index),
      );
      pulley.rotation.z = Math.PI / 2;
      pulley.name = "S85 accessory pulley";
      this.accessoryDrive.add(pulley, index);
      const front = x - (index === 0 ? 0.098 : 0.033);
      const rim = b.ring(
        radius * 0.84,
        0.013,
        [front - 0.005, y, z],
        0x8c9694,
        "other",
        this.powertrain,
        "machined",
        true,
      );
      rim.rotation.y = Math.PI / 2;
      rim.name = "S85 accessory pulley machined land";
      this.accessoryDrive.add(rim, index);
      const bolts = b.bolts(
        Array.from({ length: 4 }, (_, i) => [
          front - 0.017,
          y + Math.cos((i * Math.PI) / 2) * radius * 0.47,
          z + Math.sin((i * Math.PI) / 2) * radius * 0.47,
        ]),
        this.powertrain,
        "other",
        true,
        [0, 0, Math.PI / 2],
        0.018,
      );
      this.accessoryDrive.add(bolts, index);
    }
    b.mesh(
      s85BeltGeometry("main"),
      [0, 0, 0],
      0x182320,
      "other",
      this.powertrain,
      "rubber",
      true,
    ).name = "S85 accessory serpentine belt";
    const battery = b.box(
      [0.56, 0.43, 0.58],
      [-2.72, 0.56, -1.6],
      0x252e31,
      "other",
      this.group,
      "plastic",
      true,
      -1,
      0.035,
      false,
    );
    battery.name = "S85 12V starter battery";
    battery.userData.electrical = true;
    battery.userData.impactTarget = "battery";
    for (const z of [-1.81, -1.39])
      b.cylinder(
        0.025,
        0.035,
        [-2.72, 0.8, z],
        0xa4ada8,
        "other",
        this.group,
        "machined",
        true,
      ).userData.electrical = true;
    b.pipe(
      [
        [-2.72, 0.82, -1.4],
        [-2.25, 0.52, -1.12],
        [-2.3, 0.36, -0.65],
        [-2.3, 0.36, 0.65],
        [-1.68, 0.61, 0.7],
        [1.22, 0.61, 0.7],
        [1.46, 1.1, 0.81],
      ],
      0.018,
      0x873a28,
      "other",
      this.group,
      "rubber",
      true,
    ).name = "S85 starter power cable";
    addS85DriveDetail(b, this.powertrain);
  }

  private buildExhaust(b: AssemblyBuilder) {
    for (let bank = 0; bank < 2; bank++) {
      const sign = bank ? -1 : 1;
      for (let c = 0; c < 5; c++) {
        const i = bank * 5 + c,
          p = new T.Vector3(s85CylinderX(i), 1.32, sign * 0.46).applyAxisAngle(
            new T.Vector3(1, 0, 0),
            s85BankAngle(i),
          ),
          x = p.x;
        p.y += 1.04;
        const header = b.mesh(
          s85ExhaustPrimaryGeometry(i),
          [0, 0, 0],
          0x858c89,
          "exhaust",
          this.powertrain,
          "steel",
          true,
          i,
        );
        header.name = `S85 bank ${bank + 1} primary header cylinder ${i + 1}`;
        const flange = b.mesh(
          b.geometry("s85-open-exhaust-flange", s85ExhaustFlangeGeometry),
          [x, p.y, p.z],
          0x979b8e,
          "exhaust",
          this.powertrain,
          "machined",
          true,
          i,
        );
        flange.name = "S85 exhaust port flange";
        flange.rotation.x = s85BankAngle(i);
        const weld = b.ring(
          0.115,
          0.004,
          [x + 0.012, p.y - 0.012, p.z + sign * 0.022],
          0x687173,
          "exhaust",
          this.powertrain,
          "steel",
          true,
          i,
        );
        weld.rotation.x = s85BankAngle(i);
        weld.name = `S85 primary flange weld ${i + 1}`;
      }
      const mergeCone = b.mesh(
        b.geometry("s85-five-into-one-merge-shell", () => {
          const g = new T.LatheGeometry(
            [
              [0.104, 0.26],
              [0.116, 0.26],
              [0.385, -0.26],
              [0.373, -0.26],
              [0.104, 0.26],
            ].map(([r, y]) => new T.Vector2(r, y)),
            48,
          );
          g.rotateZ(-Math.PI / 2);
          return g;
        }),
        [1.84, 1.1, sign * 1.27],
        0x7f8786,
        "exhaust",
        this.powertrain,
        "steel",
        true,
      );
      mergeCone.name = `S85 bank ${bank + 1} tapered five-primary merge housing`;
      connectedPipe(
        b,
        `S85 bank ${bank + 1} five-into-one collector`,
        bank
          ? [
              [2.1, 1.1, -1.27],
              [3.16, 0.66, -1.28],
              [3.18, 0.39, -0.9],
              [3.18, 0.39, -0.5],
              [3.18, 0.39, 0],
              [3.18, 0.39, 0.5],
              [3.18, 0.39, 0.8],
              [3.18, 0.6, 1.18],
              [3.18, 0.87, 1.18],
            ]
          : [
              [2.1, 1.1, 1.27],
              [3.07, 0.98, 1.22],
              [3.18, 0.87, 1.18],
            ],
        0.104,
        `S85 header bank ${bank + 1}`,
        "Test-cell exhaust silencer",
        "exhaust",
        "steel",
        0x747b70,
      );
    }
    buildExhaustDestination(b);
  }

  get selected() {
    return this.selectedCylinder;
  }
  get exploded() {
    return this.explodedTarget === 1;
  }
  get explosionProgress() {
    return this.explodedAmount;
  }
  setExploded(value: boolean) {
    this.explodedTarget = value ? 1 : 0;
  }
  selectCylinder(index: number) {
    this.selectedCylinder =
      Number.isInteger(index) && index >= 0 && index < 10 ? index : -1;
    this.setView(this.view);
    this.positionSelection();
  }
  cylinderPosition(index: number) {
    return s85CylinderPoint(index);
  }
  nearestCylinder(point: T.Vector3) {
    let best = 0,
      distance = Infinity;
    for (let i = 0; i < 10; i++) {
      const d = s85CylinderPoint(i).distanceToSquared(point);
      if (d < distance) {
        distance = d;
        best = i;
      }
    }
    return best;
  }
  private positionSelection() {
    this.selectionHalo.visible = this.selectedCylinder >= 0;
    if (this.selectedCylinder < 0) return;
    const i = this.selectedCylinder;
    this.selectionHalo.position.copy(
      s85CylinderPoint(i, this.pistons[i].position.y + 0.19),
    );
    this.selectionHalo.rotation.set(Math.PI / 2 + s85BankAngle(i), 0, 0);
  }
  setView(view: View) {
    this.view = view;
    const see =
      view === "X-Ray" ||
      view === "Fluids" ||
      (view === "Normal" && this.selectedCylinder >= 0);
    for (const z of this.zones) {
      const m = z.mesh.material as T.MeshStandardMaterial;
      m.transparent = z.shell && see;
      m.opacity = z.shell && see ? 0.035 : 1;
      m.depthWrite = !(z.shell && see);
      z.mesh.visible = !(z.shell && z.detail && see);
      z.mesh.castShadow = z.castsShadow && !(z.shell && see);
      m.needsUpdate = true;
    }
    for (const sleeve of this.sleeves) {
      const m = sleeve.material as T.MeshStandardMaterial;
      m.transparent = true;
      m.opacity = see ? 0.08 : 0.04;
      m.depthWrite = false;
      sleeve.castShadow = false;
    }
    this.group.traverse((o) => {
      if (o.userData.exteriorBadge) o.visible = !see;
    });
    this.tuning.invalidate();
    if (this.latestState) {
      this.color(this.latestState);
      this.tuning.update(this.latestState);
    }
  }
  private color(s: EngineState) {
    const updated = new Set<T.Material>();
    for (const z of this.zones) {
      const m = z.mesh.material as T.MeshStandardMaterial;
      if (updated.has(m)) continue;
      updated.add(m);
      const c = s.cylinders[Math.max(0, z.cylinder)];
      if (!c) continue;
      const heat =
        z.zone === "exhaust"
          ? s.exhaustTemp
          : z.zone === "piston"
            ? c.temp
            : z.zone === "head" || z.zone === "valve"
              ? s.headTemp
              : z.zone === "oil" || z.zone === "bearing" || z.zone === "rod"
                ? (c.bearingTemp ?? s.oilTemp)
                : z.zone === "coolant"
                  ? (s.radiatorTemp ?? s.coolantTemp)
                  : s.blockTemp;
      const health =
        z.zone === "piston"
          ? c.piston
          : z.zone === "rod"
            ? c.rod
            : z.zone === "valve"
              ? c.valve
              : z.zone === "bearing"
                ? c.bearing
                : z.zone === "oil"
                  ? s.health.oilPump
                  : z.zone === "head"
                    ? s.health.headGasket
                    : 1;
      if (this.view === "Thermal" && !z.mesh.userData.electrical)
        getThermalColor(z.zone, heat, m.color);
      else if (this.view === "Stress")
        m.color.setHSL(Math.max(0, health - s.stress / 6) * 0.33, 0.8, 0.43);
      else m.color.copy(z.base);
      m.emissive.setHex(z.zone === "exhaust" && heat > 700 ? 0x55200c : 0);
      if (z.cylinder === this.selectedCylinder && this.selectedCylinder >= 0)
        m.emissive.add(new T.Color(0x443010));
      m.metalness = this.view === "Thermal" ? 0.36 : z.metalness;
      m.roughness = this.view === "Thermal" ? 0.5 : z.roughness;
    }
  }
  update(s: EngineState, dt = 1 / 60) {
    this.latestState = s;
    this.explodedAmount +=
      (this.explodedTarget - this.explodedAmount) *
      (1 - Math.exp(-Math.min(0.1, Math.max(0, dt)) * 7));
    this.head.position.y = this.explodedAmount * 0.85;
    this.cover.position.y = this.explodedAmount * 1.5;
    const a = s.angle;
    for (let i = 0; i < 10; i++) {
      const phase = a - s85FiringPhase(i),
        y = s85CrankThrow * Math.cos(phase),
        z = -s85CrankThrow * Math.sin(phase),
        piston = y + Math.sqrt(s85RodLength ** 2 - z * z);
      this.pistons[i].position.y = piston;
      this.rods[i].position.set(s85LocalX(i), (piston + y) / 2, z / 2);
      this.rods[i].rotation.x = Math.atan2(-z, piston - y);
      // Factory eye spacing is rigid: do not stretch the rod to close the rig.
      this.rods[i].scale.set(1, 1, 1);
      const cycle = ((phase % (Math.PI * 4)) + Math.PI * 4) % (Math.PI * 4);
      for (let v = 0; v < 4; v++) {
        const progress =
            (cycle - (v < 2 ? 2.5 : 1.5) * Math.PI + Math.PI * 0.61) /
            (Math.PI * 1.22),
          lift =
            progress > 0 && progress < 1
              ? Math.sin(progress * Math.PI) * 0.105
              : 0;
        this.valves[i * 4 + v].position.y = this.damage.valveStuck(s, i, v)
          ? s85DeckHeight + 0.065
          : s85DeckHeight + 0.125 - lift;
      }
      this.throttles[i].rotation.z = (s.throttle ?? 0) * Math.PI * 0.46;
    }
    this.throttleLinkage.update(s.throttle ?? 0);
    this.crank.rotation.x = -a;
    this.accessoryDrive.update(a + (s.crankCycles ?? 0) * Math.PI * 4);
    for (const spindle of this.camSpindles)
      spindle.group.rotation.x = (spindle.direction * a) / 2;
    this.fan.rotation.x = s.fanAngle ?? s.time * s.fanSpeed * 35;
    this.oilSystem.update(s, this.view, this.selectedCylinder >= 0);
    this.tuning.update(s);
    this.impacts.restoreSources();
    this.color(s);
    this.damageChanged = this.damage.update(s, this.view);
    this.damageChanged = this.impacts.update(s.impacts) || this.damageChanged;
    this.gearbox.update(s, a);
    this.rearAssembly.update(s.clutch ?? 0);
    this.gearbox.damage.highlight(s);
    this.impactLeaks.update(s, this.group);
    if (this.impactLeaks.hasOilPool) this.oilSystem.puddle.visible = false;
    const firing =
      s.cylinders.reduce((sum, c) => sum + (c.combustion ?? 1), 0) /
      Math.max(1, s.cylinders.length);
    this.powertrain.rotation.z =
      Math.sin(a * 5) * Math.min(0.003, (s.rpm / 3000) * 0.002) * firing;
    this.exhaustMotion.update();
    this.positionSelection();
  }
  dispose() {
    this.damage.dispose();
    this.impacts.dispose();
    this.impactLeaks.dispose();
    disposeModelResources(this.group);
  }
}

/** Textures from surfaceTextures are shared with workshop/other assemblies.
 * Dispose owned geometry/materials and only private badge textures on switching. */
export function disposeModelResources(root: T.Object3D) {
  const geometry = new Set<T.BufferGeometry>(),
    material = new Set<T.Material>();
  root.traverse((o) => {
    if (o instanceof T.InstancedMesh) o.dispose();
    if (o.userData.ownedTexture instanceof T.Texture)
      o.userData.ownedTexture.dispose();
    if (o instanceof T.Mesh) {
      geometry.add(o.geometry);
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        material.add(m);
        if (o.userData.exteriorBadge)
          (m as T.MeshStandardMaterial).map?.dispose();
      }
    }
  });
  geometry.forEach((g) => g.dispose());
  material.forEach((m) => m.dispose());
  root.removeFromParent();
}
