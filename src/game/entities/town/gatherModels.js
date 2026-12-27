import * as THREE from 'three';
import { toon, mesh } from '../../world/core/materials.js';

/**
 * 採集點模型。回傳 { root, setAvailable(bool), animate(t) }
 * - herb：藥草叢，採完後花與果實消失、葉子縮小
 * - ore：礦脈，挖完後礦石結晶消失
 * - pond：池塘（水面＋岸邊石頭），不會採完，有漣漪
 * - moat：護城河釣魚點（沒有模型，棧橋是城牆那邊蓋的）
 */
export function buildGatherModel(type) {
  if (type === 'herb') return buildHerb();
  if (type === 'ore') return buildOre();
  if (type === 'moat') return { root: new THREE.Group(), setAvailable() {}, animate() {} }; // 護城河棧橋：模型在 startTown.js
  return buildPond();
}

function buildHerb() {
  const root = new THREE.Group();
  const leafMat = toon('#4fae3f');
  const leaves = new THREE.Group();
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const leaf = mesh(new THREE.ConeGeometry(0.16, 0.7, 4), leafMat);
    leaf.position.set(Math.sin(a) * 0.22, 0.3, Math.cos(a) * 0.22);
    leaf.rotation.set(Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5);
    leaves.add(leaf);
  }
  root.add(leaves);
  const fruit = new THREE.Group();
  const berryMat = toon('#ff5f8f', { emissive: '#ff5f8f', emissiveIntensity: 0.25 });
  const flowerMat = toon('#f4f0ff', { emissive: '#b9f5a0', emissiveIntensity: 0.3 });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    const b = mesh(new THREE.SphereGeometry(0.07, 8, 6), i % 2 ? berryMat : flowerMat);
    b.position.set(Math.sin(a) * 0.3, 0.55 + (i % 3) * 0.06, Math.cos(a) * 0.3);
    fruit.add(b);
  }
  root.add(fruit);
  return {
    root,
    setAvailable(on) {
      fruit.visible = on;
      leaves.scale.setScalar(on ? 1 : 0.55);
    },
    animate(t) {
      fruit.position.y = Math.sin(t * 2) * 0.02;
    },
  };
}

function buildOre() {
  const root = new THREE.Group();
  const rock = mesh(new THREE.DodecahedronGeometry(0.9, 0), toon('#7f7a72'), { cast: true, receive: true });
  rock.scale.set(1.1, 0.75, 1);
  rock.position.y = 0.5;
  root.add(rock);
  const veins = new THREE.Group();
  const veinMats = [
    toon('#e0975e', { emissive: '#e0975e', emissiveIntensity: 0.25 }),
    toon('#7fd8ff', { emissive: '#7fd8ff', emissiveIntensity: 0.5 }),
  ];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const c = mesh(new THREE.OctahedronGeometry(0.17 + (i % 2) * 0.06, 0), veinMats[i === 2 ? 1 : 0]);
    c.position.set(Math.sin(a) * 0.72, 0.55 + Math.cos(i * 2) * 0.25, Math.cos(a) * 0.62);
    c.rotation.set(i, i * 0.7, 0);
    veins.add(c);
  }
  root.add(veins);
  return {
    root,
    setAvailable(on) {
      veins.visible = on;
    },
    animate(t) {
      veinMats[1].emissiveIntensity = 0.4 + Math.sin(t * 3) * 0.2;
    },
  };
}

function buildPond() {
  const root = new THREE.Group();
  const water = mesh(new THREE.CircleGeometry(3.6, 40), toon('#4fa6d8', { transparent: true, opacity: 0.9 }), { cast: false, receive: true });
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.04;
  root.add(water);
  const bank = mesh(new THREE.RingGeometry(3.5, 4.1, 40), toon('#b9a57a'), { cast: false, receive: true });
  bank.rotation.x = -Math.PI / 2;
  bank.position.y = 0.035;
  root.add(bank);
  const stoneMat = toon('#8d8a84');
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.2;
    const s = mesh(new THREE.DodecahedronGeometry(0.22 + (i % 3) * 0.08, 0), stoneMat);
    s.position.set(Math.sin(a) * 3.9, 0.1, Math.cos(a) * 3.9);
    root.add(s);
  }
  const lily = toon('#3f9a45');
  for (let i = 0; i < 4; i++) {
    const l = mesh(new THREE.CircleGeometry(0.35, 10), lily, { cast: false });
    l.rotation.x = -Math.PI / 2;
    l.position.set(Math.sin(i * 1.9) * 2.2, 0.05, Math.cos(i * 1.9) * 1.8);
    root.add(l);
  }
  const rippleMat = new THREE.MeshBasicMaterial({ color: '#e6f6ff', transparent: true, opacity: 0.5 });
  const ripple = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 32), rippleMat);
  ripple.rotation.x = -Math.PI / 2;
  ripple.position.set(0.8, 0.06, -0.6);
  root.add(ripple);
  return {
    root,
    setAvailable() {},
    animate(t) {
      const k = (t * 0.6) % 1;
      ripple.scale.setScalar(0.3 + k * 1.6);
      rippleMat.opacity = 0.5 * (1 - k);
    },
  };
}
