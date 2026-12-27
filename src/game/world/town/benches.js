import { toon } from '../core/materials.js';
import { rectCollider, local } from '../core/kit.js';

/**
 * 城鎮的長椅：bench() 蓋出木頭長椅（正面朝局部 +z），並把兩個座位登記到 SEATS。
 * 坐下的流程在 systems/town/TownLifeSystem.js（按 E 坐下，移動／跳／E 站起來）。
 */
export const SEATS = []; // { x, z, ry }：坐下時的位置與面向

const M = {
  wood: toon('#9a6a40'),
  dark: toon('#5a3a24'),
  iron: toon('#3c3a40'),
};

export function bench(kit, obstacles, x, z, ry) {
  const F = kit.frame(x, z, ry);
  kit.box(M.wood, 2.2, 0.1, 0.62, F, 0, 0.44, 0); // 座板
  kit.box(M.wood, 2.2, 0.5, 0.08, F, 0, 0.62, -0.32, -0.18, 0, 0); // 靠背
  for (const sx of [-0.95, 0.95]) {
    kit.box(M.iron, 0.08, 0.44, 0.5, F, sx, 0, 0, 0, 0, 0, false); // 鑄鐵椅腳
    kit.box(M.iron, 0.08, 0.6, 0.08, F, sx, 0.44, -0.32, -0.18, 0, 0, false);
  }
  obstacles.push({ ...rectCollider(F, 0, -0.05, 2.3, 0.7), map: 'bench' });
  for (const sx of [-0.5, 0.5]) {
    const [px, pz] = local(F, sx, 0.12);
    SEATS.push({ x: px, z: pz, ry });
  }
}
