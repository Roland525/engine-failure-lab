import { expect, it } from "vitest";
import * as T from "three";
import { EngineModel } from "../src/graphics/engine-model";
import { hammerOrientation } from "../src/graphics/impact-feedback";

it("the hammer face meets the hit along the head axis from any surface orientation", () => {
  for (const normal of [
    new T.Vector3(1, 0, 0),
    new T.Vector3(0, 1, 0),
    new T.Vector3(0, 0, 1),
    new T.Vector3(-0.3, 0.7, 0.2).normalize(),
  ]) {
    const contact = new T.Vector3(2, 3, 4);
    const rotation = hammerOrientation(normal, normal.clone());
    const face = new T.Vector3(-0.15, 0, 0)
      .applyQuaternion(rotation)
      .add(contact)
      .addScaledVector(normal, 0.15);
    expect(face.distanceTo(contact)).toBeLessThan(1e-8);
    expect(rotation.length()).toBeCloseTo(1, 8);
  }
});

const triangles = (mesh: T.Mesh) => {
  const p = mesh.geometry.getAttribute("position"),
    ix = mesh.geometry.index;
  const result: T.Triangle[] = [];
  for (let i = 0; i < (ix?.count ?? p.count); i += 3) {
    result.push(
      new T.Triangle(
        ...([0, 1, 2].map((k) =>
          new T.Vector3()
            .fromBufferAttribute(p, ix ? ix.getX(i + k) : i + k)
            .applyMatrix4(mesh.matrixWorld),
        ) as [T.Vector3, T.Vector3, T.Vector3]),
      ),
    );
  }
  return result;
};

it("large external air and exhaust routes clear the engine, radiator and accessory solids", () => {
  const m = new EngineModel();
  m.group.updateMatrixWorld(true);
  const obstacles = m.zones
    .filter((z) =>
      /Water-jacket block casting|Cylinder head casting|Ribbed valve cover|Wet sump oil pan|Closed starter motor housing|12V starter battery|Aluminum radiator|Air filter housing|Gearbox.*housing|Bellhousing/.test(
        z.mesh.name,
      ),
    )
    .map((z) => ({
      name: z.mesh.name,
      box: new T.Box3().setFromObject(z.mesh),
      triangles: triangles(z.mesh),
    }));
  const nearest = new T.Vector3(),
    point = new T.Vector3();
  for (const name of [
    "Filtered air to compressor inlet",
    "Compressor outlet to intercooler",
    "Intercooler outlet to throttle",
    "Turbo downpipe",
    "Silencer to open tailpipe",
  ]) {
    const pipe = m.group.getObjectByName(name) as T.Mesh<T.TubeGeometry>;
    const { path, radius } = pipe.geometry.parameters;
    for (let i = 4; i < 77; i++) {
      point.copy(path.getPointAt(i / 80)).applyMatrix4(pipe.matrixWorld);
      for (const solid of obstacles) {
        if (
          solid.name === pipe.userData.connection?.from.component ||
          solid.name === pipe.userData.connection?.to.component
        )
          continue;
        if (solid.box.distanceToPoint(point) > radius + 0.01) continue;
        let clearance = Infinity;
        for (const triangle of solid.triangles)
          clearance = Math.min(
            clearance,
            triangle.closestPointToPoint(point, nearest).distanceTo(point),
          );
        expect(
          clearance,
          `${name} through ${solid.name} at ${point.toArray()}`,
        ).toBeGreaterThan(radius + 0.004);
      }
    }
  }
  m.impacts.dispose();
});

it("the valve cover identification rails stand above the cast crown", () => {
  const m = new EngineModel();
  m.group.updateMatrixWorld(true);
  const cover = m.group.getObjectByName("Ribbed valve cover") as T.Mesh;
  for (const z of m.zones.filter((z) =>
    /Painted cam-cover identification rail|Cam cover specification plate/.test(
      z.mesh.name,
    ),
  )) {
    const bounds = new T.Box3().setFromObject(z.mesh);
    const hit = new T.Raycaster(
      new T.Vector3(z.mesh.position.x, 4, z.mesh.position.z),
      new T.Vector3(0, -1, 0),
    ).intersectObject(cover)[0];
    expect(bounds.min.y).toBeGreaterThan(hit.point.y + 0.001);
  }
  m.impacts.dispose();
});
