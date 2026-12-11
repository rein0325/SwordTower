import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

/** 調色＋暗角：飽和度微提、偏暖、暗部微微提亮、四周稍暗 */
const GradeShader = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; varying vec2 vUv;
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(l), c, 1.12);
      c *= vec3(1.03, 1.0, 0.95);
      c = c * 0.96 + 0.025;
      float v = smoothstep(0.95, 0.35, length(vUv - 0.5));
      gl_FragColor = vec4(c * mix(0.82, 1.0, v), 1.0);
    }`,
};

/**
 * 後製：場景 → 環境光遮蔽 → 第一人稱手臂（另一個場景，畫在最上層，不會穿進牆或怪物）
 *       → 光暈 → 色調映射 → 調色。
 */
export class PostFX {
  constructor(renderer, scene, camera, overlay = null) {
    this.renderer = renderer;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    const size = renderer.getSize(new THREE.Vector2());
    this.composer = new EffectComposer(renderer);
    this.composer.addPass(new RenderPass(scene, camera));

    this.ao = new GTAOPass(scene, camera, size.x, size.y);
    this.ao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.5, thickness: 1, scale: 1.2 });
    this.ao.blendIntensity = 0.8;
    this.composer.addPass(this.ao);

    if (overlay) {
      const vm = new RenderPass(overlay.scene, overlay.camera);
      vm.clear = false;
      vm.clearDepth = true;
      this.composer.addPass(vm);
      this.overlayPass = vm; // 第三人稱時關掉
    }

    this.composer.addPass(new UnrealBloomPass(size, 0.22, 0.5, 0.88));
    this.composer.addPass(new OutputPass());
    this.composer.addPass(new ShaderPass(GradeShader));
  }

  render() {
    this.composer.render();
  }

  setSize(w, h) {
    this.composer.setSize(w, h);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
  }

  dispose() {
    this.composer.dispose();
  }
}
