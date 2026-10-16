import { expect, it } from "vitest";
import * as T from "three";
import { S85EngineModel } from "../src/graphics/s85-engine-model";
import { s85AirCollectorGeometry } from "../src/graphics/s85-reference-shapes";

it("gives each collector side triangle physical, non-degenerate UVs", () => {
  const g = s85AirCollectorGeometry(),
    uv = g.attributes.uv,
    index = g.index!;
  const firstSideTriangle = 32 * 16 * 12;
  for (let i = firstSideTriangle; i < index.count; i += 3) {
    const a = index.getX(i),
      b = index.getX(i + 1),
      c = index.getX(i + 2);
    const area =
      (uv.getX(b) - uv.getX(a)) * (uv.getY(c) - uv.getY(a)) -
      (uv.getY(b) - uv.getY(a)) * (uv.getX(c) - uv.getX(a));
    expect(
      Math.abs(area),
      `side triangle ${i / 3} needs a valid tangent basis`,
    ).toBeGreaterThan(1e-7);
  }
  g.dispose();
});

it("keeps the ten intake runners in the valley clear of the cast aluminum covers", () => {
  const model = new S85EngineModel();
  model.group.updateMatrixWorld(true);
  for (let i = 0; i < 10; i++) {
    const runner = model.group.getObjectByName(
      `S85 tuned intake runner ${i + 1}`,
    ) as T.Mesh<T.TubeGeometry>;
    const cover = model.group.getObjectByName(
      `S85 cast aluminum cam cover bank ${i < 5 ? 1 : 2}`,
    ) as T.Mesh;
    cover.geometry.computeBoundingBox();
    const bounds = cover.geometry.boundingBox!.clone().expandByScalar(0.105);
    const end = runner.localToWorld(
      runner.geometry.parameters.path.getPoint(1),
    );
    cover.parent!.worldToLocal(end);
    expect(
      end.z * (i < 5 ? 1 : -1),
      "intake port must join the inboard head face",
    ).toBeLessThan(-0.42);
    for (let k = 0; k <= 100; k++) {
      const p = runner.localToWorld(
        runner.geometry.parameters.path.getPoint(k / 100),
      );
      cover.worldToLocal(p);
      expect(
        bounds.containsPoint(p),
        `runner ${i + 1} touches cam cover at ${k}%`,
      ).toBe(false);
    }
  }
  model.dispose();
});

it("locates the oil filler outside the intake shell rather than through it", () => {
  const model = new S85EngineModel();
  model.group.updateMatrixWorld(true);
  const filler = model.group.getObjectByName("S85 oil filler cap")!;
  const plenum = model.group.getObjectByName(
    "S85 bank 1 intake air collector",
  )!;
  expect(
    new T.Box3()
      .setFromObject(filler)
      .intersectsBox(new T.Box3().setFromObject(plenum)),
  ).toBe(false);
  model.dispose();
});

it("supports the alternator and pump pulleys with aligned drive shafts", () => {
  const model = new S85EngineModel();
  for (const name of [
    "S85 alternator drive shaft",
    "S85 coolant pump drive shaft",
  ])
    expect(model.group.getObjectByName(name)).toBeDefined();
  const pump = model.group.getObjectByName("S85 coolant pump housing")!;
  expect(pump.position.y).toBeCloseTo(1.63);
  model.dispose();
});

it("keeps decorative exterior detail hidden in the internal inspection", () => {
  const model = new S85EngineModel();
  const details = model.zones.filter((z) =>
    z.mesh.name.startsWith("S85 detail "),
  );
  expect(details.length).toBeGreaterThan(0);
  model.setView("X-Ray");
  expect(details.every((z) => !z.mesh.visible)).toBe(true);
  model.dispose();
});

it("keeps all five exhaust primaries separate until their welded merge shell", () => {
  const model = new S85EngineModel();
  model.group.updateMatrixWorld(true);
  for (let bank = 0; bank < 2; bank++) {
    const radii: number[] = [];
    const paths = Array.from({ length: 5 }, (_, c) => {
      const pipe = model.group.getObjectByName(
        `S85 bank ${bank + 1} primary header cylinder ${bank * 5 + c + 1}`,
      ) as T.Mesh<T.TubeGeometry>;
      radii.push(pipe.geometry.parameters.radius);
      const head = model.group.getObjectByName(
        `S85 cylinder head bank ${bank + 1}`,
      )!;
      const port = head.parent!.worldToLocal(
        pipe.localToWorld(pipe.geometry.parameters.path.getPoint(0)),
      );
      expect(port.z * (bank ? -1 : 1)).toBeCloseTo(0.46);
      return Array.from({ length: 121 }, (_, j) =>
        pipe.geometry.parameters.path.getPointAt(j / 120),
      ).filter((p) => p.x < 2.43);
    });
    for (let a = 0; a < 5; a++)
      for (let c = a + 1; c < 5; c++) {
        let distance = Infinity;
        for (const p of paths[a])
          for (const q of paths[c])
            distance = Math.min(distance, p.distanceTo(q));
        expect(
          distance,
          `bank ${bank + 1} primary ${a + 1} crosses ${c + 1}`,
        ).toBeGreaterThan(radii[a] + radii[c] + 0.006);
      }
  }
  model.dispose();
});

it("routes the opposite-bank exhaust under the gearbox without piercing its casting", () => {
  const model = new S85EngineModel();
  model.group.updateMatrixWorld(true);
  const pipe = model.group.getObjectByName(
    "S85 bank 2 five-into-one collector",
  ) as T.Mesh<T.TubeGeometry>;
  const obstacles = [
    "Clutch bellhousing",
    "Rounded twin-shaft gearbox casting",
    "Bored gearbox end casting",
  ].map((name) => {
    const mesh = model.group.getObjectByName(name) as T.Mesh,
      pos = mesh.geometry.attributes.position,
      ix = mesh.geometry.index;
    const triangles: T.Triangle[] = [];
    for (let i = 0; i < (ix?.count ?? pos.count); i += 3)
      triangles.push(
        new T.Triangle(
          ...([0, 1, 2].map((k) =>
            new T.Vector3()
              .fromBufferAttribute(pos, ix ? ix.getX(i + k) : i + k)
              .applyMatrix4(mesh.matrixWorld),
          ) as [T.Vector3, T.Vector3, T.Vector3]),
        ),
      );
    return { name, box: new T.Box3().setFromObject(mesh), triangles };
  });
  const nearest = new T.Vector3();
  for (let j = 0; j <= 160; j++) {
    const p = pipe.geometry.parameters.path.getPointAt(j / 160);
    // The test stand is at y=.25; its top is a real lower constraint.
    expect(p.y - 0.104).toBeGreaterThan(0.253);
    for (const o of obstacles) {
      if (o.box.distanceToPoint(p) > 0.12) continue;
      let distance = Infinity;
      for (const triangle of o.triangles)
        distance = Math.min(
          distance,
          triangle.closestPointToPoint(p, nearest).distanceTo(p),
        );
      expect(
        distance,
        `bank 2 exhaust through ${o.name} at ${p.toArray()}`,
      ).toBeGreaterThan(0.104 + 0.005);
    }
  }
  model.dispose();
});
