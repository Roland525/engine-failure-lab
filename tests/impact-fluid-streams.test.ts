import { expect, it } from "vitest";
import * as T from "three";
import { Engine } from "../src/simulation/engine";
import { AssemblyBuilder } from "../src/graphics/geometry";
import { ImpactLeaks } from "../src/graphics/impact-leaks";

function fracturedBlock() {
  const root = new T.Group();
  const b = new AssemblyBuilder(root);
  b.mesh(new T.BoxGeometry(1, 1, 1), [0, 1.5, 0], 0x888888, "block");
  const e = new Engine();
  const strike = {
    mesh: 0,
    target: "block" as const,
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
