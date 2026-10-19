import * as T from "three";
type Triangle = { a: T.Vector3; b: T.Vector3; c: T.Vector3; box: T.Box3 };
/** Exact finite edge/triangle crossings with a spatial broad phase. In either
 * direction catches thin shell piercings; intentional containment is separate. */
export function meshCrossings(first: T.Mesh, second: T.Mesh) {
  first.updateWorldMatrix(true, false);
  second.updateWorldMatrix(true, false);
  const inverse = first.matrixWorld.clone().invert();
  function triangles(mesh: T.Mesh) {
    const p = mesh.geometry.attributes.position,
      index = mesh.geometry.index;
    const transform = inverse.clone().multiply(mesh.matrixWorld),
      result: Triangle[] = [];
    for (let i = 0; i < (index?.count ?? p.count); i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) =>
        new T.Vector3()
          .fromBufferAttribute(p, index ? index.getX(i + k) : i + k)
          .applyMatrix4(transform),
      );
      result.push({ a, b, c, box: new T.Box3().setFromPoints([a, b, c]) });
    }
    return result;
  }
  function crosses(a: Triangle[], b: Triangle[]) {
    const grid = new Map<string, Triangle[]>(),
      step = 0.1;
    const keys = (box: T.Box3) => {
      const result: string[] = [];
      for (
        let i = Math.floor(box.min.x / step);
        i <= Math.floor(box.max.x / step);
        i++
      )
        for (
          let j = Math.floor(box.min.y / step);
          j <= Math.floor(box.max.y / step);
          j++
        )
          for (
            let k = Math.floor(box.min.z / step);
            k <= Math.floor(box.max.z / step);
            k++
          )
            result.push(`${i},${j},${k}`);
      return result;
    };
    for (const t of b)
      for (const key of keys(t.box)) {
        const list = grid.get(key) ?? [];
        list.push(t);
        grid.set(key, list);
      }
    const ray = new T.Ray(),
      hit = new T.Vector3();
    let count = 0;
    for (const t of a)
      for (const [from, to] of [
        [t.a, t.b],
        [t.b, t.c],
        [t.c, t.a],
      ]) {
        const delta = to.clone().sub(from),
          length = delta.length();
        if (length < 1e-9) continue;
        ray.set(from, delta.divideScalar(length));
        const box = new T.Box3().setFromPoints([from, to]),
          candidates = new Set<Triangle>();
        for (const key of keys(box))
          for (const other of grid.get(key) ?? []) candidates.add(other);
        for (const other of candidates)
          if (
            box.intersectsBox(other.box) &&
            ray.intersectTriangle(other.a, other.b, other.c, false, hit)
          ) {
            const distance = hit.distanceTo(from);
            if (distance > 1e-6 && distance < length - 1e-6) count++;
          }
      }
    return count;
  }
  const a = triangles(first),
    b = triangles(second);
  return crosses(a, b) + crosses(b, a);
}
