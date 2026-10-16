import { expect, it } from "vitest";
import * as T from "three";
import { AudiEngineModel } from "../src/graphics/audi-engine-model";
import { Engine } from "../src/simulation/engine";
import { engineSetup } from "../src/data/engines";
import { impactNames } from "../src/simulation/impacts";
import {
  audiRodLength,
  audiFiringAngles,
  audiRotorLength,
  audiRotorRadius,
  audiRotorPhase,
  audiRotorSpacing,
  audiDeck,
  audiCompressionHeight,
  audiLocalX,
} from "../src/graphics/audi-layout";

export const audiState = () => {
  return new Engine(engineSetup("audi-ea837")).state;
};
it("builds six mechanisms and split journals with factory dimensions and exact rod eyes through 720 degrees", () => {
  const m = new AudiEngineModel(),
    s = audiState();
  expect(m.pistons).toHaveLength(6);
  expect(m.valves).toHaveLength(24);
  expect(m.cams.children).toHaveLength(4);
  expect(m.pistons[1].position.x - m.pistons[0].position.x).toBeCloseTo(
    (90 / 84.5) * 0.56,
    8,
  );
  expect(m.banks[1].position.x - m.banks[0].position.x).toBeCloseTo(
    (18.5 / 84.5) * 0.56,
    8,
  );
  for (let step = 0; step <= 80; step++) {
    s.angle = (step / 80) * Math.PI * 4;
    m.update(s, 0);
    m.group.updateMatrixWorld(true);
    for (let i = 0; i < 6; i++) {
      const rod = m.rods[i],
        journal = m.group.getObjectByName(
          `EA837 split crank journal ${i + 1}`,
        )!;
      expect(
        rod
          .localToWorld(new T.Vector3(0, -audiRodLength / 2, 0))
          .distanceTo(journal.getWorldPosition(new T.Vector3())),
      ).toBeLessThan(1e-6);
      expect(
        rod
          .localToWorld(new T.Vector3(0, audiRodLength / 2, 0))
          .distanceTo(m.pistons[i].getWorldPosition(new T.Vector3())),
      ).toBeLessThan(1e-6);
      expect(rod.scale.toArray()).toEqual([1, 1, 1]);
    }
  }
  for (let i = 0; i < 6; i++) {
    s.angle = audiFiringAngles[i];
    m.update(s, 0);
    const tdc = m.pistons[i].position.y;
    s.angle += Math.PI;
    m.update(s, 0);
    expect(((tdc - m.pistons[i].position.y) / 0.56) * 84.5).toBeCloseTo(89, 7);
  }
  m.dispose();
});

it("uses recorded drive phase, handles legacy Audi snapshots and keeps internal charger surfaces enclosed", () => {
  const m = new AudiEngineModel(),
    s = audiState();
  s.angle = 0.8;
  s.superchargerAngle = 1.1;
  s.superchargerBypass = 0.25;
  m.update(s, 0);
  expect(m.rotors[0].rotation.x).toBeCloseTo(1.1);
  expect(m.rotors[1].rotation.x).toBeCloseTo(-1.1 + Math.PI / 4);
  delete s.superchargerAngle;
  m.update(s, 0);
  expect(m.rotors[0].rotation.x).toBeCloseTo(0);
  m.setView("Normal");
  expect(m.rotors.every((r) => !r.visible)).toBe(true);
  m.setView("X-Ray");
  expect(m.rotors.every((r) => r.visible)).toBe(true);
  m.group.updateMatrixWorld(true);
  const housing = m.group.getObjectByName(
    "EA837 integrated supercharger housing",
  ) as T.Mesh;
  const isolated = new T.Mesh(housing.geometry, new T.MeshBasicMaterial());
  isolated.updateMatrixWorld(true);
  for (let step = 0; step <= 16; step++) {
    s.superchargerAngle = (step / 16) * Math.PI * 2;
    m.update(s, 0);
    m.group.updateMatrixWorld(true);
    for (const rotor of m.rotors) {
      const p = rotor.geometry.attributes.position;
      for (let i = 0; i < p.count; i += 131) {
        const v = housing.worldToLocal(
          rotor.localToWorld(new T.Vector3().fromBufferAttribute(p, i)),
        );
        const ray = new T.Raycaster(
          new T.Vector3(v.x, 2, v.z),
          new T.Vector3(0, -1, 0),
        );
        const hit = ray.intersectObject(isolated)[0];
        expect(hit).toBeDefined();
        expect(hit.point.y - v.y).toBeGreaterThan(0.03);
      }
    }
  }
  isolated.material.dispose();
  m.dispose();
});

it("retains recorded bank-two damage and oil landing then restores mechanisms and fluids on rewind", () => {
  const m = new AudiEngineModel(),
    s = audiState();
  m.update(s, 0);
  const rod = m.rods[4].geometry,
    other = m.rods[1].geometry;
  const failure = {
    type: "rod" as const,
    cylinder: 4,
    time: 0.2,
    rpm: 6500,
    cause: "test",
    chain: [],
    damage: {
      mechanism: "rod-fracture" as const,
      seed: 31,
      azimuth: 0,
      severity: 1,
      valve: 0,
      breach: true,
    },
  };
  s.time = 1;
  s.failure = failure;
  s.faults = [failure];
  s.cylinders[4].rod = 0.01;
  s.oilLeakTime = 0.2;
  s.oilSpilled = 0.3;
  s.oilSpray = 0.8;
  m.setView("Fluids");
  m.update(s, 0);
  expect(m.rods[4].geometry).not.toBe(rod);
  expect(m.rods[1].geometry).toBe(other);
  expect(m.oilSystem.puddle.visible).toBe(true);
  expect(m.oilSystem.puddle.position.z).toBeLessThan(0);
  const wall = m.group.getObjectByName(
    "EA837 bored bank 2 water jacket",
  ) as T.Mesh;
  const cracked = wall.geometry;
  s.time = 0;
  delete s.failure;
  s.faults = [];
  s.cylinders[4].rod = 1;
  s.oilSpilled = 0;
  s.oilSpray = 0;
  m.update(s, 0);
  expect(m.rods[4].geometry).toBe(rod);
  expect(wall.geometry).not.toBe(cracked);
  expect(m.oilSystem.puddle.visible).toBe(false);
  s.parts = {
    ...engineSetup("audi-ea837").parts,
    pistons: "coated-pistons",
    rods: "billet-rods",
    springs: "titanium-springs",
  };
  m.update(s, 0);
  const fitted: T.Object3D[] = [];
  m.group.traverse((o) => {
    if (o.visible && o.userData.tuningPart) fitted.push(o);
  });
  expect(new Set(fitted.map((o) => o.userData.tuningPart))).toEqual(
    new Set(["coated-pistons", "billet-rods", "titanium-springs"]),
  );
  m.dispose();
});
it("has genuinely meshing counter-helical four-lobe rotors without contact through a full rotation", () => {
  const m = new AudiEngineModel();
  expect(m.rotors).toHaveLength(2);
  let minimum = Infinity;
  for (let step = 0; step <= 90; step++)
    for (let row = 0; row <= 12; row++)
      for (let j = 0; j < 192; j++) {
        const a = ((step / 90) * Math.PI) / 2,
          x = (row / 12 - 0.5) * audiRotorLength,
          theta = (j / 192) * Math.PI * 2;
        const r = audiRotorRadius(theta),
          angle = theta + audiRotorPhase(x, 0) + a;
        const y = Math.cos(angle) * r,
          z = Math.sin(angle) * r - audiRotorSpacing;
        const other = audiRotorRadius(
          Math.atan2(z, y) - audiRotorPhase(x, 1) + a - Math.PI / 4,
        );
        minimum = Math.min(minimum, Math.hypot(y, z) - other);
      }
  expect(minimum).toBeGreaterThan(0.003);
  expect(minimum).toBeLessThan(0.009);
  const s = audiState();
  // Independently sample the authored mesh after actual model animation. This
  // catches swapped helicity, wrong bank offset or same-direction rotation.
  for (let step = 0; step <= 32; step++) {
    s.superchargerAngle = (step / 32) * Math.PI * 2;
    m.update(s, 0);
    m.group.updateMatrixWorld(true);
    const rotor = m.rotors[0],
      other = m.rotors[1],
      vertices = rotor.geometry.attributes.position;
    for (let i = 0; i < vertices.count - 2; i += 17) {
      const p = other.worldToLocal(
        rotor.localToWorld(new T.Vector3().fromBufferAttribute(vertices, i)),
      );
      const radius = audiRotorRadius(
        Math.atan2(p.z, p.y) - audiRotorPhase(p.x, 1),
      );
      expect(Math.hypot(p.y, p.z) - radius).toBeGreaterThan(0.0025);
    }
  }
  m.dispose();
});

it("keeps healthy valves clear of the crown and leaves real chamber recesses through 720 degrees", () => {
  const m = new AudiEngineModel(),
    s = audiState();
  let minimum = Infinity;
  for (let step = 0; step <= 720; step++) {
    s.angle = (step * Math.PI) / 180;
    m.update(s, 0);
    for (let c = 0; c < 6; c++) {
      const crown = m.pistons[c].position.y + audiCompressionHeight;
      for (let v = 0; v < 4; v++) {
        const valve = m.valves[c * 4 + v];
        valve.geometry.computeBoundingBox();
        const clearance =
          valve.position.y + valve.geometry.boundingBox!.min.y - crown;
        minimum = Math.min(minimum, clearance);
        expect(clearance).toBeGreaterThan(0.006);
      }
    }
  }
  expect(minimum).toBeLessThan(0.065);
  for (let bank = 0; bank < 2; bank++) {
    const head = m.group.getObjectByName(
      `EA837 cylinder head bank ${bank + 1}`,
    ) as T.Mesh;
    const mesh = new T.Mesh(head.geometry, new T.MeshBasicMaterial());
    mesh.updateMatrixWorld(true);
    for (let c = 0; c < 3; c++)
      for (const radius of [0, 0.278]) {
        const ray = new T.Raycaster(
          new T.Vector3(audiLocalX(c) + radius, audiDeck - 0.02, 0),
          new T.Vector3(0, 1, 0),
        );
        const hit = ray.intersectObject(mesh)[0];
        expect(hit).toBeDefined();
        expect(hit.point.y - audiDeck).toBeGreaterThan(0.007);
      }
    mesh.material.dispose();
  }
  m.dispose();
});

it("bounds the assembled unit and keeps intake routes clear of the cam covers", () => {
  const m = new AudiEngineModel();
  m.group.updateMatrixWorld(true);
  const bounds = new T.Box3();
  m.group.traverseVisible((o) => {
    if (o instanceof T.Mesh && !(o instanceof T.InstancedMesh))
      bounds.union(new T.Box3().setFromObject(o));
  });
  const size = bounds.getSize(new T.Vector3());
  expect(size.x).toBeLessThan(9);
  expect(size.y).toBeLessThan(4);
  expect(size.z).toBeLessThan(5);
  for (let i = 0; i < 6; i++) {
    const route = m.group.getObjectByName(
      `EA837 charge outlet cylinder ${i + 1}`,
    ) as T.Mesh<T.TubeGeometry>;
    const cover = m.group.getObjectByName(
      `EA837 cast valve cover bank ${i < 3 ? 1 : 2}`,
    ) as T.Mesh;
    cover.geometry.computeBoundingBox();
    const box = cover.geometry.boundingBox!.clone().expandByScalar(0.094);
    for (let j = 0; j <= 80; j++) {
      const p = cover.worldToLocal(
        route.localToWorld(route.geometry.parameters.path.getPointAt(j / 80)),
      );
      expect(
        box.containsPoint(p),
        `outlet${i + 1} crosses cam cover at ${j}`,
      ).toBe(false);
    }
  }
  m.dispose();
});

it("tags every hammer surface with a supported target and keeps low exhaust above the stand", () => {
  const m = new AudiEngineModel();
  for (const zone of m.zones) {
    const target = zone.mesh.userData.impactTarget;
    if (target)
      expect(target in impactNames, `${zone.mesh.name}: ${target}`).toBe(true);
  }
  const pipe = m.group.getObjectByName(
    "EA837 bank 2 exhaust collector",
  ) as T.Mesh<T.TubeGeometry>;
  for (let j = 0; j <= 160; j++)
    expect(
      pipe.geometry.parameters.path.getPointAt(j / 160).y - 0.104,
    ).toBeGreaterThan(0.253);
  m.dispose();
});

it("keeps unselected castings neutral and detaches the belt while the charger is exploded", () => {
  const m = new AudiEngineModel(),
    s = audiState();
  m.update(s, 0);
  expect(
    m.zones
      .filter((z) => z.cylinder === -1)
      .every(
        (z) =>
          (z.mesh.material as T.MeshStandardMaterial).emissive.getHex() === 0,
      ),
  ).toBe(true);
  const belt = m.group.getObjectByName(
    "EA837 separate permanent supercharger drive belt",
  )!;
  expect(belt.visible).toBe(true);
  m.setExploded(true);
  for (let i = 0; i < 20; i++) m.update(s, 0.1);
  expect(m.supercharger.parent).toBe(m.cover);
  expect(belt.visible).toBe(false);
  m.setExploded(false);
  for (let i = 0; i < 20; i++) m.update(s, 0.1);
  expect(belt.visible).toBe(true);
  m.dispose();
});
