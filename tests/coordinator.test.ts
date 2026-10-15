import { afterEach, describe, expect, it, vi } from "vitest";
import { Lab } from "../src/game/lab";
import { Engine } from "../src/simulation/engine";
import { History } from "../src/core/history";
import { freshSave } from "../src/persistence/save";
import { EngineAudio } from "../src/audio/engine-audio";
import type { SaveData } from "../src/core/types";

// Constructor integration uses real input handlers; only presentation is a sink.
vi.mock("../src/ui/lab-ui", () => ({
  LabUI: class {
    syncSetup() {}
    setThrottle() {}
    setGasHeld() {}
    setPedalHeld() {}
    resetGraph() {}
    toast() {}
    el() {
      return new EventTarget();
    }
  },
}));
vi.mock("../src/graphics/scene", () => ({
  LabScene: class {
    preset() {}
    selectCylinder() {}
  },
}));

// Run the real coordinator with real simulation, progression, history and audio.
// DOM display and GPU presentation are sinks: these tests verify business state
// and which actual audio/render inputs the coordinator sends, not mock responses.
function fixture() {
  vi.stubGlobal("document", { hidden: false });
  vi.stubGlobal("requestAnimationFrame", vi.fn());
  const nodes = new Map<string, { value: string; textContent: string }>();
  const audio = new EngineAudio();
  const updateAudio = vi.spyOn(audio, "update");
  const lab = Object.assign(Object.create(Lab.prototype), {
    save: freshSave() as SaveData,
    engine: new Engine(),
    history: new History(),
    audio,
    scene: {
      update: vi.fn(),
      setView: vi.fn(),
      setExploded: vi.fn(),
      preset: vi.fn(),
      selectCylinder: vi.fn(),
      model: { view: "Normal", exploded: false },
    },
    ui: {
      sceneVisible: true,
      view: "Normal",
      update: vi.fn(),
      animateInstruments: vi.fn(),
      debug: vi.fn(),
      toast: vi.fn(),
      showFailure: vi.fn(),
      closeModal: vi.fn(),
      setThrottle: vi.fn(),
      setGasHeld: vi.fn(),
      setPedalHeld: vi.fn(),
      resetGraph: vi.fn(),
      setView: vi.fn(),
      syncSetup: vi.fn(),
      el: (id: string) => {
        if (!nodes.has(id))
          nodes.set(id, {
            value: "",
            textContent: "",
            classList: { toggle: vi.fn() },
            setAttribute: vi.fn(),
          } as never);
        return nodes.get(id)!;
      },
    },
    paused: false,
    menuOpen: false,
    speed: 1,
    accumulator: 0,
    last: 0,
    fps: 60,
    frame: 3,
    autosave: 0,
    failureHandled: false,
    debugUsed: false,
    debugOn: false,
    wHeld: false,
    gasSources: new Set<string>(),
    clutchSources: new Set<string>(),
    brakeSources: new Set<string>(),
    starterUntil: 0,
    starterSources: new Set<string>(),
    replay: false,
    replayPlaying: false,
    replayPosition: 0,
    replaySpeed: 0.25,
  });
  lab.history.record(lab.engine.state);
  return { lab, updateAudio };
}
afterEach(() => vi.unstubAllGlobals());

describe("coordinator lifecycle and diagnostic integrity", () => {
  it("switches engines as a new saved experiment with no stale inputs or replay frames", () => {
    const { lab } = fixture();
    lab.action("starter", "pointer");
    lab.action("gas-hold", "pointer");
    lab.engine.step(1 / 120);
    lab.action("engine", "bmw-s85");
    expect(lab.engine.setup.engineId).toBe("bmw-s85");
    expect(lab.engine.setup.load).toBe(0);
    expect(lab.engine.state.cylinders).toHaveLength(10);
    expect(lab.engine.ignition).toBe(false);
    expect(lab.engine.starter).toBe(false);
    expect(lab.engine.throttle).toBe(0);
    expect(lab.gasSources.size).toBe(0);
    expect(lab.history.frames).toHaveLength(1);
    expect(lab.history.at(0).cylinders).toHaveLength(10);
    expect(lab.save.setup.engineId).toBe("bmw-s85");
    lab.action("experiment", "healthy");
    expect(lab.engine.setup.engineId).toBe("bmw-s85");
    expect(lab.engine.setup.boost).toBe(0);
    expect(lab.engine.state.cylinders).toHaveLength(10);
    lab.action("engine", "i4-turbo");
    expect(lab.engine.state.cylinders).toHaveLength(4);
    expect(lab.engine.setup.oil).toBe(4.5);
  });
  it("ignores invalid engines and rejects upgrades during replay", () => {
    const { lab } = fixture();
    const engine = lab.engine;
    lab.action("engine", "not-an-engine");
    expect(lab.engine).toBe(engine);
    lab.replay = true;
    lab.action("engine", "bmw-s85");
    lab.action("equip", "forged-pistons");
    expect(lab.engine).toBe(engine);
    expect(lab.engine.setup.parts.pistons).toBe("stock");
  });
  it("experiments reset transmission tuning and keep the removed manual load disabled", () => {
    const { lab } = fixture();
    lab.engine.configure({ load: .9, gearboxRating: 750, clutchRating: 850, finalDrive: 3.6 });
    lab.action("experiment", "healthy");
    expect(lab.engine.setup.load).toBe(0);
    expect(lab.engine.state.transmission!.rating).toBe(320);
    expect(lab.engine.state.transmission!.clutchRating).toBe(450);
    expect(lab.engine.state.transmission!.finalDrive).toBe(4.1);
  });
  it("clears the failure inspection when rebuilding so normal castings are visible", () => {
    const { lab } = fixture();
    lab.engine.forceFailure("bearing");
    lab.action("repair");
    expect(lab.scene.selectCylinder).toHaveBeenCalledWith(-1);
  });
  it("allows key ON without cranking and OFF releases the starter", () => {
    const { lab } = fixture();
    lab.action("ignition");
    expect(lab.engine.ignition).toBe(true);
    expect(lab.engine.starter).toBe(false);
    lab.action("starter", "pointer");
    lab.action("starter-release", "pointer");
    expect(lab.engine.ignition).toBe(true);
    expect(lab.engine.starter).toBe(false);
    lab.action("stop");
    expect(lab.engine.ignition).toBe(false);
  });
  it("accepts extended sandbox air temperatures through the actual action", () => {
    const { lab } = fixture();
    lab.action("ambient", "-80");
    expect(lab.engine.setup.ambient).toBe(-80);
    lab.action("ambient", "120");
    expect(lab.engine.setup.ambient).toBe(120);
  });
  it("preserves the onset replay while a damaged engine remains on the stand", () => {
    const { lab } = fixture();
    lab.engine.state.status = "RUNNING";
    lab.engine.state.rpm = 3000;
    lab.engine.ignition = true;
    for (let i = 1; i <= 30; i++) lab.loop(i * 100);
    lab.engine.forceFailure("valve");
    for (let i = 31; i <= 180; i++) lab.loop(i * 100);
    expect(lab.history.frames.every((frame: any) => frame.failure)).toBe(true);
    lab.action("replay");
    lab.action("scrub", "0");
    lab.loop(18100);
    const first = lab.scene.update.mock.calls.at(-1)[0];
    expect(first.failure).toBeUndefined();
    lab.action("scrub", "1000");
    lab.loop(18200);
    const last = lab.scene.update.mock.calls.at(-1)[0];
    expect(last.failure.type).toBe("valve");
    expect(last.time - last.failure.time).toBeGreaterThan(1);
    expect(last.time - last.failure.time).toBeLessThan(1.5);
    lab.action("replay-exit");
    lab.action("repair");
    expect(lab.failureHistory).toBeUndefined();
  });
  it("keeps clutch and brake sources independent and releases them on stop", () => {
    const { lab } = fixture();
    lab.action("clutch-hold", "pointer");
    lab.action("clutch-hold", "key-c");
    lab.action("brake-hold", "key-b");
    expect(lab.engine.clutch).toBe(1);
    expect(lab.engine.brake).toBe(1);
    lab.action("clutch-release", "pointer");
    expect(lab.engine.clutch).toBe(1);
    lab.action("clutch-release", "key-c");
    expect(lab.engine.clutch).toBe(0);
    expect(lab.engine.brake).toBe(1);
    lab.action("stop");
    expect(lab.engine.brake).toBe(0);
  });
  it("starts an editable low-oil experiment as a fresh motor without keeping earlier faults", () => {
    const { lab } = fixture();
    lab.engine.forceFailure("rod");
    lab.action("experiment", "oil");
    expect(lab.engine.state.failure).toBeUndefined();
    expect(lab.engine.state.oilLevel).toBe(1);
    expect(lab.engine.setup.oil).toBe(1);
    expect(lab.engine.state.status).toBe("OFF");
  });
  it("allows a retained valve fault to crank again without repairing it", () => {
    const { lab } = fixture();
    vi.spyOn(lab.audio, "unlock").mockResolvedValue(undefined);
    lab.engine.forceFailure("valve");
    const fault = lab.engine.state.failure;
    lab.action("starter", "key-s");
    expect(lab.engine.starter).toBe(true);
    lab.loop(100);
    expect(lab.engine.state.failure).toEqual(fault);
    expect(lab.engine.state.rpm).toBeGreaterThan(0);
  });
  it.each(["stop", "repair", "blur"])(
    "does not restore held W from auto-repeat after %s",
    (release) => {
      const surface = new EventTarget();
      vi.stubGlobal("window", surface);
      vi.stubGlobal("HTMLInputElement", class {});
      vi.stubGlobal(
        "document",
        Object.assign(new EventTarget(), { hidden: false }),
      );
      vi.stubGlobal("requestAnimationFrame", vi.fn());
      const lab = new Lab() as any;
      vi.spyOn(lab.audio, "unlock").mockResolvedValue(undefined);
      const key = (repeat: boolean) => {
        const event = new Event("keydown", { cancelable: true });
        Object.assign(event, { code: "KeyW", repeat });
        surface.dispatchEvent(event);
      };
      key(false);
      expect(lab.gasSources.size).toBe(1);
      if (release === "blur") surface.dispatchEvent(new Event("blur"));
      else lab.action(release);
      expect(lab.gasSources.size).toBe(0);
      key(true);
      expect(lab.gasSources.size).toBe(0);
      expect(lab.engine.throttle).toBe(0);
      key(false);
      expect(lab.gasSources.size).toBe(1);
    },
  );

  it("keeps gas held until both pointer and W are released", () => {
    const { lab } = fixture();
    vi.spyOn(lab.audio, "unlock").mockResolvedValue(undefined);
    lab.action("gas-hold", "pointer");
    lab.loop(100);
    expect(lab.engine.throttle).toBeGreaterThan(0);
    lab.action("gas-hold", "key-w");
    lab.action("gas-release", "pointer");
    const before = lab.engine.throttle;
    lab.loop(200);
    expect(lab.engine.throttle).toBeGreaterThan(before);
    lab.action("gas-release", "key-w");
    expect(lab.engine.throttle).toBe(0);
    lab.loop(300);
    expect(lab.engine.throttle).toBe(0);
  });
  it("releasing W preserves a simultaneous pointer hold and repeated W events count once", () => {
    const { lab } = fixture();
    vi.spyOn(lab.audio, "unlock").mockResolvedValue(undefined);
    lab.action("gas-hold", "key-w");
    lab.action("gas-hold", "key-w");
    lab.action("gas-hold", "pointer");
    lab.loop(100);
    lab.action("gas-release", "key-w");
    const before = lab.engine.throttle;
    lab.loop(200);
    expect(lab.engine.throttle).toBeGreaterThan(before);
    lab.action("gas-release", "pointer");
    expect(lab.engine.throttle).toBe(0);
  });
  it.each(["gas-release", "stop", "repair"])(
    "%s clears all held gas sources",
    (action) => {
      const { lab } = fixture();
      vi.spyOn(lab.audio, "unlock").mockResolvedValue(undefined);
      lab.action("gas-hold", "pointer");
      lab.action("gas-hold", "key-w");
      lab.loop(100);
      expect(lab.engine.throttle).toBeGreaterThan(0);
      lab.action(action);
      expect(lab.engine.throttle).toBe(0);
      lab.loop(200);
      expect(lab.engine.throttle).toBe(0);
    },
  );
  it("keeps cranking until both pointer and keyboard holds are released", () => {
    const { lab } = fixture();
    vi.spyOn(lab.audio, "unlock").mockResolvedValue(undefined);
    lab.engine.configure({ ambient: -40, oilGrade: "20W-50" });
    lab.action("starter", "pointer");
    lab.loop(100);
    lab.action("starter", "key-s");
    lab.action("starter-release", "pointer");
    expect(lab.engine.starter).toBe(true);
    lab.action("starter-release", "key-s");
    expect(lab.engine.starter).toBe(false);
  });
  it("cranks for as long as the starter is held and releases without discarding warmth", () => {
    const { lab } = fixture();
    vi.spyOn(lab.audio, "unlock").mockResolvedValue(undefined);
    lab.engine.configure({ ambient: -40, oilGrade: "20W-50" });
    lab.action("starter");
    for (let i = 1; i <= 80; i++) lab.loop(i * 100);
    expect(lab.engine.state.time).toBeGreaterThan(7.9);
    expect(lab.engine.starter).toBe(true);
    expect(lab.engine.state.status).toBe("CRANKING");
    const warmth = lab.engine.state.startWarmth;
    lab.action("starter-release");
    lab.loop(8100);
    expect(lab.engine.starter).toBe(false);
    expect(lab.engine.state.startWarmth).toBeGreaterThan(warmth * 0.98);
    lab.action("starter");
    lab.loop(8200);
    expect(lab.engine.state.startAttempts).toBe(2);
  });
  it("captures a failure without awarding currency or unlocking a research task", () => {
    const { lab } = fixture();
    lab.engine.configure({ oil: 0 });
    lab.engine.ignition = true;
    lab.engine.throttle = 1;
    Object.assign(lab.engine.state, { status: "RUNNING", rpm: 5000, tick: 12 });
    lab.engine.state.cylinders[0].bearing = 0.119;
    lab.loop(9);
    expect(lab.engine.state.tick).toBe(13);
    expect(lab.engine.state.failure?.type).toBe("bearing");
    expect(lab.save.progress.completed).toEqual([]);
    expect(lab.save.progress.points).toBe(0);
    expect(lab.history.at(1).failure?.type).toBe("bearing");
    lab.engine.repair();
    expect(lab.history.at(1).failure?.type).toBe("bearing");
  });
  it("equips any known part without currency or previous unlocks", () => {
    const { lab } = fixture();
    lab.action("equip", "forged-rods");
    expect(lab.engine.setup.parts.rods).toBe("forged-rods");
    expect(lab.save.progress.points).toBe(0);
    expect(lab.save.progress.unlocked).toEqual([]);
  });
  it("a hidden document does not step or draw and silences the actual audio adapter", () => {
    const { lab, updateAudio } = fixture();
    Object.assign(document, { hidden: true });
    lab.loop(100);
    expect(lab.engine.state.tick).toBe(0);
    expect(lab.scene.update).not.toHaveBeenCalled();
    expect(updateAudio).toHaveBeenCalledWith(lab.engine.state, 0, true);
  });
  it("switching to a mobile panel keeps simulation alive without GPU rendering", () => {
    const { lab } = fixture();
    lab.ui.sceneVisible = false;
    lab.loop(100);
    expect(lab.engine.state.tick).toBeGreaterThan(0);
    expect(lab.scene.update).not.toHaveBeenCalled();
    expect(lab.ui.update).toHaveBeenCalled();
  });
  it("earlier replay frames receive historical events and historical throttle", () => {
    const { lab, updateAudio } = fixture();
    lab.engine.state.time = 1;
    lab.engine.state.throttle = 0.2;
    lab.history.clear();
    lab.history.record(lab.engine.state);
    lab.engine.state.time = 2;
    lab.engine.throttle = 1;
    lab.engine.events = [
      { time: 0.5, message: "Started", kind: "info" },
      { time: 1.5, message: "Future warning", kind: "warning" },
    ];
    lab.replay = true;
    lab.loop(9);
    expect(
      lab.ui.update.mock.calls[0][1].map(
        (event: { message: string }) => event.message,
      ),
    ).toEqual(["Started"]);
    expect(updateAudio.mock.calls[0][1]).toBe(0.2);
  });
  it("keeps controls aligned when the scene automatically inspects a replay failure", () => {
    const { lab } = fixture();
    lab.replay = true;
    lab.exploded = true;
    lab.scene.update.mockImplementation(() => {
      lab.scene.model.view = "X-Ray";
      lab.scene.model.exploded = false;
    });
    lab.loop(9);
    expect(lab.ui.setView).toHaveBeenCalledWith("X-Ray");
    expect(lab.exploded).toBe(false);
  });
});
