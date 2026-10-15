import * as T from "three";
import {
  AssemblyBuilder,
  type Point,
  type ZoneName,
  type Finish,
} from "./geometry";

export interface ConnectionEnd {
  component: string;
  point: Point;
}
/** Both ends are named physical sockets; the bands follow the actual curve tangent. */
export function connectedPipe(
  b: AssemblyBuilder,
  name: string,
  points: Point[],
  radius: number,
  from: string,
  to: string,
  zone: ZoneName = "other",
  finish: Finish = "rubber",
  color = 0x252b27,
) {
  const mesh = b.pipe(points, radius, color, zone, b.root, finish, true);
  mesh.name = name;
  mesh.userData.connection = {
    from: { component: from, point: points[0] },
    to: { component: to, point: points.at(-1) },
  };
  const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
  const hot = zone === "exhaust";
  for (const [end, t] of [
    [points[0], 0],
    [points.at(-1)!, 1],
  ] as [Point, number][]) {
    const direction = curve.getTangent(t).normalize();
    const collar = b.mesh(
      b.geometry(
        `hose-socket:${radius}:${hot}`,
        () =>
          new T.LatheGeometry(
            (hot ? [
              [radius + .002, -.045], [radius + .014, -.045],
              [radius + .02, -.02], [radius + .02, .02],
              [radius + .014, .045], [radius + .002, .045], [radius + .002, -.045],
            ] : [
              [radius, -0.075],
              [radius + 0.014, -0.075],
              [radius + 0.02, -0.055],
              [radius + 0.02, 0.055],
              [radius + 0.014, 0.075],
              [radius, 0.075],
              [radius, -0.075],
            ]).map((p) => new T.Vector2(...(p as [number, number]))),
            48,
          ),
      ),
      end,
      hot ? 0x93978f : 0x222c29,
      zone,
      b.root,
      hot ? "machined" : "rubber",
      true,
    );
    collar.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), direction);
    collar.name = `${name} socket ${t}`;
    collar.userData.connectionPipe = name;
    collar.userData.connectionEnd = t;
    for (const offset of hot ? [0] : [-0.052, 0.052]) {
      const p = new T.Vector3(...end).addScaledVector(direction, offset);
      const band = b.ring(
        radius + 0.025,
        hot ? 0.007 : 0.005,
        p.toArray(),
        0xaab0a5,
        zone,
        b.root,
        "machined",
        true,
      );
      band.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), direction);
      band.name = `${name} retaining band`;
      band.userData.connectionPipe = name;
      band.userData.connectionEnd = t;
    }
  }
  return mesh;
}

/** Longitudinal hollow oval casting, tapering to a circular throttle spigot. */
export function intakePlenumGeometry() {
  const profile = [
    [-1.64, 0],
    [-1.6, 0.15],
    [-1.49, 0.23],
    [1.3, 0.23],
    [1.44, 0.21],
    [1.56, 0.145],
    [1.6, 0.145],
    [1.6, 0.115],
    [1.52, 0.115],
    [1.4, 0.18],
    [1.25, 0.2],
    [-1.44, 0.2],
    [-1.56, 0.12],
    [-1.59, 0],
  ];
  const positions: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  const segments = 40;
  profile.forEach(([x, r], row) => {
    const oval = x > 1.44 ? 1 : 1.24;
    for (let j = 0; j <= segments; j++) {
      const a = (j / segments) * Math.PI * 2;
      positions.push(x, Math.cos(a) * r, Math.sin(a) * r * oval);
      uv.push(x, (j / segments) * Math.PI * 2 * 0.23);
      if (row < profile.length - 1 && j < segments) {
        const k = row * (segments + 1) + j;
        indices.push(
          k,
          k + 1,
          k + segments + 1,
          k + 1,
          k + segments + 2,
          k + segments + 1,
        );
      }
    }
  });
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

export function buildExhaustDestination(b: AssemblyBuilder) {
  const can = b.cylinder(
    0.2,
    1.05,
    [4.18, 0.66, 1.18],
    0x787d73,
    "exhaust",
    b.root,
    "steel",
    true,
  );
  can.rotation.z = Math.PI / 2;
  can.name = "Test-cell exhaust silencer";
  can.castShadow = true;
  for (const x of [3.7, 4.66]) {
    const seam = b.ring(
      0.201,
      0.011,
      [x, 0.66, 1.18],
      0x999e92,
      "exhaust",
      b.root,
      "steel",
      true,
    );
    seam.rotation.y = Math.PI / 2;
    b.box(
      [0.16, 0.2, 0.43],
      [x, 0.36, 1.18],
      0x35403a,
      "other",
      b.root,
      "painted",
      true,
    ).name = "Exhaust silencer saddle";
  }
  for (const x of [3.86,4.5]) {
    const strap=b.mesh(b.geometry("silencer-support-strap",()=>new T.LatheGeometry([[.202,-.026],[.211,-.026],[.211,.026],[.202,.026],[.202,-.026]].map(p=>new T.Vector2(...p as [number,number])),48)),[x,.66,1.18],0x8d968e,"exhaust",b.root,"machined",true);
    strap.rotation.z=Math.PI/2;strap.name="Silencer stainless retaining strap";
    b.box([.1,.2,.045],[x,.43,1.34],0x687970,"exhaust",b.root,"steel",true,-1,.012).name="Silencer strap mounting tab";
    b.bolts([[x,.37,1.38]],b.root,"exhaust",true,[Math.PI/2,0,0],.027).name="Silencer strap fastener";
  }
  const inlet = b.cylinder(
    0.115,
    0.17,
    [3.6, 0.66, 1.18],
    0x7b8276,
    "exhaust",
    b.root,
    "steel",
    true,
  );
  inlet.rotation.z = Math.PI / 2;
  inlet.name = "Silencer inlet socket";
  connectedPipe(
    b,
    "Downpipe into supported silencer",
    [
      [3.18, 0.87, 1.18],
      [3.4, 0.74, 1.18],
      [3.6, 0.66, 1.18],
    ],
    0.103,
    "Turbo downpipe",
    "Silencer inlet socket",
    "exhaust",
    "steel",
    0x74796f,
  );
  const outlet = b.cylinder(
    0.1,
    0.18,
    [4.79, 0.66, 1.18],
    0x7b8276,
    "exhaust",
    b.root,
    "steel",
    true,
  );
  outlet.rotation.z = Math.PI / 2;
  outlet.name = "Silencer outlet socket";
  const tip = b.mesh(
    b.geometry(
      "hollow-exhaust-tailpipe",
      () =>
        new T.LatheGeometry(
          [
            new T.Vector2(0.105, -0.14),
            new T.Vector2(0.105, 0.12),
            new T.Vector2(0.094, 0.12),
            new T.Vector2(0.094, -0.14),
            new T.Vector2(0.105, -0.14),
          ],
          32,
        ),
    ),
    [4.88, 0.72, 2.32],
    0x999d93,
    "exhaust",
    b.root,
    "machined",
    true,
  );
  tip.name = "Open exhaust tailpipe";
  tip.quaternion.setFromUnitVectors(
    new T.Vector3(0, 1, 0),
    new T.Vector3(-0.4, 0.05, 0.915).normalize(),
  );
  const mouth = new T.Object3D();
  mouth.name = "Exhaust gas outlet";
  mouth.position.y = 0.12;
  tip.add(mouth);
  connectedPipe(
    b,
    "Silencer to open tailpipe",
    [
      [4.82, 0.66, 1.18],
      [5.12, 0.66, 1.35],
      [5.08, 0.69, 1.87],
      [4.93, 0.714, 2.2],
    ],
    0.093,
    "Silencer outlet socket",
    "Open exhaust tailpipe",
    "exhaust",
    "steel",
    0x545e55,
  );
}
