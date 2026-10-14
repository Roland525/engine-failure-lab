import { expect, it } from "vitest";
import * as T from "three";
import { Engine } from "../src/simulation/engine";
import { AssemblyBuilder } from "../src/graphics/geometry";
import { ImpactLeaks } from "../src/graphics/impact-leaks";
import {
  impactBasis,
  impactComposition,
  impactMouthPoint,
} from "../src/graphics/impact-profile";

function fracturedBlock(target: "block" | "oil" = "block") {
  const root = new T.Group();
  const b = new AssemblyBuilder(root);
  b.mesh(new T.BoxGeometry(1, 1, 1), [0, 1.5, 0], 0x888888, "block");
  const e = new Engine();
  const strike = {
    mesh: 0,
    target,
    cylinder: 0,
    energy: 200,
    point: [0, 0, 0.5] as [number, number, number],
    normal: [0, 0, 1] as [number, number, number],
  };
  e.strike(strike);
  e.strike(strike);
  Object.assign(e.state, { time: 0.2, rpm: 2000, oilPressure: 3 });
  const leaks = new ImpactLeaks(b.zones);
  const drops = leaks.group.children.find(
    (o) => o instanceof T.InstancedMesh,
  ) as T.InstancedMesh;
  return { root, e, leaks, drops };
}
it("shows oil from a fractured block even after its coolant reservoir is empty", () => {
  const { root, e, leaks, drops } = fracturedBlock();
  e.state.coolantLevel = 0;
  expect(e.state.impactLeaks!.oil).toBeGreaterThan(0);
  leaks.update(e.state, root);
  expect(drops.count).toBeGreaterThan(0);
  const color = new T.Color();
  drops.getColorAt(0, color);
  expect(color.getHex()).toBe(0x69431d);
});
it("starts sheet leakage at its actual tear beside the contact bowl", () => {
  const { root, e, leaks, drops } = fracturedBlock("oil");
  e.state.time = 0;
  const hit = e.state.impacts!.at(-1)!;
  const source = new T.Vector3(...hit.point).addScaledVector(
    impactBasis(hit).across,
    hit.radius * 0.3,
  );
  const expected = impactComposition(e.state.impacts!)(source);
  expected.y += 1.5;
  expected.x += Math.sin(hit.id) * 0.015;
  leaks.update(e.state, root);
  const matrix = new T.Matrix4();
  drops.getMatrixAt(0, matrix);
  const actual = new T.Vector3().setFromMatrixPosition(matrix);
  expect(actual.distanceTo(expected)).toBeLessThan(1e-6);
});
it("renders both recorded fluid channels at the same block wound and stops an emptied one", () => {
  const { root, e, leaks, drops } = fracturedBlock();
  const colors = () => {
    const set = new Set<number>(),
      color = new T.Color();
    for (let i = 0; i < drops.count; i++) {
      drops.getColorAt(i, color);
      set.add(color.getHex());
    }
    return set;
  };
  leaks.update(e.state, root);
  expect(colors()).toEqual(new Set([0x54acba, 0x69431d]));
  e.state.oilLevel = 0;
  leaks.update(e.state, root);
  expect(colors()).toEqual(new Set([0x54acba]));
  e.state.coolantLevel = 0;
  leaks.update(e.state, root);
  expect(drops.count).toBe(0);
  expect(drops.visible).toBe(false);
});

it("keeps a sheet outlet on its struck skin after an opposite-side dent", () => {
  const { root, e, leaks, drops } = fracturedBlock("oil");
  const panel = root.children[0] as T.Mesh;
  panel.geometry.dispose();
  panel.geometry = new T.BoxGeometry(1, 1, 0.03);
  e.state.time = 0;
  const wound = e.state.impacts!.at(-1)!;
  Object.assign(wound, {
    point: [0, 0, 0.015],
    normal: [0, 0, 1],
    radius: 0.22,
    depth: 0.09,
    material: "thin",
    crack: true,
  });
  e.state.impacts = [
    {
      ...wound,
      id: wound.id - 1,
      point: [0, 0, -0.015],
      normal: [0, 0, -1],
      crack: false,
    },
    wound,
  ];
  const expected = impactComposition(e.state.impacts)(
    impactMouthPoint(wound),
    new T.Vector3(...wound.normal),
  );
  expected.y += 1.5;
  expected.x += Math.sin(wound.id) * 0.015;
  leaks.update(e.state, root);
  expect(drops.count).toBeGreaterThan(0);
  const matrix = new T.Matrix4();
  drops.getMatrixAt(0, matrix);
  expect(
    new T.Vector3().setFromMatrixPosition(matrix).distanceTo(expected),
  ).toBeLessThan(1e-6);
});
