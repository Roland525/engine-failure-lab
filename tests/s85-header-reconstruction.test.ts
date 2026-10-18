import { expect, it } from "vitest";
import * as T from "three";
import { S85EngineModel } from "../src/graphics/s85-engine-model";

it("uses return bends in the rear primary rather than a short straight drop into long parallel lanes", () => {
  const model = new S85EngineModel();
  for (let bank = 0; bank < 2; bank++) {
    const pipe = model.group.getObjectByName(
      `S85 bank ${bank + 1} primary header cylinder ${bank * 5 + 5}`,
    ) as T.Mesh<T.TubeGeometry>;
    const path = pipe.geometry.parameters.path;
    const inlet = path.getPoint(0);
    const points = path.getPoints(250);
    // Original manifold7836402 folds the rear runner back toward the front
    // before the bundled merge. Merely dropping rearwards misses that form.
    expect(Math.min(...points.map((p) => p.x))).toBeLessThan(inlet.x - 0.45);
  }
  model.dispose();
});

it("has open exhaust port flanges with two fastener bores instead of solid plates across the gas path", () => {
  const model = new S85EngineModel();
  const flanges: T.Mesh[] = [];
  model.group.traverse((o) => {
    if (o.name === "S85 exhaust port flange") flanges.push(o as T.Mesh);
  });
  expect(flanges).toHaveLength(10);
  for (const flange of flanges) {
    const isolated = new T.Mesh(
      flange.geometry,
      new T.MeshBasicMaterial({ side: T.DoubleSide }),
    );
    isolated.updateMatrixWorld(true);
    const through = (x: number, y: number) =>
      new T.Raycaster(
        new T.Vector3(x, y, -0.2),
        new T.Vector3(0, 0, 1),
        0,
        0.4,
      ).intersectObject(isolated);
    expect(through(0, 0)).toHaveLength(0);
    expect(through(-0.135, -0.105)).toHaveLength(0);
    expect(through(0.135, 0.105)).toHaveLength(0);
    expect(through(-0.107, -0.105)).not.toHaveLength(0);
    expect(through(0.107, 0.105)).not.toHaveLength(0);
    expect(through(0.14, 0)).not.toHaveLength(0);
    isolated.material.dispose();
  }
  model.dispose();
});

it("keeps the folded primaries outside the actual engine and accessory surfaces after their port seat", () => {
  const model = new S85EngineModel();
  model.group.updateMatrixWorld(true);
  const solids = model.zones
    .filter((z) =>
      /S85 (bored bank .*water jacket|cylinder head bank|cast aluminum cam cover|dual-chamber wet sump|deep skirt bedplate|starter motor housing|starter solenoid|alternator|timing chest bank|coolant pump housing)/.test(
        z.mesh.name,
      ),
    )
    .map((z) => {
      const m = z.mesh,
        p = m.geometry.attributes.position,
        ix = m.geometry.index;
      const triangles: T.Triangle[] = [];
      for (let i = 0; i < (ix?.count ?? p.count); i += 3) {
        const triangle = new T.Triangle(
          ...([0, 1, 2].map((k) =>
            new T.Vector3()
              .fromBufferAttribute(p, ix ? ix.getX(i + k) : i + k)
              .applyMatrix4(m.matrixWorld),
          ) as [T.Vector3, T.Vector3, T.Vector3]),
        );
        // Lathe poles contain zero-area triangles; they have no physical face
        // and Three's closest-point routine divides by zero for that case.
        if (triangle.getArea() > 1e-12) triangles.push(triangle);
      }
      expect(triangles.length, m.name).toBeGreaterThan(0);
      return { name: m.name, box: new T.Box3().setFromObject(m), triangles };
    });
  expect(solids.length).toBeGreaterThan(10);
  const nearest = new T.Vector3();
  for (let i = 0; i < 10; i++) {
    const pipe = model.group.getObjectByName(
      `S85 bank ${i < 5 ? 1 : 2} primary header cylinder ${i + 1}`,
    ) as T.Mesh<T.TubeGeometry>;
    const { path, radius } = pipe.geometry.parameters;
    for (let j = 0; j <= 200; j++) {
      const p = pipe.localToWorld(path.getPointAt(j / 200));
      // Only the deliberate port seat touches its own head. At this arclength
      // the outer tube wall has fully left the casting face.
      if ((j / 200) * path.getLength() < 0.21) continue;
      for (const s of solids) {
        if (s.box.distanceToPoint(p) > radius + 0.01) continue;
        let d = Infinity;
        for (const triangle of s.triangles)
          d = Math.min(
            d,
            triangle.closestPointToPoint(p, nearest).distanceTo(p),
          );
        expect(
          d,
          `${pipe.name} through ${s.name} at ${p.toArray()}`,
        ).toBeGreaterThan(radius + 0.004);
      }
    }
  }
  model.dispose();
});

it("does not fold a primary tube wall through itself at a tight return bend", () => {
  const model = new S85EngineModel();
  for (let i = 0; i < 10; i++) {
    const pipe = model.group.getObjectByName(
      `S85 bank ${i < 5 ? 1 : 2} primary header cylinder ${i + 1}`,
    ) as T.Mesh<T.TubeGeometry>;
    const { path, radius } = pipe.geometry.parameters,
      p = path.getSpacedPoints(1000);
    let minimumBend = Infinity;
    for (let j = 1; j < 1000; j++) {
      const a = p[j].clone().sub(p[j - 1]),
        b = p[j + 1].clone().sub(p[j]),
        c = p[j + 1].clone().sub(p[j - 1]);
      const bendRadius =
        (a.length() * b.length() * c.length()) / (2 * a.cross(b).length());
      minimumBend = Math.min(minimumBend, bendRadius);
    }
    expect(minimumBend, `${pipe.name} collapses the bore`).toBeGreaterThan(
      radius * 1.3,
    );
    const samples = path.getSpacedPoints(400),
      skip = Math.ceil((0.6 / path.getLength()) * 400);
    let minimumSeparation = Infinity;
    for (let a = 0; a < samples.length; a++)
      for (let b = a + skip; b < samples.length; b++) {
        minimumSeparation = Math.min(
          minimumSeparation,
          samples[a].distanceTo(samples[b]),
        );
      }
    expect(minimumSeparation, `${pipe.name} crosses itself`).toBeGreaterThan(
      2 * radius + 0.006,
    );
  }
  model.dispose();
});

it("seats twenty exhaust studs and nuts in the actual flange bores", () => {
  const model = new S85EngineModel();
  model.group.updateMatrixWorld(true);
  const flanges = model.zones.filter(
    (z) => z.mesh.name === "S85 exhaust port flange",
  );
  for (const z of flanges) {
    const outward = z.cylinder < 5 ? 1 : -1;
    const hardware = model.group.getObjectByName(
      `S85 bank ${z.cylinder < 5 ? 1 : 2} exhaust flange studs and nuts`,
    )!;
    const normal = new T.Vector3(0, 0, -outward).transformDirection(
      z.mesh.matrixWorld,
    );
    for (const sign of [-1, 1]) {
      for (const offset of [0, 0.025]) {
        const origin = z.mesh.localToWorld(
          new T.Vector3(sign * 0.135 + offset, sign * 0.105, outward * 0.12),
        );
        const hits = new T.Raycaster(origin, normal, 0, 0.2).intersectObject(
          hardware,
        );
        expect(hits).not.toHaveLength(0);
        const local = z.mesh.worldToLocal(hits[0].point.clone());
        expect(local.z).toBeCloseTo(
          outward * (offset === 0 ? 0.05 : 0.0375),
          5,
        );
      }
    }
  }
  model.dispose();
});

it("enters the reducer axially and keeps the whole tube wall inside its actual inner lip", () => {
  const model = new S85EngineModel();
  model.group.updateMatrixWorld(true);
  for (let bank = 0; bank < 2; bank++) {
    const shell = model.group.getObjectByName(
      `S85 bank ${bank + 1} tapered five-primary merge housing`,
    ) as T.Mesh;
    const isolated = new T.Mesh(
      shell.geometry,
      new T.MeshBasicMaterial({ side: T.DoubleSide }),
    );
    isolated.updateMatrixWorld(true);
    let checked = 0;
    for (let c = 0; c < 5; c++) {
      const pipe = model.group.getObjectByName(
        `S85 bank ${bank + 1} primary header cylinder ${bank * 5 + c + 1}`,
      ) as T.Mesh<T.TubeGeometry>;
      expect(
        pipe.geometry.parameters.path.getTangent(1).dot(new T.Vector3(1, 0, 0)),
      ).toBeGreaterThan(0.9999);
      const vertices = pipe.geometry.attributes.position;
      for (let i = 0; i < vertices.count; i++) {
        const p = shell.worldToLocal(
          pipe.localToWorld(new T.Vector3().fromBufferAttribute(vertices, i)),
        );
        if (p.x < -0.26 || p.x > -0.239) continue;
        const direction = new T.Vector3(0, p.y, p.z),
          r = direction.length();
        const hits = new T.Raycaster(
          new T.Vector3(p.x, 0, 0),
          direction.normalize(),
        ).intersectObject(isolated);
        expect(hits).not.toHaveLength(0);
        expect(
          r,
          `bank${bank + 1} primary${c + 1} pierces reducer inner lip`,
        ).toBeLessThanOrEqual(hits[0].distance + 0.001);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(100);
    isolated.material.dispose();
  }
  model.dispose();
});
