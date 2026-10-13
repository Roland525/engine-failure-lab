import { describe, expect, it } from "vitest";
import * as T from "three";
import { Engine } from "../src/simulation/engine";
import { EngineModel } from "../src/graphics/engine-model";
import type { EngineState, Failure } from "../src/core/types";
import { getThermalColor, getThermalRange } from "../src/graphics/thermal";
import { assemblyCameraPosition } from "../src/graphics/scene";

type DriveState = EngineState & {
  seized: boolean;
  faults: Failure[];
  gear: number;
  clutch: number;
  speedKph: number;
  drivelineAngle: number;
  gearboxTemp: number;
  driveTorque: number;
};
function driving(): DriveState {
  return Object.assign(new Engine().state, {
    status: "RUNNING" as const,
    rpm: 3500,
    angle: 1.2,
    time: 10,
    seized: false,
    faults: [],
    gear: 2,
    clutch: 0,
    speedKph: 35,
    drivelineAngle: 0.7,
    gearboxTemp: 75,
    driveTorque: 200,
  });
}
function valveFailure(): Failure {
  return {
    type: "valve",
    time: 9,
    cylinder: 1,
    rpm: 8000,
    angle: 0.8,
    cause: "contact",
    chain: [],
  };
}
const vertexArray = (m: T.Mesh) =>
  Array.from(m.geometry.getAttribute("position").array);
function visible(object: T.Object3D) {
  for (let p: T.Object3D | null = object; p; p = p.parent)
    if (!p.visible) return false;
  return true;
}

describe("running damaged engine and physical drivetrain", () => {
  it("retains a bent valve while allowing the restarted crank and healthy valves to move", () => {
    const model = new EngineModel(),
      s = driving(),
      f = valveFailure();
    s.faults = [f];
    s.failure = f;
    const original = vertexArray(model.valves[6]);
    model.update(s);
    const bent = vertexArray(model.valves[6]),
      guide = model.valves[6].position.clone(),
      healthy = model.valves[0].position.clone();
    expect(bent).not.toEqual(original);
    expect(model.crank.rotation.x).toBe(1.2);
    s.angle = 7.8;
    s.time = 11;
    model.update(s);
    expect(model.crank.rotation.x).toBe(7.8);
    expect(vertexArray(model.valves[6])).toEqual(bent);
    expect(model.valves[6].position.equals(guide)).toBe(true);
    expect(model.valves[0].position.equals(healthy)).toBe(false);
    expect(model.valves[6].quaternion.equals(new T.Quaternion())).toBe(true);
  });

  it("keeps earlier valve damage and its piston contact mark when a later turbo fault is reported", () => {
    const model = new EngineModel(),
      s = driving(),
      f = valveFailure();
    s.faults = [f];
    s.failure = f;
    const original = vertexArray(model.pistons[1]);
    model.update(s);
    const bent = vertexArray(model.valves[6]);
    expect(vertexArray(model.pistons[1])).not.toEqual(original);
    const turbo: Failure = {
      type: "turbo",
      time: 10,
      cylinder: 0,
      rpm: 6000,
      angle: 1.2,
      cause: "overspeed",
      chain: [],
    };
    s.faults = [f, turbo];
    s.failure = turbo;
    s.time = 12;
    model.update(s);
    expect(vertexArray(model.valves[6])).toEqual(bent);
    expect(vertexArray(model.pistons[1])).not.toEqual(original);
    s.faults = [];
    s.failure = undefined;
    model.update(s);
    expect(vertexArray(model.pistons[1])).toEqual(original);
  });

  it.each(["Normal", "X-Ray", "Thermal"] as const)(
    "keeps %s free of schematic moving oil routes, films and spray ribbons",
    (view) => {
      const model = new EngineModel(),
        s = driving();
      s.oilFlow = 1;
      s.oilSpray = 1;
      s.coolantFlow = 1;
      s.intakeFlow = 1;
      model.setView(view);
      model.update(s);
      expect(model.fluids.every((o) => !visible(o))).toBe(true);
      for (const object of [
        model.oilSystem.galleries,
        model.oilSystem.headGalleries,
        model.oilSystem.pistonJets,
        model.oilSystem.camJets,
        model.oilSystem.film,
        model.oilSystem.fountain,
        model.oilSystem.sprayDroplets,
      ])
        expect(visible(object)).toBe(false);
    },
  );

  it("physically joins the gearbox to the engine with five meshing pairs and a clutch bellhousing", () => {
    const model = new EngineModel();
    const box = model.group.getObjectByName("Five-speed manual gearbox")!;
    expect(box).toBeDefined();
    const bell = model.group.getObjectByName("Clutch bellhousing") as T.Mesh;
    expect(bell).toBeDefined();
    model.group.updateMatrixWorld(true);
    const bounds = new T.Box3().setFromObject(box);
    expect(bounds.min.x).toBeLessThan(2.05);
    expect(bounds.max.x).toBeGreaterThan(4.1);
    for (let gear = 1; gear <= 5; gear++) {
      const main = box.getObjectByName(`Gear ${gear} output wheel`) as T.Mesh;
      const lay = box.getObjectByName(`Gear ${gear} layshaft wheel`) as T.Mesh;
      expect(main).toBeDefined();
      expect(lay).toBeDefined();
      const a = new T.Box3().setFromObject(main),
        b = new T.Box3().setFromObject(lay);
      expect(
        Math.abs(
          a.getCenter(new T.Vector3()).x - b.getCenter(new T.Vector3()).x,
        ),
      ).toBeLessThan(0.02);
      expect(a.distanceToPoint(b.getCenter(new T.Vector3()))).toBeLessThan(0.4);
    }
  });

  it("moves shaft, engaged sleeve, and selector fork from snapshots while neutral disconnects the output", () => {
    const model = new EngineModel(),
      s = driving();
    model.update(s);
    const input = model.group.getObjectByName("Gearbox input shaft")!,
      output = model.group.getObjectByName("Gearbox output shaft")!,
      sleeve = model.group.getObjectByName("1–2 synchronizer sleeve")!,
      fork = model.group.getObjectByName("1–2 selector fork")!;
    expect(input).toBeDefined();
    expect(output).toBeDefined();
    expect(sleeve).toBeDefined();
    expect(fork).toBeDefined();
    const engaged = sleeve.position.x;
    expect(input.rotation.x).toBeCloseTo(s.drivelineAngle * 4.1 * 2.15);
    const driven = output.rotation.x;
    s.angle = 3.8;
    s.gear = 0;
    model.update(s);
    expect(input.rotation.x).toBeCloseTo(3.8);
    expect(output.rotation.x).toBe(driven);
    expect(sleeve.position.x).not.toBe(engaged);
    expect(fork.position.x).toBeCloseTo(sleeve.position.x);
    s.drivelineAngle = 1.1;
    model.update(s);
    expect(output.rotation.x).not.toBe(driven);
    s.gear = 2;
    s.angle = 1.2;
    s.drivelineAngle = 0.7;
    model.update(s);
    expect(sleeve.position.x).toBe(engaged);
    expect(output.rotation.x).toBe(driven);
  });

  it("keeps the gear meshes coupled while the clutch disconnects the engine", () => {
    const model = new EngineModel(),
      s = driving();
    s.clutch = 1;
    model.update(s);
    const phase = model.gearbox.input.rotation.x;
    s.angle += 4;
    model.update(s);
    expect(model.gearbox.input.rotation.x).toBe(phase);
    expect(model.gearbox.output.rotation.x).toBeCloseTo(s.drivelineAngle * 4.1);
    s.gear = 0;
    model.update(s);
    expect(model.gearbox.input.rotation.x).toBe(0);
    s.clutch = 0;
    model.update(s);
    expect(model.gearbox.input.rotation.x).toBe(s.angle);
    const lay = model.group.getObjectByName("Gear 3 layshaft wheel")!;
    const free = model.group.getObjectByName("Gear 3 output wheel")!;
    expect(lay.rotation.x).toBe(-s.angle);
    expect(free.rotation.x).toBeCloseTo(s.angle / 1.45);
  });

  it.each([
    [2, 2.15],
    [3, 1.45],
    [4, 1.05],
  ])(
    "turns neutral free gear %s continuously across the recorded crank-cycle wrap",
    (gear, ratio) => {
      const model = new EngineModel();
      const cycle = Math.PI * 4;
      const before = {
        ...driving(),
        gear: 0,
        angle: cycle - 0.015,
        crankCycles: 4,
      };
      const after = { ...before, angle: 0.015, crankCycles: 5 };
      const wheel = model.group.getObjectByName(`Gear ${gear} output wheel`)!;
      model.update(before);
      const oldAngle = wheel.rotation.x,
        oldPose = wheel.quaternion.clone();
      model.update(after);
      expect(wheel.rotation.x - oldAngle).toBeCloseTo(0.03 / ratio, 10);
      expect(oldPose.angleTo(wheel.quaternion)).toBeCloseTo(0.03 / ratio, 8);
      expect(model.gearbox.input.rotation.x).toBeCloseTo(cycle * 5 + 0.015);
      const pose = wheel.quaternion.clone(),
        angle = wheel.rotation.x;
      model.update({ ...after, crankCycles: 30, angle: 3 });
      model.update(before);
      model.update(after);
      expect(wheel.rotation.x).toBe(angle);
      expect(wheel.quaternion.equals(pose)).toBe(true);
      const direct = new EngineModel();
      direct.update(after);
      expect(
        direct.group
          .getObjectByName(`Gear ${gear} output wheel`)!
          .quaternion.equals(pose),
      ).toBe(true);
    },
  );

  it("renders continuous free-gear rotation through live simulation wraps and exact replay snapshots", () => {
    const model = new EngineModel(),
      engine = new Engine();
    engine.ignition = true;
    engine.state.status = "RUNNING";
    engine.state.rpm = 850;
    const wheels = [2, 3, 4].map((gear) =>
      model.group.getObjectByName(`Gear ${gear} output wheel`)!,
    );
    const ratios = [2.15, 1.45, 1.05],
      frames: EngineState[] = [];
    model.update(engine.state);
    for (let tick = 0; tick < 360; tick++) {
      const beforePhase = engine.state.angle;
      const before = wheels.map((wheel) => ({
        angle: wheel.rotation.x,
        pose: wheel.quaternion.clone(),
      }));
      engine.step(1 / 120);
      model.update(engine.state);
      if (engine.state.angle < beforePhase) {
        const delta = ((engine.state.rpm / 60) * Math.PI * 2) / 120;
        wheels.forEach((wheel, index) => {
          expect(wheel.rotation.x - before[index].angle).toBeCloseTo(
            delta / ratios[index],
            9,
          );
          expect(before[index].pose.angleTo(wheel.quaternion)).toBeCloseTo(
            delta / ratios[index],
            8,
          );
        });
        frames.push(structuredClone(engine.state));
      }
    }
    expect(frames.length).toBeGreaterThan(10);
    const frame = frames[frames.length - 1];
    model.update(frame);
    const angles = wheels.map((wheel) => wheel.rotation.x),
      poses = wheels.map((wheel) => wheel.quaternion.clone());
    model.update(frames[0]);
    model.update(frame);
    expect(wheels.map((wheel) => wheel.rotation.x)).toEqual(angles);
    expect(
      wheels.every((wheel, index) => wheel.quaternion.equals(poses[index])),
    ).toBe(true);
  });

  it("retains overlapping piston/valve faults and restores exact originals on history rewind", () => {
    const model = new EngineModel(),
      s = driving(),
      valve = valveFailure();
    const piston: Failure = {
      type: "piston",
      time: 10,
      cylinder: 1,
      rpm: 6500,
      angle: 1.2,
      cause: "knock",
      chain: [],
    };
    const healthy = model.pistons[1].geometry;
    s.time = 12;
    s.failure = piston;
    s.faults = [valve, piston];
    s.seized = true;
    s.status = "FAILED";
    model.update(s);
    const damaged = vertexArray(model.pistons[1]),
      bend = vertexArray(model.valves[6]);
    s.time = 15;
    model.update(s);
    expect(vertexArray(model.pistons[1])).toEqual(damaged);
    expect(vertexArray(model.valves[6])).toEqual(bend);
    s.time = 9.9;
    s.failure = valve;
    s.faults = [valve];
    s.status = "RUNNING";
    s.seized = false;
    model.update(s);
    expect(model.pistons[1].visible).toBe(true);
    s.time = 12;
    s.failure = piston;
    s.faults = [valve, piston];
    s.status = "FAILED";
    s.seized = true;
    model.update(s);
    expect(vertexArray(model.pistons[1])).toEqual(damaged);
    model.update(new Engine().state);
    expect(model.pistons[1].geometry).toBe(healthy);
    expect(model.valves[6].quaternion.equals(new T.Quaternion())).toBe(true);
  });

  it("reconstructs the same overlapping damage after an early partial event frame", () => {
    const model = new EngineModel(),
      direct = new EngineModel(),
      s = driving(),
      valve = valveFailure();
    const piston: Failure = {
      type: "piston",
      time: 9.1,
      cylinder: 1,
      rpm: 6500,
      angle: 1.2,
      cause: "knock",
      chain: [],
    };
    s.time = 9.2;
    s.failure = piston;
    s.faults = [valve, piston];
    s.seized = true;
    s.status = "FAILED";
    model.update(s);
    s.time = 12;
    model.update(s);
    direct.update(s);
    const actual = vertexArray(model.pistons[1]),
      expected = vertexArray(direct.pistons[1]);
    expect(actual.length).toBe(expected.length);
    expect(actual.every((value, index) => value === expected[index])).toBe(
      true,
    );
  });

  it("uses separate metal and exhaust thermal scales and paints the gearbox from its own temperature", () => {
    expect(getThermalRange("block")).toMatchObject({ min: -80, max: 150 });
    expect(getThermalRange("exhaust")).toMatchObject({ min: -80, max: 850 });
    expect(getThermalRange("turbo")).toMatchObject({ min: -80, max: 850 });
    expect(
      getThermalColor("block", 150).equals(getThermalColor("exhaust", 150)),
    ).toBe(false);
    expect(
      getThermalColor("exhaust", 150).equals(getThermalColor("exhaust", 600)),
    ).toBe(false);
    expect(
      getThermalColor("exhaust", 850).equals(getThermalColor("exhaust", 1200)),
    ).toBe(true);
    const model = new EngineModel(),
      s = driving();
    s.exhaustTemp = 600;
    s.turboTemp = 350;
    s.blockTemp = 120;
    s.gearboxTemp = 40;
    model.setView("Thermal");
    model.update(s);
    for (const zone of ["exhaust", "turbo"] as const) {
      const material = model.zones.find((z) => z.zone === zone)!.mesh
        .material as T.MeshStandardMaterial;
      expect(
        material.color.equals(
          getThermalColor(zone, zone === "exhaust" ? 600 : 350),
        ),
      ).toBe(true);
    }
    const gear = model.group.getObjectByName("Gear 1 output wheel") as T.Mesh;
    expect(
      (gear.material as T.MeshStandardMaterial).color.equals(
        getThermalColor("other", 40),
      ),
    ).toBe(true);
  });

  it.each([390 / 384, 1280 / 406, 844 / 205])(
    "frames the attached assembly at viewport aspect %s",
    (aspect) => {
      const model = new EngineModel();
      model.update(new Engine().state);
      model.group.updateMatrixWorld(true);
      const camera = new T.PerspectiveCamera(42, aspect, 0.1, 100);
      camera.position.copy(assemblyCameraPosition(aspect));
      camera.lookAt(1, 1.6, 0);
      camera.updateMatrixWorld(true);
      const point = new T.Vector3();
      model.group.traverseVisible((object) => {
        if (
          !(object instanceof T.Mesh) ||
          (object instanceof T.InstancedMesh && object.count === 0)
        )
          return;
        const bounds = new T.Box3().setFromObject(object);
        for (const x of [bounds.min.x, bounds.max.x])
          for (const y of [bounds.min.y, bounds.max.y])
            for (const z of [bounds.min.z, bounds.max.z]) {
              point.set(x, y, z).project(camera);
              expect(Math.abs(point.x), object.name).toBeLessThan(0.95);
              expect(Math.abs(point.y), object.name).toBeLessThan(0.95);
            }
      });
    },
  );
});
