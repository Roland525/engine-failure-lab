import * as T from "three";
import { AssemblyBuilder } from "./geometry";
import { s85LocalX, s85ShellX } from "./s85-layout";
import { physicalSurfaceUV } from "./surface-uv";
import { S85BellowsGeometry } from "./s85-intake-detail";
import { s85BankOffset } from "./s85-layout";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// Photo-authored from BMW P0015116 (assembled) and P0015118 (uncovered).
// The polymer coil lid is separate from the aluminium cam cover below it.
const xmin = -1.66,
  xmax = s85ShellX(1.53),
  zmin = -0.18,
  zmax = 0.355;
const nx = 120,
  nz = 28,
  thickness = 0.01;

function bounds(x: number, bank: number) {
  const neckX = -1.18 - s85BankOffset(bank - 1);
  const inlet = 0.25 * Math.exp(-(((x - neckX) / 0.19) ** 4));
  const service =
    bank === 1 ? 0.145 * Math.exp(-(((x + 1.58) / 0.15) ** 4)) : 0;
  return [zmin + inlet, zmax - service];
}
function roof(x: number, z: number, bank: number) {
  const [from, to] = bounds(x, bank);
  const edge = Math.min(x - xmin, xmax - x, z - from, to - z);
  const shoulder =
    0.04 * Math.sin((Math.PI / 2) * T.MathUtils.clamp(edge / 0.045, 0, 1));
  const v = (z + 0.17) / 0.42;
  let lobe = 0;
  if (v > 0 && v < 1)
    for (let c = 0; c < 5; c++) {
      const width = 0.18 * (1 - v) + 0.035;
      const r = ((x - s85LocalX(c)) / width) ** 2 + ((v - 0.38) / 0.55) ** 2;
      const fade =
        T.MathUtils.smoothstep(v, 0, 0.1) *
        (1 - T.MathUtils.smoothstep(v, 0.9, 1));
      lobe = Math.max(lobe, 0.07 * Math.max(0, 1 - r) ** 2 * fade);
    }
  return 1.815 + shoulder + lobe;
}

/** One closed thin shell: roof, inner roof, skirt and seated lower rim.
 * No overlapping ellipsoids are used for the five raised teardrop forms. */
function coverGeometry(lid: T.Mesh, bank: number) {
  const positions: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  const stride = nx + 1,
    gridSize = (nx + 1) * (nz + 1);
  for (const inner of [false, true])
    for (let j = 0; j <= nz; j++) {
      const inset = inner ? thickness : 0;
      const r = 0.045 - inset;
      for (let i = 0; i <= nx; i++) {
        const x = T.MathUtils.lerp(xmin + inset, xmax - inset, i / nx);
        const distance = Math.min(x - (xmin + inset), xmax - inset - x);
        const cut =
          distance < r
            ? r - Math.sqrt(Math.max(0, r * r - (r - distance) ** 2))
            : 0;
        const [from, to] = bounds(x, bank);
        const z = T.MathUtils.lerp(
          from + inset + cut,
          to - inset - cut,
          j / nz,
        );
        positions.push(
          x,
          roof(x, z, bank) - (inner ? thickness : 0),
          bank === 1 ? z : -z,
        );
        uv.push(x, z);
      }
    }
  for (const inner of [0, 1])
    for (let j = 0; j < nz; j++)
      for (let i = 0; i < nx; i++) {
        const a = inner * gridSize + j * stride + i,
          b = a + 1,
          d = a + stride,
          c = d + 1;
        if (inner) indices.push(a, b, d, b, c, d);
        else indices.push(a, d, b, b, d, c);
      }
  const boundary: number[] = [];
  for (let i = 0; i <= nx; i++) boundary.push(i);
  for (let j = 1; j <= nz; j++) boundary.push(j * stride + nx);
  for (let i = nx - 1; i >= 0; i--) boundary.push(nz * stride + i);
  for (let j = nz - 1; j > 0; j--) boundary.push(j * stride);
  const material = new T.MeshBasicMaterial({ side: T.DoubleSide }),
    probe = new T.Mesh(lid.geometry, material);
  probe.position.copy(lid.position);
  probe.updateMatrixWorld(true);
  const bottom: number[][] = [[], []],
    ray = new T.Raycaster();
  for (const inner of [0, 1])
    for (const index of boundary) {
      const p = new T.Vector3().fromArray(
        positions,
        (inner * gridSize + index) * 3,
      );
      ray.set(new T.Vector3(p.x, 2.1, p.z), new T.Vector3(0, -1, 0));
      const hit = ray.intersectObject(probe)[0];
      if (!hit) throw Error("S85 ignition cover lip needs a cam-cover seat");
      bottom[inner].push(positions.length / 3);
      // This is a ventilated cosmetic lid, not the oil-sealing cam cover.
      // Formed mounting feet seat at the cylinder stations; the intervening
      // lower rim leaves room for the existing cam-cover retaining hardware.
      const z = bank === 1 ? p.z : -p.z,
        [from, to] = bounds(p.x, bank);
      const outboard = Math.abs(z - to) < Math.abs(z - from);
      const lateral = index < stride || index >= nz * stride;
      const foot = lateral
        ? Math.max(
            ...Array.from({ length: 5 }, (_, c) => {
              // The front inner heel stays ahead of the inlet service scallop and
              // the pre-existing coil carrier/retaining rib below that scallop.
              const station = !outboard && c === 0 ? xmin + 0.02 : s85LocalX(c);
              const width = !outboard && c === 0 ? 0.018 : 0.07;
              return Math.exp(-(((p.x - station) / width) ** 8));
            }),
          )
        : 0;
      positions.push(
        p.x,
        T.MathUtils.lerp(1.79, hit.point.y + 0.0005, foot),
        p.z,
      );
      uv.push(p.x, p.z);
    }
  material.dispose();
  for (let i = 0; i < boundary.length; i++) {
    const next = (i + 1) % boundary.length;
    for (const inner of [0, 1]) {
      const a = inner * gridSize + boundary[i],
        b = inner * gridSize + boundary[next],
        c = bottom[inner][next],
        d = bottom[inner][i];
      if (inner) indices.push(a, c, b, a, d, c);
      else indices.push(a, b, c, a, c, d);
    }
    const a = bottom[0][i],
      b = bottom[0][next],
      c = bottom[1][next],
      d = bottom[1][i];
    indices.push(a, b, c, a, c, d);
  }
  const g = new T.BufferGeometry();
  if (bank === 2)
    for (let i = 0; i < indices.length; i += 3)
      [indices[i + 1], indices[i + 2]] = [indices[i + 2], indices[i + 1]];
  g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

export function addS85CoilCovers(b: AssemblyBuilder) {
  const retired = new Set<T.BufferGeometry>();
  for (const bank of [1, 2]) {
    const parent = b.root.getObjectByName(`S85 bank ${bank} cover`)!;
    const lid = parent.getObjectByName(
      `S85 cast aluminum cam cover bank ${bank}`,
    ) as T.Mesh;
    const shell = b.mesh(
      b.geometry(`s85-moulded-ignition-cover:${bank}`, () =>
        coverGeometry(lid, bank),
      ),
      [0, 0, 0],
      0x202426,
      "head",
      parent,
      "plastic",
      true,
      -1,
      true,
    );
    shell.name = `S85 moulded ignition cover bank ${bank}`;
    // The real loom lies above the casting and underneath the removable lid.
    for (const o of parent.children)
      if (
        o instanceof T.Mesh &&
        /^(S85 recessed coil wiring rail|S85 coil loom branch)$/.test(o.name)
      ) {
        const old = o.geometry as T.TubeGeometry,
          params = old.parameters;
        const points = (params.path as T.CatmullRomCurve3).points.map((p, i) =>
          p
            .clone()
            .add(
              new T.Vector3(0, o.name.includes("rail") || i > 0 ? 0.065 : 0, 0),
            ),
        );
        if (o.name.includes("rail")) {
          // Keep the capped rail ends inside the housing skirts.
          points[0].x = s85LocalX(0) - 0.11;
          points[points.length - 1].x = s85LocalX(4) + 0.16;
        }
        const sign = bank === 1 ? 1 : -1;
        for (const [i, p] of points.entries()) {
          p.z =
            (o.name.includes("rail") || i === points.length - 1 ? 0.16 : p.z) *
            sign;
        }
        o.geometry = b.geometry(
          `s85-raised-coil-loom:${JSON.stringify(points)}`,
          () => {
            const g = o.name.includes("rail")
              ? new T.TubeGeometry(
                  new T.CatmullRomCurve3(points),
                  params.tubularSegments,
                  0.016,
                  params.radialSegments,
                  false,
                )
              : new S85BellowsGeometry(
                  new T.CatmullRomCurve3(points),
                  0.012,
                  0.003,
                  0.002,
                  7,
                  48,
                  12,
                );
            physicalSurfaceUV(g);
            return g;
          },
        );
        retired.add(old);
      }
  }
  // The original boxes overlapped the first coil even before adding lids.
  // Separate test-cell cradles support their corrected front/outboard positions.
  for (const bank of [1, 2]) {
    const filter = b.root.getObjectByName(`S85 bank ${bank} air filter`)!;
    const parts: T.BufferGeometry[] = [];
    for (const [size, p] of [
      [
        [0.78, 0.05, 0.78],
        [0, 0, 0],
      ],
      [
        [0.64, 0.05, 0.68],
        [0, 1.815, 0],
      ],
      [
        [0.045, 1.765, 0.045],
        [-0.24, 0.9075, 0],
      ],
      [
        [0.045, 1.765, 0.045],
        [0.24, 0.9075, 0],
      ],
    ] as [number[], number[]][]) {
      const g = new T.BoxGeometry(...(size as [number, number, number]));
      g.translate(...(p as [number, number, number]));
      parts.push(g);
    }
    const geometry = mergeGeometries(parts)!;
    parts.forEach((g) => g.dispose());
    const support = b.mesh(
      geometry,
      [filter.position.x, 0, filter.position.z],
      0x526465,
      "other",
      b.root,
      "painted",
      true,
    );
    support.name = `S85 test-cell filter cradle bank ${bank}`;
  }
  for (const old of retired) {
    let used = false;
    b.root.traverse((o) => {
      if (o instanceof T.Mesh && o.geometry === old) used = true;
    });
    if (!used) old.dispose();
  }
}
