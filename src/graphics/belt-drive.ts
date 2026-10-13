import * as T from "three";
import { AssemblyBuilder } from "./geometry";
type Pulley = { y: number; z: number; radius: number };
type Span = {
  length: number;
  at: (distance: number) => { p: T.Vector2; n: T.Vector2 };
};
/** A flat belt around the common outer tangents, with teeth advected by crank phase. */
export class BeltDrive {
  readonly mesh: T.Mesh;
  private spans: Span[] = [];
  private length = 0;
  private teeth: T.InstancedMesh;
  private marker: T.InstancedMesh;
  private frame = new T.Object3D();
  private count: number;
  constructor(
    b: AssemblyBuilder,
    name: string,
    pulleys: Pulley[],
    private axis: number,
    private crankRadius: number,
    private width = 0.075,
  ) {
    const normals = pulleys.map((p, i) => {
      const next = pulleys[(i + 1) % pulleys.length],
        d = new T.Vector2(next.z - p.z, next.y - p.y),
        length = d.length();
      d.normalize();
      const k = (p.radius - next.radius) / length;
      return d
        .clone()
        .multiplyScalar(k)
        .addScaledVector(new T.Vector2(d.y, -d.x), Math.sqrt(1 - k * k));
    });
    const add = (span: Span) => {
      this.spans.push(span);
      this.length += span.length;
    };
    pulleys.forEach((p, i) => {
      const next = pulleys[(i + 1) % pulleys.length],
        n = normals[i],
        endNormal = normals[(i + 1) % pulleys.length];
      const a = new T.Vector2(p.z, p.y).addScaledVector(n, p.radius),
        end = new T.Vector2(next.z, next.y).addScaledVector(n, next.radius);
      const delta = end.clone().sub(a),
        distance = delta.length();
      add({
        length: distance,
        at: (t) => ({ p: a.clone().addScaledVector(delta, t / distance), n }),
      });
      const start = Math.atan2(n.y, n.x),
        sweep =
          (Math.atan2(endNormal.y, endNormal.x) - start + Math.PI * 2) %
          (Math.PI * 2);
      add({
        length: sweep * next.radius,
        at: (t) => {
          const angle = start + t / next.radius,
            normal = new T.Vector2(Math.cos(angle), Math.sin(angle));
          return {
            p: new T.Vector2(next.z, next.y).addScaledVector(
              normal,
              next.radius,
            ),
            n: normal,
          };
        },
      });
    });
    this.count = Math.round(this.length / 0.0328);
    const positions = new Float32Array((this.count + 1) * 4 * 3),
      indices: number[] = [],
      uv: number[] = [];
    for (let i = 0; i <= this.count; i++) {
      for (let corner = 0; corner < 4; corner++)
        uv.push((i / this.count) * this.length, (corner / 4) * this.width * 2);
      if (i < this.count)
        for (let corner = 0; corner < 4; corner++) {
          const a = i * 4 + corner,
            next = i * 4 + ((corner + 1) % 4);
          indices.push(a, next, a + 4, next, next + 4, a + 4);
        }
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.BufferAttribute(positions, 3));
    g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    g.setIndex(indices);
    this.mesh = b.mesh(g, [0, 0, 0], 0x1a211c, "other", b.root, "rubber", true);
    this.mesh.name = name;
    // Reinforced rubber recovers from transverse hammer compression; it does not
    // retain a plastically dented metal surface or accept a new triangle topology.
    this.mesh.userData.impactElastic = true;
    this.teeth = new T.InstancedMesh(
      new T.BoxGeometry(width, 0.007, 0.016),
      b.material(0x2b332a, "other", "rubber", -1, true, true),
      this.count,
    );
    this.teeth.name = `${name} travelling inner teeth`;
    this.teeth.raycast = () => {};
    this.mesh.add(this.teeth);
    this.marker = new T.InstancedMesh(
      new T.BoxGeometry(width * 0.8, 0.002, 0.016),
      b.material(0x7d806a, "other", "rubber", -1, true, true),
      3,
    );
    this.marker.name = `${name} travelling witness marks`;
    this.marker.raycast = () => {};
    this.mesh.add(this.marker);
    this.update(0);
  }
  private sample(distance: number) {
    let d = ((distance % this.length) + this.length) % this.length;
    for (const span of this.spans) {
      if (d <= span.length) return span.at(d);
      d -= span.length;
    }
    return this.spans[0].at(0);
  }
  update(crankAngle: number) {
    const phase = -crankAngle * this.crankRadius,
      positions = this.mesh.geometry.getAttribute(
        "position",
      ) as T.BufferAttribute;
    for (let i = 0; i <= this.count; i++) {
      const { p, n } = this.sample((i / this.count) * this.length + phase);
      for (let corner = 0; corner < 4; corner++) {
        const outward = corner < 2 ? 0.012 : -0.002,
          side = corner === 0 || corner === 3 ? -1 : 1;
        positions.setXYZ(
          i * 4 + corner,
          this.axis + (side * this.width) / 2,
          p.y + n.y * outward,
          p.x + n.x * outward,
        );
      }
      if (i < this.count) {
        this.frame.position.set(
          this.axis,
          p.y - n.y * 0.003,
          p.x - n.x * 0.003,
        );
        this.frame.rotation.x = Math.atan2(n.x, n.y);
        this.frame.updateMatrix();
        this.teeth.setMatrixAt(i, this.frame.matrix);
      }
    }
    for (let i = 0; i < 3; i++) {
      const { p, n } = this.sample((i / 3) * this.length + phase);
      this.frame.position.set(this.axis, p.y + n.y * 0.014, p.x + n.x * 0.014);
      this.frame.rotation.x = Math.atan2(n.x, n.y);
      this.frame.updateMatrix();
      this.marker.setMatrixAt(i, this.frame.matrix);
    }
    positions.needsUpdate = true;
    this.teeth.instanceMatrix.needsUpdate = true;
    this.marker.instanceMatrix.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
    this.mesh.geometry.computeBoundingSphere();
    this.mesh.geometry.computeBoundingBox();
  }
}
