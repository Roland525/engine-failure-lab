import type {
  EngineState,
  Setup,
  SaveData,
  LabEvent,
  View,
  EngineId,
} from "../core/types";
import { lowOilPressure, weakestEnginePart } from "../core/engine-readings";
import { driveCoupling } from "../simulation/drive-coupling";
import { mechanismNames } from "../simulation/failure-pattern";
import { layout } from "./layout";
import { failures, parts } from "../data/catalog";
import { getEngineSpec } from "../data/engines";
import { boundedInput } from "./numeric-controls";
import { diagnoseCylinder } from "./diagnosis";
import { warningLabels } from "./labels";
import { bindHoldControl } from "./hold-controls";
import {
  dashboardState,
  dialScale,
  gaugeAngle,
  NeedleDynamics,
  tachometerScale,
} from "./instruments";
import { GearLever } from "./shifter";
import { updateAuxiliaryInstruments } from "./aux-instruments";
import {
  experimentHint,
  experimentLabel,
} from "./experiment-labels";
import { experiments } from "../game/experiments";
import { tunes, gearboxTunes, resolveTunePatch } from "../data/tuning";
import {
  createIcons,
  createElement,
  Power,
  Square,
  KeyRound,
  Pause,
  Play,
  CircleHelp,
  Settings2,
  Box,
  Thermometer,
  ScanLine,
  RotateCcw,
  Layers,
  SlidersHorizontal,
  Activity,
  Wrench,
  X,
  TriangleAlert,
  Hammer,
  MousePointer2,
  Gauge,
} from "lucide";
const escape = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (x) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        x
      ]!,
  );

/**
 * Value the limiter field shows. "Без отсечки" (setup.limiter === 0) means the
 * engine's own limit applies, so the field keeps that limit instead of an
 * arbitrary constant: switching the limiter back on restores the engine's own
 * redline (8250 for the S85, 7000 for the I4 and the Audi bench limiter).
 */
export function limiterFieldValue(setup: Setup): number {
  return setup.limiter === 0
    ? getEngineSpec(setup.engineId).redline
    : setup.limiter;
}

/**
 * Label of a gearbox tune button for the selected engine.
 *
 * A gearbox tune may raise the gearbox the engine is rated for, never lower
 * it (policy P5), so the rating that will actually apply is the resolved one:
 * 650 N·m for the stock option on the S85 and 550 N·m on the Audi, while the
 * race option stays 750 N·m everywhere. The wording comes from the preset
 * record in `src/data/tuning.ts`; only the number is engine-aware, and it is
 * read from the same resolver the apply point uses, so the label cannot
 * disagree with what gets installed.
 */
export function gearboxTuneLabel(
  preset: { name: string; patch: Partial<Setup> },
  engineId: EngineId,
): string {
  const rating = resolveTunePatch(preset.patch, engineId).gearboxRating;
  if (rating === undefined) return preset.name;
  return preset.name.replace(/\d+\s*Н·м/, `${rating} Н·м`);
}
export class LabUI {
  root: HTMLElement;
  selectedCylinder = 0;
  sceneVisible = true;
  view: View = "Normal";
  private setup?: Setup;
  private graphFrames: EngineState[] = [];
  private lastTime = -Infinity;
  private toastTimer = 0;
  private lever: GearLever;
  private needles = new NeedleDynamics();
  private tachMaximum = 8000;
  private cylinderCount = 4;
  private drawerOpener: HTMLElement | null = null;
  private lastTabDirection: 1 | -1 = 1;
  constructor(private action: (a: string, v?: string) => void) {
    document.getElementById("app")!.innerHTML = layout;
    this.root = this.el("lab");
    createIcons({
      root: this.root,
      icons: {
        Power,
        Square,
        KeyRound,
        Pause,
        Play,
        CircleHelp,
        Settings2,
        Box,
        Thermometer,
        ScanLine,
        RotateCcw,
        Layers,
        SlidersHorizontal,
        Activity,
        Wrench,
        X,
        TriangleAlert,
        Hammer,
        MousePointer2,
        Gauge,
      },
    });
    this.lever = new GearLever(
      this.el("shifter-plate"),
      this.el("gear-lever") as HTMLButtonElement,
      (gear) => this.action("gear", String(gear)),
    );
    const starter = this.el("starter") as HTMLButtonElement;
    bindHoldControl(starter, (held, source) =>
      this.action(held ? "starter" : "starter-release", source),
    );
    bindHoldControl(this.el("gas-hold") as HTMLButtonElement, (held, source) =>
      this.action(held ? "gas-hold" : "gas-release", source),
    );
    for (const kind of ["brake"] as const)
      bindHoldControl(
        this.el(kind + "-hold") as HTMLButtonElement,
        (held, source) =>
          this.action(kind + (held ? "-hold" : "-release"), source),
      );
    this.root.addEventListener("click", (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>("button");
      if (!b || (b as HTMLButtonElement).disabled) return;
      if (["starter", "gas-hold", "clutch-hold", "brake-hold"].includes(b.id))
        return;
      if (b.dataset.view) this.action("view", b.dataset.view);
      else if (b.dataset.tab) this.telemetryTab(b.dataset.tab);
      else if (b.dataset.cylinder) {
        this.selectCylinder(Number(b.dataset.cylinder));
        this.action("select-cylinder", b.dataset.cylinder);
      } else if (b.dataset.action)
        this.action(b.dataset.action, b.dataset.value);
    });
    this.root.addEventListener("input", (e) => {
      const input = e.target as HTMLInputElement;
      if (input.type === "range" && input.dataset.action)
        this.action(input.dataset.action, input.value);
    });
    this.root.addEventListener("change", (e) => {
      const input = e.target as HTMLInputElement;
      if (input.dataset.part)
        this.action(
          input.value === "stock" ? "stock" : "equip",
          input.value === "stock" ? input.dataset.part : input.value,
        );
      else if (input.dataset.setting)
        this.action("setup", input.dataset.setting);
      else if (input.dataset.action && input.type !== "range")
        this.action(input.dataset.action, input.value);
    });
    this.root.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        const target = e.target as HTMLElement;
        const list = target.closest<HTMLElement>('[role="tablist"]');
        if (list && target.getAttribute("role") === "tab") {
          e.preventDefault();
          this.moveTab(list, target, e.key === "ArrowRight" ? 1 : -1);
        }
      }
    });
    // The drawer is a modal dialog, so the focus must not leave it. The
    // listeners sit on the window: once the focus has escaped the app shell,
    // the key events no longer reach it.
    window.addEventListener("keydown", (e) => {
      if (e.key !== "Tab") return;
      const drawer = this.el("drawer");
      if (drawer.hidden) return;
      const items = this.drawerFocusables();
      if (!items.length) {
        e.preventDefault();
        drawer.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement as HTMLElement | null;
      const inside = !!active && drawer.contains(active);
      this.lastTabDirection = e.shiftKey ? -1 : 1;
      if (e.shiftKey && (!inside || active === first)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (!inside || active === last)) {
        e.preventDefault();
        first.focus();
      }
    });
    // Safety net: if the focus lands outside the open dialog anyway, bring it
    // back to the edge it came from.
    window.addEventListener("focusin", (e) => {
      const drawer = this.el("drawer");
      if (drawer.hidden) return;
      const target = e.target as Node | null;
      if (target && drawer.contains(target)) return;
      const items = this.drawerFocusables();
      const back =
        this.lastTabDirection < 0 ? items[items.length - 1] : items[0];
      (back ?? drawer).focus();
    });
  }
  el(id: string) {
    return document.getElementById(id)!;
  }
  private text(id: string, value: string) {
    const el = this.el(id);
    // Only write on a real change: a live region that is rewritten with the
    // same text on every frame would be announced over and over.
    if (el.textContent !== value) el.textContent = value;
  }
  private html(id: string, value: string) {
    const el = this.el(id);
    if (el.innerHTML !== value) el.innerHTML = value;
  }
  syncSetup(setup: Setup) {
    this.setup = structuredClone(setup);
    const profile = getEngineSpec(setup.engineId);
    // The engine spec is the single source of both bounds: the oil capacity
    // is the full mark of the oil field, and the redline is the highest
    // rev/min the limiter may be set to.
    (this.el("oil") as HTMLInputElement).max = String(profile.oilCapacity);
    (this.el("limiter") as HTMLInputElement).max = String(profile.redline);
    (this.el("engine-choice") as HTMLSelectElement).value = profile.id;
    const audi = profile.id === "audi-ea837";
    const power = audi
      ? "220 кВт / ном. 300 л.с. при 5250–6500"
      : `${Math.round(profile.peakPowerKw / 0.73549875)} л.с. при ${profile.peakPowerRpm}`;
    const speedLimit = `${profile.redline} RPM${audi ? " (стендовая отсечка)" : ""}`;
    this.text(
      "engine-specification",
      `${profile.name} · ${profile.displacementLiters.toFixed(1)} л · ${profile.cylinderCount} цилиндров · ${speedLimit} · ${power} · ${profile.maxTorque} Н·м при ${audi ? "2900–4500" : profile.peakTorqueRpm}. ${audi ? "Ременной компрессор, до 0,8 bar. " : ""}Стендовая 5-МКПП.`,
    );
    this.syncCylinders(profile.cylinderCount);
    for (const id of ["boost", "turboOilLeak", "part-turbo"]) {
      const input = this.el(id) as HTMLInputElement;
      input.disabled = profile.induction !== "turbo";
      input.closest<HTMLElement>(".setting")!.hidden =
        profile.induction !== "turbo";
    }
    for (const id of ["boost", "turbo", "oilTurbo"]) {
      const button = this.root.querySelector<HTMLElement>(
        `[data-action="experiment"][data-value="${id}"]`,
      );
      if (button) button.hidden = profile.induction !== "turbo";
    }
    // An experiment may promise a boost the engine cannot deliver: the policy
    // floors the boost at the engine's own ceiling, so on the naturally
    // aspirated S85 there is no boost and on the supercharged Audi it is
    // capped. The label and the tooltip read the resolved value, so neither can
    // disagree with what the apply point will install.
    for (const id of Object.keys(experiments)) {
      const button = this.root.querySelector<HTMLElement>(
        `[data-action="experiment"][data-value="${id}"]`,
      );
      if (!button) continue;
      button.textContent = experimentLabel(id, profile.id);
      button.title = experimentHint(id, profile.id);
    }
    const scale = tachometerScale(setup);
    this.tachMaximum = scale.maximum;
    this.el("tach-needle")
      .closest("svg")!
      .querySelector(".dial-scale")!.innerHTML = dialScale(
      "tach",
      scale.maximum,
      scale.maximum / 1000,
      scale.redline,
    );
    for (const id of [
      "ambient",
      "oil",
      "oilGrade",
      "coolant",
      "boost",
      "limiter",
      "afr",
      "fan",
      "oilPump",
      "batteryCharge",
      "batteryConnected",
      "alternator",
      "spark",
      "ignitionTiming",
      "overrunFuel",
      "gasketCondition",
      "pistonCondition",
      "turboOilLeak",
      "coolantLeak",
      "oilLeakRate",
      "gearboxOil",
      "gearCondition",
      "gearboxBearingCondition",
      "synchronizerCondition",
      "damagedGear",
      "gearboxLeak",
      "thermostat",
      "airFilterRestriction",
    ] as const) {
      const el = this.el(id) as HTMLInputElement;
      if (typeof setup[id] === "boolean") el.checked = setup[id] as boolean;
      else
        el.value = String(
          id === "limiter" ? limiterFieldValue(setup) : setup[id],
        );
    }
    (this.el("limiter-off") as HTMLInputElement).checked = setup.limiter === 0;
    (this.el("limiter") as HTMLInputElement).disabled = setup.limiter === 0;
    for (const id of ["gearboxRating", "clutchRating", "finalDrive"] as const) {
      const input = this.el(id) as HTMLInputElement;
      input.value = String(
        setup[id] ??
          { gearboxRating: 320, clutchRating: 450, finalDrive: 4.1 }[id],
      );
    }
    for (const [slot, id] of Object.entries(setup.parts)) {
      (this.el("part-" + slot) as HTMLSelectElement).value = id;
      this.text(
        "part-note-" + slot,
        parts.find((p) => p.id === id && p.slot === slot)?.description ??
          "Заводская геометрия и прочность",
      );
    }
    for (const action of ["tune", "gearbox-tune"] as const) {
      const catalog = action === "tune" ? tunes : gearboxTunes;
      this.root
        .querySelectorAll<HTMLElement>(`[data-action="${action}"]`)
        .forEach((button) => {
          const preset = catalog[button.dataset.value ?? ""];
          // A gearbox tune is floored at the gearbox the engine is rated for,
          // so the button is active when the engine carries the value that will
          // be installed, not the raw preset number.
          const patch =
            action === "gearbox-tune" && preset
              ? resolveTunePatch(preset.patch, profile.id)
              : preset?.patch;
          const selected =
            !!patch &&
            Object.entries(patch).every(([key, value]) =>
              key === "parts"
                ? Object.entries(value as Setup["parts"]).every(
                    ([slot, part]) =>
                      setup.parts[slot as keyof Setup["parts"]] === part,
                  )
                : (setup[key as keyof Setup] ??
                    (
                      {
                        gearboxRating: 320,
                        clutchRating: 450,
                        finalDrive: 4.1,
                      } as Record<string, number>
                    )[key]) === value,
            );
          button.classList.toggle("active", selected);
          button.setAttribute("aria-pressed", String(selected));
        });
    }
    // The gearbox buttons are built once, but the rating that applies depends
    // on the engine, so the labels follow the selected engine.
    for (const [id, preset] of Object.entries(gearboxTunes)) {
      const button = this.root.querySelector<HTMLElement>(
        `[data-action="gearbox-tune"][data-value="${id}"]`,
      );
      if (button) button.textContent = gearboxTuneLabel(preset, profile.id);
    }
  }
  readSetup(key: string): Partial<Setup> {
    const input = this.el(key) as HTMLInputElement;
    if (
      [
        "fan",
        "oilPump",
        "batteryConnected",
        "alternator",
        "overrunFuel",
      ].includes(key)
    )
      return { [key]: input.checked };
    if (key === "oilGrade")
      return { oilGrade: input.value as Setup["oilGrade"] };
    if (key === "thermostat") return { thermostat: Number(input.value) };
    if (
      key === "limiter" &&
      (this.el("limiter-off") as HTMLInputElement).checked
    )
      return { limiter: 0 };
    const value = boundedInput(
      input.value,
      Number(input.min),
      input.max === "" ? Number.MAX_VALUE : Number(input.max),
      Number(input.step) || 1,
      Number(this.setup?.[key as keyof Setup]) || 0,
    );
    return { [key]: value };
  }
  setThrottle(n: number) {
    (this.el("throttle") as HTMLInputElement).value = String(n * 100);
    this.text("throttle-value", Math.round(n * 100) + "%");
  }
  setGasHeld(held: boolean) {
    this.el("gas-hold").setAttribute("aria-pressed", String(held));
  }
  showTemperature(hit?: {
    label: string;
    temperature: number;
    x: number;
    y: number;
  }) {
    const tooltip = this.el("temperature-tooltip");
    tooltip.hidden = !hit;
    if (!hit) return;
    tooltip.textContent = `${hit.label} · ${hit.temperature.toFixed(1)} °C`;
    tooltip.style.left = `${Math.max(8, Math.min(window.innerWidth - 240, hit.x + 16))}px`;
    tooltip.style.top = `${Math.max(8, Math.min(window.innerHeight - 50, hit.y + 18))}px`;
  }
  setPedalHeld(kind: "clutch" | "brake", held: boolean) {
    this.el(kind + "-hold")?.setAttribute("aria-pressed", String(held));
  }
  setView(view: View) {
    this.view = view;
    this.root.querySelectorAll<HTMLElement>("[data-view]").forEach((el) => {
      const active = el.dataset.view === view;
      el.classList.toggle("active", active);
      el.setAttribute("aria-pressed", String(active));
    });
    this.el("thermal-legend").hidden = view !== "Thermal";
  }
  closeModal() {
    this.el("drawer").hidden = true;
    // Give the keyboard back to whatever opened the drawer.
    const opener = this.drawerOpener;
    this.drawerOpener = null;
    if (opener && document.contains(opener)) opener.focus();
  }
  showMenu(save: SaveData, page = "conditions") {
    const names: Record<string, string> = {
      conditions: "Условия теста",
      diagnostics: "Данные двигателя",
      settings: "Звук и настройки",
      help: "Как играть",
      tuning: "Тюнинг",
    };
    if (!names[page]) page = "conditions";
    const drawer = this.el("drawer");
    const active = document.activeElement as HTMLElement | null;
    if (active && !drawer.contains(active)) this.drawerOpener = active;
    this.text("drawer-title", names[page]);
    this.root
      .querySelectorAll<HTMLElement>(".drawer-page")
      .forEach((p) => (p.hidden = p.id !== page + "-content"));
    drawer.hidden = false;
    (this.el("volume") as HTMLInputElement).value = String(
      save.settings.volume,
    );
    (this.el("quality") as HTMLSelectElement).value = String(
      save.settings.quality,
    );
    // The dialog itself takes the focus, so a screen reader announces its
    // name and the first Tab lands inside the panel.
    drawer.focus();
  }
  /** Focusable elements inside the drawer, in tab order. */
  private drawerFocusables(): HTMLElement[] {
    return [
      ...this.el("drawer").querySelectorAll<HTMLElement>(
        'a[href]:not([tabindex="-1"]), button:not([disabled]):not([tabindex="-1"]), input:not([disabled]):not([tabindex="-1"]), select:not([disabled]):not([tabindex="-1"]), textarea:not([disabled]):not([tabindex="-1"]), summary, [tabindex]:not([tabindex="-1"])',
      ),
    ].filter((el) => {
      // The body of a closed <details> group keeps a box but is not
      // rendered, so the browser never steps through it. Counting it would
      // put the edge of the trap in a place the focus cannot reach.
      const group = el.closest("details:not([open])");
      if (group && el.tagName !== "SUMMARY") return false;
      if (el.getClientRects().length === 0) return false;
      return el.checkVisibility({ contentVisibilityAuto: true });
    });
  }
  /** Move to the next or previous tab of a tab list and activate it. */
  private moveTab(list: HTMLElement, current: HTMLElement, step: number) {
    const tabs = [...list.querySelectorAll<HTMLElement>('[role="tab"]')];
    if (!tabs.length) return;
    const index = tabs.indexOf(current);
    const next = tabs[(index + step + tabs.length) % tabs.length];
    next.focus();
    next.click();
  }
  selectCylinder(index: number) {
    this.selectedCylinder = Math.max(
      0,
      Math.min(this.cylinderCount - 1, index),
    );
    this.root
      .querySelectorAll<HTMLElement>("[data-cylinder]")
      .forEach((x) => {
        const active = Number(x.dataset.cylinder) === this.selectedCylinder;
        x.classList.toggle("active", active);
        x.setAttribute("aria-selected", String(active));
        x.setAttribute("tabindex", active ? "0" : "-1");
      });
    this.el("cylinder-detail").setAttribute(
      "aria-labelledby",
      `cylinder-tab-${this.selectedCylinder}`,
    );
  }
  private syncCylinders(count: number) {
    if (count !== this.cylinderCount) {
      this.cylinderCount = count;
      this.el("cylinder-tabs").innerHTML = Array.from(
        { length: count },
        (_, i) =>
          `<button role="tab" id="cylinder-tab-${i}" data-cylinder="${i}" aria-controls="cylinder-detail" aria-selected="${i === 0}">${count === 10 || count === 6 ? `${i < count / 2 ? "A" : "B"}${(i % (count / 2)) + 1}` : `Цилиндр ${i + 1}`}</button>`,
      ).join("");
    }
    this.selectCylinder(this.selectedCylinder);
  }
  telemetryTab(tab: string) {
    for (const name of ["graph", "events", "cylinder"])
      this.el(name + "-page").hidden = name !== tab;
    this.root
      .querySelectorAll<HTMLElement>("[data-tab]")
      .forEach((x) => {
        const active = x.dataset.tab === tab;
        x.classList.toggle("active", active);
        x.setAttribute("aria-selected", String(active));
        x.setAttribute("tabindex", active ? "0" : "-1");
      });
  }
  resetGraph() {
    this.graphFrames = [];
    this.lastTime = -Infinity;
    this.el("failure-panel").hidden = true;
    this.el("replay-transport").hidden = true;
  }
  animateInstruments(
    s: EngineState,
    dt: number,
    paused: boolean,
    replay: boolean,
  ) {
    if (s.cylinders.length !== this.cylinderCount)
      this.syncCylinders(s.cylinders.length);
    (this.el("engine-choice") as HTMLSelectElement).disabled = replay;
    const values = this.needles.update(s, dt, paused);
    this.el("tach-needle").setAttribute(
      "transform",
      `rotate(${gaugeAngle(values.rpm, this.tachMaximum)} 90 90)`,
    );
    this.el("speedo-needle").setAttribute(
      "transform",
      `rotate(${gaugeAngle(values.speed, 240)} 90 90)`,
    );
    this.lever.update(s.pendingGear ?? s.gear ?? 0, replay);
  }
  update(
    s: EngineState,
    events: LabEvent[],
    _save: SaveData,
    ignition: boolean,
    paused: boolean,
    replay: boolean,
  ) {
    const statuses: Record<string, string> = {
      OFF: "Готов к запуску",
      CRANKING: "Стартер крутит",
      RUNNING: "Двигатель работает",
      STALLED: "Прокрутка остановлена",
      FAILED: "Коленвал заблокирован",
    };
    this.text(
      "status",
      replay
        ? "Повтор поломки"
        : paused
          ? "Пауза"
          : s.status === "RUNNING" && s.faults?.length
            ? `Работает с повреждением · ${s.activeCylinders}/${s.cylinders.length}`
            : statuses[s.status],
    );
    this.el("status").dataset.state = s.status;
    this.el("report").hidden = !s.failure && !replay;
    this.text("rpm", Math.round(s.rpm).toLocaleString("ru"));
    this.el("rpm")
      .closest("svg")
      ?.setAttribute("aria-label", `Обороты: ${Math.round(s.rpm)} об/мин`);
    this.el("vehicle-speed")
      .closest("svg")
      ?.setAttribute(
        "aria-label",
        `Скорость: ${Math.round(s.speedKph ?? 0)} км/ч`,
      );
    this.text("oil-pressure", s.oilPressure.toFixed(1));
    this.text("oil-temp", Math.round(s.oilTemp).toString());
    this.text("head-temp", Math.round(s.headTemp).toString());
    this.text("coolant-temp", Math.round(s.coolantTemp).toString());
    updateAuxiliaryInstruments(s);
    this.text("boost-value", s.boost.toFixed(1));
    this.text(
      "cooling-reading",
      `Вентилятор: ${(s.fanRotorSpeed ?? s.fanSpeed) > 0.05 ? `${Math.round((s.fanRotorSpeed ?? s.fanSpeed) * 100)}% · вращается` : "остановлен"}. Автоматическое включение при 98°C; радиатор также отдаёт тепло без вентилятора.${s.engineId === "audi-ea837" ? ` Компрессор: ${Math.round(s.superchargerRpm ?? 0)} об/мин · байпас ${Math.round((s.superchargerBypass ?? 1) * 100)}% открыт.` : ""}`,
    );
    const exhaust = s.exhaust;
    this.text(
      "exhaust-reading",
      !exhaust
        ? "Выхлоп: снимок без данных состава"
        : `Выхлоп: ${exhaust.steam > 0.05 ? "антифриз " : ""}${exhaust.oil > 0.05 ? "масло " : ""}${exhaust.soot > 0.05 ? "сажа " : ""}${exhaust.condensation > 0.03 ? "холодный пар " : ""}${Math.max(exhaust.steam, exhaust.oil, exhaust.soot, exhaust.condensation) < 0.03 ? "без видимого дыма" : ""} · масло сгорело ${exhaust.oilBurned.toFixed(3)} л · антифриз ${exhaust.coolantBurned.toFixed(1)}% · прострелы ${exhaust.afterfireSequence}`,
    );
    this.text("oil-level", s.oilLevel.toFixed(1));
    this.text(
      "gearbox-temp",
      Math.round(s.gearboxTemp ?? s.blockTemp).toString(),
    );
    this.text("vehicle-speed", Math.round(s.speedKph ?? 0).toString());
    const dashboard = dashboardState(s, ignition);
    for (const lamp of [
      "oil",
      "battery",
      "check",
      "coolant",
      "brake",
    ] as const) {
      const node = this.el("lamp-" + lamp);
      node.classList.toggle("lit", dashboard[lamp]);
      node.setAttribute(
        "aria-label",
        node.getAttribute("aria-label")!.split(":")[0] +
          (dashboard[lamp] ? ": горит" : ": выключено"),
      );
      node.title = node.getAttribute("aria-label")!;
    }
    this.text("battery-voltage", (s.batteryVoltage ?? 12.6).toFixed(1));
    this.text(
      "battery-reading",
      `${(s.batteryVoltage ?? 12.6).toFixed(1)} V · ${(s.batteryCharge ?? 100).toFixed(1)}%`,
    );
    this.text(
      "dashboard-gear",
      (s.shiftRemaining ?? 0) > 0 ? "…" : s.gear ? String(s.gear) : "N",
    );
    this.text(
      "clutch-reading",
      (s.transmission?.clutch ?? 1) < 0.7
        ? `Сцепление ${Math.round((s.transmission?.clutch ?? 1) * 100)}%`
        : `КПП ${Math.round(s.gearboxTemp)}°`,
    );
    this.root
      .querySelectorAll<HTMLButtonElement>('[data-action="gear"]')
      .forEach((button) => {
        button.setAttribute(
          "aria-pressed",
          String(Number(button.dataset.value) === s.gear),
        );
        button.disabled = replay;
      });
    const coupling = driveCoupling(s);
    this.text(
      "shift-feedback",
      s.shiftRejected
        ? "Механизм выбора сломан"
        : (s.shiftRemaining ?? 0) > 0
          ? "Переключение…"
          : s.gear && (s.transmission?.gears[s.gear - 1] ?? 1) < 0.12
            ? "Нет тяги · зубья срезаны"
            : s.gear
              ? s.speedKph < 9 && s.throttle < 0.025 && s.status === "RUNNING"
                ? s.brake > 0.05
                  ? `${s.gear} · удержание`
                  : s.gear < 3
                    ? `${s.gear} · ползущий ход`
                    : `${s.gear} · дай газ`
                : coupling.kind === "slipping"
                  ? `${s.gear}-я · сцепление буксует`
                  : coupling.kind === "open"
                    ? `${s.gear}-я · сцепление разомкнуто`
                    : coupling.kind === "engaging"
                      ? `${s.gear}-я · сцепление соединяется`
                      : s.warnings.includes("SUSTAINED LIMITER")
                        ? `${s.gear}-я · отсечка`
                        : `${s.gear}-я · сцепление замкнуто`
              : "Нейтраль",
    );
    this.el("shift-feedback").classList.toggle(
      "danger",
      !!s.shiftRejected ||
        coupling.kind === "slipping" ||
        (s.gear > 0 && (s.transmission?.gears[s.gear - 1] ?? 1) < 0.12),
    );
    this.el("shift-feedback").title =
      s.gear > 0
        ? `Обороты от колёс: ${Math.round(coupling.wheelShaftRpm)} об/мин. Разница на сцеплении: ${Math.round(coupling.slipRpm)} об/мин. ${coupling.rpmPerKph.toFixed(2)} об/мин на 1 км/ч.`
        : "Нейтраль: двигатель не связан с колёсами.";
    this.text("drive-torque", Math.round(s.driveTorque ?? 0).toString());
    this.text("crank-torque", Math.round(s.torque).toString());
    this.text(
      "engine-power",
      Math.round(Math.max(0, s.power) / 0.73549875).toString(),
    );
    (this.el("gear") as HTMLSelectElement).value = String(s.gear ?? 0);
    this.setPedalHeld("clutch", s.clutch > 0.5);
    this.setPedalHeld("brake", s.brake > 0.5);
    for (const id of ["gear", "brake-hold"])
      (this.el(id) as HTMLInputElement).disabled = replay;
    const box = s.transmission;
    this.text(
      "gear-rating",
      `${Math.round(Math.abs(box?.inputTorque ?? 0))} / ${box?.rating ?? 320} Н·м`,
    );
    this.el("gear-rating").classList.toggle(
      "danger",
      Math.abs(box?.inputTorque ?? 0) > (box?.rating ?? 320),
    );
    this.root
      .querySelectorAll<HTMLElement>("[data-gear-health]")
      .forEach((el) => {
        const h = box?.gears[Number(el.dataset.gearHealth) - 1] ?? 1;
        el.textContent = `${el.dataset.gearHealth}: ${Math.round(h * 100)}%`;
        el.classList.toggle("danger", h < 0.6);
      });
    this.text("box-oil", `${(box?.oilLevel ?? 2).toFixed(1)} л`);
    this.text(
      "box-health",
      `${Math.round(Math.min(box?.bearing ?? 1, box?.synchronizer ?? 1, box?.clutch ?? 1, ...(box?.gears ?? [1])) * 100)}%`,
    );
    const faults = box?.faults ?? [];
    const boxSummary = faults
      .map((f) =>
        f === "bearing"
          ? "Подшипник вала заклинен"
          : f === "selector"
            ? "Механизм выбора сломан"
            : `Срезаны зубья ${f.split(":")[1]}-й передачи`,
      )
      .join(" · ");
    this.text(
      "box-summary",
      boxSummary ||
        ((box?.oilLevel ?? 2) < 0.4
          ? "Нет масла · растёт износ"
          : (box?.synchronizer ?? 1) < 0.65
            ? "Изношены синхронизаторы"
            : (box?.clutch ?? 1) < 0.7
              ? "Сцепление повреждено · привод буксует"
              : Math.min(...(box?.gears ?? [1])) < 0.65
                ? "Зубья изношены · снизь момент"
                : "Передачи исправны"),
    );
    this.el("transmission-status").classList.toggle(
      "damaged",
      faults.length > 0,
    );
    const lubrication =
      s.cylinders.reduce((sum, c) => sum + c.lubrication, 0) /
      Math.max(1, s.cylinders.length);
    this.text(
      "lubrication-value",
      s.rpm > 20 ? `${Math.round(lubrication * 100)}%` : "нет потока",
    );
    this.text("integrity-value", `${Math.round((1 - s.wear) * 100)}%`);
    const worn = weakestEnginePart(s);
    this.el("integrity-value").title = worn
      ? `${worn.label}: остаток ресурса ${Math.round(worn.health * 100)}%. Повреждения сохраняются до ремонта.`
      : "Остаток ресурса самой изношенной детали двигателя";
    (this.el("lubrication-meter") as HTMLMeterElement).value = lubrication;
    (this.el("integrity-meter") as HTMLMeterElement).value = 1 - s.wear;
    this.text(
      "mechanical-summary",
      s.seized
        ? "Механизм заклинен"
        : s.faults?.length
          ? `${s.activeCylinders}/${s.cylinders.length} цилиндров · повреждения сохраняются`
          : worn
            ? `${worn.label} · ресурс ${Math.round(worn.health * 100)}%`
            : s.rpm > 400 && lubrication < 0.4
              ? "Недостаточная подача масла"
              : `${s.cylinders.length} ${s.cylinders.length === 4 ? "цилиндра" : "цилиндров"} · мотор исправен`,
    );
    this.text(
      "thermal-readout",
      `Головка ${Math.round(s.headTemp)}° · выхлоп ${Math.round(s.exhaustTemp)}° · турбина ${Math.round(s.turboTemp)}°`,
    );
    this.el("head-temp").classList.toggle("danger", s.headTemp > 130);
    this.el("oil-pressure").classList.toggle(
      "danger",
      s.status === "RUNNING" && lowOilPressure(s),
    );
    (this.el("starter") as HTMLButtonElement).disabled =
      replay || s.status === "RUNNING";
    this.root
      .querySelectorAll<HTMLButtonElement>('[data-action="ignition"]')
      .forEach((button) => (button.disabled = replay));
    (this.el("gas-hold") as HTMLButtonElement).disabled = replay || s.seized;
    (this.el("stop") as HTMLButtonElement).disabled =
      replay || (s.status === "OFF" && !s.starterEngaged && !ignition);
    (this.el("throttle") as HTMLInputElement).disabled = replay || s.seized;
    if (replay) this.setThrottle(s.throttle);
    this.text(
      "starter-label",
      s.starterEngaged
        ? s.seized
          ? "Заблокирован"
          : "Крутит…"
        : s.seized
          ? "Стартер: клин"
          : dashboard.key === "ON"
            ? "Зажигание вкл."
            : "Зажигание выкл.",
    );
    this.el("starter").setAttribute("aria-pressed", String(s.starterEngaged));
    const pauseLabel = paused ? "Продолжить" : "Пауза";
    if (this.el("pause").getAttribute("aria-label") !== pauseLabel) {
      this.el("pause").replaceChildren(
        createElement(paused ? Play : Pause, { "aria-hidden": "true" }),
      );
    }
    this.el("pause").setAttribute(
      "aria-label",
      paused ? "Продолжить" : "Пауза",
    );
    this.el("pause").title = pauseLabel;
    this.text(
      "start-info",
      replay
        ? "Перематывай момент поломки · закрой повтор, чтобы вернуться к мотору"
        : s.seized
          ? "Коленвал заклинен: стартер не провернёт механизм"
          : s.status === "CRANKING"
            ? `Прокрутка ${s.startAttempts} · тепло ${Math.round(s.startWarmth * 100)}% — держи до запуска`
            : s.status === "STALLED"
              ? s.faults?.length
                ? "Мотор заглох с повреждением — попробуй стартер, детали останутся повреждёнными"
                : `Попытка ${s.startAttempts} · тепло ${Math.round(s.startWarmth * 100)}% сохранено — повтори`
              : s.status === "RUNNING"
                ? "W — газ · тяни рычаг / Q/E — передачи · B — тормоз"
                : s.status === "FAILED"
                  ? "Осмотри повреждение или пересобери двигатель"
                  : s.startWarmth > 0.01
                    ? `Тепло ${Math.round(s.startWarmth * 100)}% сохранено · стартер / S — запуск`
                    : "Удерживай стартер или S для запуска",
    );
    const warning = s.warnings
      .slice(0, 2)
      .map((x) =>
        x === "BOOST LEAK" && s.engineId === "bmw-s85"
          ? "Впуск повреждён — потеря наполнения"
          : (warningLabels[x] ?? x),
      )
      .join(" · ");
    this.el("warning").hidden = !warning || s.seized;
    this.text("warning", warning);
    this.html(
      "events",
      events
        .slice(-16)
        .reverse()
        .map(
          (e) =>
            `<li class="${e.kind}"><time>${e.time.toFixed(1)} с</time>${escape(e.message)}</li>`,
        )
        .join(""),
    );
    const c = s.cylinders[this.selectedCylinder],
      diagnosis = diagnoseCylinder(s, this.selectedCylinder);
    this.html(
      "cylinder-detail",
      `<h3>${escape(diagnosis.title)}</h3><p>${escape(diagnosis.advice)}</p><div class="health-list">${[
        ["Поршень", c.piston],
        ["Шатун", c.rod],
        ["Вкладыш", c.bearing],
        ["Клапаны", c.valve],
      ]
        .map(
          ([name, h]) =>
            `<label>${name}<strong>${Math.round(Number(h) * 100)}%</strong><meter min="0" max="1" value="${h}"></meter></label>`,
        )
        .join(
          "",
        )}</div><p>Цилиндр ${c.temp.toFixed(1)}°C · вкладыш ${(c.bearingTemp ?? c.temp).toFixed(1)}°C<br>Масляная плёнка ${Math.round((c.oilFilm ?? c.lubrication) * 100)}% · детонация ${Math.round(c.knock * 100)}%<br>АКБ ${(s.batteryVoltage ?? 12.6).toFixed(1)} V · ток стартера ${Math.round(s.starterCurrent ?? 0)} A</p>`,
    );
    if (!replay && s.time >= this.lastTime + 0.1) {
      this.graphFrames.push(structuredClone(s));
      this.lastTime = s.time;
      while (
        this.graphFrames.length > 1 &&
        s.time - this.graphFrames[0].time > 30
      )
        this.graphFrames.shift();
    }
    if (
      !this.el("drawer").hidden &&
      !this.el("diagnostics-content").hidden &&
      !this.el("graph-page").hidden
    )
      this.drawGraph();
  }
  private drawGraph() {
    const canvas = this.el("graph") as HTMLCanvasElement,
      rect = canvas.getBoundingClientRect(),
      dpr = Math.min(window.devicePixelRatio, 2);
    if (!rect.width || !rect.height) return;
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    const ctx = canvas.getContext("2d")!;
    ctx.scale(dpr, dpr);
    const w = rect.width,
      h = rect.height;
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = "#394553";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      ctx.beginPath();
      ctx.moveTo(0, 10 + (i * (h - 20)) / 4);
      ctx.lineTo(w, 10 + (i * (h - 20)) / 4);
      ctx.stroke();
    }
    const now = this.graphFrames.at(-1)?.time ?? 0;
    const traces: [keyof EngineState, number, string][] = [
      ["rpm", 12000, "#b4e477"],
      ["oilPressure", 8, "#66c7f4"],
      ["headTemp", 200, "#ff996f"],
    ];
    for (const [key, max, color] of traces) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      this.graphFrames.forEach((s, i) => {
        const x = w * (1 - (now - s.time) / 30),
          y =
            h - 10 - Math.max(0, Math.min(1, Number(s[key]) / max)) * (h - 20);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }
  }
  showFailure(s: EngineState) {
    if (!s.failure) return;
    const f = failures[s.failure.type];
    // The panel is an alert region: it has to be visible before its content
    // is filled, otherwise the announcement never happens.
    this.el("failure-panel").hidden = false;
    this.text(
      "failure-title",
      s.failure.damage ? mechanismNames[s.failure.damage.mechanism] : f.title,
    );
    this.text(
      "failure-cause",
      `${s.failure.damage ? `Цилиндр ${s.failure.cylinder + 1}.` : `Цилиндр ${s.failure.cylinder + 1} · ${Math.round(s.failure.rpm)} RPM.`} ${s.failure.cause} ${s.seized ? "Механизм заблокирован." : s.status === "RUNNING" ? "Мотор работает с повреждением." : "Можно попробовать запустить снова; повреждение остаётся."}`,
    );
    this.html(
      "failure-chain",
      s.failure.chain.map((x) => `<li>${escape(x)}</li>`).join(""),
    );
    this.text("failure-fix", f.fix);
  }
  toast(message: string) {
    this.text("toast", message);
    this.el("toast").hidden = false;
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(
      () => (this.el("toast").hidden = true),
      4000,
    );
  }
  debug(s: EngineState, fps: number, seed: number, enabled: boolean) {
    this.el("debug").hidden = !enabled;
    if (enabled)
      this.text(
        "debug",
        `${fps.toFixed(0)} FPS · seed ${seed}\nt ${s.time.toFixed(2)} · ${s.status}\nRPM ${s.rpm.toFixed(0)} · stress ${s.stress.toFixed(2)}`,
      );
  }
}
