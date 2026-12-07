import * as THREE from 'three';
import { toon, mesh } from './materials.js';
import { WORLD } from '../../data/config.js';

/** 起始營地：帳篷、營火、木箱、圍欄與告示牌 */
export function buildCamp(scene, obstacles) {
  const [cx, , cz] = WORLD.camp;
  const camp = new THREE.Group();
  camp.position.set(cx, 0, cz);
  scene.add(camp);
  const add = (obj, x, z, r) => {
    obj.position.x += x;
    obj.position.z += z;
    camp.add(obj);
    if (r) obstacles.push({ x: cx + x, z: cz + z, r });
    return obj;
  };

  const ground = mesh(new THREE.CircleGeometry(8.5, 40), toon('#c9b483'), { cast: false, receive: true });
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0.022;
  camp.add(ground);

  // 帳篷
  const tentMats = [toon('#e8dcc0'), toon('#c96f4a')];
  [
    [-5.5, 3, 0.4],
    [5.8, 2.2, -0.5],
  ].forEach(([x, z, rot], i) => {
    const tent = mesh(new THREE.ConeGeometry(2.1, 2.8, 4), tentMats[i % 2]);
    tent.position.y = 1.4;
    tent.rotation.y = Math.PI / 4 + rot;
    add(tent, x, z, 1.7);
    const door = mesh(new THREE.PlaneGeometry(0.9, 1.3), new THREE.MeshBasicMaterial({ color: '#3a2a20' }), { cast: false });
    door.position.set(x + Math.sin(rot) * 1.05, 0.65, z - Math.cos(rot) * 1.05 + 0.0);
    door.rotation.y = Math.PI + rot;
    camp.add(door);
  });

  // 營火
  const logMat = toon('#7a4a2a');
  const fire = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const log = mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.1, 6), logMat);
    log.rotation.z = Math.PI / 2;
    log.rotation.y = (i / 4) * Math.PI;
    log.position.y = 0.1;
    fire.add(log);
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const stone = mesh(new THREE.DodecahedronGeometry(0.16, 0), toon('#8d8a84'));
    stone.position.set(Math.sin(a) * 0.65, 0.08, Math.cos(a) * 0.65);
    fire.add(stone);
  }
  const flameMat = new THREE.MeshBasicMaterial({ color: '#ffb347', transparent: true, opacity: 0.9 });
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.9, 7), flameMat);
  flame.position.y = 0.55;
  const flame2 = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.6, 7), new THREE.MeshBasicMaterial({ color: '#fff1a8' }));
  flame2.position.y = 0.45;
  fire.add(flame, flame2);
  const light = new THREE.PointLight('#ffa040', 6, 9, 1.6);
  light.position.y = 1;
  fire.add(light);
  add(fire, 0, 1.5, 0.8);

  // 木箱與木桶
  const crateMat = toon('#a8743f');
  [
    [-7.2, -1.5],
    [-6.6, -2.4],
    [7.4, -1.8],
  ].forEach(([x, z], i) => {
    const s = 0.7 + (i % 2) * 0.15;
    const crate = mesh(new THREE.BoxGeometry(s, s, s), crateMat);
    crate.position.y = s / 2;
    crate.rotation.y = i * 0.5;
    add(crate, x, z, 0.55);
  });
  const barrel = mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.9, 10), toon('#8a5a36'));
  barrel.position.y = 0.45;
  add(barrel, 6.6, -2.8, 0.45);

  // 圍欄（北側留出口）
  const fenceMat = toon('#9b6b3f');
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2;
    if (Math.cos(a) < -0.93) continue; // 北邊出口
    const x = Math.sin(a) * 9.5;
    const z = Math.cos(a) * 9.5;
    const post = mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.1, 6), fenceMat);
    post.position.y = 0.55;
    add(post, x, z, 0.25);
    const a2 = ((i + 1) / 22) * Math.PI * 2;
    if (Math.cos(a2) < -0.93) continue;
    const rail = mesh(new THREE.BoxGeometry(0.08, 0.08, 2.7), fenceMat);
    rail.position.set((Math.sin(a) + Math.sin(a2)) * 4.75, 0.8, (Math.cos(a) + Math.cos(a2)) * 4.75);
    rail.rotation.y = Math.atan2(Math.sin(a2) - Math.sin(a), Math.cos(a2) - Math.cos(a));
    camp.add(rail);
  }

  // 告示牌
  const sign = new THREE.Group();
  const pole = mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.8, 6), fenceMat);
  pole.position.y = 0.9;
  const board = mesh(new THREE.BoxGeometry(1.2, 0.5, 0.08), toon('#c9a26b'));
  board.position.y = 1.6;
  sign.add(pole, board);
  add(sign, 2.6, -8.6, 0.2);

  return { light, flame, flame2 };
}