import * as T from "three";
import {
  mergeGeometries,
  toCreasedNormals,
} from "three/addons/utils/BufferGeometryUtils.js";
import { AssemblyBuilder } from "./geometry";
import { hollowExhaustGeometry } from "./exhaust-geometry";
import { s85Shortening } from "./s85-layout";
import { roundedExhaustPath } from "./s85-exhaust-manifold";

const profile = [
  [0.04, 0.104],
  [0.15, 0.104],
  [0.25, 0.21],
  [0.62, 0.21],
  [0.72, 0.104],
  [0.84, 0.104],
];
const ports = [
  { u: 0.095, theta: 0, role: "pre" },
  { u: 0.785, theta: 0, role: "post" },
  { u: 0.095, theta: Math.PI / 2, role: "EGT" },
];
function join(parts: T.BufferGeometry[]) {
  const flat = parts.map((g) => (g.index ? g.toNonIndexed() : g));
  const result = mergeGeometries(flat)!;
  parts.forEach((g, i) => {
    if (flat[i] !== g) flat[i].dispose();
    g.dispose();
  });
  return result;
}
function annulus(inner: number, outer: number, from: number, to: number) {
  return new T.LatheGeometry(
    [
      [inner, from],
      [outer, from],
      [outer, to],
      [inner, to],
      [inner, from],
    ].map((p) => new T.Vector2(...(p as [number, number]))),
    48,
  );
}
function radiusAt(u: number) {
  for (let i = 1; i < profile.length; i++)
    if (u <= profile[i][0]) {
      const [a, r] = profile[i - 1],
        [b, s] = profile[i];
      return T.MathUtils.lerp(r, s, (u - a) / (b - a));
    }
  return 0.104;
}

/** Double-wall shell with actual neck openings. Port boundaries are closed
 * between the inner and outer surfaces, not black patches on solid metal. */
function canGeometry(portLayout = ports) {
  const knots = [...profile.map((p) => p[0]), 0.07, 0.12, 0.76, 0.81].sort(
    (a, b) => a - b,
  );
  // Axial segments are straight; only profile breaks and port edges need rows.
  const rows = knots;
  const radial = 64,
    count = rows.length * radial,
    xyz: number[] = [],
    uv: number[] = [],
    ix: number[] = [];
  for (const inside of [false, true])
    for (const u of rows)
      for (let j = 0; j < radial; j++) {
        const a = (j / radial) * Math.PI * 2,
          r = radiusAt(u) - (inside ? 0.008 : 0);
        xyz.push(r * Math.cos(a), u, r * Math.sin(a));
        uv.push(a * 0.21, u);
      }
  const boundary = new Map<string, [number, number, number]>();
  const edge = (a: number, b: number) => {
    const key = `${Math.min(a, b)}:${Math.max(a, b)}`,
      prev = boundary.get(key);
    if (prev) prev[2]++;
    else boundary.set(key, [a, b, 1]);
  };
  for (let i = 0; i < rows.length - 1; i++)
    for (let j = 0; j < radial; j++) {
      const u = (rows[i] + rows[i + 1]) / 2,
        a = ((j + 0.5) / radial) * Math.PI * 2;
      if (
        portLayout.some(
          (p) =>
            Math.abs(u - p.u) < 0.025 - 1e-8 &&
            Math.abs(Math.atan2(Math.sin(a - p.theta), Math.cos(a - p.theta))) <
              0.2,
        )
      )
        continue;
      const a0 = i * radial + j,
        b = (i + 1) * radial + j,
        c = (i + 1) * radial + ((j + 1) % radial),
        d = i * radial + ((j + 1) % radial);
      ix.push(
        a0,
        b,
        c,
        a0,
        c,
        d,
        c + count,
        b + count,
        a0 + count,
        d + count,
        c + count,
        a0 + count,
      );
      for (const [x, y] of [
        [a0, b],
        [b, c],
        [c, d],
        [d, a0],
      ])
        edge(x, y);
    }
  for (const [a, b, n] of boundary.values())
    if (n === 1) ix.push(a, a + count, b + count, a, b + count, b);
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  const result = toCreasedNormals(g, Math.PI / 4);
  g.dispose();
  return result;
}

function shieldGeometry() {
  const parts: T.BufferGeometry[] = [];
  for (const start of [0.06, Math.PI + 0.06]) {
    parts.push(
      new T.LatheGeometry(
        [
          [0.218, 0.26],
          [0.224, 0.26],
          [0.224, 0.61],
          [0.218, 0.61],
          [0.218, 0.26],
        ].map((p) => new T.Vector2(...(p as [number, number]))),
        40,
        start,
        Math.PI - 0.12,
      ),
    );
  }
  for (const u of [0.265, 0.605])
    parts.push(annulus(0.209, 0.226, u - 0.012, u + 0.012));
  return join(parts);
}

/** Representative open foil channels, not a calibrated catalyst flow model. */
function monolithGeometry() {
  const parts: T.BufferGeometry[] = [],
    r = 0.018;
  // End ferrules braze the outer foil rows to the .202 inner wall; a bare
  // channel lattice would otherwise float inside the enlarged shell.
  for (const u of [0.312, 0.558])
    parts.push(annulus(0.176, 0.202, u - 0.004, u + 0.004));
  const xyz: number[] = [],
    uv: number[] = [],
    edges = new Map<string, { a: T.Vector2; b: T.Vector2; count: number }>();
  const quad = (points: number[][]) => {
    for (const i of [0, 1, 2, 0, 2, 3]) {
      xyz.push(...points[i]);
      uv.push(points[i][0], points[i][2]);
    }
  };
  for (let row = -7; row <= 7; row++)
    for (let col = -7; col <= 7; col++) {
      const x = col * 1.5 * r,
        z = (row + (col % 2) / 2) * Math.sqrt(3) * r;
      if (Math.hypot(x, z) + r > 0.197) continue;
      const at = (radius: number, k: number) =>
        new T.Vector2(
          x + radius * Math.cos((k * Math.PI) / 3),
          z + radius * Math.sin((k * Math.PI) / 3),
        );
      const point = (p: T.Vector2, y: number) => [p.x, y, p.y];
      for (let k = 0; k < 6; k++) {
        const a = at(r, k),
          b = at(r, k + 1),
          c = at(r - 0.0015, k),
          d = at(r - 0.0015, k + 1);
        const key = [a, b]
          .map((p) => `${Math.round(p.x * 1e6)},${Math.round(p.y * 1e6)}`)
          .sort()
          .join(":");
        const edge = edges.get(key);
        if (edge) edge.count++;
        else edges.set(key, { a, b, count: 1 });
        quad([point(c, 0.31), point(d, 0.31), point(d, 0.56), point(c, 0.56)]);
        quad([point(c, 0.31), point(a, 0.31), point(b, 0.31), point(d, 0.31)]);
        quad([point(d, 0.56), point(b, 0.56), point(a, 0.56), point(c, 0.56)]);
      }
    }
  // Adjacent cells share a solid foil web. Omit coincident internal walls;
  // retain only the exposed perimeter and the real open channel surfaces.
  for (const { a, b, count } of edges.values())
    if (count === 1)
      quad([
        [a.x, 0.31, a.y],
        [a.x, 0.56, a.y],
        [b.x, 0.56, b.y],
        [b.x, 0.31, b.y],
      ]);
  const channels = new T.BufferGeometry();
  channels.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
  channels.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  channels.computeVertexNormals();
  parts.push(channels);
  return join(parts);
}

function sensorGeometry(egt: boolean) {
  const probe = new T.CylinderGeometry(
    egt ? 0.009 : 0.016,
    egt ? 0.009 : 0.016,
    0.065,
    16,
  );
  probe.translate(0, 0.0845, 0);
  const hex = new T.CylinderGeometry(
    egt ? 0.037 : 0.055,
    egt ? 0.037 : 0.055,
    0.047,
    6,
  );
  hex.translate(0, 0.1515, 0);
  const barrel = new T.CylinderGeometry(
    egt ? 0.018 : 0.027,
    egt ? 0.018 : 0.027,
    0.068,
    24,
  );
  barrel.translate(0, 0.209, 0);
  const bossOuter = egt ? 0.041 : 0.055;
  const boss = new T.LatheGeometry(
    [
      ...Array.from(
        { length: 9 },
        (_, i) =>
          new T.Vector2(T.MathUtils.lerp(0.024, bossOuter, i / 8), 0.098),
      ),
      new T.Vector2(bossOuter, 0.128),
      new T.Vector2(0.024, 0.128),
      new T.Vector2(0.024, 0.098),
    ],
    48,
  );
  const bp = boss.attributes.position;
  for (let i = 0; i < bp.count; i++)
    if (Math.abs(bp.getY(i) - 0.098) < 1e-6)
      bp.setY(i, Math.sqrt(0.104 ** 2 - bp.getZ(i) ** 2) - 0.001);
  boss.computeVertexNormals();
  const g = join([probe, hex, barrel, boss]);
  g.rotateZ(-Math.PI / 2);
  return g;
}

/** Append only after all pre-existing zones. The existing connection ends,
 * socket frames and root-level collector impact identities are retained. */
export function addS85CloseCatalysts(b: AssemblyBuilder, powertrain: T.Group) {
  b.root.updateMatrixWorld(true);
  for (let bank = 1; bank <= 2; bank++) {
    const pipe = b.root.getObjectByName(
      `S85 bank ${bank} five-into-one collector`,
    ) as T.Mesh;
    const original = (pipe.geometry as T.TubeGeometry).parameters
      .path as T.CatmullRomCurve3;
    const entry = original.getPoint(0),
      axis = original.getTangent(0).normalize();
    // The bench gearbox is asymmetric: its layshaft casting extends toward
    // bank2. Fan that bank's can outboard rather than pierce the actual casting.
    if (bank === 2) axis.add(new T.Vector3(0, 0, -0.3)).normalize();
    const bankPorts = ports.map((p) =>
      p.role === "EGT" && bank === 2 ? { ...p, theta: -Math.PI / 2 } : p,
    );
    const radial = new T.Vector3(0, 0.6, bank === 1 ? 0.8 : -0.8);
    radial.addScaledVector(axis, -radial.dot(axis)).normalize();
    const frame = new T.Matrix4().makeBasis(
      radial,
      axis,
      new T.Vector3().crossVectors(radial, axis),
    );
    const assembly = new T.Group();
    assembly.name = `S85 catalyst assembly bank ${bank}`;
    assembly.position.copy(entry);
    assembly.quaternion.setFromRotationMatrix(frame);
    powertrain.add(assembly);
    const cat = b.mesh(
      b.geometry(`s85-close-catalyst-ported-shell:${bank}`, () =>
        canGeometry(bankPorts),
      ),
      [0, 0, 0],
      0x939b9b,
      "exhaust",
      assembly,
      "steel",
      true,
    );
    cat.name = `S85 near-engine catalyst bank ${bank}`;
    const inlet = entry.clone().addScaledVector(axis, 0.04),
      outlet = entry.clone().addScaledVector(axis, 0.84);
    cat.userData.inlet = inlet.toArray();
    cat.userData.outlet = outlet.toArray();
    const lead = new T.LineCurve3(entry, inlet);
    const tail = roundedExhaustPath(
      [
        outlet,
        ...(bank === 2 ? [outlet.clone().addScaledVector(axis, 0.15)] : []),
        ...original.points.slice(1).map((p) => p.clone()),
      ],
      0.18,
    );
    const gasPath = new T.CurvePath<T.Vector3>();
    gasPath.add(lead);
    gasPath.add(new T.LineCurve3(inlet, outlet));
    gasPath.add(tail);
    const old = pipe.geometry;
    const replacement = join([
      hollowExhaustGeometry(lead, 0.104, 0.008, 4, 24),
      hollowExhaustGeometry(tail, 0.104, 0.008, 72, 24),
    ]);
    // Meaningful full gas centreline, including the enlarged can, for existing
    // connection/clearance consumers. Surface geometry has no bypass tube.
    pipe.geometry = Object.assign(replacement, {
      parameters: { ...(old as T.TubeGeometry).parameters, path: gasPath },
    });
    old.dispose();
    if (bank === 2)
      b.root.traverse((o) => {
        if (
          !(o instanceof T.Mesh) ||
          o.userData.connectionPipe !== pipe.name ||
          o.userData.connectionEnd !== 0
        )
          return;
        const localAxis = new T.Vector3(
          0,
          o.name.includes("socket") ? 1 : 0,
          o.name.includes("socket") ? 0 : 1,
        );
        const desired = new T.Quaternion().setFromUnitVectors(localAxis, axis);
        const relative = o.quaternion.clone().invert().multiply(desired);
        o.geometry = o.geometry.clone().applyQuaternion(relative);
      });
    b.mesh(
      b.geometry("s85-close-catalyst-shield", shieldGeometry),
      [0, 0, 0],
      0x9ea4a1,
      "exhaust",
      assembly,
      "steel",
      true,
    ).name = `S85 vented catalyst shield bank ${bank}`;
    const foil = b.mesh(
      b.geometry("s85-close-catalyst-foil", monolithGeometry),
      [0, 0, 0],
      0x696d65,
      "exhaust",
      assembly,
      "steel",
      false,
      -1,
      false,
    );
    foil.name = `S85 catalyst foil channels bank ${bank}`;
    // The enclosing can already shadows the scene. The internal foil needs
    // no duplicate shadow pass, but stays available to X-Ray and hammer holes.
    foil.castShadow = false;
    const body = b.root.getObjectByName(`S85 bank ${bank} mechanisms`)!;
    const junction = b.box(
      [0.05, 0.1, 0.16],
      [1.82 - s85Shortening + 0.022, 0.94, (bank === 1 ? 1 : -1) * 0.27],
      0x252b2c,
      "block",
      body,
      "plastic",
      true,
      -1,
      0.008,
    );
    junction.name = `S85 exhaust probe junction bank ${bank}`;
    b.root.updateMatrixWorld(true);
    const junctionPoint = junction
      .getWorldPosition(new T.Vector3())
      .add(new T.Vector3(0.02, 0, 0));
    for (const port of bankPorts) {
      const egt = port.role === "EGT",
        g = b.geometry(`s85-exhaust-probe:${egt}`, () => sensorGeometry(egt));
      const sensor = b.mesh(
        g,
        [0, port.u, 0],
        0x979d96,
        "exhaust",
        assembly,
        "machined",
        true,
      );
      sensor.rotation.y = -port.theta;
      sensor.name = `S85 ${port.role} sensor bank ${bank}`;
      const boot = b.cylinder(
        egt ? 0.019 : 0.031,
        0.06,
        [Math.cos(port.theta) * 0.272, port.u, Math.sin(port.theta) * 0.272],
        0x272d2e,
        "exhaust",
        assembly,
        "rubber",
        true,
      );
      boot.quaternion.setFromUnitVectors(
        new T.Vector3(0, 1, 0),
        new T.Vector3(Math.cos(port.theta), 0, Math.sin(port.theta)),
      );
      boot.name = `S85 ${port.role} probe strain relief bank ${bank}`;
      assembly.updateWorldMatrix(true, false);
      const start = assembly.localToWorld(
        new T.Vector3(
          Math.cos(port.theta) * 0.302,
          port.u,
          Math.sin(port.theta) * 0.302,
        ),
      );
      // Each independent lead terminates inside the physically seated junction.
      const end = junctionPoint
        .clone()
        .add(new T.Vector3(0, (bankPorts.indexOf(port) - 1) * 0.023, 0));
      const cable = [
        start,
        start.clone().add(new T.Vector3(-0.08, 0.12, 0)),
        new T.Vector3(
          Math.max(end.x + 0.15, start.x - 0.2),
          Math.max(end.y, start.y) + 0.16,
          start.z * 0.7 + end.z * 0.3,
        ),
        end.clone().add(new T.Vector3(0.12, 0, 0)),
        end,
      ];
      b.pipe(
        cable.map((p) => powertrain.worldToLocal(p).toArray()),
        egt ? 0.008 : 0.011,
        0x23292b,
        "exhaust",
        powertrain,
        "rubber",
        true,
      ).name = `S85 ${port.role} probe lead bank ${bank}`;
    }
  }
}
