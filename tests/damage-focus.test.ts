import { expect, it } from "vitest";
import { Engine } from "../src/simulation/engine";
import { DamageCamera, damageFocus } from "../src/graphics/damage-camera";
import * as T from "three";

it("keeps camera projection finite when a responsive overlay collapses the damage viewport", () => {
  for (const [width, height] of [
    [0, 100],
    [100, 0],
  ]) {
    const camera = new T.PerspectiveCamera(42, 1, 0.1, 100);
    const inspection = Object.assign(Object.create(DamageCamera.prototype), {
      panel: { hidden: false },
      viewport: {
        getBoundingClientRect: () => ({ left: 0, bottom: 100, width, height }),
      },
      camera,
    });
    const renderer = {
      setScissorTest() {
        throw new Error("Collapsed viewport must not enter the GPU pass");
      },
    } as unknown as T.WebGLRenderer;
    const canvas = {
      getBoundingClientRect: () => ({
        left: 0,
        bottom: 600,
        width: 800,
        height: 600,
      }),
    } as HTMLCanvasElement;
    expect(() => inspection.render(renderer, canvas)).not.toThrow();
    expect(camera.aspect).toBe(1);
    expect([...camera.projectionMatrix.elements].every(Number.isFinite)).toBe(
      true,
    );
  }
});

it("does not open damage inspection for a healthy stopped or running engine", () => {
  const s = new Engine().state;
  expect(damageFocus(s)).toBeUndefined();
  s.rpm = 900;
  s.status = "RUNNING";
  expect(damageFocus(s)).toBeUndefined();
});
it("isolates the cylinder losing residual film before it seizes", () => {
  const s = new Engine().state;
  s.rpm = 4000;
  s.cylinders[2].oilFilm = 0.1;
  s.cylinders[2].bearing = 0.6;
  s.cylinders[2].bearingTemp = 165;
  const focus = damageFocus(s)!;
  expect(focus.cylinder).toBe(2);
  expect(focus.type).toBe("bearing");
  expect(focus.failed).toBe(false);
  expect(focus.film).toBe(0.1);
});
it("shows gearbox bearing starvation and failure independently of engine failure", () => {
  const s = new Engine().state;
  s.rpm = 3000;
  s.transmission!.film = 0.05;
  s.transmission!.bearing = 0.08;
  const focus = damageFocus(s)!;
  expect(focus.type).toBe("gearbox");
  expect(focus.failed).toBe(true);
  expect(s.failure).toBeUndefined();
});
it("uses the recorded failure only at and after its occurrence, and clears on repair", () => {
  const e = new Engine();
  e.state.time = 10;
  e.forceFailure("rod");
  expect(damageFocus(e.state)?.type).toBe("rod");
  expect(damageFocus(e.state)?.failed).toBe(true);
  e.repair();
  expect(damageFocus(e.state)).toBeUndefined();
});
