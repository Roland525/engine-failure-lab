import { expect, it } from "vitest";
import { Engine } from "../src/simulation/engine";
import { driveCoupling } from "../src/simulation/drive-coupling";

function running(gear = 5) {
  const e = new Engine();
  e.configure({ load: 0 });
  e.ignition = true;
  Object.assign(e.state, {
    status: "RUNNING",
    gear,
    rpm: 4000,
    speedKph: 139.0449,
    time: 2,
    runStartTime: 0,
    clutch: 0,
    automaticClutch: 0,
    coolantTemp: 90,
    oilTemp: 85,
    headTemp: 90,
    blockTemp: 85,
  });
  return e;
}

it.each([
  [1, 3.6],
  [2, 2.15],
  [3, 1.45],
  [4, 1.05],
  [5, 0.82],
])(
  "keeps speed and RPM proportional in factory gear %i up to the operating limit",
  (gear, ratio) => {
    const e = running(gear),
      k = (ratio * 4.1 * 60) / (3.6 * 0.31 * Math.PI * 2);
    e.state.rpm = 6800;
    e.state.speedKph = 6800 / k;
    e.throttle = 1;
    for (let i = 0; i < 120 * 15; i++) {
      const speed = e.state.speedKph,
        rpm = e.state.rpm;
      e.step(1 / 120);
      expect(Math.abs(e.state.rpm - e.state.speedKph * k)).toBeLessThan(0.01);
      expect(
        Math.abs(e.state.rpm - rpm - (e.state.speedKph - speed) * k),
      ).toBeLessThan(0.01);
      expect(e.state.rpm).toBeLessThan(7030);
    }
    expect(e.state.status).toBe("RUNNING");
    expect(e.state.transmission!.clutch).toBeGreaterThan(0.99);
  },
);

it("warns about actual slip in a healthy but insufficient clutch", () => {
  const e = running();
  e.configure({ clutchRating: 30 });
  e.state.rpm = 6500;
  e.state.speedKph = 100;
  e.throttle = 1;
  for (let i = 0; i < 120; i++) e.step(1 / 120);
  expect(e.state.transmission!.clutch).toBeGreaterThan(0.99);
  expect(driveCoupling(e.state).kind).toBe("slipping");
  expect(e.state.warnings).toContain("CLUTCH SLIP");
});

it("does not call a worn but locked clutch slipping", () => {
  const e = running();
  e.configure({ clutchHealth: 0.5 });
  e.throttle = 0.15;
  for (let i = 0; i < 120 * 2; i++) e.step(1 / 120);
  expect(driveCoupling(e.state).kind).toBe("locked");
  expect(e.state.warnings).not.toContain("CLUTCH SLIP");
});

it("distinguishes a real shift or open clutch from an overload slip", () => {
  const e = running();
  e.state.rpm = 6500;
  e.state.speedKph = 100;
  e.state.shiftRemaining = 0.2;
  expect(driveCoupling(e.state).kind).toBe("shifting");
  e.state.shiftRemaining = 0;
  e.state.clutch = 1;
  expect(driveCoupling(e.state).kind).toBe("open");
  e.state.clutch = 0.4;
  e.state.automaticClutch = 0.4;
  expect(driveCoupling(e.state).kind).toBe("engaging");
});
