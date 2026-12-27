import { Kit, rectCollider } from '../core/kit.js';
import { M, house, woodpile, garden } from '../town/townParts.js';
import { cabin } from '../town/smallTowns.js';
import { HOMESTEADS } from '../core/layout.js';
import { heightAt } from './height.js';
import { seeded } from '../core/materials.js';

/**
 * 野外零星的房子：木屋（和礦工小鎮一樣）或木架構房屋（和起始之鎮一樣），旁邊可能有柴堆或菜園。
 * 位置在 layout.js › HOMESTEADS（地形已在 height.js 整平），這裡只負責建模與碰撞。
 */
const WALLS = [M.plaster, M.plaster2];
const ROOFS = [M.roofRed, M.roofBrown, M.roofSlate];

export function buildWildHouses(scene, obstacles) {
  const kit = new Kit();
  const rand = seeded(4242);
  for (const h of HOMESTEADS) {
    const c = Math.cos(h.ry);
    const s = Math.sin(h.ry);
    // 房子局部座標 (lx, lz) → 貼地的座標系
    const at = (lx, lz, ry = h.ry) => {
      const x = h.x + c * lx + s * lz;
      const z = h.z - s * lx + c * lz;
      return [kit.frame(x, z, ry, heightAt(x, z)), x, z];
    };
    const [F] = at(0, 0);
    kit.box(M.stoneDark, h.w + 0.3, 1.2, h.d + 0.3, F, 0, -1.2, 0, 0, 0, 0, false); // 地基往下埋，地面有一點高低也不會懸空
    if (h.kind === 'cabin') {
      cabin(kit, F, h.w, h.d);
      obstacles.push({ ...rectCollider(F, 0, 0, h.w + 0.4, h.d + 0.4), map: 'cabin' });
    } else {
      const wall = WALLS[Math.floor(rand() * WALLS.length)];
      const roof = ROOFS[Math.floor(rand() * ROOFS.length)];
      house(kit, F, h.w, h.d, h.floors, wall, roof);
      obstacles.push({ ...rectCollider(F, 0, 0, h.w + 0.6, h.d + 0.6), map: 'house' });
    }
    // 屋旁：柴堆或菜園（隨機放在左邊或右邊）
    const side = rand() < 0.5 ? -1 : 1;
    if (h.extra === 'woodpile') {
      const [W, wx, wz] = at(side * (h.w / 2 + 2.2), -h.d * 0.15, h.ry + Math.PI / 2);
      const y = heightAt(wx, wz);
      woodpile(kit, W, rand);
      obstacles.push({ ...rectCollider(W, 0, 0, 3.2, 1.8, y + 1.4) });
    } else if (h.extra === 'garden') {
      const gw = 4.5 + rand() * 1.5;
      const gd = 5 + rand() * 2;
      const [G] = at(side * (h.w / 2 + gw / 2 + 1.6), -0.5);
      garden(kit, G, gw, gd);
      obstacles.push({ ...rectCollider(G, 0, 0, gw, gd), map: 'garden' }); // 木籬圍起來，不能走進去
    }
  }
  kit.build(scene);
}
