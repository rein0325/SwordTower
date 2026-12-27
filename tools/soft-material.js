// 柔光細緻風的材質（試作）：皮膚、頭髮、眼睛、打光。模型由 scripts/character/blender/hero_soft.py 產生
import * as THREE from 'three';

// 在 Three.js 的物理材質上改直接光：diffuse 決定柔光，spec 決定反光
function patch(mat, { pars = '', vert = '', color = '', diffuse, spec, key, noFlip }) {
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aData; attribute vec3 aSm; varying vec4 vData; varying vec3 vSm, vPos; varying vec2 vU;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvData = aData; vPos = position; vSm = normalMatrix * aSm; ${vert}`);
    let chunk = THREE.ShaderChunk.lights_physical_pars_fragment;
    const a = 'reflectedLight.directSpecular += irradiance * specularBRDF * material.multiScatteringCompensation;';
    if (!chunk.includes(a)) throw new Error('Three.js 的光照程式改版了，soft-material.js 要跟著改');
    chunk = chunk.replace(a, `${spec ? `reflectedLight.directSpecular += ${spec};` : a}\n irradiance = ${diffuse} * directLight.color;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec4 vData; varying vec3 vSm, vPos; varying vec2 vU;
        float h13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
        float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h13(i), h13(i + vec3(1,0,0)), f.x), mix(h13(i + vec3(0,1,0)), h13(i + vec3(1,1,0)), f.x), f.y), mix(mix(h13(i + vec3(0,0,1)), h13(i + vec3(1,0,1)), f.x), mix(h13(i + vec3(0,1,1)), h13(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <lights_physical_pars_fragment>', `${pars}\n${chunk}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nvec3 c = diffuseColor.rgb; ${color} diffuseColor.rgb = c;`);
    // 髮片兩面都用朝外的法線，不然翻過去的片會一塊亮一塊暗
    if (noFlip) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}
export const lin = (hex) => { const c = new THREE.Color(hex); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`; };
const f = (v) => v.toFixed(5);

/** 皮膚：紅光散得最開（法線最平），明暗交界帶一點血色；妝和傷疤用位置畫 */
export function skinMaterial({ eye: [ex, ey, ez] }, { lips = 0.5, blush = 0.5, mouth = null, key = 'soft-skin' } = {}) {
  const m = new THREE.MeshPhysicalMaterial({ color: '#f5d6c8', roughness: 0.5, specularIntensity: 0.75, envMapIntensity: 0.85 });
  patch(m, {
    key,
    pars: `vec3 softLight(vec3 n, vec3 l) {
      vec3 s = normalize(vSm);
      vec3 d = vec3(dot(normalize(mix(n, s, 0.9)), l), dot(normalize(mix(n, s, 0.6)), l), dot(normalize(mix(n, s, 0.4)), l));
      vec3 w = vec3(0.42, 0.24, 0.18);
      return pow(saturate((d + w) / (1.0 + w)), vec3(1.25)); }`,
    diffuse: 'softLight(geometryNormal, directLight.direction)',
    color: `
      float ax = abs(vPos.x), front = smoothstep(${f(ez - 0.05)}, ${f(ez - 0.01)}, vPos.z);
      c *= 0.975 + 0.05 * n3(vPos * 260.0);
      c = mix(c, c * vec3(1.02, 0.80, 0.78), ${f(blush)} * front * exp(-pow(length(vec2(ax - ${f(ex + 0.013)}, (vPos.y - ${f(ey - 0.03)}) * 1.3)) / 0.02, 2.0)));
      c = mix(c, c * vec3(1.0, 0.82, 0.8), 0.4 * exp(-pow(length(vPos.xy - vec2(0.0, ${f(ey - 0.043)})) / 0.011, 2.0)) * front);
      c = mix(c, c * vec3(0.80, 0.58, 0.56), 0.55 * front * exp(-pow(length(vec2((ax - ${f(ex + 0.004)}) * 0.55, vPos.y - ${f(ey + 0.005)})) / 0.0085, 2.0)));
      float lip = smoothstep(0.35, 0.85, vData.b);
      ${mouth ? `{ float mx = vPos.x / ${f(mouth[0])}, e = sqrt(max(0.0, 1.0 - mx * mx)), d = vPos.y - ${f(mouth[1])} - 5.5 * vPos.x * vPos.x;
        lip = front * smoothstep(0.0, 0.5, e) * (1.0 - smoothstep(0.0016, 0.0042, d / max(e, 0.3))) * (1.0 - smoothstep(0.0030, 0.0062, -d / max(e, 0.3))); }` : ''}
      c = mix(c, ${lin('#cf8f82')}, lip * ${f(lips)});
      float sc = abs(vPos.x + ${f(ex + 0.014)} - (vPos.y - ${f(ey - 0.033)}) * 0.42), sy = (vPos.y - ${f(ey - 0.036)}) / 0.014;
      if (abs(sy) < 1.0) c = mix(c, ${lin('#b8635a')}, 0.75 * front * (1.0 - smoothstep(0.0, 0.0011 * (1.0 - sy * sy) + 0.0002, sc)));
      
      c *= pow(vec3(clamp(vData.g, 0.0, 1.0)), vec3(0.72, 0.95, 1.0)) * pow(vec3(clamp(vData.r, 0.0, 1.0)), vec3(0.7, 0.95, 1.0));
      c = mix(c, ${lin('#1d120d')}, vData.a);`,
  });
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (s) => {
    prev(s);
    s.fragmentShader = s.fragmentShader
      .replace('#include <opaque_fragment>', 'if (!(max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)) < 1.3)) outgoingLight = min(diffuseColor.rgb, vec3(1.0)); // 細碎三角形會算出過亮的點\n#include <opaque_fragment>')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.4, smoothstep(0.35, 0.85, vData.b)); roughnessFactor = mix(roughnessFactor, 0.95, vData.a);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 pq = vPos * 1500.0; normal = normalize(normal + (vec3(n3(pq), n3(pq + 17.0), n3(pq + 41.0)) - 0.5) * 0.09 * (1.0 - vData.a));`);
  };
  return m;
}

/** 頭髮：髮絲貼圖切出輪廓，沿髮絲方向的兩道長條反光 */
export function hairMaterials({ color = '#6a4a34', tip = '#8a6242', shine = '#ffe6d2' } = {}) {
  const [shade, alpha] = strandTextures();
  const make = (extra, key) => patch(new THREE.MeshPhysicalMaterial({ color, map: shade, alphaMap: alpha, roughness: 0.62, specularIntensity: 0.35, envMapIntensity: 0.6, side: THREE.DoubleSide, ...extra }), {
    key, noFlip: true,
    pars: `float strand(vec3 t, vec3 h, float p) { float d = dot(t, h); return smoothstep(-1.0, 0.0, d) * pow(sqrt(max(0.0, 1.0 - d * d)), p); }
      vec3 hairSpec(vec3 n, vec3 l, vec3 v, vec3 base) {
        vec3 t = normalize(vSm), h = normalize(l + v); float j = (vData.g - 0.5) * 0.16 + (base.r / max(base.g, 0.001) - 2.0) * 0.0;
        float ndl = saturate(dot(n, l) * 0.6 + 0.4), ao = 0.25 + 0.75 * vData.r;
        return (${lin(shine)} * 0.34 * smoothstep(0.008, 0.045, base.g) * strand(normalize(t + n * (0.10 + j)), h, 130.0) + base * 1.3 * strand(normalize(t + n * (-0.12 + j)), h, 26.0)) * ndl * ao; }`,
    spec: 'hairSpec(geometryNormal, directLight.direction, geometryViewDir, material.diffuseColor) * directLight.color',
    diffuse: 'vec3(pow(saturate((dot(geometryNormal, directLight.direction) + 0.35) / 1.35), 1.3))',
    color: `c = mix(c, c / ${lin(color)} * ${lin(tip)}, smoothstep(0.45, 1.0, vData.b) * 0.7); c *= (0.75 + 0.5 * vData.g) * mix(0.42, 1.0, smoothstep(0.0, 0.55, vData.r));`,
  });
  return {
    core: make({ alphaTest: 0.5 }, 'soft-hair'),
    edge: make({ transparent: true, depthWrite: false, alphaTest: 0.02 }, 'soft-hair-edge'),
  };
}
/** 頭髮（動漫比例版）：實體髮束，不用透明貼圖；髮絲只畫在表面，反光集中成一圈 */
export function tuftMaterial({ color = '#3a261c', tip = '#50342a', shine = '#ffe9da' } = {}) {
  return patch(new THREE.MeshPhysicalMaterial({ color, roughness: 0.6, specularIntensity: 0.18, envMapIntensity: 0.45 }), {
    key: 'soft-tuft', vert: 'vU = uv;',
    pars: `float strand(vec3 t, vec3 h, float p) { float d = dot(t, h); return smoothstep(-1.0, 0.0, d) * pow(sqrt(max(0.0, 1.0 - d * d)), p); }
      float fibre() { return n3(vec3(vU.x * 46.0, vU.y * 2.2, vData.g * 91.0)) * 0.65 + n3(vec3(vU.x * 120.0, vU.y * 3.0, vData.g * 37.0)) * 0.35; }
      vec3 hairSpec(vec3 n, vec3 l, vec3 v, vec3 base) {
        vec3 t = normalize(vSm), h = normalize(l + v); float f = fibre() - 0.5, ndl = saturate(dot(n, l) * 0.8 + 0.2);
        return (${lin(shine)} * 0.045 * strand(normalize(t + n * (0.14 + f * 0.22)), h, 110.0) + base * 0.8 * strand(normalize(t + n * (-0.08 + f * 0.3)), h, 22.0)) * ndl * (0.2 + 0.8 * vData.r); }`,
    spec: 'hairSpec(geometryNormal, directLight.direction, geometryViewDir, material.diffuseColor) * directLight.color',
    diffuse: 'vec3(pow(saturate((dot(geometryNormal, directLight.direction) + 0.3) / 1.3), 1.25))',
    color: `c = mix(c, ${lin(tip)}, smoothstep(0.5, 1.0, vData.b) * 0.55); c *= mix(0.72, 1.2, n3(vec3(vU.x * 46.0, vU.y * 2.2, vData.g * 91.0))) * mix(0.35, 1.0, smoothstep(0.0, 0.7, vData.r)) * mix(0.22, 1.0, smoothstep(0.5, 0.82, vData.a));`,
  });
}
// 四種疏密的髮絲：一張明暗、一張透明度（分開存，邊緣才不會發黑）
function strandTextures() {
  let seed = 7; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const W = 1024, H = 1024, mk = (bg) => { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, W, H); return g; };
  const A = mk('#909090'), B = mk('#000');
  for (let s = 0; s < 4; s++) {
    const x0 = s * W / 4, w = W / 4, n = [230, 170, 120, 60][s];
    for (let i = 0; i < n; i++) {
      const u = (R() + R()) / 2 * 0.92 + 0.04, end = H * (1 - R() * R() * 0.45), mid = 0.5 + (R() - 0.5) * 0.35, lw = 2.4 + R() * 3.6, v = Math.floor(95 + R() * 150), bend = (R() - 0.5) * 20;
      const X = (t) => x0 + w * (u + (mid - u) * t * t * 0.8) + Math.sin(t * 3 + i) * bend * 0.3, seg = 28;
      for (const [g, col] of [[A, `rgb(${v},${v},${v})`], [B, '#fff']]) {
        g.strokeStyle = col; g.lineCap = 'round';
        for (let k = 0; k < seg; k++) { const a = k / seg, b = (k + 1) / seg; g.lineWidth = lw * (1 - a ** 3 * 0.65); g.beginPath(); g.moveTo(X(a * end / H), a * end); g.lineTo(X(b * end / H), b * end); g.stroke(); }
      }
    }
  }
  return [A, B].map((g, i) => { const t = new THREE.CanvasTexture(g.canvas); t.flipY = false; t.anisotropy = 8; if (!i) t.colorSpace = THREE.SRGBColorSpace; return t; });
}

/** 眼睛：畫出來的虹膜，放射纖維、深色外圈、下半部透亮；上眼皮落影 */
export function irisMaterial(color, { size = 0.215, glint = 1 } = {}) {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), o = S / 2, r = S * size;
  let seed = 5; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const base = new THREE.Color(color), tone = (k, l = 0) => { const q = base.clone().multiplyScalar(k).lerp(new THREE.Color('#fff'), l); return `#${q.getHexString()}`; };
  const wg = g.createRadialGradient(o, o, r, o, o, S * 0.5); wg.addColorStop(0, '#efe9ea'); wg.addColorStop(0.55, '#e6d8d8'); wg.addColorStop(1, '#cf9c98'); g.fillStyle = wg; g.fillRect(0, 0, S, S);
  const ig = g.createLinearGradient(0, o - r, 0, o + r); ig.addColorStop(0, tone(0.16)); ig.addColorStop(0.5, tone(0.42)); ig.addColorStop(1, tone(1.0, 0.12));
  g.fillStyle = ig; g.beginPath(); g.arc(o, o, r, 0, 7); g.fill();
  for (let i = 0; i < 420; i++) {
    const a = R() * 6.283, r0 = r * (0.36 + R() * 0.12), r1 = r * (0.62 + R() * 0.34), d = Math.sin(a) * 0.5 + 0.5;
    g.strokeStyle = R() > 0.42 ? tone(1.3, 0.1 + 0.35 * d) : tone(0.2); g.globalAlpha = 0.1 + R() * 0.32; g.lineWidth = 1 + R() * 2.4;
    g.beginPath(); g.moveTo(o + Math.cos(a) * r0, o + Math.sin(a) * r0); g.lineTo(o + Math.cos(a + (R() - 0.5) * 0.09) * r1, o + Math.sin(a) * r1); g.stroke();
  }
  g.globalAlpha = 1;
  const lg = g.createRadialGradient(o, o, r * 0.72, o, o, r * 1.07); lg.addColorStop(0, 'rgba(14,12,24,0)'); lg.addColorStop(0.72, 'rgba(14,12,24,0.75)'); lg.addColorStop(1, 'rgba(14,12,24,0)'); g.fillStyle = lg; g.beginPath(); g.arc(o, o, r * 1.07, 0, 7); g.fill();
  const pg = g.createRadialGradient(o, o, r * 0.3, o, o, r * 0.46); pg.addColorStop(0, '#07060c'); pg.addColorStop(1, 'rgba(7,6,12,0)'); g.fillStyle = pg; g.beginPath(); g.arc(o, o, r * 0.46, 0, 7); g.fill();
  // 眼神光：一大一小
  for (const [x, y, q, a] of [[0.42, -0.44, 0.2 * glint, 0.95], [-0.38, 0.42, 0.11 * glint, 0.5]]) { const h = g.createRadialGradient(o + x * r, o + y * r, 0, o + x * r, o + y * r, q * r); h.addColorStop(0, `rgba(255,255,255,${a})`); h.addColorStop(0.6, `rgba(255,255,255,${a})`); h.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = h; g.fillRect(0, 0, S, S); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = new THREE.MeshPhysicalMaterial({ map: t, roughness: 0.35, specularIntensity: 0.3, envMapIntensity: 0.8 });
  return patch(m, {
    key: 'soft-eye', vert: 'vU = uv;', diffuse: 'vec3(saturate(dot(geometryNormal, directLight.direction) * 0.6 + 0.4))',
    color: `c *= mix(vec3(0.20, 0.13, 0.15), vec3(1.0), smoothstep(0.0, 1.0, vData.r));`,
  });
}
export const corneaMaterial = () => new THREE.MeshPhysicalMaterial({ color: '#000', roughness: 0.04, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, envMapIntensity: 1.6 });
export const lineMaterial = (color, extra) => { const m = new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexColors: true, ...extra }); return m; };

// 金線刺繡：左右對稱的卷草。下擺沿著橫向重複，前襟沿著直向重複
function embroidery() {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.strokeStyle = g.fillStyle = '#fff'; g.lineCap = 'round';
  const curl = (x, y, r, turn, dir, w) => { let px, py; for (let i = 0; i <= 60; i++) { const k = i / 60, a = -Math.PI / 2 + dir * k * turn * Math.PI * 2, q = r * (1 - 0.86 * k), X = x + Math.cos(a) * q * 1, Y = y + Math.sin(a) * q; if (i) { g.lineWidth = w * (1 - 0.55 * k); g.beginPath(); g.moveTo(px, py); g.lineTo(X, Y); g.stroke(); } px = X; py = Y; } g.beginPath(); g.arc(px, py, w * 0.75, 0, 7); g.fill(); };
  const leaf = (x, y, a, l, w) => { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(w, -l * 0.5, 0, -l); g.quadraticCurveTo(-w, -l * 0.5, 0, 0); g.fill(); g.restore(); };
  for (const d of [1, -1]) {
    curl(256 + d * 118, 330, 84, 1.45, d, 17); curl(256 + d * 62, 186, 44, 1.3, -d, 12); leaf(256 + d * 200, 262, d * 0.75, 74, 20); leaf(256 + d * 22, 300, d * 0.5, 78, 20);
    g.lineWidth = 13; g.beginPath(); g.moveTo(256, 424); g.quadraticCurveTo(256 + d * 60, 440, 256 + d * 118, 414); g.stroke();
  }
  leaf(256, 170, 0, 120, 34); g.beginPath(); g.arc(256, 206, 13, 0, 7); g.fill(); g.fillRect(0, 462, S, 13); g.fillRect(0, 488, S, 6);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}

/** 服裝材質，名字和 hero_outfit.py 的零件名相同。aData：r 遮蔽 g 皺褶高低 b 離布邊（1 = 10 公分） */
export function outfitMaterials() {
  const orn = embroidery(), GOLD = lin('#c8963a'), out = {};
  const ao = 'c *= mix(vec3(0.16, 0.13, 0.20), vec3(1.0), pow(clamp(vData.r, 0.0, 1.0), 1.25));';
  const cloth = (name, color, { rough = 0.82, sheen = '#8fa8d8', lining = null, extra = '', weave = 1 } = {}) => {
    const m = new THREE.MeshPhysicalMaterial({ color, roughness: rough, specularIntensity: 0.35, sheen: 0.35, sheenColor: sheen, sheenRoughness: 0.45, side: THREE.DoubleSide, envMapIntensity: 0.8 });
    patch(m, {
      key: 'outfit-' + name, vert: 'vU = uv;', pars: 'uniform sampler2D uOrn;', diffuse: 'vec3(pow(saturate((dot(geometryNormal, directLight.direction) + vec3(0.30, 0.26, 0.24)) / 1.28), vec3(1.2)))',
      color: `${lining ? `if (!gl_FrontFacing) c = ${lin(lining)};` : ''}
        c *= 0.80 + 0.40 * vData.g; float e = vData.b * 0.1;
        { float wx = (vPos.x + vPos.z) * 2300.0, wy = vPos.y * 2300.0, k = ${f(weave)} * (1.0 - smoothstep(0.3, 1.2, fwidth(wy))); c *= 1.0 + 0.13 * k * sin(wx) * sin(wy); }
        c *= 0.93 + 0.14 * n3(vPos * 55.0); ${extra} ${ao}`,
    });
    const prev = m.onBeforeCompile; m.onBeforeCompile = (s) => { prev(s); s.uniforms.uOrn = { value: orn }; };
    out[name] = m;
  };
  const trim = (w) => `if (gl_FrontFacing) c = mix(c, ${GOLD} * (0.85 + 0.25 * n3(vec3(vPos.xz * 700.0, vPos.y * 700.0))), (1.0 - smoothstep(${f(w)}, ${f(w + 0.0006)}, e)) * 0.95);`;
  cloth('cloth_blue', '#1f4f86', { lining: '#5a1820', extra: `${trim(0.0075)}
    if (gl_FrontFacing && vU.y > 0.0 && vU.y < 0.115) { vec2 q = vec2(vU.x / 0.105, (vU.y - 0.013) / 0.10); if (q.y > 0.0 && q.y < 1.0) c = mix(c, ${GOLD}, texture2D(uOrn, vec2(q.x, q.y)).r * smoothstep(0.012, 0.016, e) * 0.92); }` });
  cloth('cloth_red', '#a3202b', { sheen: '#ff9a8a', extra: `
    if (vU.x < 1.0) { ${trim(0.006)} vec2 q = vec2(vU.x / 0.115 + 0.5, (vU.y - 0.05) / 0.115); if (q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 3.0) c = mix(c, ${GOLD}, texture2D(uOrn, q).r * smoothstep(0.009, 0.012, e) * 0.92); }
    else if (vU.y < 1.0) { float b = min(abs(vU.y - 0.035) - 0.006, abs(vU.y - 0.055) - 0.002); c = mix(c, ${GOLD}, (1.0 - smoothstep(0.0, 0.0007, b)) * 0.9); }` });
  cloth('cloth_dark', '#2c2f3d', { sheen: '#8f97b8' });
  const leather = (name, color, rough) => { out[name] = patch(new THREE.MeshPhysicalMaterial({ color, roughness: rough, specularIntensity: 0.55, side: THREE.DoubleSide, envMapIntensity: 1.0 }), {
    key: 'outfit-' + name, diffuse: 'vec3(pow(saturate((dot(geometryNormal, directLight.direction) + vec3(0.26, 0.20, 0.17)) / 1.22), vec3(1.2)))',
    color: `float g0 = n3(vPos * 420.0) * 0.5 + n3(vPos * 900.0) * 0.5; c *= 0.86 + 0.26 * g0; c *= 0.82 + 0.36 * vData.g; c = mix(c, c * 1.55 + 0.012, (1.0 - smoothstep(0.0, 0.004, vData.b * 0.1)) * 0.55); c *= 0.85 + 0.3 * n3(vPos * 24.0); ${ao}`,
  }); };
  leather('leather', '#573722', 0.55); leather('strap', '#3f2619', 0.5); leather('glove', '#3a2a24', 0.58); leather('sole', '#2a1d18', 0.8);
  const metal = (name, color, rough, env) => { out[name] = patch(new THREE.MeshPhysicalMaterial({ color, roughness: rough, metalness: 1, side: THREE.DoubleSide, envMapIntensity: env }), {
    key: 'outfit-' + name, diffuse: 'vec3(saturate(dot(geometryNormal, directLight.direction)))', spec: 'irradiance * specularBRDF * 0.4', // 直射光的反光壓低，不然整片胸甲會過曝
    color: `c *= 0.94 + 0.10 * n3(vec3(vPos.x * 60.0, vPos.y * 900.0, vPos.z * 60.0)); c *= 0.74 + 0.52 * vData.g; ${ao}`,
  }); };
  metal('steel', '#9aa6ba', 0.5, 1.25); metal('gold', '#d79a3c', 0.42, 1.7);
  return out;
}

/** 打光：正面偏上的柔和主光、冷色輪廓光；環境反射用一個小攝影棚 */
export function studio(scene, renderer, { eye: [, ey] }) {
  const room = new THREE.Scene(), box = (col2, k, w, h, x, y, z) => { const b = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col2).multiplyScalar(k), side: THREE.DoubleSide })); b.position.set(x, y, z); b.lookAt(0, 0, 0); room.add(b); };
  room.background = new THREE.Color('#4b4a63');
  box('#fff3ea', 9, 3, 3.6, 2.6, 3.0, 5); box('#c9d4ff', 2.2, 5, 5, -5, 1.5, 3); box('#aab4ff', 5, 1.6, 6, -4, 2, -4); box('#ffd7e2', 1.0, 8, 4, 0, -4, 2.5);
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(room, 0.01).texture; scene.environmentIntensity = 0.5;
  const L = (col2, k, x, y, z) => { const l = new THREE.DirectionalLight(col2, k); l.position.set(x, ey + y, z); l.target.position.set(0, ey, 0); scene.add(l, l.target); return l; };
  const key = L('#fff1e8', 2.6, 1.7, 2.1, 3.2); L('#a9b6ff', 2.0, -1.9, 1.5, -3.0); L('#ffe0dc', 0.8, 2.0, 0.8, -3.0);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 5; key.shadow.normalBias = 0.003; key.shadow.bias = -0.0004;
  Object.assign(key.shadow.camera, { left: -0.3, right: 0.3, top: 0.3, bottom: -0.3, near: 1, far: 7 });
  return key;
}
