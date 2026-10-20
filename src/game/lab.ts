import { Engine } from "../simulation/engine";
import { History } from "../core/history";
import { LabScene } from "../graphics/scene";
import { EngineAudio } from "../audio/engine-audio";
import { LabUI, gearboxTuneLabel } from "../ui/lab-ui";
import { experimentHint } from "../ui/experiment-labels";
import {
  loadSave,
  storeSave,
  validateSave,
  exportSave,
  withChangedSetupFields,
} from "../persistence/save";
import { defaultSetup, parts } from "../data/catalog";
import type { View, PartSlot } from "../core/types";
import { clamp } from "../core/math";
import { experiments, resolveExperimentPatch } from "./experiments";
import { tunes, gearboxTunes, resolveTunePatch } from "../data/tuning";
import { engineSetup, getEngineSpec } from "../data/engines";
export class Lab {
  save = loadSave();
  // The policy bounds what is APPLIED to the engine; the stored values stay as
  // the player set them. The engine therefore gets the resolved setup while
  // `this.save.setup` keeps the values the file carried, so loading an old
  // save never rewrites it - and the record is only changed for the fields the
  // user actually changes (see `withChangedSetupFields`).
  engine = new Engine(
    {
      ...this.save.setup,
      ...resolveTunePatch(
        this.save.setup,
        getEngineSpec(this.save.setup.engineId).id,
      ),
    },
    this.save.seed,
  );
  history = new History();
  private failureHistory?: History;
  ui: LabUI;
  scene: LabScene;
  audio = new EngineAudio();
  paused = false;
  speed = 1;
  private menuOpen = false;
  private debugOn = false;
  private exploded = false;
  private replay = false;
  private replayPlaying = true;
  private replaySpeed = 0.25;
  private replayPosition = 0;
  private accumulator = 0;
  private last = 0;
  private fps = 60;
  private frame = 0;
  private failureHandled = false;
  private gasSources = new Set<string>();
  private clutchSources = new Set<string>();
  private brakeSources = new Set<string>();
  private lastFailureKey = "";
  private starterUntil = 0;
  private starterSources = new Set<string>();
  private autosave = 0;
  private impactSlowUntil = 0;
  constructor() {
    // Saved stand-load values belong to legacy builds, not the vehicle drivetrain.
    this.engine.configure({ load: 0 });
    this.ui = new LabUI((a, v) => this.action(a, v));
    this.ui.syncSetup(this.engine.setup);
    this.ui.setThrottle(0);
    this.audio.volume = this.save.settings.volume;
    this.scene = new LabScene(
      this.ui.el("scene"),
      this.save.settings.quality,
      (index) => {
        this.ui.selectCylinder(index);
        this.ui.showMenu(this.save, "diagnostics");
        this.ui.telemetryTab("cylinder");
        this.scene.selectCylinder(index);
      },
    );
    this.scene.onTemperature = (hit) => this.ui.showTemperature(hit);
    this.scene.onImpactTarget = (name) =>
      (this.ui.el("impact-target").textContent = name || "Молоток");
    this.scene.onStrike = (strike) => {
      if (this.replay || this.paused) {
        this.ui.toast(
          this.replay ? "Повтор: удары отключены" : "Пауза: удары отключены",
        );
        return false;
      }
      void this.audio.unlock();
      const success = this.engine.strike(strike);
      if (success) {
        this.history.record(this.engine.state, true);
        this.ui.toast(this.engine.events.at(-1)!.message);
      } else this.ui.toast("Достигнут предел следов удара: 64");
      return success;
    };
    this.engine.log("Стенд готов. Запусти двигатель или выбери условия теста.");
    this.history.record(this.engine.state);
    window.addEventListener("keydown", (e) => {
      const target = e.target as HTMLElement;
      const typing =
        target.tagName === "TEXTAREA" ||
        (target.tagName === "SELECT" && target.id !== "gear") ||
        (target instanceof HTMLInputElement &&
          target.type !== "range" &&
          target.type !== "checkbox");
      if (e.code === "F3") {
        e.preventDefault();
        this.debugOn = !this.debugOn;
      }
      if (e.code === "Escape") this.ui.closeModal();
      if (typing) return;
      if (e.code === "KeyS") {
        e.preventDefault();
        if (!e.repeat) this.action("starter", "key-s");
      }
      if (
        e.code === "Space" &&
        !["BUTTON", "A", "SUMMARY", "SELECT"].includes(target.tagName)
      ) {
        e.preventDefault();
        if (!e.repeat) this.action("pause");
      }
      if (e.code === "KeyW" && !this.replay && !this.engine.state.seized) {
        e.preventDefault();
        if (!e.repeat) this.action("gas-hold", "key-w");
      }
      if (e.code === "KeyB") {
        e.preventDefault();
        if (!e.repeat) this.action("brake-hold", "key-b");
      }
      if (["KeyQ", "KeyE"].includes(e.code)) {
        e.preventDefault();
        if (!e.repeat) this.action("shift", e.code === "KeyQ" ? "-1" : "1");
      }
    });
    window.addEventListener("keyup", (e) => {
      if (e.code === "KeyW") this.action("gas-release", "key-w");
      if (e.code === "KeyS") this.action("starter-release", "key-s");
      if (e.code === "KeyC") this.action("clutch-release", "key-c");
      if (e.code === "KeyB") this.action("brake-release", "key-b");
    });
    window.addEventListener("blur", () => {
      this.releaseGas();
      this.action("starter-release");
      this.releasePedals();
    });
    this.ui
      .el("import-file")
      .addEventListener(
        "change",
        (e) => void this.importFile((e.target as HTMLInputElement).files?.[0]),
      );
    window.addEventListener("beforeunload", () => this.persist());
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        this.releaseGas();
        this.action("starter-release");
        this.releasePedals();
        this.audio.update(this.engine.state, 0, true);
        this.accumulator = 0;
        this.last = performance.now();
      }
    });
    requestAnimationFrame((t) => this.loop(t));
  }
  private releaseGas(source?: string) {
    if (source && !this.gasSources.delete(source)) return;
    if (!source) this.gasSources.clear();
    this.ui.setGasHeld(this.gasSources.size > 0);
    if (this.gasSources.size) return;
    this.engine.throttle = 0;
    this.ui.setThrottle(0);
  }
  private pedal(kind: "clutch" | "brake", held: boolean, source?: string) {
    const sources = kind === "clutch" ? this.clutchSources : this.brakeSources;
    if (held) sources.add(source ?? "manual");
    else if (source) sources.delete(source);
    else sources.clear();
    this.engine[kind] = sources.size ? 1 : 0;
    this.ui.setPedalHeld(kind, sources.size > 0);
  }
  private releasePedals() {
    this.pedal("clutch", false);
    this.pedal("brake", false);
  }
  private persist() {
    // The save is written from the record, not from the engine's setup. The
    // engine holds the resolved build - the policy's bounds - while the record
    // holds the values the player set. Copying the engine's setup over the
    // record would let the policy rewrite a stored value the user never
    // touched, which is the SaveData v1 compatibility hazard.
    this.ui.el("save-status").textContent = storeSave(this.save)
      ? "Сборка сохранена автоматически"
      : "Хранилище недоступно. Сохрани сборку в файл.";
  }
  private rebuild() {
    this.starterSources.clear();
    this.audio.reset();
    this.engine.repair();
    this.scene.selectCylinder(-1);
    this.scene.preset("Overview");
    this.history.clear();
    this.failureHistory = undefined;
    this.history.record(this.engine.state);
    this.ui.resetGraph();
    this.releaseGas();
    this.releasePedals();
    this.lastFailureKey = "";
    this.failureHandled = false;
    this.replay = false;
    this.accumulator = 0;
    this.starterUntil = 0;
    this.impactSlowUntil = 0;
    this.paused = false;
    this.speed = 1;
    (this.ui.el("speed") as HTMLSelectElement).value = "1";
    this.ui.toast("Двигатель пересобран. Можно начать новый опыт.");
  }
  private action(action: string, value?: string) {
    switch (action) {
      case "engine": {
        if (value !== "i4-turbo" && value !== "bmw-s85" && value !== "audi-ea837") break;
        if (this.replay) {
          this.ui.syncSetup(this.engine.setup);
          this.ui.toast("Сначала выйди из повтора, чтобы сменить двигатель.");
          break;
        }
        if (value === (this.engine.setup.engineId ?? "i4-turbo")) break;
        this.engine = new Engine({ ...engineSetup(value), load: 0 }, this.engine.seed);
        // Switching the engine replaces the whole build, so the record is
        // replaced with it - the player chose a new build, not a new value for
        // one field.
        this.save.setup = structuredClone(this.engine.setup);
        this.rebuild();
        this.ui.syncSetup(this.engine.setup);
        this.persist();
        this.ui.toast(`${getEngineSpec(value).name} установлен. Новый опыт готов к запуску.`);
        break;
      }
      case "close-modal":
        this.ui.closeModal();
        this.menuOpen = false;
        break;
      case "conditions":
      case "tuning":
      case "diagnostics":
      case "settings":
      case "help":
        this.ui.showMenu(this.save, action);
        break;
      case "tool": {
        const active = value === "hammer";
        this.scene.setHammer(active);
        this.ui.el("hammer-settings").hidden = !active;
        this.ui.root
          .querySelectorAll<HTMLElement>('[data-action="tool"]')
          .forEach((b) => {
            const selected = b.dataset.value === value;
            b.classList.toggle("active", selected);
            b.setAttribute("aria-pressed", String(selected));
          });
        break;
      }
      case "hammer-energy":
        this.scene.hammerEnergy = clamp(Number(value), 5, 200);
        this.ui.el("hammer-energy-value").textContent =
          `${this.scene.hammerEnergy} J`;
        break;
      case "tune":
      case "gearbox-tune": {
        if (this.replay) break;
        const tune = (action === "tune" ? tunes : gearboxTunes)[value ?? ""];
        if (!tune) break;
        // Both catalogues are resolved against the loaded engine, so the policy
        // of the recorded W4-TUNE-001 decision (P1-P5) holds at the single
        // apply point: the limiter, the turbo part, the boost per induction,
        // the oil fill and grade, and the gearbox floor. A gearbox tune may
        // raise the ratings but never lower them below the engine's own.
        const engineId = getEngineSpec(this.engine.setup.engineId).id;
        const patch = tune.patch;
        this.engine.configure(resolveTunePatch(patch, engineId));
        // A tune changes the fields it names and nothing else, so the record
        // takes those fields - the values the player chose - and keeps every
        // other stored value as it was.
        this.save.setup = withChangedSetupFields(
          this.save.setup,
          patch,
          Object.keys(patch),
        );
        this.ui.syncSetup(this.engine.setup);
        // The confirmation must state the rating that was actually installed,
        // not the preset's raw number: the stock gearbox option installs
        // 650 Nm on the S85 and 550 Nm on the Audi, and the label the UI shows
        // for that button is resolved the same way. Using the same helper
        // keeps the toast and the button from ever disagreeing.
        this.ui.toast(
          gearboxTuneLabel(tune, engineId) +
            " установлена; существующие повреждения сохранены",
        );
        this.persist();
        break;
      }
      case "ignition":
        if (!this.replay) {
          this.engine.ignition = true;
          void this.audio.unlock();
        }
        break;
      case "starter":
        if (this.replay || this.engine.state.status === "RUNNING") break;
        this.starterSources.add(value ?? "manual");
        if (this.engine.starter) break;
        void this.audio.unlock();
        this.engine.ignition = true;
        this.engine.starter = true;
        this.starterUntil = Infinity;
        this.paused = false;
        this.engine.log(
          "Стартер включён. Отпусти кнопку или S, чтобы остановить прокрутку.",
        );
        break;
      case "starter-release":
        if (value) this.starterSources.delete(value);
        else this.starterSources.clear();
        if (this.starterSources.size) break;
        this.engine.starter = false;
        this.starterUntil = 0;
        break;
      case "stop":
        if (this.replay) break;
        this.starterSources.clear();
        this.engine.ignition = false;
        this.engine.starter = false;
        this.releaseGas();
        this.releasePedals();
        break;
      case "repair":
        this.rebuild();
        break;
      case "repair-gearbox":
        if (this.replay) break;
        this.engine.serviceTransmission();
        this.ui.syncSetup(this.engine.setup);
        this.ui.toast(
          "Коробка восстановлена; повреждения двигателя сохраняются",
        );
        this.persist();
        break;
      case "gas-hold":
        if (this.replay || this.engine.state.seized) break;
        this.gasSources.add(value ?? "manual");
        this.ui.setGasHeld(true);
        void this.audio.unlock();
        break;
      case "gas-release":
        this.releaseGas(value);
        break;
      case "clutch-hold":
      case "brake-hold":
        if (!this.replay)
          this.pedal(
            action.startsWith("clutch") ? "clutch" : "brake",
            true,
            value,
          );
        break;
      case "clutch-release":
      case "brake-release":
        this.pedal(
          action.startsWith("clutch") ? "clutch" : "brake",
          false,
          value,
        );
        break;
      case "gear":
      case "shift":
        if (!this.replay)
          this.engine.setGear(
            action === "gear"
              ? Number(value)
              : this.engine.state.gear + Number(value),
          );
        break;
      case "experiment": {
        const experiment = experiments[value ?? ""];
        if (!experiment) break;
        // The experiment patch is resolved against the loaded engine. The
        // resolver covers the old inline neutralisation (boost, turboOilLeak)
        // and, in addition, the limiter, the turbo part, the oil and the
        // gearbox floor.
        const engineId = getEngineSpec(this.engine.setup.engineId).id;
        this.engine.configure({
          ...engineSetup(this.engine.setup.engineId),
          ...resolveExperimentPatch(value ?? "", engineId),
          load: 0,
        });
        this.rebuild();
        this.ui.syncSetup(this.engine.setup);
        // The hint and the toast come from the same resolved value the drawer
        // shows. The resolver neutralises the boost on an engine that cannot
        // deliver it, so the static hint would advertise a boost the engine
        // will not give - one helper, one source of truth, no second copy of
        // the policy here.
        const hint = experimentHint(value ?? "", engineId);
        this.ui.el("experiment-hint").textContent = hint;
        this.ui.toast(hint);
        // A ready experiment replaces the current build - the drawer says so -
        // so the record is replaced with the build that was installed.
        this.save.setup = structuredClone(this.engine.setup);
        this.persist();
        break;
      }
      case "throttle":
        if (!this.replay) {
          this.engine.throttle = clamp(Number(value) / 100);
          this.ui.setThrottle(this.engine.throttle);
          void this.audio.unlock();
        }
        break;
      case "ambient": {
        const applied = {
          ambient: Math.max(-80, Math.min(120, Number(value))),
        };
        this.engine.configure(applied);
        this.save.setup = withChangedSetupFields(
          this.save.setup,
          applied,
          ["ambient"],
        );
        this.ui.syncSetup(this.engine.setup);
        break;
      }
      case "setup": {
        // The manual path is a patch application too, so it goes through the
        // resolver like the tune and experiment paths: the policy is enforced
        // at the single apply point, and the value the player sees is the
        // value that is installed. Without this the setup drawer could set a
        // limiter past the engine's redline - and the fuel cut would then
        // never fire - or an oil fill past the capacity.
        //
        // Only the field the user just changed is written back to the record.
        // Every other stored value stays as it was, so the policy bounds what
        // is applied to the engine without rewriting a stored value the user
        // did not edit.
        const engineId = getEngineSpec(this.engine.setup.engineId).id;
        const patch = this.ui.readSetup(value!);
        this.engine.configure(resolveTunePatch(patch, engineId));
        // The file keeps the player's own value for the field they just
        // changed - the clamp is a runtime ceiling, not a data migration - and
        // every other stored value stays as it was, so the policy bounds what
        // is applied to the engine without rewriting a stored value the user
        // did not edit.
        this.save.setup = withChangedSetupFields(
          this.save.setup,
          patch,
          [value!],
        );
        this.ui.syncSetup(this.engine.setup);
        break;
      }
      case "equip": {
        if (this.replay) break;
        const p = parts.find((p) => p.id === value);
        if (p) {
          if (p.slot === "turbo" && getEngineSpec(this.engine.setup.engineId).induction !== "turbo") break;
          const patch = {
            parts: { ...this.engine.setup.parts, [p.slot]: p.id },
          };
          this.engine.configure(
            resolveTunePatch(patch, getEngineSpec(this.engine.setup.engineId).id),
          );
          this.save.setup = withChangedSetupFields(
            this.save.setup,
            patch,
            ["parts"],
          );
          this.ui.syncSetup(this.engine.setup);
          this.persist();
        }
        break;
      }
      case "stock":
        if (this.replay) break;
        if (Object.hasOwn(defaultSetup.parts, value!)) {
          const patch = {
            parts: {
              ...this.engine.setup.parts,
              [value as PartSlot]: "stock",
            },
          };
          this.engine.configure(
            resolveTunePatch(patch, getEngineSpec(this.engine.setup.engineId).id),
          );
          this.save.setup = withChangedSetupFields(
            this.save.setup,
            patch,
            ["parts"],
          );
          this.ui.syncSetup(this.engine.setup);
          this.persist();
        }
        break;
      case "select-cylinder":
        this.scene.selectCylinder(Number(value));
        break;
      case "focus-cylinder":
        this.ui.closeModal();
        this.scene.focusCylinder(this.ui.selectedCylinder);
        this.ui.setView("X-Ray");
        break;
      case "exploded":
        this.exploded = !this.exploded;
        this.scene.setExploded(this.exploded);
        this.ui.el("exploded").classList.toggle("active", this.exploded);
        this.ui
          .el("exploded")
          .setAttribute("aria-pressed", String(this.exploded));
        break;
      case "view":
        this.scene.setView(value as View);
        this.ui.setView(value as View);
        break;
      case "inspect-parts":
        this.ui.closeModal();
        this.scene.setView("X-Ray");
        this.ui.setView("X-Ray");
        break;
      case "camera":
        if (
          value === "Starter" ||
          value === "Transmission" ||
          value === "Exhaust" ||
          value === "Cooling"
        )
          this.ui.closeModal();
        this.scene.preset(value!);
        break;
      case "pause":
        if (this.replay) {
          this.replayPlaying = !this.replayPlaying;
          this.ui.el("replay-pause").textContent = this.replayPlaying
            ? "Ⅱ"
            : "▶";
        } else this.paused = !this.paused;
        break;
      case "speed":
        this.speed = Number(value);
        break;
      case "volume":
        this.save.settings.volume = Number(value);
        this.audio.volume = Number(value);
        this.persist();
        break;
      case "quality":
        this.save.settings.quality = Number(value);
        this.scene.setQuality(Number(value));
        this.persist();
        break;
      case "export":
        this.persist();
        exportSave(this.save);
        break;
      case "import":
        (this.ui.el("import-file") as HTMLInputElement).click();
        break;
      case "failure-close":
        this.ui.el("failure-panel").hidden = true;
        break;
      case "report":
        this.ui.showFailure(this.engine.state);
        break;
      case "replay":
        if (!this.engine.state.failure || !this.history.frames.length) break;
        this.releaseGas();
        this.releasePedals();
        this.action("starter-release");
        this.replay = true;
        this.replayPosition = 0;
        this.replaySpeed = 0.25;
        this.replayPlaying = true;
        this.ui.closeModal();
        this.ui.el("failure-panel").hidden = true;
        (this.ui.el("replay-speed") as HTMLSelectElement).value = ".25";
        this.ui.el("replay-transport").hidden = false;
        this.ui.el("replay-pause").textContent = "Ⅱ";
        this.scene.setView("X-Ray");
        this.ui.setView("X-Ray");
        break;
      case "scrub":
        this.replayPosition = Number(value) / 1000;
        this.replayPlaying = false;
        this.ui.el("replay-pause").textContent = "▶";
        break;
      case "replay-pause":
        this.replayPlaying = !this.replayPlaying;
        this.ui.el("replay-pause").textContent = this.replayPlaying ? "Ⅱ" : "▶";
        break;
      case "replay-speed":
        this.replaySpeed = Number(value);
        break;
      case "replay-exit":
        this.replay = false;
        this.ui.setThrottle(this.engine.throttle);
        this.ui.el("replay-transport").hidden = true;
        break;
      case "force":
        this.engine.forceFailure();
        break;
    }
  }
  private async importFile(file?: File) {
    if (!file) return;
    try {
      if (file.size > 100000) throw new Error("Файл слишком большой");
      const parsed = validateSave(JSON.parse(await file.text()));
      if (!parsed) throw new Error("Некорректная или несовместимая сборка");
      this.save = parsed;
      // The imported file is the record and keeps its stored values; the
      // engine gets the resolved build, so the policy bounds what is applied
      // without rewriting the imported values.
      this.engine = new Engine(
        {
          ...parsed.setup,
          ...resolveTunePatch(
            parsed.setup,
            getEngineSpec(parsed.setup.engineId).id,
          ),
        },
        parsed.seed,
      );
      this.engine.configure({ load: 0 });
      this.audio.volume = parsed.settings.volume;
      this.scene.setQuality(parsed.settings.quality);
      this.rebuild();
      this.ui.syncSetup(this.engine.setup);
      this.persist();
      this.ui.toast("Сборка импортирована.");
    } catch (e) {
      this.ui.toast(
        e instanceof Error ? e.message : "Не удалось импортировать сборку",
      );
    } finally {
      (this.ui.el("import-file") as HTMLInputElement).value = "";
    }
  }
  private loop(now: number) {
    const dt = Math.min(0.1, (now - this.last) / 1000 || 0);
    this.last = now;
    this.fps = this.fps * 0.95 + (dt > 0 ? 1 / dt : 60) * 0.05;
    if (document.hidden) {
      this.audio.update(this.engine.state, 0, true);
      requestAnimationFrame((t) => this.loop(t));
      return;
    }
    if (!this.menuOpen) {
      if (this.replay) {
        const captured = this.failureHistory ?? this.history;
        const duration = Math.max(
          0.05,
          captured.frames.at(-1)!.time - captured.frames[0].time,
        );
        if (this.replayPlaying) {
          this.replayPosition = clamp(
            this.replayPosition + (dt * this.replaySpeed) / duration,
          );
          if (this.replayPosition >= 1) {
            this.replayPlaying = false;
            this.ui.el("replay-pause").textContent = "▶";
          }
        }
        (this.ui.el("replay-scrub") as HTMLInputElement).value = String(
          Math.round(this.replayPosition * 1000),
        );
      } else if (!this.paused) {
        if (this.gasSources.size) {
          this.engine.throttle = clamp(this.engine.throttle + dt * 0.8);
          this.ui.setThrottle(this.engine.throttle);
        }
        this.accumulator +=
          dt * this.speed * (now < this.impactSlowUntil ? 0.2 : 1);
        while (this.accumulator >= 1 / 120) {
          this.engine.step(1 / 120);
          this.accumulator -= 1 / 120;
          if (
            this.engine.state.status === "RUNNING" ||
            this.engine.state.time > this.starterUntil
          )
            this.engine.starter = false;
          if (
            !this.engine.state.seized ||
            !this.failureHandled ||
            this.engine.state.time - (this.engine.state.failure?.time ?? 0) <
              1.4
          )
            this.history.record(this.engine.state);
          const failure = this.engine.state.failure;
          const failureKey = failure
            ? `${failure.time}:${failure.type}:${failure.cylinder}`
            : "";
          if (failure && failureKey !== this.lastFailureKey) {
            this.lastFailureKey = failureKey;
            this.failureHandled = true;
            this.history.record(this.engine.state, true);
            this.failureHistory = new History(12);
            this.failureHistory.frames = structuredClone(this.history.frames);
            this.failureHistory.record(this.engine.state, true);
            this.ui.showFailure(this.engine.state);
            this.impactSlowUntil = now + 2000;
            this.exploded = false;
            this.scene.setExploded(false);
            this.ui.el("exploded").classList.toggle("active", false);
            this.ui.el("exploded").setAttribute("aria-pressed", "false");
            if (this.engine.state.seized) this.releaseGas();
          }
          if (
            failure &&
            this.failureHistory &&
            this.engine.state.time - failure.time < 1.4
          )
            this.failureHistory.record(this.engine.state);
        }
      }
    }
    const state = this.replay
      ? (this.failureHistory ?? this.history).at(this.replayPosition)
      : this.engine.state;
    if (this.ui.sceneVisible) {
      this.scene.update(state, dt);
      if (this.ui.view !== this.scene.model.view)
        this.ui.setView(this.scene.model.view);
      if (this.exploded !== this.scene.model.exploded) {
        this.exploded = this.scene.model.exploded;
        this.ui.el("exploded").classList.toggle("active", this.exploded);
        this.ui
          .el("exploded")
          .setAttribute("aria-pressed", String(this.exploded));
      }
    }
    this.audio.update(
      state,
      state.throttle,
      this.menuOpen || (this.replay ? !this.replayPlaying : this.paused),
    );
    this.ui.animateInstruments(
      state,
      dt,
      this.replay ? !this.replayPlaying : this.paused,
      this.replay,
    );
    if (++this.frame % 4 === 0) {
      this.ui.update(
        state,
        this.replay
          ? this.engine.events.filter((event) => event.time <= state.time)
          : this.engine.events,
        this.save,
        this.engine.ignition,
        this.replay ? !this.replayPlaying : this.paused,
        this.replay,
      );
      this.ui.debug(this.engine.state, this.fps, this.save.seed, this.debugOn);
    }
    this.autosave += dt;
    if (this.autosave > 5) {
      this.autosave = 0;
      this.persist();
    }
    requestAnimationFrame((t) => this.loop(t));
  }
}
