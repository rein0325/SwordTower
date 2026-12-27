import * as THREE from 'three';
import { mesh, seeded } from './core/materials.js';
import { buildSky } from './nature/sky.js';
import { terrainMaterial, buildGrass } from './nature/terrain.js';
import { Scatter } from './nature/scatter.js';
import { buildStartTown } from './town/startTown.js';
import { buildMountains } from './nature/mountains.js';
import { buildSmallTowns } from './town/smallTowns.js';
import { buildWildHouses } from './nature/wildHouses.js';
import { buildTowerInterior } from './tower/towerInterior.js';
import { placements } from './nature/placements.js';
import { MAP_RADIUS } from '../../data/worldMap.js';
import { terrainChunks } from './nature/height.js';

/**
 * 建立第一層「試煉之地」（直徑 4 公里，版面在 data/worldMap.js）：
 * 天空與光、地面與草地、起始之鎮、山脈與礦坑隧道、礦工小鎮、迷宮區與高塔、野外零星的房子、野外植被（scatter，跟著玩家載入）。
 *
 * 回傳 { sun, hemi, obstacles, constraints, grass, scatter, tunnelGate }
 * - obstacles：固定的碰撞物（圓、線段），CollisionSystem 建立時放進空間格子
 * - constraints：地形限制函式（護城河、山脈）
 */
export function buildWorld(scene) {
  const obstacles = [];
  const constraints = [];
  const rand = seeded(7);

  const sky = buildSky(scene, rand);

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

  // 地面：草色、土路、石板街、山岩、迷宮石板都在同一個 shader 裡依座標算出來（world/nature/terrain.js）
  // 有起伏的地面網格（world/nature/height.js）；外圈再墊一片平地，蓋到地圖外的山腳
  const mat = terrainMaterial();
  scene.add(...terrainChunks(mat));
  const under = mesh(new THREE.CircleGeometry(MAP_RADIUS + 400, 160), mat, { cast: false, receive: true });
  under.rotation.x = -Math.PI / 2;
  under.position.y = -0.3;
  scene.add(under);

  buildStartTown(scene, obstacles, constraints);
  const { tunnelGate } = buildMountains(scene, obstacles, constraints);
  buildSmallTowns(scene, obstacles);
  buildWildHouses(scene, obstacles);
  buildTowerInterior(scene, obstacles, constraints);

  // 野外植被：避開採集點、設施、傳送石
  const P = placements();
  const keep = [
    ...P.gatherNodes.map(([, [x, , z], o]) => [x, z, (o?.r || 0) + 3]),
    ...P.stations.map(([, [x, , z]]) => [x, z, 4]),
    ...P.waypoints.map((w) => [w.x, w.z, 5]),
  ];
  const scatter = new Scatter(scene, { reserved: (x, z) => keep.some(([kx, kz, r]) => Math.abs(x - kx) < r && Math.abs(z - kz) < r) });

  const grass = buildGrass(scene);

  return { sky, sun, hemi, obstacles, constraints, grass, scatter, tunnelGate };
}
