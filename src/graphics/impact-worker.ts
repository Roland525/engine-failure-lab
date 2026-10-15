import * as T from "three";
import { impactTessellation } from "./impact-tessellation";
import { damageSurface } from "./impact-surface";
import type { Impact } from "../core/types";

// Heavy topology work stays off the animation/audio submission thread.
self.onmessage = (
  event: MessageEvent<{
    id: number;
    signature: string;
    base: ReturnType<T.BufferGeometry["toJSON"]>;
    hits: Impact[];
    grouped: boolean;
    finPack: boolean;
  }>,
) => {
  const { id, signature, hits, grouped, finPack } = event.data;
  const base = new T.BufferGeometryLoader().parse(event.data.base);
  const prepared = grouped ? base.clone() : impactTessellation(base, hits);
  const result = damageSurface(prepared, hits, finPack);
  self.postMessage({
    id,
    signature,
    geometry: result.geometry.toJSON(),
    wall: result.wall.toJSON(),
    lip: result.lip.toJSON(),
  });
  for (const geometry of [
    base,
    prepared,
    result.geometry,
    result.wall,
    result.lip,
  ])
    geometry.dispose();
};
