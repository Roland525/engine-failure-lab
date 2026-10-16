import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { surfaceTextures, type Finish } from "./surface-textures";
import { physicalSurfaceUV } from "./surface-uv";
import { hollowExhaustGeometry } from "./exhaust-geometry";
export type { Finish } from "./surface-textures";

export type ZoneName =
  | "head"
  | "block"
  | "oil"
  | "turbo"
  | "exhaust"
  | "piston"
  | "rod"
  | "bearing"
  | "valve"
  | "coolant"
  | "other";
export interface Zone {
  mesh: T.Mesh;
  zone: ZoneName;
  cylinder: number;
  base: T.Color;
  shell: boolean;
  detail: boolean;
  metalness: number;
  roughness: number;
  castsShadow: boolean;
}
export type Point = [number, number, number];
const finishes: Record<Finish, [number, number]> = {
  cast: [0.8, 0.55],
  machined: [0.96, 0.27],
  steel: [0.9, 0.4],
  rubber: [0, 0.94],
  plastic: [0, 0.61],
  bronze: [0.9, 0.38],
  painted: [0.06, 0.42],
};

function finishResponse(finish: Finish, zone: ZoneName): [number, number] {
  // The cast iron exhaust is oxidised and porous; aluminium castings retain
  // broader metallic highlights. Keep the distinction through diagnostics.
  return finish === "cast" && zone === "exhaust"
    ? [0.63, 0.72]
    : finishes[finish];
}

/** One geometry per shape and one material per diagnostic zone/finish. */
export class AssemblyBuilder {
  readonly zones: Zone[] = [];
  private geometries = new Map<string, T.BufferGeometry>();
  private materials = new Map<string, T.MeshStandardMaterial>();
  constructor(readonly root: T.Group) {}
  geometry(key: string, make: () => T.BufferGeometry) {
    let g = this.geometries.get(key);
    if (!g) {
      g = make();
      // Hand-built castings (the turbo scrolls) need UVs just like the stock primitives.
      // Project along the two widest axes without duplicating vertices or triangles.
      if (!g.getAttribute("uv")) {
        g.computeBoundingBox();
        const bounds = g.boundingBox!;
        const extent = bounds.getSize(new T.Vector3());
        const axes: Array<"x" | "y" | "z"> = ["x", "y", "z"];
        axes.sort((a, b) => extent[b] - extent[a]);
        const positions = g.getAttribute("position");
        const uv = new Float32Array(positions.count * 2);
        const point = new T.Vector3();
        for (let i = 0; i < positions.count; i++) {
          point.fromBufferAttribute(positions, i);
          uv[i * 2] =
            (point[axes[0]] - bounds.min[axes[0]]) /
            Math.max(extent[axes[0]], 1e-6);
          uv[i * 2 + 1] =
            (point[axes[1]] - bounds.min[axes[1]]) /
            Math.max(extent[axes[1]], 1e-6);
        }
        g.setAttribute("uv", new T.BufferAttribute(uv, 2));
      }
      physicalSurfaceUV(g);
      this.geometries.set(key, g);
    }
    return g;
  }
  material(
    color: number,
    zone: ZoneName,
    finish: Finish,
    cylinder: number,
    shell: boolean,
    detail: boolean,
  ) {
    const key = [color, zone, finish, cylinder, shell, detail].join(":");
    let m = this.materials.get(key);
    if (!m) {
      const [metalness, roughness] = finishResponse(finish, zone);
      const surface = surfaceTextures(finish);
      const normalStrength =
        surface.normalStrength * (finish === "machined" ? 0.35 : 1);
      const parameters: T.MeshStandardMaterialParameters = {
        color,
        metalness,
        roughness,
        envMapIntensity: finish === "machined" ? 1.15 : 0.9,
        map: surface.colorMap,
        normalMap: surface.normalMap,
        normalScale: new T.Vector2(normalStrength, normalStrength),
        roughnessMap: surface.roughnessMap,
      };
      m =
        finish === "painted"
          ? new T.MeshPhysicalMaterial({
              ...parameters,
              clearcoat: 0.32,
              clearcoatRoughness: 0.32,
            })
          : new T.MeshStandardMaterial(parameters);
      if (m instanceof T.MeshPhysicalMaterial)
        m.userData.baseClearcoat = m.clearcoat;
      this.materials.set(key, m);
      m.userData.finish = finish;
    }
    return m;
  }
  mesh(
    geometry: T.BufferGeometry,
    pos: Point,
    color: number,
    zone: ZoneName = "other",
    parent: T.Object3D = this.root,
    finish: Finish = "steel",
    shell = false,
    cylinder = -1,
    detail = true,
  ) {
    const mesh = new T.Mesh(
      geometry,
      this.material(color, zone, finish, cylinder, shell, detail),
    );
    if (geometry.hasAttribute("color")) {
      mesh.material=mesh.material.clone();
      mesh.material.vertexColors=true;
    }
    mesh.position.set(...pos);
    mesh.castShadow = !detail;
    mesh.receiveShadow = true;
    mesh.userData.cylinder = cylinder;
    mesh.userData.zone = zone;
    mesh.userData.impactMaterial =
      finish === "plastic" || finish === "rubber"
        ? "plastic"
        : zone === "oil" || zone === "coolant"
          ? "thin"
          : finish === "cast"
            ? "cast"
            : "steel";
    mesh.userData.impactThickness =
      mesh.userData.impactMaterial === "thin"
        ? 1.2
        : mesh.userData.impactMaterial === "plastic"
          ? 3
          : 5;
    parent.add(mesh);
    const [metalness, roughness] = finishResponse(finish, zone);
    this.zones.push({
      mesh,
      zone,
      cylinder,
      base: new T.Color(color),
      shell,
      detail,
      metalness,
      roughness,
      castsShadow: mesh.castShadow,
    });
    return mesh;
  }
  box(
    size: Point,
    pos: Point,
    color: number,
    zone: ZoneName = "other",
    parent: T.Object3D = this.root,
    finish: Finish = "cast",
    shell = false,
    cylinder = -1,
    radius = 0.03,
    detail = true,
  ) {
    const g = this.geometry(`box:${size}:${radius}`, () =>
      radius > 0
        ? new RoundedBoxGeometry(
            ...size,
            2,
            Math.min(radius, ...size.map((v) => v / 3)),
          )
        : new T.BoxGeometry(...size),
    );
    return this.mesh(
      g,
      pos,
      color,
      zone,
      parent,
      finish,
      shell,
      cylinder,
      detail,
    );
  }
  cylinder(
    radius: number,
    height: number,
    pos: Point,
    color: number,
    zone: ZoneName = "other",
    parent: T.Object3D = this.root,
    finish: Finish = "steel",
    shell = false,
    index = -1,
    bottom = radius,
    segments = 32,
  ) {
    return this.mesh(
      this.geometry(
        `cyl:${radius}:${bottom}:${height}:${segments}`,
        () => new T.CylinderGeometry(radius, bottom, height, segments),
      ),
      pos,
      color,
      zone,
      parent,
      finish,
      shell,
      index,
    );
  }
  ring(
    radius: number,
    tube: number,
    pos: Point,
    color: number,
    zone: ZoneName = "other",
    parent: T.Object3D = this.root,
    finish: Finish = "steel",
    shell = false,
    index = -1,
  ) {
    return this.mesh(
      this.geometry(
        `ring:${radius}:${tube}`,
        () => new T.TorusGeometry(radius, tube, 8, 48),
      ),
      pos,
      color,
      zone,
      parent,
      finish,
      shell,
      index,
    );
  }
  pipe(
    points: Point[],
    radius: number,
    color: number,
    zone: ZoneName = "other",
    parent: T.Object3D = this.root,
    finish: Finish = "rubber",
    shell = true,
    index = -1,
  ) {
    const curve = new T.CatmullRomCurve3(
      points.map((p) => new T.Vector3(...p)),
    );
    const geometry = zone === "exhaust"
      ? hollowExhaustGeometry(curve, radius)
      : new T.TubeGeometry(curve, 72, radius, 24, false);
    const uv = geometry.getAttribute("uv");
    for (let i = 0; i < uv.count; i++)
      uv.setXY(
        i,
        uv.getX(i) * curve.getLength(),
        uv.getY(i) * Math.PI * 2 * radius,
      );
    return this.mesh(
      geometry,
      [0, 0, 0],
      color,
      zone,
      parent,
      finish,
      shell,
      index,
    );
  }
  /** Repeated bolt heads cost a single draw call per mechanical assembly. */
  bolts(
    points: Point[],
    parent: T.Object3D = this.root,
    zone: ZoneName = "other",
    shell = true,
    rotation: Point = [0, 0, 0],
    radius = 0.042,
  ) {
    const g = this.geometry(
      `bolt:${radius}`,
      () => new T.CylinderGeometry(radius, radius, 0.045, 6),
    );
    const material = this.material(0xb4bdc0, zone, "machined", -1, shell, true);
    const mesh = new T.InstancedMesh(g, material, points.length);
    const dummy = new T.Object3D();
    dummy.rotation.set(...rotation);
    points.forEach((p, i) => {
      dummy.position.set(...p);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.receiveShadow = true;
    mesh.userData.zone = zone;
    parent.add(mesh);
    this.zones.push({
      mesh,
      zone,
      cylinder: -1,
      base: new T.Color(0xb4bdc0),
      shell,
      detail: true,
      metalness: finishes.machined[0],
      roughness: finishes.machined[1],
      castsShadow: false,
    });
    return mesh;
  }
}
