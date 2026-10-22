import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { SceneRenderer, studioEnvironment } from "./scene-renderer";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { DamageCamera } from "./damage-camera";
import { EngineModel } from "./engine-model";
import { S85EngineModel } from "./s85-engine-model";
import { AudiEngineModel } from "./audi-engine-model";
import { workshop } from "./workshop";
import type { EngineId, EngineState, View, Strike } from "../core/types";
import { impactNames } from "../simulation/impacts";
import { ExhaustPlume, ExhaustLeakPlumes } from "./exhaust-plume";
import { ImpactFeedback, hammerOrientation } from "./impact-feedback";
import { RGBELoader } from "three/addons/loaders/RGBELoader.js";
import {
  temperatureForObject,
  visibleSurfaceHit,
  type SurfaceTemperature,
} from "./thermal";

export interface TemperatureHover extends SurfaceTemperature {
  x: number;
  y: number;
}

/** Quality is a user-selected scale of the actual display density. */
export function renderPixelRatio(
  quality: number,
  displayDensity = globalThis.devicePixelRatio ?? 1,
) {
  return T.MathUtils.clamp(quality * displayDensity, 0.5, 2);
}

const framingCache = new Map<string, T.Vector3[]>();
/** Close inspection frames only the engine, leaving the long test-cell pipes
 * outside the crop. Overview remains available for the complete apparatus. */
export function engineCameraPosition(aspect: number) {
  const target = new T.Vector3(-0.3, 1.65, 0),
    direction = new T.Vector3(-3, 2, 7).normalize();
  const right = new T.Vector3(0, 1, 0).cross(direction).normalize(),
    up = direction.clone().cross(right);
  let distance = 2;
  for (const x of [-2.1, 1.35])
    for (const y of [0.65, 2.95])
      for (const z of [-1.55, 1.55]) {
        const p = new T.Vector3(x, y, z).sub(target),
          depth = p.dot(direction);
        distance = Math.max(
          distance,
          depth + Math.abs(p.dot(up)) / (Math.tan((21 * Math.PI) / 180) * 0.9),
          depth +
            Math.abs(p.dot(right)) /
              (Math.tan((21 * Math.PI) / 180) * 0.9 * Math.max(0.2, aspect)),
        );
      }
  return target.addScaledVector(direction, distance);
}
type EngineAssembly = EngineModel | S85EngineModel | AudiEngineModel;
function createEngineAssembly(engineId: string): EngineAssembly {
  if (engineId === "audi-ea837") return new AudiEngineModel();
  return engineId === "bmw-s85" ? new S85EngineModel() : new EngineModel();
}
export function assemblyCameraPosition(aspect: number, engineId = "i4-turbo") {
  // Fit actual connected hardware, including the low hoses and raised airbox.
  // Reuse the layout samples; changing aspect does not allocate another assembly.
  let framingPoints = framingCache.get(engineId);
  if (!framingPoints) {
    const model = createEngineAssembly(engineId);
    model.group.updateMatrixWorld(true);
    framingPoints = [];
    model.group.traverseVisible((object) => {
      if (!(object instanceof T.Mesh) || object instanceof T.InstancedMesh)
        return;
      const box = new T.Box3().setFromObject(object);
      for (const x of [box.min.x, box.max.x])
        for (const y of [box.min.y, box.max.y])
          for (const z of [box.min.z, box.max.z])
            framingPoints!.push(new T.Vector3(x, y, z));
    });
    framingCache.set(engineId, framingPoints);
    model.dispose();
  }
  const target = new T.Vector3(1, 1.6, 0),
    direction = new T.Vector3(-3.8, 2.2, 9.2).normalize();
  const right = new T.Vector3(0, 1, 0).cross(direction).normalize(),
    up = direction.clone().cross(right);
  const tangent = Math.tan((21 * Math.PI) / 180);
  let distance = 2;
  for (const point of framingPoints) {
    const relative = point.clone().sub(target),
      depth = relative.dot(direction);
    distance = Math.max(
      distance,
      depth + Math.abs(relative.dot(up)) / (tangent * 0.945),
      depth +
        Math.abs(relative.dot(right)) /
          (tangent * 0.945 * Math.max(0.2, aspect)),
    );
  }
  return target.addScaledVector(direction, distance);
}

export class LabScene {
  renderer: T.WebGLRenderer;
  scene = new T.Scene();
  camera = new T.PerspectiveCamera(42, 1, 0.1, 100);
  controls: OrbitControls;
  model: EngineAssembly = new EngineModel();
  onTemperature?: (surface: TemperatureHover | undefined) => void;
  onStrike?: (strike: Strike) => boolean;
  onImpactTarget?: (name: string) => void;
  hammerMode = false;
  hammerEnergy = 50;
  private hammer = new T.Group();
  private hammerAge = 1;
  private hammerRest = new T.Quaternion();
  private hammerContact = new T.Vector3();
  private hammerNormal = new T.Vector3();
  private latestState?: EngineState;
  private hoverPointer?: { x: number; y: number };
  private hoverAge = 0;
  private plume: ExhaustPlume;
  private leakPlumes: ExhaustLeakPlumes;
  private feedback: ImpactFeedback;
  private disposed = false;
  private workshopGroup = new T.Group();
  private damageCamera?: DamageCamera;
  private targetPosition?: T.Vector3;
  private targetLook?: T.Vector3;
  private engineFraming = false;
  private observer: ResizeObserver;
  private environment: T.WebGLRenderTarget;
  private imageRenderer: SceneRenderer;
  private raycaster = new T.Raycaster();
  private pointerStart?: { x: number; y: number; id: number };
  private shadowAge = 1;
  private shadowDirty = true;
  constructor(
    private host: HTMLElement,
    quality: number,
    private onSelectCylinder?: (index: number) => void,
  ) {
    this.renderer = new T.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(renderPixelRatio(quality));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.info.autoReset = false;
    this.renderer.setClearColor(0x626b70);
    this.scene.background = new T.Color(0x363f47);
    this.renderer.outputColorSpace = T.SRGBColorSpace;
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    host.append(this.renderer.domElement);
    // Procedural studio softboxes create broad reflections on machined surfaces.
    const pmrem = new T.PMREMGenerator(this.renderer);
    const room = studioEnvironment();
    this.environment = pmrem.fromScene(room, 0.04);
    this.scene.environment = this.environment.texture;
    new RGBELoader().load(
      "/assets/lighting/studio_small_09_1k.hdr",
      (hdr) => {
        if (this.disposed) {
          hdr.dispose();
          return;
        }
        const generator = new T.PMREMGenerator(this.renderer);
        const previous = this.environment;
        this.environment = generator.fromEquirectangular(hdr);
        this.scene.environment = this.environment.texture;
        this.damageCamera?.setEnvironment(this.environment.texture);
        this.scene.environmentIntensity = 0.65;
        // The inset shares the current reflection environment, too.
        this.model.group.traverse((o) => {
          if (o instanceof T.Mesh) {
            for (const m of Array.isArray(o.material)
              ? o.material
              : [o.material])
              m.needsUpdate = true;
          }
        });
        hdr.dispose();
        generator.dispose();
        previous.dispose();
      },
      undefined,
      () => {
        /* Local procedural studio remains available if the asset cannot load. */
      },
    );
    room.traverse((o) => {
      if (o instanceof T.Mesh) {
        o.geometry.dispose();
        (o.material as T.Material).dispose();
      }
    });
    pmrem.dispose();
    this.scene.environmentIntensity = 1.05;
    this.scene.fog = new T.Fog(0x363f47, 22, 45);
    // A broad key and weaker fill separate the casting relief and machined lands.
    // Strong light from every direction flattened the flanges into one grey surface.
    this.scene.add(new T.HemisphereLight(0xf0f4f7, 0x74736d, 0.3));
    const sun = new T.DirectionalLight(0xfff6ed, 2.8);
    sun.position.set(-3.5, 5.5, 4.5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -6;
    sun.shadow.camera.right = 6;
    sun.shadow.camera.top = 6;
    sun.shadow.camera.bottom = -6;
    sun.shadow.camera.near = 0.5;
    sun.shadow.camera.far = 20;
    sun.shadow.bias = -0.0002;
    sun.shadow.normalBias = 0.015;
    this.scene.add(sun);
    const fill = new T.DirectionalLight(0xe2ebf5, 0.55);
    fill.position.set(5, 3.8, 2);
    this.scene.add(fill);
    const rim = new T.DirectionalLight(0xe3e7e7, 1.8);
    rim.position.set(3, 5, -5);
    this.scene.add(rim);
    workshop(this.workshopGroup);
    this.scene.add(this.workshopGroup);
    this.scene.add(this.model.group);
    this.feedback = new ImpactFeedback(this.model.zones);
    this.scene.add(this.feedback.group);
    this.imageRenderer = new SceneRenderer(
      this.renderer,
      this.scene,
      this.camera,
      quality,
    );
    const handle = new T.Mesh(
      new T.CylinderGeometry(0.025, 0.036, 0.65, 12),
      new T.MeshStandardMaterial({ color: 0x927146, roughness: 0.8 }),
    );
    handle.position.y = -0.29;
    const hammerHead = new T.Mesh(
      new RoundedBoxGeometry(0.3, 0.12, 0.13, 3, 0.012),
      new T.MeshStandardMaterial({
        color: 0x8f9495,
        metalness: 0.92,
        roughness: 0.35,
      }),
    );
    this.hammer.add(handle, hammerHead);
    this.hammer.visible = false;
    this.scene.add(this.hammer);
    this.damageCamera = new DamageCamera(
      host.parentElement!,
      this.environment.texture,
    );
    this.camera.aspect =
      Math.max(1, host.clientWidth) / Math.max(1, host.clientHeight);
    this.camera.position.copy(assemblyCameraPosition(this.camera.aspect));
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(1, 1.6, 0);
    this.controls.enableDamping = true;
    this.controls.minDistance = 2;
    this.controls.maxDistance = 18;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.addEventListener("start", () => {
      this.targetPosition = undefined;
      this.targetLook = undefined;
    });
    this.controls.update();
    this.renderer.domElement.addEventListener("pointerdown", this.pointerDown);
    this.renderer.domElement.addEventListener("pointerup", this.pointerUp);
    this.renderer.domElement.addEventListener("pointermove", this.pointerMove);
    this.renderer.domElement.addEventListener(
      "pointerleave",
      this.pointerLeave,
    );
    this.renderer.domElement.addEventListener(
      "pointercancel",
      this.pointerCancel,
    );
    this.plume = new ExhaustPlume(
      this.model.group.getObjectByName("Exhaust gas outlet")!,
    );
    this.leakPlumes = new ExhaustLeakPlumes(this.model.zones);
    this.model.setView("Normal");
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(host);
    this.resize();
  }
  private resize() {
    const w = Math.max(1, this.host.clientWidth),
      h = Math.max(1, this.host.clientHeight);
    // Keep the canvas responsive while ResizeObserver updates its drawing buffer.
    this.renderer.setSize(w, h, false);
    const origin = this.engineFraming
      ? new T.Vector3(-0.3, 1.65, 0)
      : new T.Vector3(1, 1.6, 0);
    const positionFor = (aspect: number) =>
      this.engineFraming
        ? engineCameraPosition(aspect)
        : assemblyCameraPosition(aspect, this.model.engineId);
    const fitRatio =
      positionFor(w / h).distanceTo(origin) /
      positionFor(this.camera.aspect).distanceTo(origin);
    this.camera.position
      .sub(this.controls.target)
      .multiplyScalar(fitRatio)
      .add(this.controls.target);
    if (this.targetPosition && this.targetLook)
      this.targetPosition
        .sub(this.targetLook)
        .multiplyScalar(fitRatio)
        .add(this.targetLook);
    this.camera.aspect = w / h;
    // Preserve the assembly's horizontal framing in portrait without resetting orbit.
    this.camera.fov = 42;
    this.camera.updateProjectionMatrix();
    this.imageRenderer.resize(w, h);
    // Resizing clears the drawing buffer; repaint before the next browser composite.
    this.imageRenderer.render(this.model.view);
  }
  setQuality(q: number) {
    this.renderer.setPixelRatio(renderPixelRatio(q));
    this.imageRenderer.setQuality(q);
    this.resize();
  }
  setHammer(active: boolean) {
    this.hammerMode = active;
    this.controls.mouseButtons.LEFT = active ? null : T.MOUSE.ROTATE;
    this.controls.touches.ONE = active ? null : T.TOUCH.ROTATE;
    this.renderer.domElement.style.cursor = active ? "crosshair" : "grab";
    if (active) this.onTemperature?.(undefined);
    if (!active) {
      this.onImpactTarget?.("");
      this.hammerAge = 1;
      this.hammer.visible = false;
    }
  }
  private strikeFromHit(hit: T.Intersection): Strike | undefined {
    const object = hit.object as T.Mesh;
    if (!hit.face || typeof object.userData.impactMesh !== "number") return;
    let target = object.userData.gearbox ? "gearbox" : object.userData.zone;
    if (object.userData.impactTarget) target = object.userData.impactTarget;
    const gear = /^Gear (\d) (?:output|layshaft) wheel$/.exec(object.name);
    if (gear) target = "gear";
    if (object.userData.clutch) target = "clutch";
    if (!Object.hasOwn(impactNames, target)) target = "other";
    const point = object.worldToLocal(hit.point.clone());
    let valveNode: T.Object3D | null = object;
    while (valveNode && valveNode.userData.valveSlot === undefined)
      valveNode = valveNode.parent;
    return {
      valve: valveNode?.userData.valveSlot,
      mesh: object.userData.impactMesh,
      target,
      cylinder:
        object.userData.cylinder >= 0
          ? object.userData.cylinder
          : ["block", "head"].includes(target)
            ? this.model.nearestCylinder(
                this.model.group.worldToLocal(hit.point.clone()),
              )
            : -1,
      point: point.toArray(),
      normal: hit.face.normal.toArray(),
      direction: this.raycaster.ray.direction
        .clone()
        .transformDirection(object.matrixWorld.clone().invert())
        .toArray(),
      energy: this.hammerEnergy,
      material: object.userData.impactMaterial,
      thickness: object.userData.impactThickness,
      gear: gear ? Number(gear[1]) : undefined,
    };
  }
  setView(v: View) {
    this.model.setView(v);
    this.renderer.shadowMap.needsUpdate = true;
  }
  setExploded(value: boolean): void {
    this.model.setExploded(value);
    if (value) {
      this.targetPosition = new T.Vector3(8.3, 6.3, 8.7);
      this.targetLook = new T.Vector3(1, 2.2, 0);
    }
  }
  selectCylinder(index: number): void {
    this.model.selectCylinder(index);
    this.renderer.shadowMap.needsUpdate = true;
    this.shadowDirty = true;
  }
  focusCylinder(index: number): void {
    if (
      !Number.isInteger(index) ||
      index < 0 ||
      index >= this.model.cylinderCount
    )
      return;
    this.selectCylinder(index);
    this.setView("X-Ray");
    const point = this.model.cylinderPosition(index);
    this.targetPosition = point
      .clone()
      .add(new T.Vector3(2.3, 1.1, index >= 5 ? -3.7 : 3.7));
    this.targetLook = point;
  }
  private pointerDown = (event: PointerEvent) => {
    if (event.button !== 0 || !event.isPrimary) return;
    this.pointerStart = {
      x: event.clientX,
      y: event.clientY,
      id: event.pointerId,
    };
  };
  private pointerCancel = () => {
    this.pointerStart = undefined;
    this.pointerLeave();
  };
  private pointerMove = (event: PointerEvent) => {
    if (!event.isPrimary) return;
    this.hoverPointer = { x: event.clientX, y: event.clientY };
    if (this.hammerMode) {
      const hit = this.pickSurface(event.clientX, event.clientY);
      const strike = hit && this.strikeFromHit(hit);
      this.onImpactTarget?.(strike ? impactNames[strike.target] : "");
    }
    if (event.buttons) {
      this.onTemperature?.(undefined);
      return;
    }
    this.sampleTemperature();
  };
  private pointerLeave = () => {
    this.hoverPointer = undefined;
    if (this.hammerMode) this.onImpactTarget?.("");
    this.onTemperature?.(undefined);
  };
  private pickSurface(x: number, y: number) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.raycaster.setFromCamera(
      new T.Vector2(
        ((x - rect.left) / rect.width) * 2 - 1,
        1 - ((y - rect.top) / rect.height) * 2,
      ),
      this.camera,
    );
    this.model.group.updateMatrixWorld(true);
    return visibleSurfaceHit(
      this.raycaster
        .intersectObject(this.model.group, true)
        .filter(
          (hit) =>
            !this.hammerMode ||
            (typeof hit.object.userData.impactMesh === "number" &&
              !(hit.object instanceof T.InstancedMesh)),
        ),
    );
  }
  private sampleTemperature() {
    if (
      !this.onTemperature ||
      this.hammerMode ||
      !this.hoverPointer ||
      !this.latestState ||
      this.pointerStart
    )
      return;
    const { x, y } = this.hoverPointer;
    const hit = this.pickSurface(x, y);
    const surface = hit && temperatureForObject(hit.object, this.latestState);
    this.onTemperature(surface ? { ...surface, x, y } : undefined);
  }
  private pointerUp = (event: PointerEvent) => {
    const start = this.pointerStart;
    this.pointerStart = undefined;
    if (
      !start ||
      start.id !== event.pointerId ||
      Math.hypot(event.clientX - start.x, event.clientY - start.y) > 5
    )
      return;
    const hit = this.pickSurface(event.clientX, event.clientY);
    if (this.hammerMode) {
      const strike = hit && this.strikeFromHit(hit);
      if (strike && this.onStrike?.(strike)) {
        this.hammer.position.copy(hit!.point);
        const normal = new T.Vector3(...strike.normal).transformDirection(
          hit!.object.matrixWorld,
        );
        this.hammerRest.copy(
          hammerOrientation(
            normal,
            new T.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion),
          ),
        );
        this.hammerContact.copy(hit!.point);
        this.hammerNormal.copy(normal);
        this.hammerAge = 0;
      }
      return;
    }
    if (hit) {
      const object = hit.object as T.Mesh;
      let index = -1;
      for (
        let parent: T.Object3D | null = object;
        parent && parent !== this.model.group;
        parent = parent.parent
      ) {
        if (
          typeof parent.userData.cylinder === "number" &&
          parent.userData.cylinder >= 0
        ) {
          index = parent.userData.cylinder;
          break;
        }
      }
      if (index >= 0) {
        this.selectCylinder(index);
        this.onSelectCylinder?.(index);
      }
    }
    this.sampleTemperature();
  };
  preset(name: string) {
    this.engineFraming = name === "Engine";
    if (this.engineFraming) {
      this.targetPosition = engineCameraPosition(this.camera.aspect);
      this.targetLook = new T.Vector3(-0.3, 1.65, 0);
      return;
    }
    const poses: Record<string, number[]> = {
      Front: [1, 3, 12],
      Side: [12, 3, 0.1],
      Top: [1, 12, 0.01],
      Internal: [7.8, 4.8, 8.2],
      Turbo: [4.4, 2.95, -2.65],
      Starter: [2.3, 1.78, 2.9],
      Transmission: [5.55, 2.75, 3.35],
      Exhaust: [6.2, 2.0, 4.6],
      Cooling: [-0.9, 2.6, 3.2],
      Overview: [7.8, 4.8, 8.2],
    };
    const p = poses[name] ?? poses.Overview;
    this.targetPosition = new T.Vector3(...(p as [number, number, number]));
    if (name === "Overview" || name === "Internal")
      this.targetPosition.copy(
        assemblyCameraPosition(this.camera.aspect, this.model.engineId),
      );
    const targets: Record<string, [number, number, number]> = {
      Turbo: [1.9, 1.95, 0.8],
      Starter: [1.46, 1.18, 0.78],
      Transmission: [3.58, 1.08, -0.25],
      Exhaust: [4.4, 0.85, 1.7],
      Cooling: [-2.4, 1.7, 0],
    };
    this.targetLook = new T.Vector3(...(targets[name] ?? [1, 1.6, 0]));
    if (name === "Starter") {
      this.selectCylinder(-1);
      this.setView("Normal");
    }
    if (name === "Transmission") this.setView("X-Ray");
    if (name === "Internal") this.setView("X-Ray");
  }
  update(s: EngineState, dt: number) {
    this.setEngine(s.engineId ?? "i4-turbo");
    this.latestState = s;
    if (this.workshopGroup)
      this.workshopGroup.visible = this.model.view !== "X-Ray";
    const previousAngle = this.model.crank.rotation.x;
    const previousHead = this.model.head.position.y;
    const previousShift = this.model.powertrain.position.y;
    this.model.update(s, dt);
    this.hammerAge += dt;
    this.hammer.visible = this.hammerAge < 0.42;
    if (this.hammer.visible) {
      this.hammer.position
        .copy(this.hammerContact)
        .addScaledVector(
          this.hammerNormal,
          0.15 + Math.sin((this.hammerAge / 0.42) * Math.PI) * 0.3,
        );
      this.hammer.quaternion
        .copy(this.hammerRest)
        .multiply(
          new T.Quaternion().setFromAxisAngle(
            new T.Vector3(0, 0, 1),
            -Math.sin((this.hammerAge / 0.42) * Math.PI) * 0.9,
          ),
        );
    }
    this.shadowDirty ||=
      this.model.damageChanged ||
      Math.abs(previousAngle - this.model.crank.rotation.x) > 1e-6 ||
      Math.abs(previousHead - this.model.head.position.y) > 1e-6 ||
      Math.abs(previousShift - this.model.powertrain.position.y) > 1e-6;
    // Small hardware receives shadows; only castings/pistons/rods cast them.
    // Throttle the shadow pass independently from fluid/mechanical animation.
    this.shadowAge += Math.min(Math.max(0, dt), 0.1);
    if (
      this.shadowDirty &&
      this.shadowAge >= (this.model.view === "X-Ray" ? 1 / 20 : 1 / 12)
    ) {
      this.renderer.shadowMap.needsUpdate = true;
      this.shadowAge = 0;
      this.shadowDirty = false;
    }
    this.damageCamera?.update(s, this.model);
    this.plume.update(s, s.exhaust?.outletFraction ?? 1);
    this.leakPlumes.update(s);
    this.feedback.update(s);
    if (this.targetPosition && this.targetLook) {
      this.camera.position.lerp(this.targetPosition, 1 - Math.exp(-dt * 4));
      this.controls.target.lerp(this.targetLook, 1 - Math.exp(-dt * 4));
      if (this.camera.position.distanceTo(this.targetPosition) < 0.02) {
        this.targetPosition = undefined;
        this.targetLook = undefined;
      }
    }
    this.controls.update();
    this.hoverAge += dt;
    if (this.hoverAge >= 1 / 20) {
      this.sampleTemperature();
      this.hoverAge = 0;
    }
    this.imageRenderer.render(this.model.view, dt, this.model.damageChanged);
    this.damageCamera?.render(this.renderer, this.renderer.domElement);
  }
  /** Retire the prior rig's worker, effects and GPU resources on engine change. */
  setEngine(engineId: EngineId) {
    if (this.model.engineId === engineId) return;
    const view = this.model.view;
    this.feedback.dispose();
    this.plume.dispose();
    this.leakPlumes.dispose();
    this.model.dispose();
    this.model = createEngineAssembly(engineId);
    this.scene.add(this.model.group);
    this.feedback = new ImpactFeedback(this.model.zones);
    this.scene.add(this.feedback.group);
    this.plume = new ExhaustPlume(
      this.model.group.getObjectByName("Exhaust gas outlet")!,
    );
    this.leakPlumes = new ExhaustLeakPlumes(this.model.zones);
    this.model.setView(view);
    this.hammerAge = 1;
    this.hammer.visible = false;
    this.hoverPointer = undefined;
    this.onTemperature?.(undefined);
    this.shadowDirty = true;
    this.renderer.shadowMap.needsUpdate = true;
    this.preset(engineId === "bmw-s85" ? "Engine" : "Overview");
  }
  dispose() {
    this.disposed = true;
    this.feedback.dispose();
    this.plume.dispose();
    this.leakPlumes.dispose();
    this.imageRenderer.dispose();
    this.damageCamera?.dispose();
    this.model.damage.dispose();
    this.model.impacts.dispose();
    this.model.impactLeaks.dispose();
    this.observer.disconnect();
    this.controls.dispose();
    this.renderer.domElement.removeEventListener(
      "pointerdown",
      this.pointerDown,
    );
    this.renderer.domElement.removeEventListener("pointerup", this.pointerUp);
    this.renderer.domElement.removeEventListener(
      "pointermove",
      this.pointerMove,
    );
    this.renderer.domElement.removeEventListener(
      "pointerleave",
      this.pointerLeave,
    );
    this.renderer.domElement.removeEventListener(
      "pointercancel",
      this.pointerCancel,
    );
    this.environment.dispose();
    const geometries = new Set<T.BufferGeometry>(),
      materials = new Set<T.Material>(),
      textures = new Set<T.Texture>();
    this.scene.traverse((object) => {
      if (!(
        object instanceof T.Mesh ||
        object instanceof T.Line ||
        object instanceof T.Sprite
      ))
        return;
      if (object instanceof T.InstancedMesh) object.dispose();
      if (!(object instanceof T.Sprite)) geometries.add(object.geometry);
      for (const material of Array.isArray(object.material)
        ? object.material
        : [object.material]) {
        materials.add(material);
        const physical = material as T.MeshStandardMaterial;
        for (const map of [
          physical.map,
          physical.normalMap,
          physical.roughnessMap,
        ])
          if (map) textures.add(map);
      }
    });
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
