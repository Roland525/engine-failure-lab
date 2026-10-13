import { expect, it, vi, afterEach } from "vitest";
import {
  gatePoint,
  routeLever,
  detentGear,
  GearLever,
} from "../src/ui/shifter";
it("routes gear changes through the neutral corridor instead of jumping across a gate", () => {
  const first = gatePoint(1);
  const blocked = routeLever(first, { x: 100, y: 20 });
  expect(blocked.x).toBe(20);
  const neutral = routeLever(first, { x: 20, y: 55 });
  const across = routeLever(neutral, { x: 100, y: 55 });
  expect(detentGear(routeLever(across, { x: 100, y: 20 }))).toBe(5);
});
class Node extends EventTarget {
  style = { left: "", top: "" };
  disabled = false;
  classes = new Set<string>();
  classList = {
    add: (s: string) => this.classes.add(s),
    remove: (s: string) => this.classes.delete(s),
  };
  querySelector() {
    return null;
  }
  setAttribute() {}
  focus() {}
  setPointerCapture() {}
  getBoundingClientRect() {
    return { left: 0, top: 0, width: 120, height: 110 };
  }
}
function pointer(node: EventTarget, type: string, x = 20, y = 20, id = 1) {
  const event = new Event(type, { cancelable: true });
  Object.assign(event, { clientX: x, clientY: y, button: 0, pointerId: id });
  node.dispatchEvent(event);
}
afterEach(() => vi.unstubAllGlobals());
it("holds the dragged pose through live updates, ignores another finger and engages once on release", () => {
  const windowNode = new EventTarget();
  vi.stubGlobal("window", windowNode);
  const plate = new Node(),
    knob = new Node(),
    choose = vi.fn();
  const lever = new GearLever(
    plate as unknown as HTMLElement,
    knob as unknown as HTMLButtonElement,
    choose,
  );
  pointer(knob, "pointerdown", 60, 55);
  pointer(knob, "pointermove", 20, 20);
  const pose = knob.style.left;
  lever.update(0, false);
  expect(knob.style.left).toBe(pose);
  pointer(knob, "pointerup", 20, 20, 2);
  expect(choose).not.toHaveBeenCalled();
  pointer(knob, "pointerup");
  expect(choose).toHaveBeenCalledExactlyOnceWith(1);
});
it("cancels a captured drag on blur and replay without committing a gear", () => {
  const windowNode = new EventTarget();
  vi.stubGlobal("window", windowNode);
  const plate = new Node(),
    knob = new Node(),
    choose = vi.fn();
  const lever = new GearLever(
    plate as unknown as HTMLElement,
    knob as unknown as HTMLButtonElement,
    choose,
  );
  pointer(knob, "pointerdown", 60, 55);
  pointer(knob, "pointermove", 20, 20);
  windowNode.dispatchEvent(new Event("blur"));
  pointer(knob, "pointerup");
  expect(choose).not.toHaveBeenCalled();
  pointer(knob, "pointerdown", 60, 55);
  pointer(knob, "pointermove", 20, 20);
  lever.update(0, true);
  expect(plate.classes.has("dragging")).toBe(false);
  pointer(knob, "pointerup");
  expect(choose).not.toHaveBeenCalled();
});
it("snaps all five gears and neutral, without inventing a sixth gate", () => {
  for (let gear = 0; gear <= 5; gear++)
    expect(detentGear(gatePoint(gear))).toBe(gear);
  expect(detentGear(routeLever({ x: 100, y: 55 }, { x: 100, y: 95 }))).toBe(0);
});
