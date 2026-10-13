import * as T from "three";
/** Native primitive UVs are normalised; physical grain must not grow with each part. */
export function physicalSurfaceUV(g: T.BufferGeometry) {
  const uv = g.getAttribute("uv");
  if (!uv) return;
  const parameters = (
    g as T.BufferGeometry & { parameters?: Record<string, unknown> }
  ).parameters;
  if (g.type === "BoxGeometry" || g.type === "RoundedBoxGeometry") {
    const p = g.getAttribute("position"),
      n = g.getAttribute("normal");
    for (let i = 0; i < p.count; i++) {
      const x = Math.abs(n.getX(i)),
        y = Math.abs(n.getY(i)),
        z = Math.abs(n.getZ(i));
      uv.setXY(
        i,
        x >= y && x >= z ? p.getZ(i) : p.getX(i),
        y >= x && y >= z ? p.getZ(i) : p.getY(i),
      );
    }
  } else {
    let u = 1,
      v = 1;
    if (g.type === "CylinderGeometry" && parameters) {
      u =
        Math.PI *
        2 *
        Math.max(Number(parameters.radiusTop), Number(parameters.radiusBottom));
      v = Number(parameters.height);
    } else if (g.type === "TorusGeometry" && parameters) {
      u = Number(parameters.radius) * Number(parameters.arc);
      v = Math.PI * 2 * Number(parameters.tube);
    } else if (g.type === "LatheGeometry" && parameters) {
      const points = parameters.points as T.Vector2[];
      u = Math.max(...points.map((p) => p.x)) * Math.PI * 2;
      v =
        Math.max(...points.map((p) => p.y)) -
        Math.min(...points.map((p) => p.y));
    } else return;
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v);
  }
  uv.needsUpdate = true;
}
