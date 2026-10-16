import * as T from "three";
import type { EngineState, FailureType } from "../core/types";
import type { Zone } from "./geometry";

export interface DamageFocus {
  type: FailureType | "gearbox";
  cylinder: number;
  health: number;
  film: number;
  heat: number;
  failed: boolean;
  score: number;
}
export function damageFocus(s: EngineState): DamageFocus | undefined {
  const candidates: DamageFocus[] = [];
  s.cylinders.forEach((c, cylinder) => {
    const film = c.oilFilm ?? 1;
    candidates.push({
      type: "bearing",
      cylinder,
      health: c.bearing,
      film,
      heat: c.bearingTemp ?? s.oilTemp,
      failed: c.bearing < 0.12,
      score: Math.max(1 - c.bearing, s.rpm > 600 ? (1 - film) * 0.65 : 0),
    });
    for (const type of ["rod", "piston", "valve"] as const)
      candidates.push({
        type,
        cylinder,
        health: c[type],
        film,
        heat: type === "piston" ? c.temp : s.headTemp,
        failed: c[type] < 0.15,
        score: 1 - c[type],
      });
  });
  if (!s.engineId || s.engineId === "i4-turbo") candidates.push({
    type: "turbo",
    cylinder: -1,
    health: s.health.turbo,
    film: s.oilPressure / 5,
    heat: s.turboTemp,
    failed: s.health.turbo < 0.15,
    score: 1 - s.health.turbo,
  });
  candidates.push({
    type: "gasket",
    cylinder: 0,
    health: s.health.headGasket,
    film: 1,
    heat: s.headTemp,
    failed: s.health.headGasket < 0.15,
    score: 1 - s.health.headGasket,
  });
  if (s.transmission) {
    const b = s.transmission;
    candidates.push({
      type: "gearbox",
      cylinder: -1,
      health: Math.min(b.bearing, ...b.gears, b.synchronizer),
      film: b.film,
      heat: b.bearingTemp,
      failed: !!b.faults.length || b.bearing < 0.12,
      score: Math.max(
        1 - b.bearing,
        1 - Math.min(...b.gears),
        1 - b.synchronizer,
        s.rpm > 600 ? (1 - b.film) * 0.65 : 0,
      ),
    });
  }
  const failure = s.failure && s.time >= s.failure.time ? s.failure : undefined;
  if (failure) {
    const current = candidates.find(
      (c) =>
        c.type === failure.type &&
        (c.cylinder === failure.cylinder || c.cylinder < 0),
    );
    if (current) {
      current.failed = true;
      current.score = 2;
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0]?.score > 0.38 ? candidates[0] : undefined;
}

const names: Record<DamageFocus["type"], string> = {
  bearing: "Шатунный вкладыш",
  rod: "Шатун · перегрузка",
  piston: "Поршень · перегрев",
  valve: "Клапанный механизм",
  gasket: "Уплотнение головки",
  turbo: "Ротор турбокомпрессора",
  gearbox: "Подшипники и зубья КПП",
};

/** Same live geometry and state, isolated in a second scissored view. No second WebGL context. */
export class DamageCamera {
  readonly panel: HTMLElement;
  private viewport: HTMLElement;
  private title: HTMLElement;
  private values: HTMLElement;
  private stages: HTMLElement[];
  private scene = new T.Scene();
  private camera = new T.PerspectiveCamera(34, 1, 0.01, 30);
  private copies = new Map<T.Mesh, T.Mesh>();
  private heatMaterials = new Map<T.Material, T.MeshStandardMaterial>();
  private focus?: DamageFocus;
  private dismissed = "";
  private key = "";
  private lastTime = -1;
  constructor(host: HTMLElement, environment: T.Texture) {
    this.scene.background = new T.Color(0x09151c);
    this.scene.environment = environment;
    this.scene.environmentIntensity = 0.7;
    this.scene.add(new T.HemisphereLight(0xc6e5f4, 0x233342, 1.5));
    const key = new T.DirectionalLight(0xffe6c3, 3);
    key.position.set(2, 4, 3);
    this.scene.add(key);
    const rim = new T.DirectionalLight(0x7bc6eb, 2);
    rim.position.set(-2, 2, -3);
    this.scene.add(rim);
    this.panel = document.createElement("aside");
    this.panel.className = "damage-camera";
    this.panel.hidden = true;
    this.panel.setAttribute("aria-label", "Разрез повреждаемого узла");
    this.panel.innerHTML =
      '<header><span>МОНИТОР СОСТОЯНИЯ · LIVE</span><button aria-label="Скрыть разрез">×</button></header><div class="damage-viewport"></div><footer><h3></h3><div class="damage-stages"><span>ПЛЁНКА</span><span>НАГРЕВ</span><span>ИЗНОС</span><span>ОТКАЗ</span></div><div class="damage-values"></div></footer>';
    host.append(this.panel);
    this.viewport = this.panel.querySelector(".damage-viewport")!;
    this.title = this.panel.querySelector("h3")!;
    this.values = this.panel.querySelector(".damage-values")!;
    this.stages = [
      ...this.panel.querySelectorAll<HTMLElement>(".damage-stages span"),
    ];
    this.panel.querySelector("button")!.onclick = () => {
      this.dismissed = this.key;
      this.panel.hidden = true;
    };
  }
  setEnvironment(environment: T.Texture) {
    this.scene.environment = environment;
  }
  update(s: EngineState, model: { group: T.Group; zones: Zone[] }) {
    if (s.time < this.lastTime) this.dismissed = "";
    this.lastTime = s.time;
    this.focus = damageFocus(s);
    const f = this.focus;
    if (!f) {
      this.panel.hidden = true;
      this.dismissed = "";
      return;
    }
    this.key = `${f.type}:${f.cylinder}:${f.failed}`;
    this.panel.hidden = this.dismissed === this.key;
    if (this.panel.hidden) return;
    this.panel.classList.toggle(
      "slow",
      !!s.failure &&
        s.time - s.failure.time >= 0 &&
        s.time - s.failure.time < 0.4,
    );
    this.title.textContent =
      names[f.type] + (f.cylinder >= 0 ? ` · ${f.cylinder + 1}` : "");
    const lubricated =
      f.type === "bearing" || f.type === "gearbox" || f.type === "turbo";
    this.stages[0].textContent = lubricated ? "ПЛЁНКА" : "НАГРУЗКА";
    const flags = [
      lubricated ? f.film < 0.4 : s.stress > 1,
      f.heat > 135,
      f.health < 0.75,
      f.failed,
    ];
    this.stages.forEach((el, i) => {
      el.classList.toggle("reached", flags[i]);
      el.classList.toggle("critical", i === 3 && f.failed);
    });
    this.values.textContent = `${lubricated ? `Плёнка ${Math.round(Math.max(0, Math.min(1, f.film)) * 100)}% · ` : ""}${Math.round(f.heat)}°C · Остаток ${Math.round(f.health * 100)}%`;
    model.group.updateMatrixWorld(true);
    const shells = new Set(
      model.zones.filter((z) => z.shell).map((z) => z.mesh),
    );
    const liveObjects = new Set<T.Object3D>();
    model.group.traverse((object) => liveObjects.add(object));
    for (const [source, copy] of this.copies) {
      if (!liveObjects.has(source)) {
        this.scene.remove(copy);
        this.copies.delete(source);
      } else copy.visible = false;
    }
    model.group.traverse((object) => {
      if (!(object instanceof T.Mesh) || !object.visible) return;
      let cylinder = -1,
        zone = "",
        box = false;
      for (
        let p: T.Object3D | null = object;
        p && p !== model.group;
        p = p.parent
      ) {
        if (cylinder < 0 && p.userData.cylinder >= 0)
          cylinder = p.userData.cylinder;
        zone ||= p.userData.zone ?? "";
        box ||= !!p.userData.gearbox;
      }
      if (shells.has(object)) return;
      const relevant =
        f.type === "gearbox"
          ? box
          : f.type === "turbo"
            ? zone === "turbo"
            : cylinder === f.cylinder &&
              ["piston", "rod", "bearing", "valve"].includes(zone);
      // Only mechanism surfaces: no translucent block, hoses or screen-space locator rings.
      if (!relevant || object.name.includes("locator")) return;
      const materials = Array.isArray(object.material)
        ? object.material
        : [object.material];
      if (materials.every((m) => m.opacity < 0.2)) return;
      let copy = this.copies.get(object);
      if (!copy) {
        copy = object.clone(false);
        copy.matrixAutoUpdate = false;
        copy.castShadow = false;
        this.copies.set(object, copy);
        this.scene.add(copy);
      }
      copy.geometry = object.geometry;
      copy.material = object.material;
      if (
        zone === "bearing" ||
        (f.type === "gearbox" && object.userData.boxBearing)
      ) {
        copy.material = materials.map((original) => {
          let material = this.heatMaterials.get(original);
          if (!material) {
            material = new T.MeshStandardMaterial({
              metalness: 0.65,
              roughness: 0.42,
            });
            this.heatMaterials.set(original, material);
          }
          const heat = T.MathUtils.clamp((f.heat - 100) / 220, 0, 1);
          material.color.setHex(0xb5b9ad).lerp(new T.Color(0xa74224), heat);
          material.emissive.setHex(0x9b2406).multiplyScalar(heat * 0.38);
          return material;
        });
        if (!Array.isArray(object.material)) copy.material = copy.material[0];
      }
      copy.matrix.copy(object.matrixWorld);
      copy.visible = true;
    });
    const x = -1.26 + Math.max(0, f.cylinder) * 0.84;
    let target =
      f.type === "gearbox"
        ? new T.Vector3(3.55, 1.1, -0.25)
        : f.type === "turbo"
          ? new T.Vector3(2.15, 1.95, 0.7)
          : new T.Vector3(
              x,
              f.type === "bearing" ? 1.19 : f.type === "valve" ? 2.35 : 1.75,
              0,
            );
    const actual = new T.Box3();
    for (const copy of this.copies.values()) if(copy.visible) {
      copy.geometry.computeBoundingBox();
      if(copy.geometry.boundingBox) actual.union(copy.geometry.boundingBox.clone().applyMatrix4(copy.matrix));
    }
    if (!actual.isEmpty()) target = actual.getCenter(new T.Vector3());
    const offset =
      f.type === "gearbox"
        ? new T.Vector3(1.6, 1.05, 3)
        : f.type === "turbo"
          ? new T.Vector3(0.5, 0.45, 2.1)
          : f.type === "bearing"
            ? new T.Vector3(1.12, 0.4, 1.0)
            : new T.Vector3(1.5, 0.65, 2.25);
    this.camera.position.copy(target).add(offset);
    this.camera.lookAt(target);
  }
  render(renderer: T.WebGLRenderer, canvas: HTMLCanvasElement) {
    if (this.panel.hidden) return;
    const rect = this.viewport.getBoundingClientRect(),
      bounds = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = rect.left - bounds.left,
      y = bounds.bottom - rect.bottom;
    this.camera.aspect = rect.width / rect.height;
    this.camera.updateProjectionMatrix();
    renderer.setScissorTest(true);
    renderer.setScissor(x, y, rect.width, rect.height);
    renderer.setViewport(x, y, rect.width, rect.height);
    renderer.clearDepth();
    renderer.render(this.scene, this.camera);
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, bounds.width, bounds.height);
  }
  dispose() {
    this.panel.remove();
    this.copies.clear();
    for (const material of this.heatMaterials.values()) material.dispose();
    this.heatMaterials.clear();
  }
}
