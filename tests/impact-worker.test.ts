import { it, expect, vi } from "vitest";
import * as T from "three";
import { AssemblyBuilder } from "../src/graphics/geometry";
import { ImpactDamage } from "../src/graphics/impact-damage";
import { damageSurface } from "../src/graphics/impact-surface";
import type { Impact } from "../src/core/types";

it("applies asynchronous dents and ignores obsolete results after a repair", () => {
  let worker: FakeWorker;
  class FakeWorker {
    jobs: any[] = [];
    onmessage?: (message: { data: any }) => void;
    onerror?: () => void;
    constructor() {
      worker = this;
    }
    postMessage(job: any) {
      this.jobs.push(job);
    }
    terminate() {}
    deliver(index: number) {
      const job = this.jobs[index],
        source = new T.BufferGeometryLoader().parse(job.base);
      const surfaces = damageSurface(source, job.hits);
      this.onmessage?.({
        data: {
          id: job.id,
          signature: job.signature,
          geometry: surfaces.geometry.toJSON(),
          wall: surfaces.wall.toJSON(),
          lip: surfaces.lip.toJSON(),
        },
      });
      source.dispose();
      Object.values(surfaces).forEach((g) => g.dispose());
    }
  }
  vi.stubGlobal("Worker", FakeWorker);
  const b = new AssemblyBuilder(new T.Group());
  const base = new T.BoxGeometry(1, 1, 1, 8, 8, 8),
    mesh = b.mesh(base, [0, 0, 0], 0x888888, "oil");
  const damage = new ImpactDamage(b.zones);
  const hit: Impact = {
    id: 1,
    time: 0,
    mesh: 0,
    target: "oil",
    cylinder: -1,
    point: [0, 0, 0.5],
    normal: [0, 0, 1],
    energy: 60,
    radius: 0.2,
    depth: 0.08,
    crack: false,
  };
  try {
    damage.update([hit]);
    expect(mesh.geometry).toBe(base);
    expect(worker!.jobs).toHaveLength(1);
    worker!.deliver(0);
    expect(damage.update([hit])).toBe(true);
    expect(mesh.geometry).not.toBe(base);
    expect(damage.update([hit])).toBe(false);
    damage.update([{ ...hit, id: 2 }]);
    damage.update([{ ...hit, id: 3 }]);
    expect(worker!.jobs).toHaveLength(2);
    worker!.deliver(1);
    damage.update([{ ...hit, id: 3 }]);
    expect(worker!.jobs).toHaveLength(3);
    damage.update([]);
    worker!.deliver(2);
    damage.update([]);
    expect(mesh.geometry).toBe(base);
    expect(mesh.children).toHaveLength(0);
  } finally {
    damage.dispose();
    vi.unstubAllGlobals();
    base.dispose();
  }
});
