import * as T from "three";
import type { Impact } from "../core/types";
import {
  impactBasis,
  impactComposition,
  impactMaterial,
  impactMouthPoint,
} from "./impact-profile";

type Vertex = { p: T.Vector3; n: T.Vector3; uv: T.Vector2 };
const positionKey = (p: T.Vector3) =>
  p
    .toArray()
    .map((v) => Math.round(v * 1e6))
    .join(",");

/** Geometric connectivity ignores UV/hard-normal splits, but never joins nearby
 * disconnected skins. The selected island is the nearest facing triangle. */
function surfaceIslands(
  geometry: T.BufferGeometry,
  hits: Impact[],
  finPack: boolean,
) {
  const p = geometry.getAttribute("position"),
    n = geometry.getAttribute("normal");
  const count = p.count / 3,
    parent = Array.from({ length: count }, (_, i) => i);
  const find = (i: number): number =>
    parent[i] === i ? i : (parent[i] = find(parent[i]));
  const vertices = new Map<string, number>();
  const v = new T.Vector3();
  for (let i = 0; i < p.count; i++) {
    const triangle = Math.floor(i / 3),
      key = positionKey(v.fromBufferAttribute(p, i));
    const previous = vertices.get(key);
    if (previous === undefined) vertices.set(key, triangle);
    else parent[find(triangle)] = find(previous);
  }
  const islands = parent.map((_, i) => find(i));
  const chosen = hits.map(() => new Set<number>()),
    distance = hits.map(() => Infinity);
  const triangle = new T.Triangle(),
    closest = new T.Vector3(),
    normal = new T.Vector3();
  const frames = hits.map((hit) => ({
    p: new T.Vector3(...hit.point),
    n: new T.Vector3(...hit.normal),
  }));
  for (let i = 0; i < p.count; i += 3) {
    triangle.set(
      new T.Vector3().fromBufferAttribute(p, i),
      new T.Vector3().fromBufferAttribute(p, i + 1),
      new T.Vector3().fromBufferAttribute(p, i + 2),
    );
    normal.fromBufferAttribute(n, i);
    for (let j = 0; j < frames.length; j++) {
      const f = frames[j];
      if (normal.dot(f.n) < 0.15) continue;
      const d = triangle
        .closestPointToPoint(f.p, closest)
        .distanceToSquared(f.p);
      if (finPack) {
        if (d < (hits[j].radius * 1.8) ** 2) chosen[j].add(islands[i / 3]);
      } else if (d < distance[j]) {
        distance[j] = d;
        chosen[j] = new Set([islands[i / 3]]);
      }
    }
  }
  return { islands, chosen };
}

/** Clip a triangle against a convex chipped/tear mouth, retaining its original
 * interpolated UVs and smooth/hard normals. Subtraction produces a real hole. */
export function damageSurface(
  source: T.BufferGeometry,
  hits: Impact[],
  finPack = false,
) {
  const flat = source.index ? source.toNonIndexed() : source.clone();
  if (!flat.getAttribute("normal")) flat.computeVertexNormals();
  const p = flat.getAttribute("position"),
    n = flat.getAttribute("normal"),
    uv = flat.getAttribute("uv");
  const { islands, chosen } = surfaceIslands(flat, hits, finPack);
  const sourceMaterial = new T.MeshBasicMaterial({ side: T.DoubleSide });
  const sourceSurface = new T.Mesh(flat, sourceMaterial),
    lipRay = new T.Raycaster();
  const lipContacts = new Map<string, T.Vector3>();
  // UV/hard-normal seams are several render vertices on one physical point.
  // Their displacement must be shared even when only one adjoining face is hit.
  const facingHits = new Map<string, Set<number>>();
  const sourcePoint = new T.Vector3(),
    sourceNormal = new T.Vector3();
  const hitNormals = hits.map((hit) => new T.Vector3(...hit.normal));
  for (let i = 0; i < p.count; i++) {
    const key = positionKey(sourcePoint.fromBufferAttribute(p, i));
    let facing = facingHits.get(key);
    if (!facing) {
      facing = new Set();
      facingHits.set(key, facing);
    }
    sourceNormal.fromBufferAttribute(n, i);
    for (let j = 0; j < hits.length; j++)
      if (
        chosen[j].has(islands[Math.floor(i / 3)]) &&
        sourceNormal.dot(hitNormals[j]) >= 0.15
      )
        facing.add(j);
  }
  const coherentCompositions = new Map<
    string,
    ReturnType<typeof impactComposition>
  >();
  const coherentCompose = (v: Vertex, island: number) => {
    const facing = facingHits.get(positionKey(v.p));
    const accepted = hits
      .map((_, j) => j)
      .filter(
        (j) =>
          chosen[j].has(island) &&
          (facing ? facing.has(j) : v.n.dot(hitNormals[j]) >= 0.15),
      );
    const key = accepted.join(",");
    let compose = coherentCompositions.get(key);
    if (!compose) {
      compose = impactComposition(accepted.map((j) => hits[j]));
      coherentCompositions.set(key, compose);
    }
    return compose;
  };
  const compositions = new Map<number, ReturnType<typeof impactComposition>>();
  for (const island of new Set(islands))
    compositions.set(
      island,
      impactComposition(hits.filter((_, i) => chosen[i].has(island))),
    );
  const wounds = hits.map((hit) => {
    const { normal, tangent, across } = impactBasis(hit),
      material = impactMaterial(hit);
    const shape: T.Vector2[] = [];
    const rx =
      hit.radius *
      (material === "cast" ? 0.56 : material === "plastic" ? 0.62 : 0.68);
    const ry =
      hit.radius *
      (material === "cast" ? 0.34 : material === "plastic" ? 0.2 : 0.075);
    // Small alternating radius changes give a convex polygon with chipped edges.
    for (let i = 0; i < 10; i++) {
      const angle = (i / 10) * Math.PI * 2,
        scale = 1 + 0.055 * Math.sin(i * 2.1 + hit.id);
      shape.push(
        new T.Vector2(
          Math.cos(angle) * rx * scale,
          Math.sin(angle) * ry * scale,
        ),
      );
    }
    const point = impactMouthPoint(hit);
    // Sheet tearing starts beside the hammer footprint along the drawn-in fold;
    // the contact centre still reads as a bowl rather than a punched casting.
    const signedEdges = shape.map((a, k) => {
      const b = shape[(k + 1) % shape.length];
      return (v: Vertex) => {
        const d = v.p.clone().sub(point),
          x = d.dot(tangent),
          y = d.dot(across);
        return (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x);
      };
    });
    return {
      hit,
      normal,
      tangent,
      across,
      shape,
      point,
      signedEdges,
      // Millimetres -> model units; the assembled engine is about six times metre scale.
      thickness: Math.min(
        hit.radius * 0.5,
        (hit.thickness ??
          (material === "thin" ? 1.2 : material === "plastic" ? 3 : 5)) * 0.006,
      ),
    };
  });
  const positions: number[] = [],
    normals: number[] = [],
    uvs: number[] = [],
    walls: number[] = [],
    lips: number[] = [];
  const geometry = new T.BufferGeometry();
  const displacedVertices = new Map<string, { p: T.Vector3; n: T.Vector3 }>();
  const read = (i: number): Vertex => ({
    p: new T.Vector3().fromBufferAttribute(p, i),
    n: new T.Vector3().fromBufferAttribute(n, i),
    uv: uv ? new T.Vector2(uv.getX(i), uv.getY(i)) : new T.Vector2(),
  });
  const interpolate = (a: Vertex, b: Vertex, t: number): Vertex => ({
    p: a.p.clone().lerp(b.p, t),
    n: a.n.clone().lerp(b.n, t).normalize(),
    uv: a.uv.clone().lerp(b.uv, t),
  });
  const composeNormal = (
    v: Vertex,
    compose: ReturnType<typeof impactComposition>,
  ) => {
    // A distant vertex keeps its authored normal. Numerical derivatives over
    // every face dominated the cost of a local dent on large castings.
    if (
      !hits.some(
        (hit) =>
          v.p.distanceToSquared(new T.Vector3(...hit.point)) <
          (hit.radius * 2.4 + 0.001) ** 2,
      )
    )
      return v.n.clone();
    const tangent = new T.Vector3(
      Math.abs(v.n.y) < 0.9 ? 0 : 1,
      Math.abs(v.n.y) < 0.9 ? 1 : 0,
      0,
    )
      .cross(v.n)
      .normalize();
    const across = v.n.clone().cross(tangent),
      epsilon = 0.0002;
    const a = compose(v.p.clone().addScaledVector(tangent, epsilon)).sub(
      compose(v.p.clone().addScaledVector(tangent, -epsilon)),
    );
    const b = compose(v.p.clone().addScaledVector(across, epsilon)).sub(
      compose(v.p.clone().addScaledVector(across, -epsilon)),
    );
    return a.cross(b).normalize();
  };
  const emit = (polygon: Vertex[], island: number) => {
    for (let i = 1; i < polygon.length - 1; i++) {
      for (const v of [polygon[0], polygon[i], polygon[i + 1]]) {
        const key = positionKey(v.p) + ":" + positionKey(v.n);
        let displacedVertex = displacedVertices.get(key);
        if (!displacedVertex) {
          const compose = coherentCompose(v, island);
          displacedVertex = {
            p: compose(v.p),
            n: composeNormal(v, compose),
          };
          displacedVertices.set(key, displacedVertex);
        }
        const displaced = displacedVertex.p,
          normal = displacedVertex.n;
        positions.push(...displaced.toArray());
        normals.push(...normal.toArray());
        uvs.push(...v.uv.toArray());
      }
    }
  };
  // Split a polygon by one half-plane. Boundary positions come from the same
  // interpolation in both halves, so the fracture collar exactly meets the skin.
  const split = (polygon: Vertex[], signed: (v: Vertex) => number) => {
    const inside: Vertex[] = [],
      outside: Vertex[] = [];
    for (let i = 0; i < polygon.length; i++) {
      const a = polygon[i],
        b = polygon[(i + 1) % polygon.length],
        da = signed(a),
        db = signed(b);
      (da >= 0 ? inside : outside).push(a);
      if (da >= 0 !== db >= 0) {
        const v = interpolate(a, b, da / (da - db));
        inside.push(v);
        outside.push(v);
      }
    }
    return { inside, outside };
  };
  let currentMaterial = -1,
    groupStart = 0;
  for (let i = 0; i < p.count; i += 3) {
    const materialIndex =
      flat.groups.find((g) => i >= g.start && i < g.start + g.count)
        ?.materialIndex ?? 0;
    if (materialIndex !== currentMaterial) {
      if (currentMaterial >= 0 && positions.length / 3 > groupStart)
        geometry.addGroup(
          groupStart,
          positions.length / 3 - groupStart,
          currentMaterial,
        );
      groupStart = positions.length / 3;
      currentMaterial = materialIndex;
    }
    const island = islands[i / 3],
      compose = compositions.get(island)!;
    let polygons = [[read(i), read(i + 1), read(i + 2)]];
    for (let j = 0; j < wounds.length; j++) {
      const w = wounds[j];
      if (
        !w.hit.crack ||
        !chosen[j].has(island) ||
        polygons[0]?.[0].n.dot(w.normal) < 0.15
      )
        continue;
      const next: Vertex[][] = [];
      for (const polygon of polygons) {
        // Restrict clipping to the outer skin, never the opposite/far face.
        if (
          polygon.every(
            (v) =>
              Math.abs(v.p.clone().sub(w.point).dot(w.normal)) >
              w.hit.radius * 0.65,
          )
        ) {
          next.push(polygon);
          continue;
        }
        if (
          w.signedEdges.some((signed) =>
            polygon.every((v) => signed(v) < -1e-10),
          )
        ) {
          next.push(polygon);
          continue;
        }
        let remaining = polygon;
        for (const signed of w.signedEdges) {
          if (!remaining.length) break;
          const result = split(remaining, signed);
          if (result.outside.length >= 3) next.push(result.outside);
          remaining = result.inside;
        }
      }
      polygons = next;
    }
    for (const polygon of polygons) {
      emit(polygon, island);
      // Generate collars from the final union boundary. An old chip's rim must
      // disappear wherever a subsequent chip has removed the adjacent skin.
      for (let k = 0; k < polygon.length; k++) {
        const a = polygon[k],
          b = polygon[(k + 1) % polygon.length];
        if (a.p.distanceToSquared(b.p) < 1e-14) continue;
        const j = wounds.findIndex(
          (w, index) =>
            w.hit.crack &&
            chosen[index].has(island) &&
            a.n.dot(w.normal) > 0.15 &&
            Math.abs(a.p.clone().sub(w.point).dot(w.normal)) <=
              w.hit.radius * 0.65 &&
            w.signedEdges.every(
              (signed) => signed(a) >= -1e-8 && signed(b) >= -1e-8,
            ) &&
            w.signedEdges.some(
              (signed) =>
                Math.abs(signed(a)) < 1e-8 && Math.abs(signed(b)) < 1e-8,
            ),
        );
        if (j < 0) continue;
        const w = wounds[j],
          topA = compose(a.p, a.n),
          topB = compose(b.p, b.n);
        const bottomA = topA.clone().addScaledVector(w.normal, -w.thickness),
          bottomB = topB.clone().addScaledVector(w.normal, -w.thickness);
        for (const v of [topA, bottomA, topB, topB, bottomA, bottomB])
          walls.push(...v.toArray());
        const lip = impactMaterial(w.hit) === "thin" ? 0.012 : 0.004;
        const lipPoint = (v: Vertex, distance: number, raised: boolean) => {
          const outward = v.p.clone().sub(w.point);
          outward.addScaledVector(w.normal, -outward.dot(w.normal)).normalize();
          const source = v.p.clone().addScaledVector(outward, distance);
          const key = positionKey(source) + ":" + island;
          let contactPoint = lipContacts.get(key);
          if (!contactPoint) {
            // Tangent planes diverge at a strongly curved shoulder. Project the
            // lip back onto the real authored skin before applying the dent.
            lipRay.set(
              source.clone().addScaledVector(w.normal, w.hit.radius * 2),
              w.normal.clone().negate(),
            );
            lipRay.far = w.hit.radius * 4;
            const contact = lipRay
              .intersectObject(sourceSurface)
              .find(
                (candidate) =>
                  candidate.faceIndex !== undefined &&
                  candidate.faceIndex !== null &&
                  islands[candidate.faceIndex] === island &&
                  (candidate.face?.normal.dot(w.normal) ?? -1) >= 0.15,
              );
            const point = contact?.point ?? source;
            contactPoint = coherentCompose(
              { p: point, n: contact?.face?.normal ?? v.n, uv: v.uv },
              island,
            )(point);
            lipContacts.set(key, contactPoint);
          }
          return contactPoint
            .clone()
            .addScaledVector(w.normal, raised ? lip : 0);
        };
        const innerA = lipPoint(a, 0.002, false),
          innerB = lipPoint(b, 0.002, false),
          lipA = lipPoint(a, 0.006, true),
          lipB = lipPoint(b, 0.006, true);
        for (const v of [innerA, lipA, innerB, innerB, lipA, lipB])
          lips.push(...v.toArray());
      }
    }
  }
  if (positions.length / 3 > groupStart)
    geometry.addGroup(
      groupStart,
      positions.length / 3 - groupStart,
      currentMaterial,
    );
  geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new T.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new T.Float32BufferAttribute(uvs, 2));
  const wall = new T.BufferGeometry();
  wall.setAttribute("position", new T.Float32BufferAttribute(walls, 3));
  wall.computeVertexNormals();
  const lip = new T.BufferGeometry();
  lip.setAttribute("position", new T.Float32BufferAttribute(lips, 3));
  lip.computeVertexNormals();
  sourceMaterial.dispose();
  flat.dispose();
  return { geometry, wall, lip };
}
