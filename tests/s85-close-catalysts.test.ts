import { expect, it } from "vitest";
import * as T from "three";
import { S85EngineModel } from "../src/graphics/s85-engine-model";

it.each([1, 2])(
  "routes bank %i through a seated expanded catalyst without a parallel pipe inside the can",
  (bank) => {
    const model = new S85EngineModel();
    const cat = model.group.getObjectByName(
      `S85 near-engine catalyst bank ${bank}`,
    ) as T.Mesh;
    expect(cat, "near-engine catalyst missing").toBeDefined();
    model.group.updateMatrixWorld(true);
    const probeMaterial = new T.MeshBasicMaterial({ side: T.DoubleSide });
    const probe = new T.Mesh(cat.geometry, probeMaterial);
    probe.updateMatrixWorld(true);
    const hit = new T.Raycaster(
      new T.Vector3(0, 0.43, 0),
      new T.Vector3(1, 0, 0),
    ).intersectObject(probe)[0];
    expect(hit).toBeDefined();
    expect(hit.point.x).toBeGreaterThan(0.19);
    const pipe = model.group.getObjectByName(
      `S85 bank ${bank} five-into-one collector`,
    ) as T.Mesh;
    const internalProbe = new T.Mesh(pipe.geometry, probeMaterial);
    internalProbe.updateMatrixWorld(true);
    const origin = cat.localToWorld(new T.Vector3(0, 0.43, 0));
    const direction = new T.Vector3(1, 0, 0).transformDirection(
      cat.matrixWorld,
    );
    expect(
      new T.Raycaster(origin, direction, 0, 0.19).intersectObject(
        internalProbe,
      ),
    ).toHaveLength(0);
    const entry = cat.localToWorld(new T.Vector3(0, 0.04, 0));
    expect(entry.distanceTo(new T.Vector3(...cat.userData.inlet))).toBeLessThan(
      1e-6,
    );
    const box = new T.Box3().setFromObject(cat);
    expect(box.min.y).toBeGreaterThan(0.253);
    probeMaterial.dispose();
    model.dispose();
  },
);

it("seats all four lambda probes and both early EGT probes through real neck openings", () => {
  const model = new S85EngineModel();
  const material = new T.MeshBasicMaterial({ side: T.DoubleSide });
  for (const bank of [1, 2]) {
    const cat = model.group.getObjectByName(
      `S85 near-engine catalyst bank ${bank}`,
    ) as T.Mesh;
    expect(cat).toBeDefined();
    const probe = new T.Mesh(cat.geometry, material);
    probe.updateMatrixWorld(true);
    for (const [role, u, theta] of [
      ["pre", 0.095, 0],
      ["post", 0.785, 0],
      ["EGT", 0.095, Math.PI / 2],
    ] as const) {
      const sensor = model.group.getObjectByName(
        `S85 ${role} sensor bank ${bank}`,
      ) as T.Mesh;
      expect(sensor).toBeDefined();
      const angle = role === "EGT" && bank === 2 ? -theta : theta;
      const radial = new T.Vector3(Math.cos(angle), 0, Math.sin(angle));
      expect(
        new T.Raycaster(
          new T.Vector3(0, u, 0),
          radial,
          0,
          0.14,
        ).intersectObject(probe),
      ).toHaveLength(0);
      const tip = sensor.geometry.attributes.position;
      expect(tip.count).toBeGreaterThan(20);
      expect(cat.parent).toBe(sensor.parent);
    }
    expect(
      new T.Raycaster(
        new T.Vector3(0, 0.095, 0),
        new T.Vector3(-1, 0, 0),
        0,
        0.14,
      ).intersectObject(probe).length,
    ).toBeGreaterThan(0);
  }
  material.dispose();
  model.dispose();
});

it("retains the foil pack against the actual inner can wall at both ends", () => {
  const model = new S85EngineModel();
  const material = new T.MeshBasicMaterial({ side: T.DoubleSide });
  for (const bank of [1, 2]) {
    const source = model.group.getObjectByName(
      `S85 catalyst foil channels bank ${bank}`,
    ) as T.Mesh;
    const probe = new T.Mesh(source.geometry, material);
    probe.updateMatrixWorld(true);
    for (const u of [0.312, 0.558]) {
      const hit = new T.Raycaster(
        new T.Vector3(0.24, u, 0),
        new T.Vector3(-1, 0, 0),
      ).intersectObject(probe)[0];
      expect(hit).toBeDefined();
      expect(hit.point.x).toBeCloseTo(0.202, 5);
    }
  }
  material.dispose();
  model.dispose();
});

it("keeps both expanded cans outside the actual bellhousing and gearbox surfaces", () => {
  const model = new S85EngineModel();
  model.group.updateMatrixWorld(true);
  const solids = [
    "Clutch bellhousing",
    "Rounded twin-shaft gearbox casting",
    "Bored gearbox end casting",
  ].map((name) =>
    new T.Box3().setFromObject(model.group.getObjectByName(name)!),
  );
  for (const bank of [1, 2]) {
    const cat = model.group.getObjectByName(
      `S85 near-engine catalyst bank ${bank}`,
    ) as T.Mesh;
    const pos = cat.geometry.attributes.position;
    let clearance = Infinity;
    for (let i = 0; i < pos.count; i++) {
      const p = cat.localToWorld(new T.Vector3().fromBufferAttribute(pos, i));
      for (const box of solids)
        clearance = Math.min(clearance, box.distanceToPoint(p));
    }
    // Separation from bounding volumes is stronger than triangle distance
    // here: the complete expanded shell stays outside every gearbox envelope.
    expect(clearance).toBeGreaterThan(0.02);
  }
  model.dispose();
});

it("routes all six probe leads outside castings and hot exhaust surfaces", () => {
  const model = new S85EngineModel();
  model.group.updateMatrixWorld(true);
  const solids = model.zones
    .filter((z) =>
      /S85 (bored bank .*water jacket|cylinder head bank|cast aluminum cam cover|near-engine catalyst|vented catalyst shield|bank .*tapered five-primary merge housing)|Clutch bellhousing|Rounded twin-shaft gearbox casting/.test(
        z.mesh.name,
      ),
    )
    .map((z) => {
      const m = z.mesh,
        p = m.geometry.attributes.position,
        ix = m.geometry.index;
      const triangles: T.Triangle[] = [];
      for (let i = 0; i < (ix?.count ?? p.count); i += 3) {
        const t = new T.Triangle(
          ...([0, 1, 2].map((k) =>
            m.localToWorld(
              new T.Vector3().fromBufferAttribute(
                p,
                ix ? ix.getX(i + k) : i + k,
              ),
            ),
          ) as [T.Vector3, T.Vector3, T.Vector3]),
        );
        if (t.getArea() > 1e-12) triangles.push(t);
      }
      return { name: m.name, box: new T.Box3().setFromObject(m), triangles };
    });
  const closest = new T.Vector3();
  let minimum = Infinity,
    reason = "";
  const wires = model.zones.filter((z) =>
    /S85 (pre|post|EGT) probe lead bank/.test(z.mesh.name),
  );
  expect(wires).toHaveLength(6);
  for (const z of wires) {
    const m = z.mesh as T.Mesh<T.TubeGeometry>,
      r = m.geometry.parameters.radius;
    for (let j = 0; j <= 100; j++) {
      const p = m.localToWorld(m.geometry.parameters.path.getPointAt(j / 100));
      for (const solid of solids) {
        if (solid.box.distanceToPoint(p) > 0.025) continue;
        for (const t of solid.triangles) {
          const d = t.closestPointToPoint(p, closest).distanceTo(p) - r;
          if (d < minimum) {
            minimum = d;
            reason = `${m.name} against ${solid.name} at ${p.toArray()}`;
          }
        }
      }
    }
  }
  expect(minimum, reason).toBeGreaterThan(0.003);
  model.dispose();
});

it.each([1, 2])(
  "keeps the bank %i outlet bore from folding on its new return bends",
  (bank) => {
    const model = new S85EngineModel();
    const pipe = model.group.getObjectByName(
      `S85 bank ${bank} five-into-one collector`,
    ) as T.Mesh<T.TubeGeometry>;
    const p = pipe.geometry.parameters.path.getSpacedPoints(3000);
    let minimum = Infinity;
    for (let i = 1; i < p.length - 1; i++) {
      const a = p[i].clone().sub(p[i - 1]),
        b = p[i + 1].clone().sub(p[i]),
        c = p[i + 1].clone().sub(p[i - 1]);
      minimum = Math.min(
        minimum,
        (a.length() * b.length() * c.length()) / (2 * a.cross(b).length()),
      );
    }
    expect(minimum).toBeGreaterThan(0.12);
    model.dispose();
  },
);

it("seats each threaded boss saddle against the curved neck instead of a floating flat base", () => {
  const model = new S85EngineModel(),
    material = new T.MeshBasicMaterial({ side: T.DoubleSide });
  for (const bank of [1, 2]) {
    const cat = model.group.getObjectByName(
      `S85 near-engine catalyst bank ${bank}`,
    ) as T.Mesh;
    const source = model.group.getObjectByName(
      `S85 pre sensor bank ${bank}`,
    ) as T.Mesh;
    const canProbe = new T.Mesh(cat.geometry, material),
      sensorProbe = new T.Mesh(source.geometry, material);
    sensorProbe.position.copy(source.position);
    sensorProbe.quaternion.copy(source.quaternion);
    canProbe.updateMatrixWorld(true);
    sensorProbe.updateMatrixWorld(true);
    const ray = new T.Raycaster(
      new T.Vector3(0, 0.095, 0.045),
      new T.Vector3(1, 0, 0),
    );
    const shell = ray.intersectObject(canProbe).at(-1)!.point.x;
    const boss = ray.intersectObject(sensorProbe)[0].point.x;
    expect(Math.abs(shell - boss)).toBeLessThan(0.0016);
  }
  material.dispose();
  model.dispose();
});

it("keeps the foil internals opaque and visible when X-Ray removes the outer cans", () => {
  const model = new S85EngineModel();
  model.setView("X-Ray");
  for (const bank of [1, 2]) {
    const foil = model.group.getObjectByName(
      `S85 catalyst foil channels bank ${bank}`,
    ) as T.Mesh;
    expect(foil.visible).toBe(true);
    expect((foil.material as T.MeshStandardMaterial).opacity).toBe(1);
    expect(
      model.group.getObjectByName(`S85 near-engine catalyst bank ${bank}`)!
        .visible,
    ).toBe(false);
  }
  model.dispose();
});
