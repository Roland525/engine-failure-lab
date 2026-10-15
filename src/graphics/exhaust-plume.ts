import * as T from "three";
import type { EngineState } from "../core/types";
import { smokeDensityTexture } from "./smoke-density";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { exhaustLeakSources } from "../simulation/exhaust";
import type { Zone } from "./geometry";

const flameMaterial = (color: number) =>
  new T.ShaderMaterial({
    transparent: true,
    opacity: 0.9, // Mark the custom-alpha flame as translucent for the AO prepass.
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    uniforms: {
      color: { value: new T.Color(color) },
      strength: { value: 0 },
      time: { value: 0 },
    },
    vertexShader: `varying vec2 vUv;
    uniform float time;
    void main(){vUv=uv;vec3 p=position;
      p.x+=sin(uv.y*19.0+time*53.0)*0.012*uv.y;
      p.z+=cos(uv.y*13.0+time*41.0)*0.012*uv.y;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0);}`,
    fragmentShader: `varying vec2 vUv;
    uniform vec3 color;uniform float strength;uniform float time;
    float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
    void main(){float y=vUv.y;
      vec2 p=vec2(vUv.x*7.,y*9.-time*23.);
      float turbulence=noise(p)*.6+noise(p*2.07)*.28+noise(p*4.1)*.12;
      float tongue=sin(y*14.-time*41.)*.055*y+sin(y*32.+time*37.)*.025*y;
      float radial=abs(vUv.x-.5+tongue)*2.;
      float width=pow(1.-y,.72)*(.52+turbulence*.35);
      float edge=1.-smoothstep(width*.23,width,radial);
      float broken=smoothstep(.12,.43,turbulence+(1.-y)*.45);
      float ends=smoothstep(0.,.035,y)*(1.-smoothstep(.58,1.,y));
      vec3 tint=mix(vec3(.17,.31,1.),color,smoothstep(.04,.32,y));
      tint=mix(tint,vec3(1.,.83,.48),pow(edge,5.)*turbulence*.65);
      gl_FragColor=vec4(tint*(1.1+edge),strength*edge*ends*broken);}`,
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
  constructor(
    private mouth: T.Object3D,
    count = 24,
  ) {
    this.group.name = "Recorded exhaust plume";
    mouth.add(this.group);
    for (let i = 0; i < count; i++) {
      const sprite = new T.Sprite(
        new T.SpriteMaterial({
          map: smokeDensityTexture(),
          transparent: true,
          depthWrite: false,
          opacity: 0,
          color: 0xdbe1dd,
        }),
      );
      this.puffs.push(sprite);
      this.group.add(sprite);
    }
    const cards: T.BufferGeometry[] = [];
    for (let i = 0; i < 3; i++) {
      const card = new T.PlaneGeometry(0.19, 0.6, 1, 12);
      card.translate(0, 0.3, 0);
      card.rotateY((i * Math.PI) / 3);
      cards.push(card);
    }
    const shape = mergeGeometries(cards)!;
    cards.forEach((g) => g.dispose());
    this.flame = new T.Mesh(shape, flameMaterial(0xff8733));
    this.flame.position.y = 0.015;
    this.core = new T.Mesh(shape, flameMaterial(0xb5ddff));
    this.core.scale.set(0.5, 0.55, 0.5);
    this.core.position.y = 0.015;
    this.group.add(this.flame, this.core);
  }
  update(s: EngineState, fraction = 1) {
    const x = s.exhaust;
    this.group.visible = !!x;
    if (!x) return;
    const flow = x.flow * fraction;
    const water = x.steam + x.condensation * 0.4;
    const sum = water + x.oil + x.soot;
    const intensity =
      Math.min(1, water + x.oil + x.soot * 3) * Math.min(1, flow * 3);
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
    const lifetime = x.steam + x.oil + x.soot > 0.03 ? 3.4 : 1.1;
    for (let i = 0; i < this.puffs.length; i++) {
      const puff = this.puffs[i];
      puff.visible = intensity > 0.004;
      if (!puff.visible) continue;
      const age = (((s.time / lifetime + i / this.puffs.length) % 1) + 1) % 1;
      const birth = s.time - age * lifetime;
      const scatter = 0.008 + age * age * 0.65;
      puff.position.set(
        Math.sin(i * 17.3 + birth * .7 + age * 3.1) * scatter,
        0.015 + (1 - Math.exp(-age * 2)) * (1.5 + flow * 3.5),
        Math.cos(i * 13.7 + birth * .9 + age * 2.3) * scatter,
      );
      puff.position.addScaledVector(this.up, age * age * 1.25);
      puff.scale.setScalar(0.17 + age * (0.65 + intensity * 1.6));
      const material = puff.material;
      material.color.copy(this.color);
      material.rotation = i * 2.39 + age * 0.55;
      material.opacity =
        intensity *
        (.82 + .18 * Math.sin(i * 7.3 + birth * 11)) *
        (1 - Math.pow(age, 0.7)) *
        Math.min(1, age * 35 + 0.3) *
        (x.soot > water + x.oil ? 0.78 : 0.66);
    }
    const age = s.time - x.afterfireTime;
    const flash =
      age >= 0 &&
      age < 0.06 + x.afterfireStrength * 0.1 &&
      x.afterfireStrength > 0.32
        ? Math.sin((age / (0.06 + x.afterfireStrength * 0.1)) * Math.PI) *
          x.afterfireStrength *
          Math.sqrt(fraction)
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

/** Fixed allowance for three visible rupture sources; shares the simulation's flow split. */
export class ExhaustLeakPlumes {
  private sources = Array.from({ length: 3 }, () => {
    const mouth = new T.Object3D();
    mouth.name = "Recorded exhaust rupture mouth";
    return { mouth, plume: new ExhaustPlume(mouth, 8) };
  });
  private direction = new T.Vector3();
  constructor(private zones: Zone[]) {}
  update(s: EngineState) {
    const holes = exhaustLeakSources(s.impacts);
    const fraction =
      (1 - (s.exhaust?.outletFraction ?? 1)) / Math.max(1, holes.length);
    for (let i = 0; i < this.sources.length; i++) {
      const { mouth, plume } = this.sources[i],
        hole = holes[i],
        mesh = hole && this.zones[hole.mesh]?.mesh;
      if (!mesh || fraction <= 0) {
        mouth.removeFromParent();
        continue;
      }
      if (mouth.parent !== mesh) mesh.add(mouth);
      mouth.position
        .fromArray(hole.point)
        .addScaledVector(this.direction.fromArray(hole.normal), 0.006);
      mouth.quaternion.setFromUnitVectors(
        new T.Vector3(0, 1, 0),
        this.direction,
      );
      plume.update(s, fraction);
    }
  }
  dispose() {
    for (const { mouth, plume } of this.sources) {
      plume.dispose();
      mouth.removeFromParent();
    }
  }
}
