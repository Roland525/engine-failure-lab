import { expect, it } from "vitest";
import { Engine } from "../src/simulation/engine";
import { defaultSetup } from "../src/data/catalog";
function advance(e: Engine, n: number) {
  for (let i = 0; i < n * 120; i++) e.step(1 / 120);
}
function live(temperature = 90) {
  const e = new Engine();
  e.ignition = true;
  e.state.status = "RUNNING";
  e.state.rpm = 850;
  e.state.coolantTemp =
    e.state.headTemp =
    e.state.blockTemp =
    e.state.oilTemp =
      temperature;
  return e;
}
it("models throttle actuator lag and closed-throttle manifold vacuum", () => {
  const e = live();
  advance(e, 3);
  expect(e.state.manifoldPressureKpa).toBeLessThan(65);
  e.throttle = 1;
  advance(e, 0.025);
  expect(e.state.throttlePlate).toBeLessThan(0.8);
  advance(e, 0.7);
  expect(e.state.throttlePlate).toBeGreaterThan(0.9);
  expect(e.state.manifoldPressureKpa).toBeGreaterThan(85);
});
it("raises cold idle rather than running the same idle regardless of temperature", () => {
  const warm = live(95),
    cold = live(0);
  advance(warm, 10);
  advance(cold, 10);
  expect(warm.state.rpm).toBeGreaterThan(700);
  expect(warm.state.rpm).toBeLessThan(1000);
  expect(cold.state.rpm).toBeGreaterThan(warm.state.rpm + 150);
});
it("uses bypass flow while cold and admits the radiator gradually", () => {
  const e = live(25);
  advance(e, 1);
  expect(e.state.thermostatOpen).toBeLessThan(0.05);
  expect(e.state.coolantFlow).toBeGreaterThan(0);
  expect(e.state.radiatorFlow).toBeLessThan(0.03);
  expect(e.state.fanSpeed).toBe(0);
  expect(e.state.radiatorTemp).toBeCloseTo(20, 1);
  e.state.coolantTemp = 100;
  e.state.headTemp = 110;
  advance(e, 2);
  expect(e.state.thermostatOpen).toBeGreaterThan(0.7);
  expect(e.state.fanSpeed).toBeGreaterThan(0.3);
});
it("warms an idling healthy engine to a regulated operating temperature", () => {
  const e = live(20);
  advance(e, 600);
  expect(e.state.coolantTemp).toBeGreaterThan(80);
  expect(e.state.coolantTemp).toBeLessThan(108);
  expect(e.state.oilTemp).toBeGreaterThan(75);
  expect(e.state.status).toBe("RUNNING");
});
it("does not invent an oil leak solely from sustained factory fuel cut", () => {
  const e = live();
  e.throttle = 1;
  advance(e, 45);
  expect(e.state.oilLeak).toBe(0);
  expect(e.state.oilLevel).toBeCloseTo(4.5, 5);
});
it("accelerates through the cranking to firing transition without assigning idle RPM", () => {
  const e = new Engine();
  e.ignition = e.starter = true;
  while (e.state.status !== "RUNNING" && e.state.time < 3) e.step(1 / 120);
  expect(e.state.status).toBe("RUNNING");
  expect(e.state.rpm).toBeLessThan(500);
  e.starter = false;
  advance(e, 5);
  expect(e.state.rpm).toBeGreaterThan(800);
});
it("cuts combustion on overrun and restores a stable idle after releasing gas", () => {
  const e = live();
  e.throttle = 0.7;
  advance(e, 3);
  e.throttle = 0;
  advance(e, 0.2);
  expect(e.state.overrunCut).toBe(true);
  expect(e.state.torque).toBeLessThan(0);
  expect(e.state.cylinders.every((c) => c.combustion === 0)).toBe(true);
  advance(e, 8);
  expect(e.state.status).toBe("RUNNING");
  expect(e.state.rpm).toBeGreaterThan(700);
  expect(e.state.rpm).toBeLessThan(1000);
});
it("open thermostat slows cold warmup and a closed one overheats despite a working pump", () => {
  const normal = live(20),
    open = live(20),
    closed = live(20);
  open.configure({ thermostat: 1 });
  closed.configure({ thermostat: 2 });
  for (const e of [normal, open, closed]) advance(e, 360);
  expect(open.state.coolantTemp).toBeLessThan(normal.state.coolantTemp - 15);
  expect(closed.state.headTemp).toBeGreaterThan(normal.state.headTemp + 20);
  expect(closed.state.coolantFlow).toBeGreaterThan(0);
  expect(closed.state.radiatorFlow).toBe(0);
});
it("a blocked air filter reduces high-speed air charge and torque rather than instantly stopping idle", () => {
  const good = live(),
    blocked = live();
  blocked.configure({ airFilterRestriction: 1 });
  let a = 0,
    b = 0;
  for (let i = 0; i < 360; i++) {
    for (const e of [good, blocked]) {
      e.throttle = 0.8;
      e.state.rpm = 5000;
      e.step(1 / 120);
    }
    if (i > 240) {
      a += good.state.torque;
      b += blocked.state.torque;
    }
  }
  expect(blocked.state.manifoldPressureKpa).toBeLessThan(
    good.state.manifoldPressureKpa! - 20,
  );
  expect(b).toBeLessThan(a * 0.75);
  const idle = new Engine({ ...defaultSetup, airFilterRestriction: 1 });
  idle.ignition = idle.starter = true;
  advance(idle, 2);
  idle.starter = false;
  advance(idle, 5);
  expect(idle.state.status).toBe("RUNNING");
});
