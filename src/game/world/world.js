import * as THREE from 'three';
import { toon, mesh, seeded } from './materials.js';
import { WORLD } from '../../data/config.js';
import { buildCamp } from './camp.js';
import { buildSky } from './sky.js';
import { terrainMaterial, buildGrass, buildFlowers } from './terrain.js';
import { buildCanopies } from './foliage.js';

const nearGatherNode = (x, z) => WORLD.gatherNodes.some(([type, [gx, , gz]]) => Math.hypot(x - gx, z - gz) < (type === 'pond' ? 7 : 2.5));

/** 建立第一層「試煉之野」：天空、地面與草地、樹、岩石、BOSS 石柱廣場與遠方高塔 */
export function buildWorld(scene) {
  const obstacles = []; // { x, z, r }
  const rand = seeded(7);

  buildSky(scene, rand);

  const hemi = new THREE.HemisphereLight('#d4ebff', '#6f8a4a', 1.35);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight('#fff0d4', 2.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const s = 26;
  Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 120 });
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);

  // 地面：草色深淺、乾草、土路、廣場石板都在同一個 shader 裡依座標算出來（world/terrain.js）
  const ground = mesh(new THREE.CircleGeometry(260, 64), terrainMaterial(), { cast: false, receive: true });
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  // BOSS 廣場的符文圈
  const [bx, , bz] = WORLD.bossSpawn;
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
  const blobs = []; // 樹冠球，最後一起交給 buildCanopies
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
    tree.add(trunk);
    tree.position.set(x, 0, z);
    tree.rotation.y = rand() * Math.PI;
    const ox = 0.3 * sc * Math.cos(tree.rotation.y);
    const oz = -0.3 * sc * Math.sin(tree.rotation.y);
    blobs.push({ x, y: 2.9 * sc, z, r: 1.55 * sc }, { x: x + ox, y: 3.9 * sc, z: z + oz, r: 1.1 * sc });
    scene.add(tree);
    if (d < WORLD.boundsRadius + 2) obstacles.push({ x, z, r: 0.45 * sc });
    placed++;
  }

  buildCanopies(scene, blobs, rand);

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
  // 高塔在霧的範圍外，不吃霧，才會一直看得到
  const towerMat = toon('#e9e4f2', { fog: false });
  const ringMat = toon('#b7c6e6', { fog: false });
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

  // 草叢裡的小花；草地本身跟著玩家（buildGrass）
  buildFlowers(scene, rand);
  const grass = buildGrass(scene);

  const fire = buildCamp(scene, obstacles);

  return { sun, obstacles, fire, grass };
}
