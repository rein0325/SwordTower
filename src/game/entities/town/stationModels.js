import * as THREE from 'three';
import { toon, mesh } from '../../world/core/materials.js';

/**
 * 營地製作設施的模型。回傳 { root, animate(t), obstacles? }
 * obstacles：模型本體以外要擋住的部分（本地座標 { x, z, r }）
 * - forge：鐵砧＋火爐
 * - kitchen：營火旁的三腳架與鍋子
 * - alchemy：放著瓶罐的木桌
 */
export function buildStationModel(type) {
  if (type === 'forge') return buildForge();
  if (type === 'kitchen') return buildKitchen();
  return buildAlchemy();
}

function buildForge() {
  const root = new THREE.Group();
  const iron = toon('#5a5f68');
  const wood = toon('#7a4a2a');
  const stump = mesh(new THREE.CylinderGeometry(0.38, 0.45, 0.55, 10), wood);
  stump.position.y = 0.27;
  const anvil = mesh(new THREE.BoxGeometry(0.9, 0.25, 0.4), iron);
  anvil.position.y = 0.68;
  const horn = mesh(new THREE.ConeGeometry(0.13, 0.4, 8), iron);
  horn.rotation.z = Math.PI / 2;
  horn.position.set(0.62, 0.7, 0);
  root.add(stump, anvil, horn);
  // 火爐
  const furnace = mesh(new THREE.CylinderGeometry(0.55, 0.7, 1.1, 8), toon('#8d6e5a'));
  furnace.position.set(-1.2, 0.55, -0.3);
  const glowMat = new THREE.MeshBasicMaterial({ color: '#ff8a3a' });
  const glow = new THREE.Mesh(new THREE.CircleGeometry(0.42, 16), glowMat);
  glow.rotation.x = -Math.PI / 2;
  glow.position.set(-1.2, 1.11, -0.3);
  const light = new THREE.PointLight('#ff8a3a', 2.5, 5, 1.6);
  light.position.set(-1.2, 1.6, -0.3);
  root.add(furnace, glow, light);
  return {
    root,
    obstacles: [{ x: -1.2, z: -0.3, r: 0.75 }],
    animate(t) {
      light.intensity = 2.2 + Math.sin(t * 9) * 0.4;
    },
  };
}

function buildKitchen() {
  const root = new THREE.Group();
  const wood = toon('#6b4429');
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const leg = mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.5, 5), wood);
    leg.position.set(Math.sin(a) * 0.35, 0.7, Math.cos(a) * 0.35);
    leg.rotation.set(-Math.cos(a) * 0.25, 0, Math.sin(a) * 0.25);
    root.add(leg);
  }
  const pot = mesh(new THREE.SphereGeometry(0.36, 14, 10, 0, Math.PI * 2, Math.PI * 0.35, Math.PI * 0.65), toon('#3f3a3a'));
  pot.position.y = 0.75;
  const soupMat = toon('#e6b45a', { emissive: '#e6b45a', emissiveIntensity: 0.2 });
  const soup = mesh(new THREE.CircleGeometry(0.3, 14), soupMat, { cast: false });
  soup.rotation.x = -Math.PI / 2;
  soup.position.y = 0.9;
  root.add(pot, soup);
  const steamMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.35 });
  const steam = [];
  for (let i = 0; i < 3; i++) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), steamMat);
    root.add(s);
    steam.push(s);
  }
  return {
    root,
    animate(t) {
      steam.forEach((s, i) => {
        const k = (t * 0.5 + i / 3) % 1;
        s.position.set(Math.sin(i * 2 + t) * 0.12, 1 + k * 0.9, Math.cos(i * 2) * 0.1);
        s.scale.setScalar(0.6 + k * 1.2);
      });
      steamMat.opacity = 0.3;
    },
  };
}

function buildAlchemy() {
  const root = new THREE.Group();
  const wood = toon('#a8743f');
  const top = mesh(new THREE.BoxGeometry(1.5, 0.1, 0.8), wood);
  top.position.y = 0.85;
  root.add(top);
  for (const [x, z] of [
    [-0.65, -0.32],
    [0.65, -0.32],
    [-0.65, 0.32],
    [0.65, 0.32],
  ]) {
    const leg = mesh(new THREE.BoxGeometry(0.08, 0.8, 0.08), wood);
    leg.position.set(x, 0.4, z);
    root.add(leg);
  }
  const colors = ['#7dffa0', '#c9b8ff', '#ff9aa8', '#9fe0ff'];
  const bottles = colors.map((c, i) => {
    const mat = toon(c, { emissive: c, emissiveIntensity: 0.35, transparent: true, opacity: 0.9 });
    const b = mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.24 + (i % 2) * 0.08, 8), mat);
    b.position.set(-0.5 + i * 0.32, 1.02, (i % 2) * 0.15 - 0.08);
    root.add(b);
    return mat;
  });
  const bowl = mesh(new THREE.SphereGeometry(0.16, 10, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), toon('#8d8a84'));
  bowl.position.set(0.45, 1.05, 0.2);
  root.add(bowl);
  return {
    root,
    animate(t) {
      bottles.forEach((m, i) => (m.emissiveIntensity = 0.3 + Math.sin(t * 2 + i) * 0.15));
    },
  };
}
