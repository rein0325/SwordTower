import * as THREE from 'three';
import { SKY_CEILING, MAP_RADIUS, TOWER } from '../../../data/worldMap.js';
import { WORLD_TIME } from '../core/materials.js';

/**
 * 天空（顏色由 systems/world/DayNightSystem.js 每幀設定）：
 *   - 天空球：上下漸層＋飄動的雲＋夜晚的星星＋太陽／月亮，跟著鏡頭移動
 *   - 第二層的底部：高空一片半透明的灰色岩盤（SKY_CEILING 高度），隱約透出來，
 *     像是天空與雲都是投影在岩盤底下的；越靠近高塔越清楚（高塔一路接到岩盤）
 * 回傳 { uniforms, ceiling }，uniforms 給 DayNightSystem 改。
 */
export function buildSky(scene, rand) {
  const uniforms = {
    uTop: { value: new THREE.Color('#3a86d4') },
    uHorizon: { value: new THREE.Color('#d9ecf2') },
    uBottom: { value: new THREE.Color('#d8e8c8') },
    uCloudTint: { value: new THREE.Color('#ffffff') },
    uStars: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.3, 0.8, 0.4).normalize() },
    uSunColor: { value: new THREE.Color('#fff4d8') },
    uMoon: { value: 0 },
    uTime: WORLD_TIME,
    uClouds: { value: cloudTexture(rand) },
  };
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(2600, 48, 24),
    new THREE.ShaderMaterial({
      uniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: `varying vec3 vDir;
        void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec3 uTop, uHorizon, uBottom, uCloudTint, uSunColor, uSunDir;
        uniform float uStars, uMoon, uTime; uniform sampler2D uClouds; varying vec3 vDir;
        float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
        void main(){
          vec3 d = normalize(vDir);
          float y = d.y;
          vec3 col = y > 0.0 ? mix(uHorizon, uTop, pow(clamp(y * 1.6, 0.0, 1.0), 0.7)) : mix(uHorizon, uBottom, clamp(-y * 6.0, 0.0, 1.0));
          // 星星：把方向切成格子，每格隨機一顆
          if (uStars > 0.01 && y > 0.0) {
            vec3 g = floor(d * 220.0);
            float s = h3(g);
            float tw = 0.6 + 0.4 * sin(uTime * 2.0 + s * 50.0);
            col += vec3(step(0.996, s) * tw * uStars * smoothstep(0.0, 0.25, y));
          }
          // 太陽／月亮
          float sd = dot(d, normalize(uSunDir));
          col += uSunColor * (smoothstep(0.9985, 0.9993, sd) * 1.6 + pow(max(sd, 0.0), 64.0) * 0.35 * (1.0 - uMoon * 0.7));
          // 雲：等距柱狀貼圖，慢慢飄
          vec2 uv = vec2(atan(d.z, d.x) / 6.2832 + 0.5 + uTime * 0.0015, asin(clamp(y, -1.0, 1.0)) / 3.1416 + 0.5);
          float c = texture2D(uClouds, uv).a;
          col = mix(col, uCloudTint, c * 0.92);
          gl_FragColor = vec4(col, 1.0);
        }`,
    })
  );
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  dome.onBeforeRender = (r, s, cam) => dome.position.copy(cam.position);
  scene.add(dome);
  scene.background = null;
  scene.fog = new THREE.Fog('#d3e7ea', 45, 320);

  const ceiling = buildCeiling(scene);
  return { uniforms, dome, ceiling };
}

/** 雲的貼圖（透明底、白雲） */
function cloudTexture(rand) {
  const cv = document.createElement('canvas');
  cv.width = 2048;
  cv.height = 1024;
  const x = cv.getContext('2d');
  x.filter = 'blur(6px)';
  for (let i = 0; i < 46; i++) {
    const cx = rand() * 2048;
    const cy = 230 + rand() * 230;
    const w = 40 + rand() * 80;
    for (let k = 0; k < 6; k++) {
      x.fillStyle = `rgba(255,255,255,${0.55 + rand() * 0.35})`;
      x.beginPath();
      x.ellipse(cx + (k - 2.5) * w * 0.35, cy - Math.sin((k / 5) * Math.PI) * w * 0.22, w * (0.3 + rand() * 0.2), w * (0.2 + rand() * 0.1), 0, 0, Math.PI * 2);
      x.fill();
    }
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

/**
 * 第二層的底部：SKY_CEILING 高度一大片圓盤，灰色岩盤紋路＋淡淡的六角格線（模擬天空的投影面），
 * 平常只隱約看得到；靠近高塔的地方比較清楚（高塔頂端接進岩盤）。
 */
function buildCeiling(scene) {
  const uniforms = {
    uTint: { value: new THREE.Color('#8f8f96') },
    uAlpha: { value: 0.3 },
    uTower: { value: new THREE.Vector2(TOWER.x, TOWER.z) },
    uTowerR: { value: TOWER.radius },
  };
  const R = MAP_RADIUS + 700;
  const m = new THREE.Mesh(
    new THREE.CircleGeometry(R, 96),
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
      vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform vec3 uTint; uniform float uAlpha, uTowerR; uniform vec2 uTower; varying vec3 vW;
        float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
        float hexLine(vec2 p){
          vec2 r = vec2(1.0, 1.732); vec2 h = r * 0.5;
          vec2 a = mod(p, r) - h, b = mod(p - h, r) - h;
          vec2 g = dot(a, a) < dot(b, b) ? a : b;
          vec2 q = abs(g);
          float e = max(dot(q, normalize(vec2(1.0, 1.732))), q.x);
          return smoothstep(0.47, 0.5, e);
        }
        void main(){
          vec2 p = vW.xz;
          float rock = n2(p * 0.004) * 0.5 + n2(p * 0.013) * 0.3 + n2(p * 0.05) * 0.2;
          // 很淡的灰：底色往白拉，只留一點岩石明暗；多邊形拼接的線條保留
          vec3 col = mix(uTint, vec3(1.0), 0.45) * (0.88 + rock * 0.2);
          float hex = hexLine(p / 90.0);
          col = mix(col, vec3(0.62, 0.66, 0.74), hex * 0.5);
          float dt = length(p - uTower) - uTowerR;
          float near = 1.0 - smoothstep(0.0, 650.0, dt); // 高塔周圍：岩盤往下長的樣子，比較清楚
          float edge = 1.0 - smoothstep(${(MAP_RADIUS - 200).toFixed(1)}, ${(MAP_RADIUS + 650).toFixed(1)}, length(p));
          float a = (uAlpha * (0.45 + rock * 0.4) + hex * 0.1 + near * near * 0.06) * edge;
          gl_FragColor = vec4(col, clamp(a, 0.0, 0.3)); // 不管哪裡都看得到後面的藍天
        }`,
    })
  );
  m.rotation.x = Math.PI / 2;
  m.position.y = SKY_CEILING;
  m.renderOrder = -5;
  m.frustumCulled = false;
  scene.add(m);
  return { mesh: m, uniforms };
}
