import * as T from "three";
import type { EngineState } from "../core/types";
import { vaporTexture } from "./vapor";

const flameMaterial = (color: number) => new T.ShaderMaterial({
  transparent: true, depthWrite: false, side: T.DoubleSide,
  blending: T.AdditiveBlending,
  uniforms: { color: { value: new T.Color(color) }, strength: { value: 0 }, time: { value: 0 } },
  vertexShader: `varying vec2 vUv; varying vec3 vNormal; varying vec3 vView;
    uniform float time;
    void main(){vUv=uv;vec3 p=position;
      p.x+=sin(uv.y*19.0+time*53.0)*0.014*(1.0-uv.y);
      p.z+=cos(uv.y*13.0+time*41.0)*0.012*(1.0-uv.y);
      vec4 mv=modelViewMatrix*vec4(p,1.0);vView=-mv.xyz;
      vNormal=normalMatrix*normal;gl_Position=projectionMatrix*mv;}`,
  fragmentShader: `varying vec2 vUv; varying vec3 vNormal; varying vec3 vView;
    uniform vec3 color;uniform float strength;uniform float time;
    void main(){float edge=pow(abs(dot(normalize(vNormal),normalize(vView))),0.65);
      float ends=smoothstep(0.0,0.15,vUv.y)*(1.0-smoothstep(0.75,1.0,vUv.y));
      float grain=0.65+0.35*sin(vUv.x*29.0+vUv.y*23.0+time*57.0);
      gl_FragColor=vec4(color*1.5,strength*edge*ends*grain);}`,
});

/** Fixed sprite budget, driven entirely by captured composition and event time. */
export class ExhaustPlume {
  readonly group = new T.Group();
  private puffs: T.Sprite[] = [];
  private flame: T.Mesh;
  private core: T.Mesh;
  private up = new T.Vector3();
  private rotation = new T.Quaternion();
  private color = new T.Color();
  private white = new T.Color(0xdbe1dd);
  private blue = new T.Color(0x87959f);
  private black = new T.Color(0x242521);
  constructor(private mouth: T.Object3D) {
    this.group.name = "Recorded exhaust plume";
    mouth.add(this.group);
    for (let i = 0; i < 24; i++) {
      const sprite = new T.Sprite(
        new T.SpriteMaterial({
          map: vaporTexture(),
          transparent: true,
          depthWrite: false,
          opacity: 0,
          color: 0xdbe1dd,
        }),
      );
      this.puffs.push(sprite);
      this.group.add(sprite);
    }
    const shape = new T.ConeGeometry(0.095, 0.6, 24, 8, true);
    this.flame = new T.Mesh(
      shape,
      flameMaterial(0xff8733),
    );
    this.flame.position.y = 0.3;
    this.core = new T.Mesh(
      shape,
      flameMaterial(0xb5ddff),
    );
    this.core.scale.set(0.5, 0.55, 0.5);
    this.core.position.y = 0.16;
    this.group.add(this.flame, this.core);
  }
  update(s: EngineState) {
    const x = s.exhaust;
    this.group.visible = !!x;
    if (!x) return;
    const water = x.steam + x.condensation * 0.4;
    const sum = water + x.oil + x.soot;
    const intensity =
      Math.min(1, water + x.oil + x.soot * 3) * Math.min(1, x.flow * 3);
    this.color.setRGB(0, 0, 0);
    if (sum > 0) {
      this.color.setRGB(
        (water * this.white.r + x.oil * this.blue.r + x.soot * this.black.r) /
          sum,
        (water * this.white.g + x.oil * this.blue.g + x.soot * this.black.g) /
          sum,
        (water * this.white.b + x.oil * this.blue.b + x.soot * this.black.b) /
          sum,
      );
    }
    this.mouth.getWorldQuaternion(this.rotation);
    this.up.set(0, 1, 0).applyQuaternion(this.rotation.invert());
    const lifetime = x.steam + x.oil + x.soot > 0.03 ? 2.7 : 0.9;
    for (let i = 0; i < this.puffs.length; i++) {
      const puff = this.puffs[i];
      puff.visible = intensity > 0.004;
      if (!puff.visible) continue;
      const age = (((s.time / lifetime + i / this.puffs.length) % 1) + 1) % 1;
      const scatter = 0.025 + age * 0.3;
      puff.position.set(
        Math.sin(i * 17.3) * scatter,
        0.025 + age * (0.6 + x.flow * 1.9),
        Math.cos(i * 13.7) * scatter,
      );
      puff.position.addScaledVector(this.up, age * age * 0.45);
      puff.scale.setScalar(0.14 + age * (0.35 + intensity * 0.9));
      const material = puff.material;
      material.color.copy(this.color);
      material.opacity = intensity * Math.sin(age * Math.PI)
        * (x.soot > water + x.oil ? 0.45 : 0.22);
    }
    const age = s.time - x.afterfireTime;
    const flash =
      age >= 0 && age < 0.1 && x.afterfireStrength > 0.45
        ? Math.sin((age / 0.1) * Math.PI) * x.afterfireStrength
        : 0;
    this.flame.visible = this.core.visible = flash > 0.005;
    const outer = this.flame.material as T.ShaderMaterial;
    const inner = this.core.material as T.ShaderMaterial;
    outer.uniforms.strength.value = flash * 0.7;
    inner.uniforms.strength.value = flash * 0.9;
    outer.uniforms.time.value = inner.uniforms.time.value = s.time;
    this.flame.scale.set(0.6 + flash, 0.45 + flash * 0.9, 0.6 + flash);
  }
  dispose() {
    this.flame.geometry.dispose();
    for (const child of this.group.children) {
      if (child instanceof T.Sprite || child instanceof T.Mesh)
        child.material.dispose();
    }
    this.group.removeFromParent();
  }
}
