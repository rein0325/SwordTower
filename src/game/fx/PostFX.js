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
      c = mix(vec3(l), c, 1.04);
      c *= vec3(1.015, 1.0, 0.985);
      c = c * 0.98 + 0.012;
      float v = smoothstep(0.95, 0.35, length(vUv - 0.5));
      gl_FragColor = vec4(c * mix(0.82, 1.0, v), 1.0);
    }`,
};

/**
 * 後製：場景 → 環境光遮蔽 → 第一人稱手臂（另一個場景，畫在最上層，不會穿進牆或怪物）
 *       → 光暈 → 色調映射 → 調色。
 */
/**
 * 環境光遮蔽會用自己的材質把整個場景重畫一次來算深度，透明、看不見的東西（煙塵與閃光的 Sprite、刀光、
 * 紅光球、警示圈、傳送點光圈）也會被當成實心的方塊，在後面投出一塊塊黑影。
 * 這裡讓它算深度時把這些東西藏起來（還原交給原本的 _restoreVisibility）。
 */
function hideSeeThroughFromAO(ao) {
  const base = ao._overrideVisibility.bind(ao);
  ao._overrideVisibility = () => {
    base();
    const cache = ao._visibilityCache;
    ao.scene.traverse((o) => {
      if (!(o.isMesh || o.isSprite) || !o.visible) return; // 煙塵、閃光是 Sprite，也要藏
      const m = o.material;
      if (!m || Array.isArray(m)) return;
      if (m.transparent || m.opacity < 1 || m.depthWrite === false || m.blending === THREE.AdditiveBlending) {
        o.visible = false;
        cache.push(o);
      }
    });
  };
}

export class PostFX {
  constructor(renderer, scene, camera, overlay = null) {
    this.renderer = renderer;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    const size = renderer.getSize(new THREE.Vector2());
    this.composer = new EffectComposer(renderer);
    this.composer.addPass(new RenderPass(scene, camera));

    this.ao = new GTAOPass(scene, camera, size.x, size.y);
    this.ao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.5, thickness: 1, scale: 1.2 });
    this.ao.blendIntensity = 0.8;
    hideSeeThroughFromAO(this.ao);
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
