import * as THREE from 'three';
import { toon, mesh, seeded } from './materials.js';
import { WORLD } from '../../data/config.js';
import { buildCamp } from './camp.js';

const nearGatherNode = (x, z) => WORLD.gatherNodes.some(([type, [gx, , gz]]) => Math.hypot(x - gx, z - gz) < (type === 'pond' ? 7 : 2.5));

/** 建立第一層「試煉之野」：草地、樹、岩石、BOSS 石柱廣場與遠方高塔 */
export function buildWorld(scene) {
  const obstacles = []; // { x, z, r }
  const rand = seeded(7);

  scene.background = new THREE.Color('#9ed2f5');
  scene.fog = new THREE.Fog('#c4e4f7', 45, 230);

  const hemi = new THREE.HemisphereLight('#dff3ff', '#6d8a4a', 1.35);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight('#fff4dd', 2.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const s = 26;
  Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 120 });
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);

  // 地面
  const ground = mesh(new THREE.CircleGeometry(260, 64), toon('#86c45f'), { cast: false, receive: true });
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  // 草地上的深淺色塊，增加層次
  const patchMat = toon('#74b453');
  for (let i = 0; i < 40; i++) {
    const r = 2 + rand() * 5;
    const p = mesh(new THREE.CircleGeometry(r, 18), patchMat, { cast: false, receive: true });
    p.rotation.x = -Math.PI / 2;
    p.position.set((rand() - 0.5) * 110, 0.01, (rand() - 0.5) * 110 - 8);
    scene.add(p);
  }

  // 通往 BOSS 的土路
  const pathMat = toon('#cdb98a');
  const path = mesh(new THREE.PlaneGeometry(4.5, 42), pathMat, { cast: false, receive: true });
  path.rotation.x = -Math.PI / 2;
  path.position.set(0, 0.02, 5);
  scene.add(path);

  // BOSS 廣場
  const [bx, , bz] = WORLD.bossSpawn;
  const arena = mesh(new THREE.CircleGeometry(15, 48), toon('#bfae86'), { cast: false, receive: true });
  arena.rotation.x = -Math.PI / 2;
  arena.position.set(bx, 0.025, bz);
  scene.add(arena);
  const rune = mesh(new THREE.RingGeometry(9.6, 10.2, 64), new THREE.MeshBasicMaterial({ color: '#9fe0ff', transparent: true, opacity: 0.45 }), { cast: false });
  rune.rotation.x = -Math.PI / 2;
  rune.position.set(bx, 0.03, bz);
  scene.add(rune);

  // 廣場周圍的斷柱
  const stoneMat = toon('#a8a39a');
  const mossMat = toon('#6f9d4c');
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.3;
    if (Math.abs(Math.sin(a)) < 0.2 && Math.cos(a) > 0) continue; // 入口留空
    const x = bx + Math.sin(a) * 16;
    const z = bz + Math.cos(a) * 16;
    if (z > bz + 13) continue; // 入口方向不擋路
    const h = 2.5 + rand() * 4;
    const pillar = mesh(new THREE.CylinderGeometry(0.85, 1, h, 8), stoneMat);
    pillar.position.set(x, h / 2, z);
    pillar.rotation.y = rand();
    const cap = mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.3, 8), mossMat);
    cap.position.y = h / 2;
    pillar.add(cap);
    scene.add(pillar);
    obstacles.push({ x, z, r: 1.1 });
  }

  // 樹木
  const trunkMat = toon('#8a5a36');
  const leafMats = [toon('#4f9a45'), toon('#5fae4b'), toon('#3f8a46')];
  const [cx, cz] = WORLD.center;
  let placed = 0;
  for (let i = 0; i < 400 && placed < 70; i++) {
    const x = (rand() - 0.5) * 150 + cx;
    const z = (rand() - 0.5) * 150 + cz;
    const d = Math.hypot(x - cx, z - cz);
    if (d < 22 && rand() > 0.12) continue; // 中央保持空曠
    if (Math.abs(x) < 4 && z > -14 && z < 22) continue; // 不擋土路
    if (Math.hypot(x - bx, z - bz) < 19) continue; // 不擋 BOSS 廣場
    if (Math.hypot(x - WORLD.camp[0], z - WORLD.camp[2]) < 11) continue; // 不擋營地
    if (nearGatherNode(x, z)) continue; // 不擋採集點與池塘
    const sc = 0.8 + rand() * 0.8;
    const tree = new THREE.Group();
    const trunk = mesh(new THREE.CylinderGeometry(0.22 * sc, 0.32 * sc, 2.2 * sc, 7), trunkMat);
    trunk.position.y = 1.1 * sc;
    const leaf = mesh(new THREE.IcosahedronGeometry(1.5 * sc, 0), leafMats[i % 3]);
    leaf.position.y = 2.9 * sc;
    const leaf2 = mesh(new THREE.IcosahedronGeometry(1.05 * sc, 0), leafMats[(i + 1) % 3]);
    leaf2.position.set(0.3 * sc, 3.9 * sc, 0.1 * sc);
    tree.add(trunk, leaf, leaf2);
    tree.position.set(x, 0, z);
    tree.rotation.y = rand() * Math.PI;
    scene.add(tree);
    if (d < WORLD.boundsRadius + 2) obstacles.push({ x, z, r: 0.45 * sc });
    placed++;
  }

  // 岩石
  const rockMat = toon('#9a978f');
  for (let i = 0; i < 26; i++) {
    const x = (rand() - 0.5) * 100 + cx;
    const z = (rand() - 0.5) * 100 + cz;
    if (Math.abs(x) < 4 && z > -14 && z < 22) continue;
    if (Math.hypot(x - bx, z - bz) < 18) continue;
    if (Math.hypot(x - WORLD.camp[0], z - WORLD.camp[2]) < 11) continue;
    if (nearGatherNode(x, z)) continue;
    const r = 0.4 + rand() * 1.1;
    const rock = mesh(new THREE.DodecahedronGeometry(r, 0), rockMat, { cast: true, receive: true });
    rock.position.set(x, r * 0.5, z);
    rock.rotation.set(rand(), rand(), rand());
    rock.scale.y = 0.7;
    scene.add(rock);
    obstacles.push({ x, z, r: r * 0.9 });
  }

  // 遠方的高塔
  const tower = new THREE.Group();
  const towerMat = toon('#e9e4f2');
  const ringMat = toon('#b7c6e6');
  const body = mesh(new THREE.CylinderGeometry(9, 15, 320, 24), towerMat, { cast: false });
  body.position.y = 160;
  tower.add(body);
  for (let i = 1; i < 9; i++) {
    const y = i * 34;
    const rr = 15 - (6 * y) / 320 + 0.8;
    const ring = mesh(new THREE.CylinderGeometry(rr, rr, 2.2, 24), ringMat, { cast: false });
    ring.position.y = y;
    tower.add(ring);
  }
  tower.position.set(25, 0, -190);
  scene.add(tower);

  // 雲
  const cloudMat = new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false, transparent: true, opacity: 0.9 });
  for (let i = 0; i < 14; i++) {
    const cloud = new THREE.Group();
    const n = 3 + Math.floor(rand() * 3);
    for (let j = 0; j < n; j++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(4 + rand() * 4, 10, 8), cloudMat);
      puff.position.set(j * 5 - n * 2.5, rand() * 2, rand() * 3);
      puff.scale.y = 0.55;
      cloud.add(puff);
    }
    const a = rand() * Math.PI * 2;
    const dist = 120 + rand() * 80;
    cloud.position.set(Math.sin(a) * dist, 55 + rand() * 30, Math.cos(a) * dist);
    cloud.lookAt(0, cloud.position.y, 0);
    scene.add(cloud);
  }

  const fire = buildCamp(scene, obstacles);

  return { sun, obstacles, fire };
}
