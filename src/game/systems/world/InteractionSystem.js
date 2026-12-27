import { PLAYER } from '../../../data/config.js';

/**
 * E 鍵互動：找出玩家附近最近的可互動目標，顯示提示，按 E 時交給對應的系統。
 *   NPC → DialogSystem.open()
 *   製作設施 → CraftingSystem.open()
 *   採集點 → GatheringSystem.start()
 *   傳送石 → WaypointSystem.open()
 *   高塔的門、樓梯 → TowerSystem.use()
 *   黑鐵宮的攻略之碑 → TownSystem.openStele()
 *   長椅 → TownLifeSystem.sit()（坐下）
 * 距離從目標邊緣（interactRadius）起算，範圍為 PLAYER.interactRange。
 * 新增可互動的東西：在 candidates() 加一類，並在 activate() 處理。
 */
export class InteractionSystem {
  constructor(game) {
    this.game = game;
    this.target = null; // { kind: 'npc'|'station'|'node', obj, text }
  }

  candidates() {
    const g = this.game;
    const list = [];
    for (const p of g.tower.available()) list.push({ kind: 'portal', obj: p, r: p.r, text: p.text });
    for (const c of g.town.interactables()) list.push(c);
    for (const c of g.townLife.interactables()) list.push(c);
    for (const n of g.npcs) list.push({ kind: 'npc', obj: n, r: n.radius, text: `與 ${n.name} 對話` });
    for (const w of g.waypoints.stones) if (g.waypoints.isOpen(w.id)) list.push({ kind: 'waypoint', obj: w, r: w.radius, text: `使用傳送石（${w.name}）` });
    for (const s of g.crafting.stations) list.push({ kind: 'station', obj: s, r: s.interactRadius, text: `使用 ${s.name}（${s.cfg.verb}）` });
    for (const n of g.gathering.nodes) {
      if (n.available) list.push({ kind: 'node', obj: n, r: n.interactRadius, text: `${n.cfg.verb}（${n.name}）` });
    }
    return list;
  }

  /** 每幀（playing 狀態）呼叫 */
  update() {
    const g = this.game;
    const p = g.player;
    this.target = null;
    if (p.dead || g.gathering.busy || p.state === 'sit') return; // 坐著時 E 是站起來（Player 處理）
    let bestD = PLAYER.interactRange;
    for (const c of this.candidates()) {
      const d = Math.hypot(p.pos.x - c.obj.pos.x, p.pos.z - c.obj.pos.z) - c.r;
      if (d < bestD) {
        bestD = d;
        this.target = c;
      }
    }
    if (this.target && g.input.consume('KeyE')) this.activate(this.target);
  }

  activate(t) {
    const g = this.game;
    if (t.kind === 'npc') g.dialogs.open(t.obj);
    else if (t.kind === 'station') g.crafting.open(t.obj);
    else if (t.kind === 'node') g.gathering.start(t.obj);
    else if (t.kind === 'waypoint') g.waypoints.open(t.obj);
    else if (t.kind === 'portal') g.tower.use(t.obj);
    else if (t.kind === 'stele') g.town.openStele();
    else if (t.kind === 'seat') g.townLife.sit(t.obj);
  }
}
