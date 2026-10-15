import { expect, it } from "vitest";
import { Engine } from "../src/simulation/engine";
import { engineSetup } from "../src/data/engines";
import { driveCoupling } from "../src/simulation/drive-coupling";

it.each([
  [1, 3.6, 0],
  [2, 2.15, 0.35],
  [3, 1.45, 0.8],
  [4, 1.05, 0.35],
  [5, 0.82, 1],
])(
  "keeps both S85 shaft inertias constrained in gear %i (ratio %s, load %s)",
  (gear, ratio, load) => {
    const e = new Engine({ ...engineSetup("bmw-s85"), load });
    // Independent kinematic result: 60 seconds/minute, 3.6 km/h per m/s,
    // 0.31 m tyre radius and 4.1 final drive, with a fully seated healthy clutch.
    const rpmPerKph = (ratio * 4.1 * 60) / (3.6 * 0.31 * Math.PI * 2);
    e.ignition = true;
    e.throttle = 1;
    Object.assign(e.state, {
      status: "RUNNING",
      gear,
      rpm: 6000,
      speedKph: 6000 / rpmPerKph,
      time: 2,
      runStartTime: 0,
      clutch: 0,
      automaticClutch: 0,
      coolantTemp: 95,
      oilTemp: 95,
      headTemp: 95,
      blockTemp: 95,
      throttlePlate: 1,
      manifoldPressureKpa: 101,
    });
    for (let i = 0; i < 120 * 3; i++) {
      const previousRpm = e.state.rpm,
        previousSpeed = e.state.speedKph;
      e.step(1 / 120);
      expect(Math.abs(e.state.rpm - e.state.speedKph * rpmPerKph)).toBeLessThan(
        0.01,
      );
      expect(
        Math.abs(
          e.state.rpm -
            previousRpm -
            (e.state.speedKph - previousSpeed) * rpmPerKph,
        ),
      ).toBeLessThan(0.01);
    }
    expect(driveCoupling(e.state).kind).toBe("locked");
    expect(e.state.warnings).not.toContain("CLUTCH SLIP");
    expect(e.state.transmission?.clutch).toBeGreaterThan(0.999);
  },
);
