import { afterEach, expect, it, vi } from "vitest";
import { LabUI } from "../src/ui/lab-ui";

class ButtonNode extends EventTarget {
  disabled = false;
  innerHTML = "";
  style = { left: "", top: "" };
  classList = { add() {}, remove() {} };
  querySelector() {
    return null;
  }
  querySelectorAll() {
    return [];
  }
  getBoundingClientRect() {
    return { left: 0, top: 0, width: 120, height: 110 };
  }
  private attributes = new Map<string, string>();
  focus() {}
  setPointerCapture(_pointerId: number) {}
  getAttribute(name: string) {
    return this.attributes.get(name) ?? null;
  }
  setAttribute(name: string, value: string) {
    this.attributes.set(name, value);
  }
}
function fixture() {
  const nodes = new Map<string, ButtonNode>();
  const surface = new EventTarget();
  vi.stubGlobal("window", surface);
  vi.stubGlobal("document", {
    getElementById(id: string) {
      if (!nodes.has(id)) nodes.set(id, new ButtonNode());
      return nodes.get(id)!;
    },
  });
  const actions: [string, string | undefined][] = [];
  new LabUI((name, source) => actions.push([name, source]));
  return {
    gas: document.getElementById("gas-hold")!,
    starter: document.getElementById("starter")!,
    surface,
    actions,
  };
}
function input(
  target: EventTarget,
  type: string,
  values: Record<string, unknown> = {},
) {
  const event = new Event(type, { cancelable: true });
  Object.assign(event, values);
  target.dispatchEvent(event);
}
afterEach(() => vi.unstubAllGlobals());

it("releases each touch control only for its own pointer, including a second finger", () => {
  const { gas, starter, surface, actions } = fixture();
  input(starter, "pointerdown", { pointerId: 1, button: 0, isPrimary: true });
  input(gas, "pointerdown", { pointerId: 2, button: 0, isPrimary: false });
  expect(actions).toContainEqual(["gas-hold", "pointer"]);
  input(surface, "pointerup", { pointerId: 1 });
  expect(actions).toContainEqual(["starter-release", "pointer"]);
  expect(actions).not.toContainEqual(["gas-release", "pointer"]);
  input(surface, "pointercancel", { pointerId: 2 });
  expect(actions).toContainEqual(["gas-release", "pointer"]);
});

it("releases held gas on pointer capture loss and window blur", () => {
  const { gas, surface, actions } = fixture();
  input(gas, "pointerdown", { pointerId: 2, button: 0, isPrimary: true });
  input(gas, "lostpointercapture", { pointerId: 2 });
  expect(actions.at(-1)).toEqual(["gas-release", "pointer"]);
  input(gas, "pointerdown", { pointerId: 3, button: 0, isPrimary: true });
  input(surface, "blur");
  expect(actions).toContainEqual(["gas-release", undefined]);
});

it("keyboard activation releases without its generated click toggling gas back on", () => {
  const { gas, surface, actions } = fixture();
  input(gas, "keydown", { code: "Space", repeat: false });
  expect(actions).toContainEqual(["gas-hold", "button-Space"]);
  input(surface, "keyup", { code: "Space" });
  expect(actions.at(-1)).toEqual(["gas-release", "button-Space"]);
  const count = actions.length;
  input(gas, "click", { detail: 0 });
  expect(actions).toHaveLength(count);
});
