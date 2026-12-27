import { BOSS_PLAZA, MINE_TOWN, TOWER_TOWN } from '../../../data/worldMap.js';
import { towerLayout } from '../../world/tower/towerLayout.js';

/**
 * 攻略目標：依目前進度告訴玩家「下一步去哪」（HUD 顯示文字與距離，地圖上有星號）。
 * 只看 char.flags、傳送石與任務狀態，不含劇情；要改順序或文字改 steps()。
 */
export class GuideSystem {
  constructor(game) {
    this.game = game;
  }

  /** 回傳 { text, tip, pos: [x, z] | null } */
  current() {
    const g = this.game;
    const f = g.char.flags;
    const lv = g.char.level;
    const area = g.player.area;
    const npc = (id) => g.npcs.find((n) => n.id === id);
    const at = (n) => [n.pos.x, n.pos.z];

    if (!f.bossDefeated) {
      const q = g.questLog.status('main1');
      if (q === 'available') return { text: '和嚮導艾琳說話', pos: at(npc('guide')) };
      if (q === 'ready' || g.questLog.status('main2') === 'available') return { text: '回去找嚮導艾琳', pos: at(npc('guide')) };
      if (lv < 4) return { text: '在城外戰鬥、接公會委託升到 Lv 4', pos: q === 'completed' ? at(npc('guild')) : null };
      return { text: '打倒苔岩守衛', tip: lv < 5 ? '建議 Lv 5' : '', pos: [BOSS_PLAZA.x, BOSS_PLAZA.z] };
    }
    if (!f.lordDefeated) {
      const L = towerLayout();
      if (area === 'towerTop') return { text: '打倒鏽牙領主', pos: [L.throne.boss[0], L.throne.boss[1]] };
      if (area) return { text: '找到往上的樓梯', pos: null };
      if (!g.waypoints.isOpen('mine')) return { text: '穿過礦坑隧道，到礦工小鎮', pos: [MINE_TOWN.x, MINE_TOWN.z] };
      if (!g.waypoints.isOpen('tower')) return { text: '越過高地，到塔下小鎮', tip: lv < 8 ? '建議 Lv 8' : '', pos: [TOWER_TOWN.x, TOWER_TOWN.z] };
      return { text: '登上迷宮高塔', tip: lv < 11 ? '建議 Lv 11' : '', pos: L.door };
    }
    return { text: '接公會的高階委託，提升階級', pos: area ? null : at(npc('guild')) };
  }

  snapshot() {
    const s = this.current();
    const p = this.game.player.pos;
    return { ...s, dist: s.pos ? Math.round(Math.hypot(s.pos[0] - p.x, s.pos[1] - p.z)) : null };
  }
}
