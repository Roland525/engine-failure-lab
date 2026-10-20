import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { AssemblyBuilder } from "./geometry";
import { Gearbox } from "./gearbox";
import { s85Shortening } from "./s85-layout";

function join(parts: T.BufferGeometry[]) {
  const flat = parts.map((g) => (g.index ? g.toNonIndexed() : g));
  const result = mergeGeometries(flat)!;
  for (let i = 0; i < parts.length; i++) {
    if (flat[i] !== parts[i]) flat[i].dispose();
    parts[i].dispose();
  }
  return result;
}

/** Axial profile is [radius, X], in the existing mesh's local coordinates. */
function turned(profile: number[][]) {
  const g = new T.LatheGeometry(
    profile.map(([r, x]) => new T.Vector2(r, x)),
    64,
  );
  // Close the periodic position seam exactly. sin(2π)'s tiny residual otherwise
  // leaves an axial edge ray able to slip between two front annulus triangles.
  const p = g.attributes.position;
  for (let j = 0; j < profile.length; j++)
    p.setXYZ(64 * profile.length + j, p.getX(j), p.getY(j), p.getZ(j));
  g.rotateZ(-Math.PI / 2);
  return g;
}
function annulus(inner: number, outer: number, front: number, rear: number) {
  return turned([
    [inner, front],
    [outer, front],
    [outer, rear],
    [inner, rear],
    [inner, front],
  ]);
}

function rearCasting() {
  const outline = new T.Shape();
  outline.moveTo(-0.72, -0.49);
  outline.lineTo(-0.72, 0.48);
  outline.quadraticCurveTo(-0.7, 0.56, -0.54, 0.65);
  outline.lineTo(-0.22, 0.82);
  outline.quadraticCurveTo(0, 0.94, 0.22, 0.82);
  outline.lineTo(0.54, 0.65);
  outline.quadraticCurveTo(0.7, 0.56, 0.72, 0.48);
  outline.lineTo(0.72, -0.49);
  outline.quadraticCurveTo(0.62, -0.66, 0.39, -0.66);
  outline.lineTo(-0.39, -0.66);
  outline.quadraticCurveTo(-0.62, -0.66, -0.72, -0.49);
  outline.closePath();
  const bore = (radius: number) => {
    const hole = new T.Path();
    hole.absarc(0, 0, radius, 0, Math.PI * 2, true);
    return hole;
  };
  const pockets: T.Shape[] = [];
  for (const sign of [-1, 1]) {
    for (const points of [
      [
        [0.08, 0.64],
        [0.08, 0.77],
        [0.26, 0.68],
        [0.31, 0.57],
        [0.21, 0.53],
      ],
      [
        [0.32, 0.06],
        [0.49, 0.1],
        [0.48, 0.3],
        [0.38, 0.37],
        [0.32, 0.23],
      ],
      [
        [0.24, -0.2],
        [0.46, -0.19],
        [0.46, -0.38],
        [0.31, -0.4],
      ],
    ]) {
      const p = new T.Shape(points.map(([z, y]) => new T.Vector2(z * sign, y)));
      p.closePath();
      pockets.push(p);
    }
  }
  // Build only boundary faces. Reliefs have real floors; no duplicate interior
  // extrusion caps, painted black triangles, or holes through the casting.
  const parts: T.BufferGeometry[] = [];
  const cap = (shape: T.Shape, x: number, front = false) => {
    const g = new T.ShapeGeometry(shape, 32);
    if (front) {
      const ix = g.index!;
      for (let i = 0; i < ix.count; i += 3) {
        const swap = ix.getX(i + 1);
        ix.setX(i + 1, ix.getX(i + 2));
        ix.setX(i + 2, swap);
      }
    }
    g.rotateY(Math.PI / 2);
    g.translate(x, 0, 0);
    g.computeVertexNormals();
    parts.push(g);
  };
  const wall = (path: T.Path, from: number, to: number, inner = false) => {
    let points = path.getPoints(32);
    if (points[0].distanceTo(points.at(-1)!) < 1e-8)
      points = points.slice(0, -1);
    if (T.ShapeUtils.isClockWise(points) !== inner) points.reverse();
    const xyz: number[] = [],
      uv: number[] = [],
      indices: number[] = [];
    let length = 0;
    for (let i = 0; i < points.length; i++) {
      const a = points[i],
        b = points[(i + 1) % points.length],
        start = xyz.length / 3;
      const next = length + a.distanceTo(b);
      xyz.push(from, a.y, -a.x, from, b.y, -b.x, to, b.y, -b.x, to, a.y, -a.x);
      uv.push(length, from, next, from, next, to, length, to);
      indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
      length = next;
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
    g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    g.setIndex(indices);
    g.computeVertexNormals();
    parts.push(g);
  };
  const front = outline.clone();
  front.holes.push(bore(0.48));
  cap(front, 0, true);
  const rear = outline.clone();
  rear.holes.push(
    bore(0.13),
    ...pockets.map((p) => new T.Path(p.getPoints(32))),
  );
  cap(rear, 0.15);
  wall(outline, 0, 0.15);
  wall(bore(0.13), 0, 0.15, true);
  for (const p of pockets) {
    cap(p, 0.025);
    wall(p, 0.025, 0.15, true);
  }
  // Join the actual rear bulkhead, rather than leave a .28-unit air gap.
  parts.push(
    turned([
      [0.13, 0],
      [0.13, -s85Shortening],
      [0.48, -s85Shortening],
      [0.48, 0],
    ]),
  );
  return join(parts);
}

/** Thin angular leaf, including side edges. x is the neutral surface. */
function leaf(points: Array<[number, number, number]>, thickness: number) {
  const xyz = [-1, 1].flatMap((sign) =>
    points.flatMap(([x, y, z]) => [x + (sign * thickness) / 2, y, z]),
  );
  const indices = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7];
  for (let i = 0; i < 4; i++) {
    const n = (i + 1) % 4;
    indices.push(i, n, n + 4, i, n + 4, i + 4);
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  // All three dimensions are small mechanical surfaces, not a stretched image.
  g.setAttribute(
    "uv",
    new T.Float32BufferAttribute(
      xyz.filter((_, i) => i % 3 !== 0),
      2,
    ),
  );
  return g;
}
// The two arms of each diaphragm leaf pivot about a fixed fulcrum. The inner
// tips follow the existing release bearing; the outer arm retracts the ring.
const fulcrumX = 2.27,
  fulcrumRadius = 0.27,
  innerLength = 0.175;
function clutchAngle(amount: number) {
  const reach = Math.hypot(innerLength, 0.003);
  return (
    Math.asin((2.3425 - amount * 0.07 - fulcrumX) / reach) -
    Math.atan2(0.003, innerLength)
  );
}
function outerContact(amount: number) {
  const angle = clutchAngle(amount);
  return fulcrumX - 0.06 * Math.sin(angle) - 0.003 * Math.cos(angle);
}
function pressure() {
  const parts = [
    annulus(0.14, 0.335, -0.086, -0.045),
    annulus(0.3, 0.335, -0.045, outerContact(0) - 2.24),
  ] as T.BufferGeometry[];
  for (let i = 0; i < 3; i++) {
    const tab = new T.BoxGeometry(0.04, 0.021, 0.025);
    tab.translate(-0.025, 0.3395, 0);
    tab.rotateX((i * Math.PI * 2) / 3);
    parts.push(tab);
  }
  return join(parts);
}
function housing() {
  const s = new T.Shape(),
    hole = new T.Path();
  s.absarc(0, 0, 0.43, 0, Math.PI * 2, false);
  const at = (r: number, angle: number) =>
    [-r * Math.sin(angle), r * Math.cos(angle)] as const;
  hole.moveTo(...at(0.34, -0.055));
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3 - 0.055,
      b = a + 0.11;
    hole.lineTo(...at(0.354, a));
    hole.absarc(0, 0, 0.354, a + Math.PI / 2, b + Math.PI / 2, false);
    hole.lineTo(...at(0.34, b));
    hole.absarc(
      0,
      0,
      0.34,
      b + Math.PI / 2,
      ((i + 1) * Math.PI * 2) / 3 - 0.055 + Math.PI / 2,
      false,
    );
  }
  hole.closePath();
  s.holes.push(hole);
  const guide = new T.ExtrudeGeometry(s, {
    depth: 0.0975,
    bevelEnabled: false,
    curveSegments: 48,
  });
  guide.rotateY(Math.PI / 2);
  guide.translate(-0.06, 0, 0);
  const parts: T.BufferGeometry[] = [guide, annulus(0.265, 0.275, 0.032, 0.05)];
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3 + Math.PI / 3;
    const at = (r: number, a: number, x: number): [number, number, number] => [
      x,
      r * Math.cos(a),
      r * Math.sin(a),
    ];
    parts.push(
      leaf(
        [
          at(0.27, a - 0.06, 0.05),
          at(0.4, a - 0.06, 0.0375),
          at(0.4, a + 0.06, 0.0375),
          at(0.27, a + 0.06, 0.05),
        ],
        0.008,
      ),
    );
  }
  return join(parts);
}

/** Photo-guided rear casting and bench clutch; not factory SMG/CAD dimensions. */
export class S85RearAssembly {
  private pressure: T.Mesh;
  private collar: T.Mesh;
  private pivots: T.Group[] = [];
  constructor(b: AssemblyBuilder, crank: T.Group, gearbox: Gearbox) {
    const find = (name: string) => b.root.getObjectByName(name) as T.Mesh;
    const replace = (m: T.Mesh, key: string, make: () => T.BufferGeometry) => {
      const old = m.geometry;
      m.geometry = b.geometry(`s85-rear:${key}`, make);
      let used = false;
      b.root.traverse((o) => {
        if (o instanceof T.Mesh && o.geometry === old) used = true;
      });
      if (!used) old.dispose();
    };
    const adapter = find("Engine to bellhousing adapter plate");
    replace(adapter, "casting", rearCasting);
    const zone = b.zones.find((z) => z.mesh === adapter)!;
    adapter.material = b.material(
      0x939da1,
      zone.zone,
      "cast",
      zone.cylinder,
      zone.shell,
      zone.detail,
    );
    zone.base.setHex(0x939da1);
    replace(find("Crankshaft flywheel"), "flywheel", () =>
      turned([
        [0, -0.0525],
        [0.49, -0.0525],
        [0.49, 0.0525],
        [0.36, 0.0525],
        [0.34, 0.136],
        [0.135, 0.136],
        [0.135, 0.0525],
        [0, 0.0525],
      ]),
    );
    this.pressure = find("Clutch pressure plate");
    replace(this.pressure, "pressure", pressure);
    const release = gearbox.group.getObjectByName(
      "Clutch release bearing and fork",
    )!;
    replace(
      release.children.find((o) => o instanceof T.Mesh) as T.Mesh,
      "release-bearing",
      () => annulus(0.095, 0.12, -0.0375, 0.0375),
    );
    const fork = release.children.filter(
      (o) => o instanceof T.Mesh,
    )[1] as T.Mesh;
    replace(fork, "release-fork", () => {
      const parts = [-1, 1].map((sign) => {
        const g = new T.BoxGeometry(0.045, 0.04, 0.36);
        g.translate(0, sign * 0.13, -0.03);
        return g;
      });
      const crossbar = new T.BoxGeometry(0.045, 0.3, 0.04);
      crossbar.translate(0, 0, 0.15);
      const g = join([...parts, crossbar]);
      // Seat the yoke behind the rotating cover even at full bearing travel.
      g.translate(0.01, 0, 0);
      return g;
    });
    const flywheel = crank.getObjectByName(
      "Flywheel and clutch pressure assembly",
    )!;
    // Preserve the old identity while replacing its shaft-blocking solid centre.
    this.collar = flywheel.children.find(
      (o) => o instanceof T.Mesh && o.position.x === 2.14,
    ) as T.Mesh;
    replace(this.collar, "thrust-collar", () =>
      annulus(0.095, 0.13, 0.1905, 0.2025),
    );
    const bolts = flywheel.children.find(
      (o) => o instanceof T.InstancedMesh,
    ) as T.InstancedMesh;
    const matrix = new T.Matrix4(),
      p = new T.Vector3();
    for (let i = 0; i < bolts.count; i++) {
      bolts.getMatrixAt(i, matrix);
      p.setFromMatrixPosition(matrix);
      matrix.setPosition(2.3, p.y * 1.56, p.z * 1.56);
      bolts.setMatrixAt(i, matrix);
    }
    bolts.instanceMatrix.needsUpdate = true;
    bolts.computeBoundingSphere();
    b.mesh(
      b.geometry("s85-rear:housing", housing),
      [2.24, 0, 0],
      0x657277,
      "other",
      flywheel,
      "steel",
      false,
    ).name = "S85 clutch pressure cover and fulcrum";
    const spring = new T.Group();
    spring.name = "S85 clutch diaphragm spring";
    flywheel.add(spring);
    const g = b.geometry("s85-rear:diaphragm-leaf", () =>
      leaf(
        [
          [0, -innerLength, -0.01],
          [0, 0.06, -0.05],
          [0, 0.06, 0.05],
          [0, -innerLength, 0.01],
        ],
        0.006,
      ),
    );
    for (let i = 0; i < 18; i++) {
      const angle = (i * Math.PI * 2) / 18,
        carrier = new T.Group(),
        pivot = new T.Group();
      carrier.position.set(
        fulcrumX,
        fulcrumRadius * Math.cos(angle),
        fulcrumRadius * Math.sin(angle),
      );
      carrier.rotation.x = angle;
      carrier.add(pivot);
      spring.add(carrier);
      b.mesh(g, [0, 0, 0], 0x687477, "other", pivot, "steel", false).name =
        `S85 clutch diaphragm leaf ${i + 1}`;
      this.pivots.push(pivot);
    }
    // The S85 replaces the flywheel with a turned casting whose hub face sits
    // at 2.126, so the disc must withdraw *away* from it as the clutch
    // releases. The gearbox owns the disc and is its only writer; the travel
    // it needs against these castings is injected here.
    gearbox.clutchDiscTravel = 0.006;
    // Initialize leaf hinges without changing any pre-existing local frame.
    for (const pivot of this.pivots) pivot.rotation.z = clutchAngle(0);
  }
  update(clutch: number) {
    const amount = Number.isFinite(clutch)
      ? T.MathUtils.clamp(clutch, 0, 1)
      : 0;
    for (const pivot of this.pivots) pivot.rotation.z = clutchAngle(amount);
    this.pressure.position.x = 2.24 + outerContact(amount) - outerContact(0);
    this.collar.position.x = 2.14 - amount * 0.07;
  }
}
