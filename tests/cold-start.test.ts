import { describe, expect, it } from "vitest";
import { Engine } from "../src/simulation/engine";
import { defaultSetup } from "../src/data/catalog";

function advance(engine: Engine, seconds: number) {
  for (let i = 0; i < seconds * 120; i++) engine.step(1 / 120);
}

function attempt(engine: Engine) {
  engine.ignition = true;
  engine.starter = true;
  advance(engine, 5);
  engine.starter = false;
  advance(engine, 2);
}

function arctic(oilGrade: "0W-20" | "20W-50" = "20W-50") {
  return new Engine({ ...defaultSetup, ambient: -40, oilGrade });
}

describe("retained cold-start warmth", () => {
  it("repeated finite attempts overcome thick oil and sustain cold idle", () => {
    const engine = arctic();
    attempt(engine);
    expect(engine.state.status).toBe("STALLED");
    expect(engine.state.startAttempts).toBe(1);
    expect(engine.state.rpm).toBeLessThan(210);
    expect(engine.state.startWarmth).toBeGreaterThan(0.05);

    for (let i = 0; i < 7 && engine.state.status !== "RUNNING"; i++)
      attempt(engine);
    expect(engine.state.status).toBe("RUNNING");
    expect(engine.state.startAttempts).toBeGreaterThan(1);
    expect(engine.state.startAttempts).toBeLessThanOrEqual(8);
    advance(engine, 120);
    expect(engine.state.status).toBe("RUNNING");
    expect(engine.state.rpm).toBeGreaterThan(600);
    expect(engine.state.rpm).toBeLessThan(1400);
    expect(engine.state.rpm).toBeCloseTo(engine.state.idleTargetRpm!, -2);
    expect(engine.state.wear).toBeLessThan(0.02);
  });

  it("thin oil starts on the first attempt while the first thick-oil attempt drags", () => {
    const thin = arctic("0W-20"),
      thick = arctic();
    attempt(thin);
    attempt(thick);
    expect(thin.state.status).toBe("RUNNING");
    expect(thin.state.startAttempts).toBe(1);
    expect(thick.state.status).toBe("STALLED");
    expect(thin.state.rpm).toBeGreaterThan(thick.state.rpm + 500);
  });

  it("counts starter edges once and keeps useful warmth during a short pause", () => {
    const engine = arctic();
    engine.ignition = true;
    engine.starter = true;
    advance(engine, 5);
    expect(engine.state.startAttempts).toBe(1);
    const warmth = engine.state.startWarmth;
    engine.starter = false;
    advance(engine, 2);
    expect(engine.state.startAttempts).toBe(1);
    expect(engine.state.startWarmth).toBeGreaterThan(warmth * 0.9);
    engine.starter = true;
    advance(engine, 5);
    expect(engine.state.startAttempts).toBe(2);
    expect(engine.state.startWarmth).toBeGreaterThan(warmth * 1.5);
  });

  it("loses accumulated warmth after a long cold soak", () => {
    const engine = arctic();
    attempt(engine);
    const warmth = engine.state.startWarmth;
    engine.ignition = false;
    advance(engine, 300);
    expect(engine.state.startWarmth).toBeLessThan(warmth * 0.1);
    attempt(engine);
    expect(engine.state.status).toBe("STALLED");
  });

  it("repair clears attempts and warmth and the next starter edge counts anew", () => {
    const engine = arctic();
    engine.ignition = true;
    engine.starter = true;
    advance(engine, 5);
    engine.repair();
    expect(engine.state.startAttempts).toBe(0);
    expect(engine.state.startWarmth).toBe(0);
    attempt(engine);
    expect(engine.state.startAttempts).toBe(1);
    expect(engine.state.status).toBe("STALLED");
  });

  it("ambient conditioning resets a stopped engine including retained warmth", () => {
    const engine = arctic();
    attempt(engine);
    engine.configure({ ambient: -30 });
    expect(engine.state.startAttempts).toBe(0);
    expect(engine.state.startWarmth).toBe(0);
    for (const temperature of [
      engine.state.oilTemp,
      engine.state.headTemp,
      engine.state.blockTemp,
      engine.state.coolantTemp,
      engine.state.exhaustTemp,
      engine.state.turboTemp,
      ...engine.state.cylinders.map((c) => c.temp),
    ])
      expect(temperature).toBe(-30);
    attempt(engine);
    expect(engine.state.startAttempts).toBe(1);
  });

  it("changing oil during a pause retains the accumulated warmth", () => {
    const engine = arctic();
    attempt(engine);
    const warmth = engine.state.startWarmth;
    engine.configure({ oilGrade: "0W-20" });
    expect(engine.state.startWarmth).toBe(warmth);
    attempt(engine);
    expect(engine.state.status).toBe("RUNNING");
    expect(engine.state.startAttempts).toBe(2);
  });
});
