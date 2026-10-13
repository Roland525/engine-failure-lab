import { describe, expect, it } from "vitest";
import * as T from "three";
import { EngineModel } from "../src/graphics/engine-model";
import { Engine } from "../src/simulation/engine";

describe("procedural powertrain assembly", () => {
  it("keeps a disabled fan stationary and reconstructs enabled motion from replay snapshots", () => {
    const model = new EngineModel(),
      state = new Engine().state;
    state.status = "RUNNING";
    state.rpm = 6000;
    state.fanSpeed = 0;
    state.time = 2;
    model.update(state);
    const stopped = model.fan.rotation.x;
    state.time = 7;
    model.update(state);
    expect(model.fan.rotation.x).toBe(stopped);
    const enabled = structuredClone(state);
    enabled.fanSpeed = 1;
    model.update(enabled);
    const running = model.fan.rotation.x;
    expect(running).not.toBe(stopped);
    model.update(state);
    expect(model.fan.rotation.x).toBe(stopped);
    model.update(enabled);
    expect(model.fan.rotation.x).toBe(running);
  });

  it("keeps mechanical transforms snapshot driven through replay and exploded transitions", () => {
    const model = new EngineModel(),
      engine = new Engine();
    const frame = structuredClone(engine.state);
    frame.angle = 1.2;
    const before = structuredClone(frame);
    model.update(frame);
    const piston = model.pistons[2].position.clone();
    const rod = model.rods[2].quaternion.clone();
    model.setExploded(true);
    for (let i = 0; i < 90; i++) model.update(frame, 1 / 60);
    expect(model.explosionProgress).toBe(1);
    expect(model.head.position.y).toBeCloseTo(1.05);
    expect(model.cover.position.y).toBeCloseTo(1.78);
    expect(model.pistons[2].position.equals(piston)).toBe(true);
    expect(model.rods[2].quaternion.equals(rod)).toBe(true);
    const anotherFrame = structuredClone(frame);
    anotherFrame.angle = 5;
    model.update(anotherFrame);
    model.update(frame);
    expect(model.pistons[2].position.equals(piston)).toBe(true);
    expect(frame).toEqual(before);
    model.setExploded(false);
    for (let i = 0; i < 90; i++) model.update(frame, 1 / 60);
    expect(model.head.position.y).toBe(0);
    expect(model.cover.position.y).toBe(0);
  });

  it("hides fine external hardware in diagnostics and restores physical materials", () => {
    const model = new EngineModel(),
      state = new Engine().state;
    model.update(state);
    const hardware = model.zones.find(
      (z) => z.shell && z.detail && z.zone === "head",
    )!;
    const piston = model.zones.find((z) => z.mesh === model.pistons[0])!;
    model.setView("X-Ray");
    expect(hardware.mesh.visible).toBe(false);
    expect(piston.mesh.visible).toBe(true);
    const block = model.zones.find(
      (z) => z.shell && !z.detail && z.zone === "block" && z.cylinder === -1,
    )!;
    expect((block.mesh.material as T.MeshStandardMaterial).depthWrite).toBe(
      false,
    );
    model.setView("Thermal");
    expect(hardware.mesh.visible).toBe(true);
    expect(
      (piston.mesh.material as T.MeshStandardMaterial).metalness,
    ).toBeGreaterThan(0.3);
    expect(
      (piston.mesh.material as T.MeshStandardMaterial).roughness,
    ).toBeLessThan(0.55);
    model.setView("Normal");
    expect((piston.mesh.material as T.MeshStandardMaterial).metalness).toBe(
      piston.metalness,
    );
    expect(
      (piston.mesh.material as T.MeshStandardMaterial).color.equals(
        piston.base,
      ),
    ).toBe(true);
    expect((block.mesh.material as T.MeshStandardMaterial).opacity).toBe(1);
  });

  it("joins the rod small end to the piston wrist pin and the big end to its rotating crankpin", () => {
    const model = new EngineModel(),
      state = new Engine().state;
    for (const angle of [0, 0.6, 1.4, 2.7, 4.8]) {
      state.angle = angle;
      model.update(state);
      model.group.updateMatrixWorld(true);
      for (let i = 0; i < 4; i++) {
        const rod = model.rods[i];
        const top = rod.localToWorld(new T.Vector3(0, 0.375, 0));
        const piston = model.pistons[i].getWorldPosition(new T.Vector3());
        expect(top.distanceTo(piston)).toBeLessThan(1e-9);
        const phase = angle + (i === 0 || i === 3 ? 0 : Math.PI);
        const bottom = rod.localToWorld(new T.Vector3(0, -0.375, 0));
        expect(
          bottom.distanceTo(
            new T.Vector3(
              -1.26 + i * 0.84,
              1.04 + Math.cos(phase) * 0.21,
              Math.sin(phase) * 0.21,
            ),
          ),
        ).toBeLessThan(1e-9);
      }
    }
  });

  it("selects one cylinder without overwriting thermal color or simulation health", () => {
    const model = new EngineModel(),
      state = new Engine().state;
    model.setView("Thermal");
    model.update(state);
    const baseColor = (
      model.pistons[2].material as T.MeshStandardMaterial
    ).color.clone();
    const before = structuredClone(state);
    model.selectCylinder(2);
    expect(
      (model.pistons[2].material as T.MeshStandardMaterial).emissive.getHex(),
    ).not.toBe(0);
    expect(
      (model.pistons[1].material as T.MeshStandardMaterial).emissive.getHex(),
    ).toBe(0);
    expect(
      (model.pistons[2].material as T.MeshStandardMaterial).color.equals(
        baseColor,
      ),
    ).toBe(true);
    expect(state).toEqual(before);
    model.selectCylinder(99);
    expect(model.selected).toBe(-1);
  });

  it("maps coolant to cooling diagnostics and stopped flow to absent particles", () => {
    const model = new EngineModel(),
      state = new Engine().state;
    state.coolantTemp = 130;
    state.health.cooling = 0.1;
    model.update(state);
    model.setView("Thermal");
    const radiator = model.zones.find(
      (z) => z.zone === "coolant" && !z.detail,
    )!;
    const thermal = (
      radiator.mesh.material as T.MeshStandardMaterial
    ).color.clone();
    model.setView("Stress");
    expect(
      (radiator.mesh.material as T.MeshStandardMaterial).color.equals(thermal),
    ).toBe(false);
    model.setView("Fluids");
    const stopped = Object.assign(structuredClone(state), {
      oilFlow: 0,
      coolantFlow: 0,
      intakeFlow: 0,
    });
    model.update(stopped);
    expect(model.fluids.every((f) => !f.visible)).toBe(true);
    const flowing = Object.assign(structuredClone(state), {
      oilFlow: 0.5,
      coolantFlow: 0.5,
      intakeFlow: 0.5,
    });
    model.update(flowing);
    expect(model.fluids.every((f) => f.visible)).toBe(true);
  });

  it("shares small-part geometry and bounds the shadow casting budget", () => {
    const model = new EngineModel();
    const geometry = new Set<T.BufferGeometry>();
    let meshes = 0,
      instanced = 0,
      casters = 0;
    model.group.traverse((o) => {
      if (o instanceof T.Mesh) {
        meshes++;
        geometry.add(o.geometry);
        if (o.castShadow) casters++;
        if (o instanceof T.InstancedMesh) instanced++;
      }
    });
    expect(meshes).toBeGreaterThan(300);
    expect(geometry.size).toBeLessThan(meshes / 2);
    expect(instanced).toBeGreaterThan(10);
    expect(casters).toBeLessThan(25);
  });
});
it("an unselected healthy engine has no selection emission on whole-engine hardware", () => {
  const model = new EngineModel(),
    state = new Engine().state;
  model.update(state);
  expect(
    model.zones.every(
      (z) =>
        (z.mesh.material as T.MeshStandardMaterial).emissive.getHex() === 0,
    ),
  ).toBe(true);
  model.selectCylinder(1);
  model.selectCylinder(99);
  expect(
    model.zones.every(
      (z) =>
        (z.mesh.material as T.MeshStandardMaterial).emissive.getHex() === 0,
    ),
  ).toBe(true);
});
