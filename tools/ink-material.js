// 墨線卡通材質（檢視頁共用；定案後搬進 src/）
import * as THREE from 'three';

export const col = (c) => { const v = new THREE.Color(c); return `vec3(${v.r.toFixed(4)}, ${v.g.toFixed(4)}, ${v.b.toFixed(4)})`; };
const INK = col('#17121a');

/** 外套的金線刺繡：用 canvas 畫一段捲草紋，沿下襬重複 */
function embroidery() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 512, 512);
  g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineCap = 'round';
  const spiral = (x, y, r, a0, dir) => { g.beginPath(); for (let i = 0; i <= 60; i++) { const t = i / 60, a = a0 + dir * t * 8.2, q = r * (1 - 0.84 * t); g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.stroke(); };
  for (const s of [-1, 1]) {
    g.save(); g.translate(256, 0); g.scale(s, 1);
    g.lineWidth = 17; spiral(118, 300, 84, Math.PI, 1); spiral(62, 150, 48, Math.PI, 1);
    g.beginPath(); g.moveTo(34, 300); g.bezierCurveTo(34, 410, 130, 440, 256, 424); g.stroke();
    g.beginPath(); g.ellipse(190, 178, 15, 42, 0.7, 0, 7); g.fill();
    g.restore();
  }
  g.beginPath(); g.moveTo(256, 18); g.lineTo(282, 70); g.lineTo(256, 122); g.lineTo(230, 70); g.fill();
  g.beginPath(); g.arc(256, 372, 19, 0, 7); g.fill();
  g.fillRect(0, 474, 512, 15);
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
const EMB = embroidery();

/**
 * 墨線＋四階陰影的卡通材質。aData：r 凹縫、g 大範圍遮蔽、b／a 圖案遮罩（build-hero.mjs 寫的）。
 * paint：GLSL，改 c（底色）、metal（0～1）、inkAdd（0～1 額外墨線）；可用 vPos（靜止座標）、vData。
 */
export function ink(color, { paint = '', pars = '', inkAt = 0.42, metal = 0, side = THREE.FrontSide, shade = '#4a3f7a', depth = 1, soft = false, center = 'vec3(0.0, 1.61, -0.03)' } = {}) {
  const m = new THREE.MeshToonMaterial({ color, side, shadowSide: THREE.BackSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.tEmb = { value: EMB };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aData; varying vec4 vData; varying vec3 vPos; varying vec3 vNor; varying vec3 vSm;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvData = aData; vPos = position; vNor = normal; vSm = normalMatrix * normalize((position - ${center}) * vec3(1.0, 0.6, 1.0));`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec4 vData; varying vec3 vPos; varying vec3 vNor; varying vec3 vSm; uniform sampler2D tEmb; float gMetal; float gInk;
        float aa(float e, float v) { float w = fwidth(v) * 0.8 + 1e-6; return smoothstep(e - w, e + w, v); }\n${pars}`)
      .replace('#include <gradientmap_pars_fragment>', `vec3 getGradientIrradiance(vec3 n, vec3 l) {
        ${soft ? 'n = normalize(mix(n, normalize(vSm), 0.5));' : ''}
        float v = dot(n, l) - (1.0 - vData.g) * 0.85 * ${depth.toFixed(2)};
        float t = ${soft ? '0.42 + 0.46 * aa(-0.02, v) + 0.12 * aa(0.5, v)' : '0.10 + 0.34 * aa(-0.18, v) + 0.34 * aa(0.12, v) + 0.22 * aa(0.62, v)'};
        return mix(${col(shade)} * 0.55, vec3(1.0), t); }`)
      .replace('#include <color_fragment>', `vec3 c = diffuseColor.rgb; gMetal = ${metal.toFixed(2)}; float inkAdd = 0.0;
        ${paint}
        diffuseColor.rgb = c; gInk = max(inkAdd, 1.0 - aa(${inkAt.toFixed(3)}, vData.r));`)
      .replace('#include <opaque_fragment>', `
        vec3 V = normalize(vViewPosition);
        #if NUM_DIR_LIGHTS > 0
          vec3 H = normalize(directionalLights[0].direction + V);
          float sp = pow(max(dot(normal, H), 0.0), 26.0) * vData.g;
          outgoingLight += diffuseColor.rgb * gMetal * (0.55 * aa(0.35, sp) + 0.6 * aa(0.78, sp));
          float rim = 1.0 - max(dot(normal, V), 0.0);
          outgoingLight += (diffuseColor.rgb * 0.5 + 0.05) * aa(0.74, rim) * step(0.0, dot(normal, normalize(vec3(-0.8, 0.5, -0.1)))) * vData.g * 0.7;
        #endif
        outgoingLight = mix(outgoingLight, ${INK} * 0.6 + diffuseColor.rgb * 0.05, gInk);
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => paint + pars + [inkAt, metal, shade, depth, soft, center].join();
  return m;
}
/** 輪廓線：沿法線外推，粗細依距離維持固定的畫面寬度 */
export const LINE = new THREE.MeshBasicMaterial({ color: '#17121a', side: THREE.BackSide });
LINE.onBeforeCompile = (s) => {
  s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed += normalize(normal) * clamp(distance(cameraPosition, (modelMatrix * vec4(position, 1.0)).xyz) * 0.00085, 0.0006, 0.006);');
};

export function eyeMaterial(color) {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d'), C = 256, base = new THREE.Color(color), hex = (v) => '#' + v.getHexString();
  g.fillStyle = '#f1ebe6'; g.fillRect(0, 0, 512, 512);
  const R = 112;
  g.fillStyle = hex(base.clone().multiplyScalar(0.25)); g.beginPath(); g.arc(C, C, R + 9, 0, 7); g.fill();
  const gr = g.createLinearGradient(0, C - R, 0, C + R); gr.addColorStop(0, hex(base.clone().multiplyScalar(0.3))); gr.addColorStop(0.55, color); gr.addColorStop(1, hex(base.clone().lerp(new THREE.Color('#fff'), 0.45)));
  g.fillStyle = gr; g.beginPath(); g.arc(C, C, R, 0, 7); g.fill();
  g.strokeStyle = hex(base.clone().multiplyScalar(0.45)); g.lineWidth = 3;
  for (let i = 0; i < 36; i++) { const a = i / 36 * 6.283; g.beginPath(); g.moveTo(C + Math.cos(a) * 58, C + Math.sin(a) * 58); g.lineTo(C + Math.cos(a) * (88 + (i % 3) * 8), C + Math.sin(a) * (88 + (i % 3) * 8)); g.stroke(); }
  g.fillStyle = '#0e0a12'; g.beginPath(); g.arc(C, C, 47, 0, 7); g.fill();
  g.fillStyle = '#241a2a99'; g.fillRect(0, 0, 512, C - 58); // 上眼皮的影子
  g.fillStyle = '#fff'; g.beginPath(); g.ellipse(C - 40, C - 40, 21, 25, 0, 0, 7); g.fill(); g.beginPath(); g.arc(C + 42, C + 46, 10, 0, 7); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return new THREE.MeshBasicMaterial({ map: t, color: '#e8e4ea' });
}
