import * as THREE from 'three';

/** 天空與遠景：漸層天空（畫上柔和的雲）、霧、兩層被霧氣淡化的遠山 */
export function buildSky(scene, rand) {
  const cv = document.createElement('canvas');
  cv.width = 2048;
  cv.height = 1024;
  const x = cv.getContext('2d');
  const gr = x.createLinearGradient(0, 0, 0, 1024);
  gr.addColorStop(0, '#3a86d4');
  gr.addColorStop(0.32, '#7dbbe8');
  gr.addColorStop(0.48, '#d9ecf2');
  gr.addColorStop(0.5, '#e8f1ec');
  gr.addColorStop(1, '#d8e8c8');
  x.fillStyle = gr;
  x.fillRect(0, 0, 2048, 1024);
  x.filter = 'blur(6px)';
  for (let i = 0; i < 34; i++) {
    const cx = rand() * 2048;
    const cy = 250 + rand() * 200;
    const w = 40 + rand() * 70;
    for (let k = 0; k < 6; k++) {
      x.fillStyle = `rgba(255,255,255,${0.55 + rand() * 0.35})`;
      x.beginPath();
      x.ellipse(cx + (k - 2.5) * w * 0.35, cy - Math.sin((k / 5) * Math.PI) * w * 0.22, w * (0.3 + rand() * 0.2), w * (0.2 + rand() * 0.1), 0, 0, Math.PI * 2);
      x.fill();
    }
  }
  const sky = new THREE.CanvasTexture(cv);
  sky.mapping = THREE.EquirectangularReflectionMapping;
  sky.colorSpace = THREE.SRGBColorSpace;
  scene.background = sky;
  scene.fog = new THREE.Fog('#d3e7ea', 30, 165);

  // 遠山：半球壓扁排成兩圈，遠的偏藍、近的偏綠
  for (const [r0, col, hmin, hvar] of [
    [130, '#6d93a8', 18, 24],
    [110, '#7fa37f', 8, 12],
  ]) {
    const mat = new THREE.MeshLambertMaterial({ color: col });
    const geo = new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2);
    for (let i = 0; i < 42; i++) {
      const a = (i / 42) * Math.PI * 2 + rand() * 0.15;
      const r = r0 + rand() * 10;
      const m = new THREE.Mesh(geo, mat);
      m.scale.set(16 + rand() * 14, hmin + rand() * hvar, 16 + rand() * 10);
      m.position.set(Math.sin(a) * r, -1, Math.cos(a) * r - 8);
      scene.add(m);
    }
  }
}
