import { audiBankDetail, audiChargerDetail } from "./audi-detail";
import * as T from "three";
import { applyEngineSurfaces } from "./engine-surfaces";
import { loftCasting } from "./manufactured-castings";
import { addEngineDressing } from "./engine-dressing";
import {
  mergeGeometries,
  toCreasedNormals,
} from "three/addons/utils/BufferGeometryUtils.js";
import type { EngineState, View } from "../core/types";
import { AssemblyBuilder, type Point } from "./geometry";
import { Gearbox } from "./gearbox";
import { ImpactDamage } from "./impact-damage";
import { ImpactLeaks } from "./impact-leaks";
import { S85Damage } from "./s85-damage";
import { TuningVisuals } from "./tuning-visuals";
import { AudiOilSystem } from "./audi-oil-system";
import { getThermalColor } from "./thermal";
import { disposeModelResources } from "./s85-engine-model";
import { buildExhaustDestination, connectedPipe } from "./assembly-connections";
import {
  audiBore,
  audiPitch,
  audiRodLength,
  audiThrow,
  audiDeck,
  audiBankStagger,
  audiBankAngle,
  audiStationX,
  audiLocalX,
  audiCylinderX,
  audiCylinderPoint,
  audiFiringAngles,
  audiPinHeight,
  audiRotorGeometry,
  audiBeltGeometry,
  audiRotorSpacing,
} from "./audi-layout";

type AudiTelemetry = EngineState & {
  superchargerRpm?: number;
  superchargerAngle?: number;
  superchargerBypass?: number;
};
const alloy = 0x838d90,
  dark = 0x242b30,
  steel = 0x899592;
function merge(parts: T.BufferGeometry[]) {
  const g = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  return g;
}
function rodGeometry() {
  const parts: T.BufferGeometry[] = [
    new T.BoxGeometry(0.075, audiRodLength, 0.08),
  ];
  for (const sign of [-1, 1]) {
    const web = new T.BoxGeometry(0.13, audiRodLength - 0.22, 0.022);
    web.translate(0, 0, sign * 0.048);
    parts.push(web);
  }
  for (const [y, r] of [
    [-audiRodLength / 2, 0.095],
    [audiRodLength / 2, 0.055],
  ]) {
    const eye = new T.TorusGeometry(r, 0.033, 8, 28);
    eye.translate(0, y, 0);
    parts.push(eye);
  }
  return merge(parts);
}
function pistonGeometry() {
  // Ring lands and a dished crown, with the wrist-pin origin retained.
  const profile = [
    [0, 0.145],
    [0.18, 0.145],
    [0.23, 0.17],
    [0.2798, 0.17],
    [0.2798, 0.1],
    [0.266, 0.1],
    [0.266, 0.082],
    [0.2798, 0.082],
    [0.2798, 0.05],
    [0.266, 0.05],
    [0.266, 0.03],
    [0.2798, 0.03],
    [0.2798, -0.06],
    [0.266, -0.06],
    [0.266, -0.08],
    [0.2798, -0.08],
    [0.269, -0.16],
    [0.23, -0.16],
    [0.23, 0.13],
    [0, 0.13],
  ];
  return new T.LatheGeometry(
    profile.map((p) => new T.Vector2(...(p as [number, number]))),
    48,
  );
}
function bankGeometry(depth = audiDeck - 0.45, height = 0.45, bored = true) {
  const s = new T.Shape();
  s.moveTo(-1.1, -0.31);
  s.quadraticCurveTo(-1.1, -0.43, -0.98, -0.43);
  for (let c = 0; c < 3; c++) {
    const x = audiLocalX(c);
    s.lineTo(x - 0.22, -0.43);
    s.quadraticCurveTo(x, -0.475, x + 0.22, -0.43);
  }
  s.lineTo(1.01, -0.43);
  s.quadraticCurveTo(1.14, -0.43, 1.14, -0.3);
  s.lineTo(1.14, 0.3);
  s.quadraticCurveTo(1.14, 0.43, 1.01, 0.43);
  for (let c = 2; c >= 0; c--) {
    const x = audiLocalX(c);
    s.lineTo(x + 0.22, 0.43);
    s.quadraticCurveTo(x, 0.475, x - 0.22, 0.43);
  }
  s.lineTo(-0.98, 0.43);
  s.quadraticCurveTo(-1.1, 0.43, -1.1, 0.31);
  s.closePath();
  for (let i = 0; bored && i < 3; i++) {
    const p = new T.Path();
    p.absarc(audiLocalX(i), 0, audiBore / 2, 0, Math.PI * 2, true);
    s.holes.push(p);
  }
  const g = new T.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: false,
    curveSegments: 32,
  });
  g.rotateX(-Math.PI / 2);
  g.translate(0, height, 0);
  return g;
}
function headGeometry() {
  const lower = bankGeometry(0.11, audiDeck + 0.008),
    top = bankGeometry(0.2, audiDeck + 0.12, false);
  const parts: T.BufferGeometry[] = [lower, top];
  for (let c = 0; c < 3; c++) {
    const bowl = new T.LatheGeometry(
      Array.from({ length: 17 }, (_, i) => {
        const r = (i / 16) * 0.28;
        return new T.Vector2(
          r,
          audiDeck + 0.008 + 0.11 * (1 - (r / 0.28) ** 2),
        );
      }),
      48,
    );
    bowl.translate(audiLocalX(c), 0, 0);
    parts.push(bowl.toNonIndexed());
    bowl.dispose();
  }
  return merge(parts);
}
function camCoverGeometry() {
  const s = new T.Shape();
  s.moveTo(-0.42, -0.05);
  s.lineTo(-0.42, 0.02);
  s.quadraticCurveTo(-0.37, 0.13, -0.24, 0.14);
  s.lineTo(-0.13, 0.08);
  s.lineTo(0.13, 0.08);
  s.quadraticCurveTo(0.29, 0.18, 0.41, 0.04);
  s.lineTo(0.42, -0.05);
  s.closePath();
  return loftCasting(
    s,
    -1.07,
    1.11,
    Array.from({ length: 3 }, (_, c) => audiLocalX(c)),
    0.12,
  );
}
function chargerGeometry() {
  // Two semicircular rotor bores share one cast housing, with shoulders for
  // the integrated coolers. These are authored external proportions, SSP437.
  const s = new T.Shape();
  s.moveTo(-0.85, -0.25);
  s.lineTo(-0.85, 0.03);
  s.quadraticCurveTo(-0.84, 0.21, -0.63, 0.23);
  s.lineTo(-0.34, 0.23);
  s.quadraticCurveTo(-0.18, 0.32, 0, 0.32);
  s.quadraticCurveTo(0.18, 0.32, 0.34, 0.23);
  s.lineTo(0.63, 0.23);
  s.quadraticCurveTo(0.84, 0.21, 0.85, 0.03);
  s.lineTo(0.85, -0.25);
  s.closePath();
  return loftCasting(s, -0.88, 0.9, [-0.64, -0.06, 0.54], 0.055);
}

function rearTimingCaseGeometry() {
  const shape = new T.Shape(),
    top = audiDeck + 0.48;
  shape.moveTo(-0.24, -0.04);
  shape.lineTo(0.24, -0.04);
  shape.quadraticCurveTo(0.34, 0.05, 0.29, 0.47);
  shape.lineTo(0.36, top - 0.38);
  shape.quadraticCurveTo(0.51, top + 0.12, 0.26, top + 0.2);
  shape.quadraticCurveTo(0.1, top + 0.22, 0, top + 0.13);
  shape.quadraticCurveTo(-0.1, top + 0.22, -0.26, top + 0.2);
  shape.quadraticCurveTo(-0.51, top + 0.12, -0.36, top - 0.38);
  shape.lineTo(-0.29, 0.47);
  shape.quadraticCurveTo(-0.34, 0.05, -0.24, -0.04);
  shape.closePath();
  const geometry = new T.ExtrudeGeometry(shape, {
    depth: 0.13,
    bevelEnabled: true,
    bevelSize: 0.012,
    bevelThickness: 0.009,
    bevelSegments: 2,
    curveSegments: 24,
  });
  geometry.rotateY(Math.PI / 2);
  // Preserve the pre-remaster mesh-local frame used by recorded wounds.
  geometry.translate(1.155 - 1.22, -(audiDeck + 0.61) / 2, 0);
  return toCreasedNormals(geometry, Math.PI / 6);
}

/** Dedicated EA837 V6. Shared builders/damage consume six recorded cylinder
 * states; there are no hidden V10 mechanisms or independent visual health. */
export class AudiEngineModel {
  readonly engineId = "audi-ea837";
  readonly cylinderCount = 6;
  readonly group = new T.Group();
  readonly powertrain = new T.Group();
  readonly head = new T.Group();
  readonly cover = new T.Group();
  readonly crank = new T.Group();
  readonly cams = new T.Group();
  readonly fan = new T.Group();
  readonly supercharger = new T.Group();
  readonly rotors: T.Mesh[] = [];
  readonly chargeCoolers: T.Mesh[] = [];
  readonly pistons: T.Mesh[] = [];
  readonly rods: T.Mesh[] = [];
  readonly valves: T.Mesh[] = [];
  readonly sleeves: T.Mesh[] = [];
  readonly bearings: T.Mesh[] = [];
  readonly banks: T.Group[] = [];
  readonly zones;
  readonly gearbox: Gearbox;
  readonly impacts: ImpactDamage;
  readonly impactLeaks: ImpactLeaks;
  readonly damage: S85Damage;
  readonly tuning: TuningVisuals;
  readonly oilSystem: AudiOilSystem;
  private camSpindles: T.Group[] = [];
  private pulley = new T.Group();
  private driveBelt?: T.Mesh;
  private bypass!: T.Mesh;
  private selectedCylinder = -1;
  private explodedTarget = 0;
  private explodedAmount = 0;
  private latestState?: EngineState;
  private selectionHalo: T.Mesh;
  view: View = "Normal";
  damageChanged = false;
  constructor() {
    this.group.name = "Audi EA837 · 3.0 TFSI supercharged V6";
    this.powertrain.name = "EA837 power unit on laboratory mounts";
    this.group.add(this.powertrain);
    this.powertrain.add(this.head, this.cover, this.crank);
    this.head.add(this.cams);
    this.cover.add(this.supercharger);
    this.crank.position.y = 1.04;
    const b = new AssemblyBuilder(this.group);
    this.zones = b.zones;
    this.buildCrank(b);
    for (let bank = 0; bank < 2; bank++) this.buildBank(b, bank);
    this.buildCharger(b);
    this.buildAccessories(b);
    this.buildExhaust(b);
    this.gearbox = new Gearbox(b, this.crank);
    this.powertrain.add(this.gearbox.group);
    this.tuning = new TuningVisuals(b, this, this.engineId);
    this.oilSystem = new AudiOilSystem(
      this.powertrain,
      this.bearings,
      this.group,
    );
    this.damage = new S85Damage(this, {
      name: "EA837",
      cylindersPerBank: 3,
      localX: audiLocalX,
      rodLength: audiRodLength,
    });
    // Append zones: saved impacts use numeric mesh IDs from the original rig.
    addEngineDressing(b, this.group, this.engineId);
    for (const z of this.zones) {
      z.castsShadow = z.mesh.castShadow;
      if (z.zone === "exhaust") z.mesh.userData.impactTarget = "exhaust";
    }
    this.impacts = new ImpactDamage(this.zones);
    this.impactLeaks = new ImpactLeaks(this.zones);
    this.group.add(this.impactLeaks.group);
    this.selectionHalo = new T.Mesh(
      new T.TorusGeometry(0.31, 0.007, 8, 48),
      new T.MeshBasicMaterial({
        color: 0xffd17d,
        transparent: true,
        opacity: 0.7,
        depthWrite: false,
      }),
    );
    this.selectionHalo.raycast = () => {};
    this.group.add(this.selectionHalo);
    applyEngineSurfaces(this.zones);
    this.setView("Normal");
  }
  private buildCrank(b: AssemblyBuilder) {
    const shaft = b.cylinder(
      0.09,
      3.25,
      [0.24, 0, 0],
      steel,
      "bearing",
      this.crank,
      "machined",
    );
    shaft.rotation.z = Math.PI / 2;
    shaft.name = "EA837 split-pin crankshaft";
    for (let c = 0; c < 6; c++) {
      const a = audiFiringAngles[c] + audiBankAngle(c),
        x = audiCylinderX(c),
        y = audiThrow * Math.cos(a),
        z = audiThrow * Math.sin(a);
      const pin = b.cylinder(
        0.086,
        0.11,
        [x, y, z],
        0xc5c9be,
        "bearing",
        this.crank,
        "machined",
        false,
        c,
      );
      pin.rotation.z = Math.PI / 2;
      pin.name = `EA837 split crank journal ${c + 1}`;
      const web = b.box(
        [0.07, 0.37, 0.26],
        [x - 0.08, y * 0.45, z * 0.45],
        steel,
        "bearing",
        this.crank,
        "steel",
        false,
        c,
        0.035,
        false,
      );
      web.rotation.x = a;
      web.name = `EA837 forged crank web ${c + 1}`;
    }
    for (let i = 0; i < 4; i++) {
      b.box(
        [0.17, 0.15, 0.49],
        [audiStationX(i) - audiPitch / 2, 0.89, 0],
        steel,
        "block",
        this.powertrain,
        "cast",
        true,
        -1,
        0.03,
        false,
      ).name = `EA837 main bearing bridge ${i + 1}`;
    }
    b.box(
      [2.65, 0.21, 1.0],
      [0.03, 0.75, 0],
      alloy,
      "block",
      this.powertrain,
      "cast",
      true,
      -1,
      0.065,
      false,
    ).name = "EA837 deep skirt bedplate";
    b.box(
      [2.5, 0.37, 1.04],
      [0.03, 0.47, 0],
      0x7b8789,
      "oil",
      this.powertrain,
      "cast",
      true,
      -1,
      0.1,
      false,
    ).name = "EA837 ribbed aluminum sump";
    const ribs: T.BufferGeometry[] = [];
    for (let i = 0; i < 8; i++) {
      const g = new T.BoxGeometry(0.045, 0.024, 1.03);
      g.translate(-1.05 + i * 0.31, 0.282, 0);
      ribs.push(g);
    }
    b.mesh(
      b.geometry("audi-sump-ribs", () => merge(ribs)),
      [0, 0, 0],
      alloy,
      "oil",
      this.powertrain,
      "cast",
      true,
    ).name = "EA837 cast sump ribs";
  }
  private buildBank(b: AssemblyBuilder, bank: number) {
    const first = bank * 3,
      angle = audiBankAngle(first),
      sign = bank ? -1 : 1;
    const body = new T.Group(),
      head = new T.Group(),
      cover = new T.Group();
    for (const g of [body, head, cover]) {
      g.position.set(bank ? audiBankStagger : 0, 1.04, 0);
      g.rotation.x = angle;
      g.name = `EA837 bank ${bank + 1} ${g === body ? "mechanisms" : g === head ? "head" : "cover"}`;
    }
    this.powertrain.add(body);
    this.head.add(head);
    this.cover.add(cover);
    this.banks.push(body);
    b.mesh(
      b.geometry("audi-bored-bank", () => bankGeometry()),
      [0, 0, 0],
      alloy,
      "block",
      body,
      "cast",
      true,
      -1,
      false,
    ).name = `EA837 bored bank ${bank + 1} water jacket`;
    b.mesh(
      b.geometry("audi-chamber-head", headGeometry),
      [0, 0, 0],
      0x929da0,
      "head",
      head,
      "cast",
      true,
      -1,
      false,
    ).name = `EA837 cylinder head bank ${bank + 1}`;
    b.mesh(
      b.geometry("audi-head-gasket", () => bankGeometry(0.008, audiDeck)),
      [0, 0, 0],
      0x555b5c,
      "head",
      head,
      "steel",
      true,
      -1,
      false,
    ).name = `EA837 multilayer gasket bank ${bank + 1}`;
    b.mesh(
      b.geometry("audi-valve-cover", camCoverGeometry),
      [0, audiDeck + 0.36, 0],
      0x737e80,
      "head",
      cover,
      "cast",
      true,
      -1,
      false,
    ).name = `EA837 cast valve cover bank ${bank + 1}`;
    const bolts: Point[] = [];
    for (let c = 0; c < 3; c++) {
      const i = first + c,
        x = audiLocalX(c);
      const piston = b.mesh(
        b.geometry("audi-ring-land-piston", pistonGeometry),
        [x, 1.1, 0],
        0xb5c0bc,
        "piston",
        body,
        "machined",
        false,
        i,
        false,
      );
      piston.name = `EA837 piston ${i + 1}`;
      piston.castShadow = true;
      this.pistons.push(piston);
      const pin = b.cylinder(
        0.04,
        0.48,
        [0, 0, 0],
        0xc2c8bd,
        "piston",
        piston,
        "machined",
        false,
        i,
      );
      pin.rotation.x = Math.PI / 2;
      pin.name = `EA837 hollow wrist pin ${i + 1}`;
      const rod = b.mesh(
        b.geometry("audi-cracked-rod", rodGeometry),
        [x, 0.6, 0],
        0x85918a,
        "rod",
        body,
        "steel",
        false,
        i,
        false,
      );
      rod.name = `EA837 cracked connecting rod ${i + 1}`;
      rod.castShadow = true;
      this.rods.push(rod);
      b.box(
        [0.25, 0.055, 0.13],
        [0, -audiRodLength / 2 - 0.04, 0],
        steel,
        "rod",
        rod,
        "steel",
        false,
        i,
        0.012,
      ).name = `EA837 rod cap ${i + 1}`;
      b.bolts(
        [
          [-0.09, -audiRodLength / 2 - 0.06, 0],
          [0.09, -audiRodLength / 2 - 0.06, 0],
        ],
        rod,
        "rod",
        false,
        [Math.PI, 0, 0],
        0.025,
      );
      const bearing = b.ring(
        0.097,
        0.012,
        [0, -audiRodLength / 2, 0],
        0xc5ad82,
        "bearing",
        rod,
        "bronze",
        false,
        i,
      );
      bearing.name = `EA837 big-end bearing ${i + 1}`;
      this.bearings.push(bearing);
      const sleeve = b.mesh(
        b.geometry(
          "audi-integral-bore",
          () =>
            new T.CylinderGeometry(0.28, 0.28, audiDeck - 0.45, 48, 1, true),
        ),
        [x, (audiDeck + 0.45) / 2, 0],
        0x81939a,
        "block",
        body,
        "machined",
        false,
        i,
      );
      sleeve.name = `EA837 Alusil bore ${i + 1}`;
      this.sleeves.push(sleeve);
      for (let v = 0; v < 4; v++) {
        const valve = b.mesh(
          b.geometry(`audi-valve-${v < 2}`, () => {
            const stem = new T.CylinderGeometry(0.014, 0.014, 0.29, 12);
            stem.translate(0, 0.1, 0);
            const disk = new T.CylinderGeometry(
              v < 2 ? 0.088 : 0.079,
              v < 2 ? 0.093 : 0.084,
              0.023,
              24,
            );
            disk.translate(0, -0.05, 0);
            return merge([stem, disk]);
          }),
          [
            x + (v % 2 ? 0.105 : -0.105),
            audiDeck + 0.125,
            (v < 2 ? -0.13 : 0.13) * sign,
          ],
          v < 2 ? 0xb6c1b7 : 0x9c9583,
          "valve",
          head,
          "machined",
          false,
          i,
          false,
        );
        valve.name = `EA837 ${v < 2 ? "intake" : "exhaust"} valve ${i + 1}.${(v % 2) + 1}`;
        valve.userData.valveSlot = v;
        this.valves.push(valve);
        b.mesh(
          b.geometry(
            "audi-valve-spring",
            () =>
              new T.TubeGeometry(
                new T.CatmullRomCurve3(
                  Array.from(
                    { length: 65 },
                    (_, k) =>
                      new T.Vector3(
                        Math.cos((k / 64) * Math.PI * 12) * 0.035,
                        (k / 64) * 0.13,
                        Math.sin((k / 64) * Math.PI * 12) * 0.035,
                      ),
                  ),
                ),
                64,
                0.005,
                5,
                false,
              ),
          ),
          [0, 0.06, 0],
          steel,
          "valve",
          valve,
          "steel",
          false,
          i,
        ).name = `EA837 spring ${i + 1}.${v}`;
      }
      b.box(
        [0.18, 0.08, 0.2],
        [x, audiDeck + 0.46, 0],
        0x8e2927,
        "head",
        cover,
        "plastic",
        true,
        i,
        0.025,
      ).name = `EA837 red ignition coil ${i + 1}`;
      b.cylinder(
        0.024,
        0.3,
        [x, audiDeck + 0.22, 0],
        0xe1ddd0,
        "head",
        head,
        "machined",
        false,
        i,
      ).name = `EA837 spark plug ${i + 1}`;
      for (const z of [-0.35, 0.35]) bolts.push([x, audiDeck + 0.39, z]);
      const jacket = b.box(
        [0.4, 0.035, 0.08],
        [x, 0.76, sign * 0.45],
        alloy,
        "block",
        body,
        "cast",
        true,
        i,
        0.01,
      );
      jacket.name = "EA837 water jacket rib";
    }
    b.bolts(bolts, cover, "head", true, [0, 0, 0], 0.027);
    b.pipe(
      [
        [audiLocalX(0) - 0.12, audiDeck + 0.47, sign * 0.26],
        [audiLocalX(2) + 0.12, audiDeck + 0.47, sign * 0.26],
      ],
      0.025,
      dark,
      "head",
      cover,
      "rubber",
      true,
    ).name = `EA837 coil wiring bank ${bank + 1}`;
    audiBankDetail(b, body, head, cover, bank);
    for (const side of [-1, 1]) {
      const pivot = new T.Group(),
        spindle = new T.Group();
      pivot.position.set(bank ? audiBankStagger : 0, 1.04, 0);
      pivot.rotation.x = angle;
      spindle.position.set(0, audiDeck + 0.41, side * 0.13);
      pivot.add(spindle);
      pivot.name = `EA837 bank ${bank + 1} ${side * sign < 0 ? "intake" : "exhaust"} camshaft`;
      this.cams.add(pivot);
      this.camSpindles.push(spindle);
      const shaft = b.cylinder(
        0.035,
        2.32,
        [0.01, 0, 0],
        steel,
        "valve",
        spindle,
        "machined",
      );
      shaft.rotation.z = Math.PI / 2;
      for (let c = 0; c < 3; c++)
        for (const offset of [-0.105, 0.105]) {
          const phase =
            audiFiringAngles[first + c] / 2 +
            (side * sign < 0 ? 1.25 : 0.75) * Math.PI;
          const lobe = b.cylinder(
            0.065,
            0.032,
            [
              audiLocalX(c) + offset,
              0.016 * Math.cos(phase + Math.PI),
              0.016 * Math.sin(phase + Math.PI),
            ],
            steel,
            "valve",
            spindle,
            "machined",
            false,
            first + c,
          );
          lobe.rotation.z = Math.PI / 2;
          lobe.name = `EA837 cam lobe ${first + c + 1}`;
        }
      const sprocket = b.cylinder(
        0.13,
        0.05,
        [1.22, 0, 0],
        steel,
        "valve",
        spindle,
        "machined",
      );
      sprocket.rotation.z = Math.PI / 2;
      sprocket.name = "EA837 rear cam sprocket";
    }
    const rear = b.mesh(
      b.geometry("audi-contoured-rear-timing-case", rearTimingCaseGeometry),
      [1.22, (audiDeck + 0.61) / 2, 0],
      alloy,
      "block",
      body,
      "cast",
      true,
      -1,
      false,
    );
    rear.name = `EA837 rear timing cover bank ${bank + 1}`;
    b.pipe(
      [
        [1.2, 0.02, 0],
        [1.2, audiDeck + 0.41, -0.13],
        [1.2, audiDeck + 0.41, 0.13],
        [1.2, 0.02, 0],
      ],
      0.018,
      steel,
      "valve",
      body,
      "steel",
      false,
    ).name = `EA837 rear bank ${bank + 1} timing chain`;
  }
  private buildCharger(b: AssemblyBuilder) {
    this.supercharger.name = "EA837 Roots charger module";
    const housing = b.mesh(
      b.geometry("audi-charger-casting", chargerGeometry),
      [0.03, 2.66, 0],
      alloy,
      "other",
      this.supercharger,
      "cast",
      true,
      -1,
      false,
    );
    housing.name = "EA837 integrated supercharger housing";
    this.zones.at(-1)!.mesh.userData.impactTarget = "intake";
    this.zones.at(-1)!.mesh.userData.temperatureSystem = "intake";
    for (let side = 0; side < 2; side++) {
      const rotor = b.mesh(
        b.geometry(`audi-tvs-rotor-${side}`, () => audiRotorGeometry(side)),
        [0.03, 2.68, ((side ? 1 : -1) * audiRotorSpacing) / 2],
        0xb8c2b9,
        "other",
        this.supercharger,
        "machined",
        false,
        -1,
        false,
      );
      rotor.name = `EA837 four-lobe 160-degree rotor ${side + 1}`;
      rotor.userData.temperatureSystem = "intake";
      rotor.userData.internalCharger = true;
      this.rotors.push(rotor);
      const shaft = b.cylinder(
        0.035,
        1.68,
        [0.03, 2.68, ((side ? 1 : -1) * audiRotorSpacing) / 2],
        steel,
        "other",
        this.supercharger,
        "machined",
      );
      shaft.rotation.z = Math.PI / 2;
      shaft.userData.internalCharger = true;
      const z = (side ? 1 : -1) * 0.6;
      const cooler = b.box(
        [1.64, 0.36, 0.31],
        [0.03, 2.61, z],
        0x74868b,
        "coolant",
        this.supercharger,
        "machined",
        false,
        -1,
        0.035,
        false,
      );
      cooler.name = `EA837 water-to-air charge cooler ${side + 1}`;
      cooler.userData.internalCharger = true;
      cooler.userData.temperatureSystem = "intake";
      this.chargeCoolers.push(cooler);
      const fins: T.BufferGeometry[] = [];
      for (let f = 0; f < 44; f++) {
        const g = new T.BoxGeometry(0.012, 0.37, 0.315);
        g.translate(-0.74 + f * 0.036, 2.61, z);
        fins.push(g);
      }
      const mesh = b.mesh(
        b.geometry(`audi-chargecooler-fins-${side}`, () => merge(fins)),
        [0, 0, 0],
        0xa4b0b2,
        "coolant",
        this.supercharger,
        "steel",
      );
      mesh.name = `EA837 charge cooler fins ${side + 1}`;
      mesh.userData.internalCharger = true;
      for (let c = 0; c < 3; c++) {
        const i = side * 3 + c,
          x = audiCylinderX(i),
          p = new T.Vector3(
            x,
            audiDeck + 0.16,
            (side ? 1 : -1) * 0.46,
          ).applyAxisAngle(new T.Vector3(1, 0, 0), audiBankAngle(i));
        p.y += 1.04;
        b.pipe(
          [
            [x, 2.51, (side ? -1 : 1) * 0.62],
            [x, 2.43, (side ? -1 : 1) * 0.57],
            [x, p.y, p.z],
          ],
          0.092,
          0x838e8e,
          "other",
          this.supercharger,
          "cast",
          true,
          i,
        ).name = `EA837 charge outlet cylinder ${i + 1}`;
      }
    }
    const snout = b.cylinder(
      0.12,
      0.74,
      [-1.2, 2.68, -audiRotorSpacing / 2],
      alloy,
      "other",
      this.supercharger,
      "cast",
      true,
      -1,
      0.12,
      48,
    );
    snout.rotation.z = Math.PI / 2;
    snout.name = "EA837 forward supercharger drive snout";
    snout.userData.impactTarget = "supercharger-belt";
    this.pulley.position.set(-1.6, 2.68, -audiRotorSpacing / 2);
    this.supercharger.add(this.pulley);
    const pulley = b.cylinder(
      0.14,
      0.09,
      [0, 0, 0],
      dark,
      "other",
      this.pulley,
      "machined",
      false,
    );
    pulley.rotation.z = Math.PI / 2;
    pulley.name = "EA837 permanent-drive compressor pulley";
    pulley.userData.impactTarget = "supercharger-belt";
    const mark = b.box(
      [0.1, 0.012, 0.022],
      [-0.048, 0.1, 0],
      0xb6baba,
      "other",
      this.pulley,
      "steel",
      false,
      -1,
      0.002,
    );
    mark.name = "EA837 compressor pulley phase mark";
    const beltPoints: Point[] = [];
    const upperZ = -audiRotorSpacing / 2;
    for (let j = 0; j <= 12; j++) {
      const a = -Math.PI / 2 + (j / 12) * Math.PI;
      beltPoints.push([
        -1.61,
        2.68 + Math.cos(a) * 0.147,
        upperZ + Math.sin(a) * 0.147,
      ]);
    }
    for (let j = 0; j <= 12; j++) {
      const a = Math.PI / 2 + (j / 12) * Math.PI;
      beltPoints.push([-1.61, 1.04 + Math.cos(a) * 0.357, Math.sin(a) * 0.357]);
    }
    beltPoints.push(beltPoints[0]);
    const belt = b.mesh(
      b.geometry("audi-ribbed-belt", () => audiBeltGeometry(beltPoints)),
      [0, 0, 0],
      0x202526,
      "other",
      this.powertrain,
      "rubber",
      true,
    );
    this.driveBelt = belt;
    belt.name = "EA837 separate permanent supercharger drive belt";
    belt.userData.impactTarget = "supercharger-belt";
    const main = b.cylinder(
      0.35,
      0.1,
      [-1.6, 1.04, 0],
      dark,
      "other",
      this.powertrain,
      "machined",
      true,
    );
    main.rotation.z = Math.PI / 2;
    main.name = "EA837 crank second belt pulley";
    const throttle = b.cylinder(
      0.155,
      0.22,
      [0.73, 2.99, -0.5],
      alloy,
      "other",
      this.supercharger,
      "cast",
      true,
    );
    throttle.name = "EA837 rear throttle body";
    throttle.userData.impactTarget = "intake";
    this.bypass = b.cylinder(
      0.1,
      0.009,
      [0.54, 2.85, 0.35],
      0xb29d6c,
      "other",
      this.supercharger,
      "bronze",
      false,
    );
    this.bypass.name = "EA837 recirculation bypass flap";
    this.bypass.userData.internalCharger = true;
    b.box(
      [0.12, 0.14, 0.2],
      [0.69, 2.84, 0.59],
      dark,
      "other",
      this.supercharger,
      "plastic",
      true,
      -1,
      0.025,
    ).name = "EA837 bypass actuator";
    const topRibs: T.BufferGeometry[] = [];
    // Build against the same casting surface that is rendered and struck.
    // The former horizontal bars floated over its falling outer shoulders.
    const roof = new T.Mesh(housing.geometry, new T.MeshBasicMaterial());
    roof.position.copy(housing.position);
    roof.updateMatrixWorld(true);
    const ray = new T.Raycaster();
    for (let i = 0; i < 8; i++) {
      const x = -0.68 + i * 0.2;
      const points = Array.from({ length: 41 }, (_, j) => {
        const z = -0.74 + (j * 1.48) / 40;
        ray.set(new T.Vector3(x, 4, z), new T.Vector3(0, -1, 0));
        const hit = ray.intersectObject(roof)[0];
        if (!hit) throw new Error("EA837 roof rib is outside its casting");
        return new T.Vector3(x, hit.point.y - 0.003, z);
      });
      const rib = new T.TubeGeometry(
        new T.CatmullRomCurve3(points),
        64,
        0.012,
        8,
        false,
      );
      const uv = rib.getAttribute("uv");
      for (let j = 0; j < uv.count; j++)
        uv.setXY(j, uv.getX(j) * 1.48, uv.getY(j) * Math.PI * 0.024);
      topRibs.push(rib);
    }
    roof.material.dispose();
    b.mesh(
      b.geometry("audi-module-ribs", () => merge(topRibs)),
      [0, 0, 0],
      alloy,
      "other",
      this.supercharger,
      "cast",
      true,
    ).name = "EA837 cast charger top ribs";
    for (const z of [-0.77, 0.77])
      b.bolts(
        [
          [-0.72, 2.73, z],
          [-0.3, 2.73, z],
          [0.14, 2.73, z],
          [0.65, 2.73, z],
        ],
        this.supercharger,
        "other",
        true,
        [0, 0, 0],
        0.026,
      );
    audiChargerDetail(b, this.supercharger, this.pulley);
    // Small understated four-ring emblem on the module, no invented V10 plates.
    for (let j = 0; j < 4; j++) {
      const ring = b.ring(
        0.047,
        0.006,
        [-0.15 + j * 0.075, 2.995, 0],
        0x414e52,
        "other",
        this.supercharger,
        "machined",
        true,
      );
      ring.rotation.x = Math.PI / 2;
      ring.name = "EA837 four-ring emblem";
      ring.userData.exteriorBadge = true;
    }
  }
  private buildAccessories(b: AssemblyBuilder) {
    const pump = b.cylinder(
      0.14,
      0.14,
      [-1.24, 0.72, 0.24],
      alloy,
      "oil",
      this.powertrain,
      "cast",
      true,
    );
    pump.rotation.z = Math.PI / 2;
    pump.name = "EA837 oil pump housing";
    pump.userData.impactTarget = "oil";
    const filter = b.cylinder(
      0.12,
      0.32,
      [-1.22, 1.59, 0.79],
      dark,
      "oil",
      this.powertrain,
      "plastic",
      true,
    );
    filter.name = "EA837 oil filter cap";
    filter.userData.impactTarget = "oil";
    const alt = b.cylinder(
      0.19,
      0.29,
      [-1.18, 0.96, 0.74],
      alloy,
      "other",
      this.powertrain,
      "cast",
      true,
    );
    alt.rotation.z = Math.PI / 2;
    alt.name = "EA837 alternator";
    alt.userData.impactTarget = "alternator";
    const starter = b.cylinder(
      0.11,
      0.36,
      [1.23, 0.99, 0.68],
      steel,
      "other",
      this.powertrain,
      "steel",
      true,
    );
    starter.rotation.z = Math.PI / 2;
    starter.name = "EA837 starter";
    starter.userData.impactTarget = "starter";
    const rad = b.box(
      [0.2, 1.36, 1.82],
      [-2.02, 1.15, 0],
      0x829395,
      "coolant",
      this.group,
      "machined",
      true,
      -1,
      0.02,
      false,
    );
    rad.name = "EA837 aluminum radiator";
    rad.userData.impactTarget = "coolant";
    rad.userData.temperatureSystem = "radiator";
    const fins: T.BufferGeometry[] = [];
    for (let i = 0; i < 42; i++) {
      const g = new T.BoxGeometry(0.22, 0.009, 1.72);
      g.translate(-2.02, 0.56 + i * 0.029, 0);
      fins.push(g);
    }
    b.mesh(
      b.geometry("audi-radiator-fins", () => merge(fins)),
      [0, 0, 0],
      0x506268,
      "coolant",
      this.group,
      "steel",
      true,
    ).name = "EA837 radiator fins";
    for (const z of [-0.95, 0.95])
      b.box(
        [0.28, 1.44, 0.12],
        [-2.02, 1.15, z],
        dark,
        "coolant",
        this.group,
        "plastic",
        true,
      ).name = "EA837 radiator tank";
    this.fan.position.set(-1.84, 1.15, 0.0);
    this.group.add(this.fan);
    const hub = b.cylinder(
      0.09,
      0.09,
      [0, 0, 0],
      dark,
      "coolant",
      this.fan,
      "plastic",
      true,
    );
    hub.rotation.z = Math.PI / 2;
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2,
        blade = b.box(
          [0.04, 0.43, 0.15],
          [0, Math.cos(a) * 0.28, Math.sin(a) * 0.28],
          k ? dark : 0x8da29b,
          "coolant",
          this.fan,
          "plastic",
          true,
          -1,
          0.025,
        );
      blade.rotation.x = a;
      blade.rotation.y = 0.3;
      blade.userData.impactTarget = "fan";
    }
    connectedPipe(
      b,
      "EA837 upper coolant hose",
      [
        [-2.02, 1.73, 0.9],
        [-1.76, 1.88, 1.19],
        [-1.1, 1.96, 1.24],
        [-0.83, 2.12, 1.15],
      ],
      0.063,
      "EA837 aluminum radiator",
      "EA837 bank 1 head",
      "coolant",
    );
    connectedPipe(
      b,
      "EA837 lower coolant hose",
      [
        [-2.02, 0.57, -0.9],
        [-1.73, 0.55, -1.12],
        [-1.36, 0.63, -0.7],
        [-1.23, 0.93, -0.53],
      ],
      0.059,
      "EA837 aluminum radiator",
      "EA837 water pump",
      "coolant",
    );
    for (const side of [-1, 1])
      connectedPipe(
        b,
        `EA837 low temperature cooler hose ${side}`,
        [
          [-0.73, 2.63, side * 0.7],
          [-1.12, 2.48, side * 0.85],
          [-1.59, 1.93, side * 1.04],
          [-2.1, 1.64, side * 0.85],
        ],
        0.025,
        "EA837 charge cooler",
        "EA837 charge-air auxiliary radiator",
        "coolant",
      );
    b.box(
      [0.06, 0.65, 1.54],
      [-2.15, 1.36, 0],
      0x74868a,
      "coolant",
      this.group,
      "machined",
      true,
      -1,
      0.015,
    ).name = "EA837 charge-air auxiliary radiator";
    const air = b.box(
      [0.48, 0.42, 0.5],
      [-1.03, 2.29, -1.42],
      dark,
      "other",
      this.group,
      "plastic",
      true,
      -1,
      0.065,
    );
    air.name = "EA837 air filter box";
    air.userData.impactTarget = "intake";
    connectedPipe(
      b,
      "EA837 filtered intake duct",
      [
        [-1.03, 2.42, -1.42],
        [-0.26, 2.57, -1.34],
        [0.65, 2.85, -1.13],
        [0.73, 3.1, -0.5],
      ],
      0.115,
      "EA837 air filter box",
      "EA837 rear throttle body",
      "other",
      "plastic",
      dark,
    ).userData.impactTarget = "intake";
    const battery = b.box(
      [0.48, 0.38, 0.44],
      [-1.19, 0.49, -1.4],
      0x253439,
      "other",
      this.group,
      "plastic",
      true,
      -1,
      0.035,
    );
    battery.name = "EA837 laboratory battery";
    battery.userData.impactTarget = "battery";
    b.pipe(
      [
        [-1.2, 0.68, -1.4],
        [-0.7, 0.85, -1.28],
        [1.15, 0.95, -0.75],
      ],
      0.018,
      0x8e3028,
      "other",
      this.group,
      "rubber",
      true,
    ).name = "EA837 starter cable";
    for (const z of [-0.64, 0.64]) {
      b.box(
        [0.4, 0.12, 0.19],
        [-0.5, 0.37, z],
        dark,
        "block",
        this.powertrain,
        "rubber",
        true,
        -1,
        0.025,
      ).name = "EA837 elastic engine mount";
    }
    // Authored rear adapter preserves the existing common bench gearbox position.
    const adapter = b.cylinder(
      0.43,
      0.56,
      [1.51, 1.04, 0],
      alloy,
      "block",
      this.powertrain,
      "cast",
      true,
      -1,
      0.43,
      48,
    );
    adapter.rotation.z = Math.PI / 2;
    adapter.name = "EA837 bench bellhousing adapter";
  }
  private buildExhaust(b: AssemblyBuilder) {
    for (let bank = 0; bank < 2; bank++) {
      const sign = bank ? -1 : 1;
      for (let c = 0; c < 3; c++) {
        const i = bank * 3 + c,
          x = audiCylinderX(i),
          port = new T.Vector3(x, audiDeck + 0.18, sign * 0.46).applyAxisAngle(
            new T.Vector3(1, 0, 0),
            audiBankAngle(i),
          );
        port.y += 1.04;
        const lane = 0.73 + c * 0.2;
        b.pipe(
          [
            [x, port.y, port.z],
            [x + 0.08, port.y - 0.1, sign * 1.75],
            [x + 0.27, lane, sign * 1.83],
            [x + 0.5, lane, sign * 1.83],
            [1.9, lane, sign * 1.83],
            [2.45, 0.92 + c * 0.1, sign * (1.34 + c * 0.12)],
          ],
          0.062,
          0x8f9693,
          "exhaust",
          this.powertrain,
          "steel",
          true,
          i,
        ).name = `EA837 bank ${bank + 1} exhaust primary ${i + 1}`;
        const flange = b.box(
          [0.23, 0.18, 0.035],
          [x, port.y, port.z],
          alloy,
          "exhaust",
          this.powertrain,
          "machined",
          true,
          i,
          0.012,
        );
        flange.rotation.x = audiBankAngle(i);
        flange.name = `EA837 exhaust flange ${i + 1}`;
      }
      const can = b.cylinder(
        0.255,
        0.52,
        [2.62, 1.02, sign * 1.46],
        steel,
        "exhaust",
        this.powertrain,
        "steel",
        true,
      );
      can.rotation.z = Math.PI / 2;
      can.name = `EA837 bank ${bank + 1} catalyst merge shell`;
      connectedPipe(
        b,
        `EA837 bank ${bank + 1} exhaust collector`,
        bank
          ? [
              [2.88, 1.02, -1.46],
              [3.1, 0.65, -1.4],
              [3.18, 0.408, -0.9],
              [3.18, 0.408, 0],
              [3.18, 0.408, 0.8],
              [3.18, 0.87, 1.18],
            ]
          : [
              [2.88, 1.02, 1.46],
              [3.06, 0.99, 1.24],
              [3.18, 0.87, 1.18],
            ],
        0.104,
        `EA837 bank ${bank + 1} catalyst merge shell`,
        "Test-cell exhaust silencer",
        "exhaust",
        "steel",
        0x777e75,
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
  setExploded(v: boolean) {
    this.explodedTarget = v ? 1 : 0;
  }
  selectCylinder(i: number) {
    this.selectedCylinder = Number.isInteger(i) && i >= 0 && i < 6 ? i : -1;
    this.setView(this.view);
    this.positionSelection();
  }
  cylinderPosition(i: number) {
    return audiCylinderPoint(i);
  }
  nearestCylinder(p: T.Vector3) {
    let n = 0,
      d = Infinity;
    for (let i = 0; i < 6; i++) {
      const v = audiCylinderPoint(i).distanceToSquared(p);
      if (v < d) {
        n = i;
        d = v;
      }
    }
    return n;
  }
  private positionSelection() {
    this.selectionHalo.visible = this.selectedCylinder >= 0;
    if (this.selectedCylinder < 0) return;
    const i = this.selectedCylinder;
    this.selectionHalo.position.copy(
      audiCylinderPoint(i, this.pistons[i].position.y + 0.2),
    );
    this.selectionHalo.rotation.set(Math.PI / 2 + audiBankAngle(i), 0, 0);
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
      m.opacity = see ? 0.08 : 0.025;
      m.depthWrite = false;
      sleeve.castShadow = false;
    }
    this.group.traverse((o) => {
      if (o.userData.exteriorBadge) o.visible = !see;
      if (o.userData.internalCharger) {
        o.visible = see;
        if (
          o instanceof T.Mesh &&
          /charge cooler|charge cooler fins/.test(o.name)
        ) {
          const m = o.material as T.MeshStandardMaterial;
          m.transparent = see;
          m.opacity = see ? 0.22 : 1;
          m.depthWrite = !see;
        }
      }
    });
    this.tuning?.invalidate();
    if (this.latestState) {
      this.color(this.latestState);
      this.tuning.update(this.latestState);
    }
  }
  private color(s: EngineState) {
    const done = new Set<T.Material>();
    for (const z of this.zones) {
      const m = z.mesh.material as T.MeshStandardMaterial;
      if (done.has(m)) continue;
      done.add(m);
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
            : z.zone === "bearing"
              ? c.bearing
              : z.zone === "valve"
                ? c.valve
                : 1;
      m.color.copy(
        this.view === "Thermal" ? getThermalColor(z.zone, heat) : z.base,
      );
      m.emissive.setHex(0);
      if (this.view !== "Thermal" && health < 0.6)
        m.color.lerp(new T.Color(0x4f3025), (1 - health) * 0.6);
      if (this.selectedCylinder >= 0 && z.cylinder === this.selectedCylinder)
        m.emissive.setHex(0x49301a);
    }
  }
  update(s: EngineState, dt = 1 / 60) {
    this.latestState = s;
    this.explodedAmount +=
      (this.explodedTarget - this.explodedAmount) *
      (1 - Math.exp(-Math.min(0.1, Math.max(0, dt)) * 7));
    this.head.position.y = this.explodedAmount * 0.85;
    this.cover.position.y = this.explodedAmount * 1.5;
    // Detach the belt for an exploded assembly instead of stretching its loop
    // between the raised charger and the crank still in the bedplate.
    if (this.driveBelt)
      this.driveBelt.visible =
        this.explodedAmount < 0.05 &&
        this.view !== "X-Ray" &&
        this.view !== "Fluids" &&
        this.selectedCylinder < 0;
    const a = s.angle;
    for (let i = 0; i < 6; i++) {
      const phase = a - audiFiringAngles[i],
        y = audiThrow * Math.cos(phase),
        z = -audiThrow * Math.sin(phase),
        p = audiPinHeight(phase);
      this.pistons[i].position.y = p;
      this.rods[i].position.set(audiLocalX(i), (p + y) / 2, z / 2);
      this.rods[i].rotation.x = Math.atan2(-z, p - y);
      const cycle = ((phase % (Math.PI * 4)) + Math.PI * 4) % (Math.PI * 4);
      for (let v = 0; v < 4; v++) {
        const progress =
            (cycle - (v < 2 ? 2.5 : 1.5) * Math.PI + Math.PI * 0.61) /
            (Math.PI * 1.22),
          lift =
            progress > 0 && progress < 1
              ? Math.sin(progress * Math.PI) * 0.085
              : 0;
        this.valves[i * 4 + v].position.y = this.damage.valveStuck(s, i, v)
          ? audiDeck + 0.065
          : audiDeck + 0.125 - lift;
      }
    }
    this.crank.rotation.x = -a;
    for (const cam of this.camSpindles) cam.rotation.x = -a / 2;
    const t = s as AudiTelemetry,
      rotorAngle = Number.isFinite(t.superchargerAngle)
        ? t.superchargerAngle!
        : 0;
    this.rotors[0].rotation.x = rotorAngle;
    this.rotors[1].rotation.x = -rotorAngle + Math.PI / 4;
    this.pulley.rotation.x = rotorAngle;
    this.bypass.rotation.x = ((t.superchargerBypass ?? 1) * Math.PI) / 2;
    this.fan.rotation.x = s.fanAngle ?? s.time * s.fanSpeed * 35;
    this.oilSystem.update(s, this.view, this.selectedCylinder >= 0);
    this.tuning.update(s);
    this.impacts.restoreSources();
    this.color(s);
    this.damageChanged = this.damage.update(s, this.view);
    this.damageChanged = this.impacts.update(s.impacts) || this.damageChanged;
    this.gearbox.update(s, a);
    this.gearbox.damage.highlight(s);
    this.impactLeaks.update(s, this.group);
    if (this.impactLeaks.hasOilPool) this.oilSystem.puddle.visible = false;
    this.positionSelection();
  }
  dispose() {
    this.damage.dispose();
    this.impacts.dispose();
    this.impactLeaks.dispose();
    disposeModelResources(this.group);
  }
}
