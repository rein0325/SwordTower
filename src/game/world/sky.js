import * as THREE from 'three';

/** 天空：漸層天空（畫上柔和的雲）與霧；遠山是真的山（world/mountains.js） */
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
  scene.fog = new THREE.Fog('#d3e7ea', 45, 320);

}
