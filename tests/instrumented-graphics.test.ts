import { describe, expect, it } from "vitest";
import * as T from "three";
import { EngineModel } from "../src/graphics/engine-model";
it("keeps a failed bearing locator visible through adjacent accessories and removes it on repair", () => {
  const model = new EngineModel(),
    engine = new Engine();
  engine.forceFailure("bearing");
  model.update(engine.state);
  const locator = model.group.getObjectByName(
    "Cylinder 1 failed bearing locator",
  ) as T.Mesh;
  expect(locator).toBeDefined();
  expect(locator.visible).toBe(true);
  expect((locator.material as T.MeshBasicMaterial).depthTest).toBe(false);
  expect(locator.parent).toBe(model.rods[0]);
  engine.repair();
  model.update(engine.state);
  expect(locator.visible).toBe(false);
});
import { Engine } from "../src/simulation/engine";
import * as thermal from "../src/graphics/thermal";
import { LabScene, assemblyCameraPosition } from "../src/graphics/scene";

describe("instrumented mechanical presentation", () => {
  it("lands spilled oil below the sump on the stand top rather than outside the stand", () => {
    const model = new EngineModel();
    model.update({ ...new Engine().state, oilSpilled: 1.5 });
    const bounds = new T.Box3().setFromObject(model.oilSystem.puddle);
    expect(bounds.min.y).toBeGreaterThan(0.26);
    expect(bounds.max.y).toBeLessThan(0.28);
    expect(bounds.min.z).toBeGreaterThan(-1.3);
    expect(bounds.max.z).toBeLessThan(1.3);
    expect(bounds.min.x).toBeLessThan(0);
    expect(bounds.max.x).toBeGreaterThan(0);
  });

  it("shows a physical battery, two connected cables and a snapshot-driven exposed starter rotor", () => {
    const model = new EngineModel();
    const battery = model.group.getObjectByName("12V starter battery");
    expect(battery).toBeDefined();
    expect(
      model.group.getObjectByName("Battery positive starter cable"),
    ).toBeDefined();
    expect(
      model.group.getObjectByName("Battery engine ground cable"),
    ).toBeDefined();
    const rotor = model.group.getObjectByName("Exposed starter armature")!;
    expect(rotor).toBeDefined();
    const state = {
      ...new Engine().state,
      starterEngaged: true,
      starterCurrent: 150,
      starterAngle: 2.1,
    };
    model.update(state);
    expect(rotor.rotation.x).toBeCloseTo(2.1);
    model.update({ ...state, starterAngle: 4.7 });
    expect(rotor.rotation.x).toBeCloseTo(4.7);
    model.update(state);
    expect(rotor.rotation.x).toBeCloseTo(2.1);
    model.setView("X-Ray");
    expect(rotor.visible).toBe(true);
    const pinion = model.group.getObjectByName(
      "Starter reduction and engagement pinion",
    )!;
    const engaged = pinion.position.x;
    model.update({ ...state, batteryVoltage: 0, starterCurrent: 0 });
    expect(pinion.position.x).toBeLessThan(engaged);
    expect(
      model.group.getObjectByName("Battery positive starter cable")!.visible,
    ).toBe(false);
  });

  it("reveals bearing shells and progressive scoring with local bearing temperature before seizure", () => {
    const model = new EngineModel();
    const state = structuredClone(new Engine().state);
    state.cylinders[2] = {
      ...state.cylinders[2],
      bearing: 0.42,
      bearingTemp: 182,
      oilFilm: 0.06,
    };
    model.update(state);
    model.setView("X-Ray");
    const shell = model.group.getObjectByName(
      "Cylinder 3 cutaway bearing shell",
    ) as T.Mesh;
    const scoring = model.group.getObjectByName(
      "Cylinder 3 progressive journal scoring",
    )!;
    expect(shell).toBeDefined();
    expect(shell.geometry.type).toBe("LatheGeometry");
    expect(scoring.visible).toBe(true);
    expect(
      (shell.material as T.MeshStandardMaterial).emissive.getHex(),
    ).not.toBe(0);
    model.update(new Engine().state);
    expect(scoring.visible).toBe(false);
  });

  it("retains the recorded journal film after the sump drains, while stopping pump jets", () => {
    const model = new EngineModel();
    const state = new Engine().state;
    state.oilLevel = 0;
    state.oilFlow = 0;
    state.cylinders = state.cylinders.map((cylinder) => ({
      ...cylinder,
      lubrication: 0,
      oilFilm: 0.7,
    }));
    model.setView("Fluids");
    model.update(state);
    expect(model.oilSystem.pistonJets.count).toBe(0);
    expect(model.oilSystem.journalFilm.count).toBe(9);
    model.update({
      ...state,
      cylinders: state.cylinders.map((cylinder) => ({
        ...cylinder,
        oilFilm: 0,
      })),
    });
    expect(model.oilSystem.journalFilm.count).toBe(0);
  });

  it("flashes the failed surface in normal inspection and retains it during restart", () => {
    const model = new EngineModel();
    const state = new Engine().state;
    state.time = 2;
    state.failure = {
      type: "bearing",
      cylinder: 2,
      time: 1,
      rpm: 5000,
      cause: "oil",
      chain: [],
    };
    state.faults = [state.failure];
    model.update(state);
    model.selectCylinder(2);
    const shell = model.group.getObjectByName(
      "Cylinder 3 cutaway bearing shell",
    ) as T.Mesh;
    expect(shell).toBeDefined();
    const material = shell.material as T.MeshStandardMaterial;
    const emission = material.emissiveIntensity;
    model.update({ ...state, time: 2.2, status: "CRANKING" });
    expect(material.emissive.r).toBeGreaterThan(material.emissive.g * 2);
    expect(material.emissiveIntensity).not.toBe(emission);
    const block = model.group.getObjectByName(
      "Water-jacket block casting",
    ) as T.Mesh;
    expect((block.material as T.MeshStandardMaterial).opacity).toBeLessThan(
      0.15,
    );
    model.selectCylinder(-1);
    expect((block.material as T.MeshStandardMaterial).opacity).toBe(1);
  });

  it("uses a hollow rounded transmission casting around its shafts rather than solid rectangular side walls", () => {
    const model = new EngineModel();
    const casing = model.group.getObjectByName(
      "Rounded twin-shaft gearbox casting",
    ) as T.Mesh;
    expect(casing).toBeDefined();
    model.group.updateMatrixWorld(true);
    // The open casting supports the gear trains but has a real interior cavity.
    const through = new T.Raycaster(
      new T.Vector3(5, 1.04, 0),
      new T.Vector3(-1, 0, 0),
    );
    expect(through.intersectObject(casing, false)).toHaveLength(0);
    const front = new T.Raycaster(
      new T.Vector3(3.2, 1.04, 2),
      new T.Vector3(0, 0, -1),
    );
    expect(front.intersectObject(casing, false).length).toBeGreaterThan(0);
    // The former cuboid's top/front corner should now be outside the casting.
    const corner = new T.Raycaster(
      new T.Vector3(3.2, 1.57, 2),
      new T.Vector3(0, 0, -1),
    );
    const first = corner.intersectObject(casing, false)[0];
    expect(!first || first.point.z < 0.3).toBe(true);
  });

  it("uses the available landscape canvas height for the mechanical assembly", () => {
    const model = new EngineModel();
    model.update(new Engine().state);
    const camera = new T.PerspectiveCamera(42, 1280 / 351, 0.1, 100);
    camera.position.copy(assemblyCameraPosition(camera.aspect));
    camera.lookAt(1, 1.6, 0);
    camera.updateMatrixWorld(true);
    model.group.updateMatrixWorld(true);
    let low = 1,
      high = -1;
    model.group.traverseVisible((object) => {
      if (
        !(object instanceof T.Mesh) ||
        (object instanceof T.InstancedMesh && object.count === 0)
      )
        return;
      const bounds = new T.Box3().setFromObject(object);
      for (const x of [bounds.min.x, bounds.max.x])
        for (const y of [bounds.min.y, bounds.max.y])
          for (const z of [bounds.min.z, bounds.max.z]) {
            const projected = new T.Vector3(x, y, z).project(camera);
            low = Math.min(low, projected.y);
            high = Math.max(high, projected.y);
          }
    });
    expect(high - low).toBeGreaterThan(1.52);
    expect(Math.max(Math.abs(low), Math.abs(high))).toBeLessThan(0.95);
  });
});

describe("surface temperature picking", () => {
  it("uses the actual cylinder or exhaust metal hit, never exhaust gas or a nearest cylinder guess", () => {
    const model = new EngineModel();
    const state = {
      ...new Engine().state,
      exhaustTemp: 321,
      exhaustGasTemp: 850,
    };
    state.cylinders[2].temp = 147;
    state.cylinders[2].bearingTemp = 190;
    const exhaust = model.zones.find((z) => z.zone === "exhaust")!.mesh;
    expect(thermal.temperatureForObject(exhaust, state)).toMatchObject({
      label: "Металл выпуска",
      temperature: 321,
    });
    expect(thermal.temperatureForObject(model.pistons[2], state)).toMatchObject(
      { temperature: 147 },
    );
    const bearing = model.zones.find(
      (z) => z.zone === "bearing" && z.cylinder === 2,
    )!.mesh;
    expect(thermal.temperatureForObject(bearing, state)).toMatchObject({
      label: "Вкладыш 3",
      temperature: 190,
    });
    expect(thermal.temperatureForObject(new T.Mesh(), state)).toBeUndefined();
  });

  it("picks through transparent castings in X-Ray while rejecting hidden parts", () => {
    const model = new EngineModel();
    model.setView("X-Ray");
    model.update(new Engine().state);
    model.group.updateMatrixWorld(true);
    const ray = new T.Raycaster(
      new T.Vector3(-1.26, 1.99, 4),
      new T.Vector3(0, 0, -1),
    );
    const hits = ray.intersectObject(model.group, true);
    const hit = thermal.visibleSurfaceHit(hits)!;
    expect(hit).toBeDefined();
    expect(hit.object.userData.zone).toBe("piston");
    expect(hit.object.userData.cylinder).toBe(0);
    model.pistons[0].visible = false;
    expect(thermal.visibleSurfaceHit(hits)?.object).not.toBe(model.pistons[0]);
  });

  it("reports viewport cursor coordinates from a real surface raycast and clears empty space", () => {
    const model = new EngineModel();
    const state = new Engine().state;
    state.cylinders[0].temp = 143;
    model.setView("X-Ray");
    model.update(state);
    const camera = new T.PerspectiveCamera(42, 2, 0.1, 100);
    camera.position.set(-1.26, model.pistons[0].position.y, 4);
    camera.lookAt(-1.26, model.pistons[0].position.y, 0);
    camera.updateMatrixWorld(true);
    let reading: unknown;
    // WebGL's drawing context is the external boundary; camera, model and
    // raycaster are real. The rectangle includes a page offset deliberately.
    const scene = Object.assign(Object.create(LabScene.prototype), {
      model,
      camera,
      raycaster: new T.Raycaster(),
      latestState: state,
      renderer: {
        domElement: {
          getBoundingClientRect: () => ({
            left: 50,
            top: 100,
            width: 800,
            height: 400,
          }),
        },
      },
      hoverPointer: { x: 450, y: 300 },
      onTemperature: (value: unknown) => {
        reading = value;
      },
    });
    scene.sampleTemperature();
    expect(reading).toMatchObject({ temperature: 143, x: 450, y: 300 });
    scene.hoverPointer = { x: 849, y: 101 };
    scene.sampleTemperature();
    expect(reading).toBeUndefined();
  });

  it("measures the clutch friction surface separately from gearbox metal", () => {
    const model = new EngineModel();
    const state = { ...new Engine().state, clutchTemp: 188, gearboxTemp: 53 };
    const clutch = model.group.getObjectByName("Clutch friction disc")!;
    expect(thermal.temperatureForObject(clutch, state)).toMatchObject({
      temperature: 188,
    });
    model.setView("Thermal");
    model.update(state);
    expect((clutch as T.Mesh).material).toMatchObject({
      color: thermal.getThermalColor("other", 188),
    });
  });

  it("does not label unmodeled battery temperature as hot engine metal", () => {
    const model = new EngineModel();
    const state = { ...new Engine().state, blockTemp: 140 };
    const battery = model.group.getObjectByName("12V starter battery")!;
    expect(thermal.temperatureForObject(battery, state)).toBeUndefined();
  });
});
