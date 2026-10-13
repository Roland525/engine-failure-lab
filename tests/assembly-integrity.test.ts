import { expect, it } from "vitest";
import * as T from "three";
import { Engine } from "../src/simulation/engine";
import { EngineModel } from "../src/graphics/engine-model";
import { AssemblyBuilder } from "../src/graphics/geometry";
import { ImpactDamage } from "../src/graphics/impact-damage";
import { weakestEnginePart } from "../src/core/engine-readings";
const advance = (e: Engine, seconds: number) => {
  for (let i = 0; i < seconds * 120; i++) e.step(1 / 120);
};

it("identifies the particular part behind the integrity reading", () => {
  const e = new Engine();
  expect(weakestEnginePart(e.state)).toBeUndefined();
  e.state.cylinders[2].bearing = 0.89;
  expect(weakestEnginePart(e.state)).toEqual({
    label: "Вкладыш 3",
    health: 0.89,
  });
  e.state.health.headGasket = 0.75;
  expect(weakestEnginePart(e.state)).toEqual({
    label: "Прокладка ГБЦ",
    health: 0.75,
  });
});

it("keeps fifth-gear crank RPM tied to road speed when the healthy clutch is engaged", () => {
  const e = new Engine();
  e.ignition = true;
  e.state.status = "RUNNING";
  e.state.gear = 5;
  e.state.speedKph = 100;
  e.state.rpm = 2876.5;
  e.state.oilPressure = 4;
  e.throttle = 0.75;
  advance(e, 8);
  // 0.31 m wheel radius, fifth 0.82 and final drive 4.1 give 28.767 rpm per km/h.
  expect(Math.abs(e.state.rpm - e.state.speedKph * 28.767)).toBeLessThan(12);
  const speed = e.state.speedKph,
    rpm = e.state.rpm;
  advance(e, 8);
  expect(e.state.speedKph).toBeGreaterThan(speed + 1);
  expect((e.state.rpm - rpm) / (e.state.speedKph - speed)).toBeCloseTo(
    28.767,
    0,
  );
});

it("allows a worn clutch to slip while a healthy clutch carries torque", () => {
  const e = new Engine();
  e.configure({ clutchHealth: 0.2 });
  e.ignition = true;
  e.state.status = "RUNNING";
  e.state.gear = 5;
  e.state.speedKph = 100;
  e.state.rpm = 2876.5;
  e.throttle = 1;
  advance(e, 8);
  expect(e.state.rpm - e.state.speedKph * 28.767).toBeGreaterThan(200);
  expect(e.state.clutchTemp).toBeGreaterThan(20);
});

it.each([1, 2])(
  "creeps in gear %i at warm idle with the brake released",
  (gear) => {
    const e = new Engine();
    e.ignition = true;
    Object.assign(e.state, {
      status: "RUNNING",
      gear,
      rpm: 850,
      headTemp: 90,
      coolantTemp: 90,
      oilTemp: 85,
      oilPressure: 3,
    });
    advance(e, 10);
    expect(e.state.status).toBe("RUNNING");
    expect(e.state.speedKph).toBeGreaterThan(1);
    expect(e.state.speedKph).toBeLessThan(10);
    expect(e.state.clutch).toBeGreaterThan(0);
    expect(e.state.clutch).toBeLessThan(0.99);
  },
);
it("holds the drivetrain on the brake at idle and takes up drive when released", () => {
  const e = new Engine();
  e.ignition = true;
  e.brake = 1;
  Object.assign(e.state, {
    status: "RUNNING",
    gear: 1,
    rpm: 850,
    headTemp: 90,
    coolantTemp: 90,
    oilTemp: 85,
    oilPressure: 3,
  });
  advance(e, 5);
  expect(e.state.speedKph).toBe(0);
  expect(e.state.clutch).toBeGreaterThan(0.99);
  e.brake = 0;
  advance(e, 10);
  expect(e.state.speedKph).toBeGreaterThan(1);
  expect(e.state.status).toBe("RUNNING");
});

it.each([2000, 3000])(
  "does not wear a lubricated stock motor visibly during five minutes at %i RPM",
  (rpm) => {
    const e = new Engine();
    e.ignition = true;
    e.state.status = "RUNNING";
    e.state.rpm = rpm;
    let idlePedal = 0.22;
    for (let i = 0; i < 300 * 120; i++) {
      idlePedal = Math.max(
        0,
        Math.min(1, idlePedal + ((rpm - e.state.rpm) * 0.00001) / 120),
      );
      e.throttle = Math.max(
        0,
        Math.min(1, idlePedal + (rpm - e.state.rpm) * 0.00015),
      );
      e.step(1 / 120);
    }
    expect(e.state.status).toBe("RUNNING");
    expect(e.state.rpm).toBeCloseTo(rpm, -1);
    expect(e.state.wear).toBeLessThan(0.005);
  },
);

it("puts a visible bowl into a pressed oil pan and restores its shape on rewind", () => {
  const model = new EngineModel(),
    e = new Engine();
  const zone = model.zones.find((z) => z.mesh.name === "Wet sump oil pan")!,
    id = model.zones.indexOf(zone);
  const ray = new T.Raycaster(
    new T.Vector3(0.19, -0.08, 2),
    new T.Vector3(0, 0, -1),
  );
  const local = new T.Mesh(
    zone.mesh.geometry,
    new T.MeshBasicMaterial({ side: T.DoubleSide }),
  );
  const surface = ray.intersectObject(local)[0].point;
  e.strike({
    mesh: id,
    target: "oil",
    cylinder: 1,
    point: surface.toArray(),
    normal: [0, 0, 1],
    material: "thin",
    thickness: 1.2,
    energy: 150,
  });
  model.impacts.update(e.state.impacts);
  local.geometry = zone.mesh.geometry;
  const after = ray.intersectObject(local)[0].point;
  expect(surface.z - after.z).toBeGreaterThan(0.07);
  model.impacts.update([]);
  local.geometry = zone.mesh.geometry;
  expect(ray.intersectObject(local)[0].point.z).toBeCloseTo(surface.z, 5);
});

it("resolves a local hammer bowl between the original vertices of a large sheet", () => {
  const b = new AssemblyBuilder(new T.Group()),
    panel = b.box(
      [3.5, 1.2, 0.04],
      [0, 0, 0],
      0x777777,
      "oil",
      b.root,
      "steel",
      true,
      -1,
      0,
    ),
    e = new Engine(),
    damage = new ImpactDamage(b.zones);
  e.strike({
    mesh: 0,
    target: "oil",
    cylinder: 0,
    point: [0.19, 0.13, 0.02],
    normal: [0, 0, 1],
    material: "thin",
    thickness: 1.2,
    energy: 150,
  });
  damage.update(e.state.impacts);
  const ray = new T.Raycaster(
    new T.Vector3(0.19, 0.13, 2),
    new T.Vector3(0, 0, -1),
  );
  expect(ray.intersectObject(panel)[0].point.z).toBeLessThan(-0.075);
});

it("keeps fracture edges on a curved intake casting instead of floating in space", () => {
  const m = new EngineModel(),
    e = new Engine(),
    zone = m.zones.find((z) => z.mesh.name === "Intake plenum")!,
    id = m.zones.indexOf(zone);
  const local = new T.Mesh(
    zone.mesh.geometry,
    new T.MeshBasicMaterial({ side: T.DoubleSide }),
  );
  const surface = new T.Raycaster(
    new T.Vector3(0.15, 0.1, 1),
    new T.Vector3(0, 0, -1),
  ).intersectObject(local)[0].point;
  for (let i = 0; i < 2; i++)
    e.strike({
      mesh: id,
      target: "head",
      cylinder: 1,
      point: surface.toArray(),
      normal: [0, 0, 1],
      material: "cast",
      thickness: 5,
      energy: 150,
    });
  m.impacts.update(e.state.impacts);
  local.geometry = zone.mesh.geometry;
  let maxGap = 0,
    vertices = 0;
  zone.mesh.traverse((o) => {
    if (
      o instanceof T.Mesh &&
      (o.name.includes("fracture edge") || o.geometry.type === "TubeGeometry")
    ) {
      const p = o.geometry.getAttribute("position");
      for (let i = 0; i < p.count; i += Math.max(1, Math.floor(p.count / 24))) {
        const point = new T.Vector3().fromBufferAttribute(p, i),
          hits = new T.Raycaster(
            point.clone().add(new T.Vector3(0, 0, 0.5)),
            new T.Vector3(0, 0, -1),
          ).intersectObject(local);
        if (hits.length) {
          maxGap = Math.max(maxGap, Math.abs(hits[0].point.z - point.z));
          vertices++;
        }
      }
    }
  });
  expect(vertices).toBeGreaterThan(20);
  expect(maxGap).toBeLessThan(0.008);
});

it("keeps stationary fan hardware on the stand during engine torque movement", () => {
  const m = new EngineModel(),
    e = new Engine();
  m.update(e.state);
  m.group.updateMatrixWorld(true);
  const duct = m.group.getObjectByName("Radiator fan duct")!,
    p = duct.getWorldPosition(new T.Vector3());
  e.state.status = "RUNNING";
  e.state.rpm = 3000;
  e.state.torque = 180;
  for (let i = 0; i < 20; i++) {
    e.state.time += 1 / 60;
    e.state.angle += 0.3;
    m.update(e.state);
  }
  m.group.updateMatrixWorld(true);
  expect(duct.getWorldPosition(new T.Vector3()).distanceTo(p)).toBeLessThan(
    1e-9,
  );
  expect(Math.abs(m.powertrain.rotation.x)).toBeGreaterThan(0.0001);
});

it("terminates the large air and exhaust pipes at their named physical sockets", () => {
  const m = new EngineModel();
  m.group.updateMatrixWorld(true);
  let count = 0;
  m.group.traverse((o) => {
    const connection = o.userData.connection;
    if (!connection) return;
    for (const end of [connection.from, connection.to]) {
      const owner = m.group.getObjectByName(end.component);
      expect(owner, `${o.name}: ${end.component}`).toBeDefined();
      const box = new T.Box3().setFromObject(owner!);
      expect(
        box.distanceToPoint(new T.Vector3(...end.point)),
        `${o.name}: detached ${end.component}`,
      ).toBeLessThan(0.12);
      count++;
    }
  });
  expect(count).toBe(10);
});

it("has a flat moving timing belt that stays outside the casting", () => {
  const m = new EngineModel(),
    e = new Engine();
  const belt = m.group.getObjectByName("Toothed timing belt") as T.Mesh;
  belt.geometry.computeBoundingBox();
  const bounds = belt.geometry.boundingBox!;
  // Width follows the shaft axis, while the rubber thickness is radial.
  expect(bounds.max.x - bounds.min.x).toBeGreaterThan(0.06);
  m.group.updateMatrixWorld(true);
  const before = belt.geometry.getAttribute("position").array.slice();
  e.state.angle = 0.31;
  m.update(e.state);
  expect(Array.from(belt.geometry.getAttribute("position").array)).not.toEqual(
    Array.from(before),
  );
  expect(new T.Box3().setFromObject(belt).max.x).toBeLessThan(-1.86);
});

it("preserves elastic belt topology after a hammer contact and subsequent animation", () => {
  const m = new EngineModel(),
    e = new Engine(),
    belt = m.belts[0].mesh,
    id = m.zones.findIndex((z) => z.mesh === belt);
  const count = belt.geometry.getAttribute("position").count;
  e.strike({
    mesh: id,
    target: "other",
    cylinder: -1,
    point: [-1.91, 1.95, 0.18],
    normal: [0, 0, 1],
    material: "plastic",
    energy: 150,
  });
  m.update(e.state);
  e.state.angle = 0.7;
  m.update(e.state);
  expect(belt.geometry.getAttribute("position").count).toBe(count);
});

it("keeps oil films on the moving journals while floor oil stays fixed", () => {
  const m = new EngineModel(),
    e = new Engine();
  e.state.status = "RUNNING";
  e.state.rpm = 3000;
  e.state.torque = 200;
  m.setView("Fluids");
  for (let i = 0; i < 30; i++) {
    e.state.time += 1 / 60;
    m.update(e.state);
  }
  m.group.updateMatrixWorld(true);
  const journal = new T.Vector3(0, 1.04, 0).applyMatrix4(
    m.oilSystem.internal.matrixWorld,
  );
  expect(
    journal.distanceTo(m.crank.getWorldPosition(new T.Vector3())),
  ).toBeLessThan(1e-7);
  expect(m.oilSystem.puddle.getWorldPosition(new T.Vector3()).y).toBeCloseTo(
    0.266,
    6,
  );
});

it("keeps the retained upper rod fragment on the same moving mount as its rod", () => {
  const m = new EngineModel(),
    e = new Engine();
  e.state.rpm = 3000;
  e.forceFailure("rod");
  e.state.time += 0.7;
  m.update(e.state);
  m.group.updateMatrixWorld(true);
  const upper = m.group.getObjectByName("Fractured rod upper segment")!;
  expect(
    upper
      .getWorldPosition(new T.Vector3())
      .distanceTo(m.rods[0].getWorldPosition(new T.Vector3())),
  ).toBeLessThan(1e-7);
});
