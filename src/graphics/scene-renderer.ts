import * as T from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import type { View } from "../core/types";

/** Contact shadows at half resolution: bolts/hoses seat against their castings. */
class ContactShadows extends GTAOPass {
  private valid = false;
  private age = 1;
  private pose = new T.Matrix4();
  private projection = new T.Matrix4();
  private composite = new T.ShaderMaterial({
    uniforms: {
      diffuse: { value: null },
      occlusion: { value: null },
      intensity: { value: 0.7 },
    },
    vertexShader:
      "varying vec2 vUv; void main(){vUv=uv; gl_Position=vec4(position.xy,0.,1.);}",
    fragmentShader:
      "varying vec2 vUv; uniform sampler2D diffuse; uniform sampler2D occlusion; uniform float intensity; void main(){vec4 c=texture2D(diffuse,vUv); gl_FragColor=vec4(c.rgb*mix(vec3(1.),texture2D(occlusion,vUv).rgb,intensity),c.a);}",
    depthTest: false,
    depthWrite: false,
  });
  private quad = new FullScreenQuad(this.composite);
  setSize(width: number, height: number) {
    super.setSize(
      Math.max(1, Math.round(width * 0.5)),
      Math.max(1, Math.round(height * 0.5)),
    );
    this.valid = false;
  }
  render(
    renderer: T.WebGLRenderer,
    writeBuffer: T.WebGLRenderTarget,
    readBuffer: T.WebGLRenderTarget,
    dt = 0,
  ) {
    this.age += Math.max(0, Math.min(0.1, dt));
    const moved =
      !this.pose.equals(this.camera.matrixWorld) ||
      !this.projection.equals(this.camera.projectionMatrix);
    // Refresh deforming/animated surfaces at 15 Hz, immediately on any camera
    // movement. Between those samples reuse only AO, never the moving color image.
    if (this.valid && !moved && this.age < 1 / 15) {
      this.composite.uniforms.diffuse.value = readBuffer.texture;
      this.composite.uniforms.occlusion.value = this.pdRenderTarget.texture;
      this.composite.uniforms.intensity.value = this.blendIntensity;
      renderer.setRenderTarget(writeBuffer);
      this.quad.render(renderer);
      return;
    }
    const transparent: T.Object3D[] = [];
    this.scene.traverse((o) => {
      if (!o.visible) return;
      if (
        o instanceof T.Sprite ||
        (o instanceof T.Mesh &&
          (Array.isArray(o.material) ? o.material : [o.material]).every(
            (m) => m.transparent && m.opacity < 0.98,
          ))
      ) {
        transparent.push(o);
        o.visible = false;
      }
    });
    try {
      super.render(renderer, writeBuffer, readBuffer, dt, false);
      this.age = 0;
      this.valid = true;
      this.pose.copy(this.camera.matrixWorld);
      this.projection.copy(this.camera.projectionMatrix);
    } finally {
      for (const o of transparent) o.visible = true;
    }
  }
  dispose() {
    super.dispose();
    this.quad.dispose();
    this.composite.dispose();
  }
  invalidate() {
    this.valid = false;
  }
}

/** Linear-light AO followed by one display transform. Diagnostics use their direct render. */
export class SceneRenderer {
  private composer?: EffectComposer;
  private ao?: ContactShadows;
  private width = 1;
  private height = 1;
  constructor(
    private renderer: T.WebGLRenderer,
    private scene: T.Scene,
    private camera: T.Camera,
    private quality: number,
  ) {}

  setQuality(quality: number) {
    this.quality = quality;
    this.resize(this.width, this.height);
  }
  resize(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.composer?.setPixelRatio(this.renderer.getPixelRatio());
    this.composer?.setSize(width, height);
  }
  render(view: View, dt = 0, changed = false) {
    this.renderer.info.reset();
    // A translucent cutaway is not an occluder. Preserve exact diagnostic colors
    // and the economical option without running an extra geometry pass.
    if (this.quality < 1 || view !== "Normal") {
      this.ao?.invalidate();
      this.renderer.render(this.scene, this.camera);
      return;
    }
    if (changed) this.ao?.invalidate();
    if (!this.composer) {
      const target = new T.WebGLRenderTarget(1, 1, {
        type: T.HalfFloatType,
        samples: 4,
      });
      this.composer = new EffectComposer(this.renderer, target);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.ao = new ContactShadows(this.scene, this.camera);
      this.ao.updateGtaoMaterial({
        radius: 0.16,
        thickness: 0.12,
        distanceExponent: 2,
        distanceFallOff: 0.8,
        samples: 8,
      });
      this.ao.updatePdMaterial({
        radius: 4,
        samples: 8,
        depthPhi: 2,
        normalPhi: 4,
      });
      this.ao.blendIntensity = 0.62;
      this.composer.addPass(this.ao);
      this.composer.addPass(new OutputPass());
      this.resize(this.width, this.height);
    }
    this.composer.render(dt);
  }
  dispose() {
    this.composer?.passes.forEach((pass) => pass.dispose());
    // GTAOPass releases its targets but not these two shader materials.
    this.ao?.gtaoMaterial.dispose();
    this.ao?.blendMaterial.dispose();
    this.composer?.dispose();
  }
}

/** Large photographic light cards with dark gaps give metal a readable reflection profile. */
export function studioEnvironment() {
  const scene = new T.Scene();
  const room = new T.Mesh(
    new T.BoxGeometry(18, 12, 18),
    new T.MeshBasicMaterial({ color: 0x262b30, side: T.BackSide }),
  );
  room.position.y = 3;
  scene.add(room);
  const card = (
    width: number,
    height: number,
    position: [number, number, number],
    power: number,
  ) => {
    const panel = new T.Mesh(
      new T.PlaneGeometry(width, height),
      new T.MeshBasicMaterial({
        color: new T.Color().setRGB(power, power * 0.985, power * 0.965),
        side: T.DoubleSide,
      }),
    );
    panel.position.set(...position);
    panel.lookAt(0, 1.8, 0);
    scene.add(panel);
  };
  card(3.8, 5, [-4.5, 4.6, 3.8], 5);
  card(2, 5.5, [4.5, 4, -3.8], 4);
  card(5.5, 1.5, [0, 7.5, 1], 3.5);
  card(1.2, 4, [4.7, 3.4, 4.5], 1.4);
  return scene;
}
