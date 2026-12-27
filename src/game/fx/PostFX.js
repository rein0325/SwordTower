// 後製：環境光遮蔽、第一人稱手臂、光暈、平滑鋸齒、調色、暗角
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

/** 平滑鋸齒（簡化版 FXAA：沿著亮度變化的方向取樣）＋調色＋暗角 */
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uPx: { value: new THREE.Vector2(1 / 1280, 1 / 720) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform vec2 uPx; varying vec2 vUv;
    float luma(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
    vec3 smoothEdge(vec2 uv){
      vec3 m = texture2D(tDiffuse, uv).rgb;
      float a = luma(texture2D(tDiffuse, uv + vec2(-1.0, -1.0) * uPx).rgb);
      float b = luma(texture2D(tDiffuse, uv + vec2(1.0, -1.0) * uPx).rgb);
      float c = luma(texture2D(tDiffuse, uv + vec2(-1.0, 1.0) * uPx).rgb);
      float d = luma(texture2D(tDiffuse, uv + vec2(1.0, 1.0) * uPx).rgb);
      float lm = luma(m);
      float lo = min(lm, min(min(a, b), min(c, d))), hi = max(lm, max(max(a, b), max(c, d)));
      if (hi - lo < max(0.05, hi * 0.12)) return m;
      vec2 dir = vec2(-((a + b) - (c + d)), (a + c) - (b + d));
      float r = 1.0 / (min(abs(dir.x), abs(dir.y)) + max((a + b + c + d) * 0.03125, 0.0078));
      dir = clamp(dir * r, -8.0, 8.0) * uPx;
      vec3 A = 0.5 * (texture2D(tDiffuse, uv + dir * (1.0 / 3.0 - 0.5)).rgb + texture2D(tDiffuse, uv + dir * (2.0 / 3.0 - 0.5)).rgb);
      vec3 B = A * 0.5 + 0.25 * (texture2D(tDiffuse, uv - dir * 0.5).rgb + texture2D(tDiffuse, uv + dir * 0.5).rgb);
      float lb = luma(B);
      return (lb < lo || lb > hi) ? A : B;
    }
    void main(){
      vec3 c = smoothEdge(vUv);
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
    ao.scene.traverseVisible((o) => {
      if (!(o.isMesh || o.isSprite)) return; // 煙塵、閃光是 Sprite，也要藏
      const m = o.material;
      if (!m || Array.isArray(m)) return;
      if (m.transparent || m.opacity < 1 || m.depthWrite === false || m.blending === THREE.AdditiveBlending) {
        o.visible = false;
        cache.push(o);
      }
    });
  };
}

/** 環境光遮蔽用幾成解析度計算（本來就是柔和的陰影，一半看不太出差別，運算量剩約 1/4） */
const AO_SCALE = 0.5;

export class PostFX {
  constructor(renderer, scene, camera, overlay = null) {
    this.renderer = renderer;
    this.scene = scene;
    scene.matrixWorldAutoUpdate = false; // 改在 render() 裡自己更新，一幀只算一次
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    const size = renderer.getSize(new THREE.Vector2());
    this.composer = new EffectComposer(renderer);
    this.composer.addPass(new RenderPass(scene, camera));

    this.ao = new GTAOPass(scene, camera, size.x, size.y);
    this.ao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.5, thickness: 1, scale: 1.2 });
    this.ao.blendIntensity = 0.8;
    hideSeeThroughFromAO(this.ao);
    const aoSize = this.ao.setSize.bind(this.ao);
    this.ao.setSize = (w, h) => aoSize(Math.ceil(w * AO_SCALE), Math.ceil(h * AO_SCALE)); // addPass 時就會呼叫
    this.composer.addPass(this.ao);

    if (overlay) {
      const vm = new RenderPass(overlay.scene, overlay.camera);
      vm.clear = false;
      vm.clearDepth = true;
      this.composer.addPass(vm);
      this.overlayPass = vm; // 第三人稱時關掉
    }

    this.bloom = new UnrealBloomPass(size, 0.22, 0.5, 0.88);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
  }

  render() {
    // three 預設每畫一次場景（主畫面、環境光遮蔽…）就把所有物件的位置重算一次，連隱藏的也算。
    // 遠處收起來的物件有八千多個，所以這裡一幀只算一次、而且跳過隱藏的（重新顯示時當幀就會更新）。
    for (const o of this.scene.children) if (o.visible) o.updateMatrixWorld();
    this.composer.render();
  }

  setSize(w, h) {
    this.composer.setSize(w, h);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    const pr = this.renderer.getPixelRatio();
    this.grade.uniforms.uPx.value.set(1 / (w * pr), 1 / (h * pr));
  }

  dispose() {
    this.composer.dispose();
  }
}
