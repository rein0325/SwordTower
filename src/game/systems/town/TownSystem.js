import { START_TOWN } from '../../../data/worldMap.js';
import { FLOORS, LOCKED_SHOWN } from '../../../data/floors.js';
import { TOWN } from '../../world/town/startStreets.js';
import { Stele } from '../../entities/town/Stele.js';

const FIND_R = 5; // 隱藏 NPC：走到這個距離內算「找到」

/**
 * 城鎮設施：
 * - 黑鐵宮的攻略進度石碑：石碑上刻著各層狀態（Stele），按 E 打開詳細面板（game.state = 'stele'，ui/panels/StelePanel.jsx）
 * - 樓層首次攻略的日期：lordFirstKill 時記在 char.flags.floorClears
 * - 隱藏 NPC（NPCS 的 hidden: true）：第一次走到面前才記進 char.flags.foundNpcs，之後才會畫在地圖上
 * 旅館的住宿休息在 DialogSystem（service: 'inn'）。
 */
export class TownSystem {
  constructor(game) {
    this.game = game;
    this.stele = new Stele(game.scene, START_TOWN.x + TOWN.stele.x, START_TOWN.z + TOWN.stele.z);
    game.collision.add({ x: this.stele.pos.x, z: this.stele.pos.z, r: 1.5, map: 'stele' });
    game.events.on('lordFirstKill', () => this.recordClear(1));
    this.refresh();
  }

  get flags() {
    const f = this.game.char.flags;
    if (!f.floorClears) f.floorClears = {};
    if (!f.foundNpcs) f.foundNpcs = {};
    return f;
  }

  recordClear(floor) {
    if (!this.flags.floorClears[floor]) this.flags.floorClears[floor] = Date.now();
    this.refresh();
  }

  /** 各層狀態（石碑與面板共用） */
  floors() {
    const f = this.flags;
    const list = FLOORS.map((fl, i) => {
      const cleared = !!f[fl.clearFlag];
      const prevCleared = i === 0 || !!f[FLOORS[i - 1].clearFlag];
      const at = f.floorClears[fl.floor];
      return {
        floor: fl.floor,
        name: fl.name,
        state: cleared ? 'clear' : prevCleared ? 'open' : 'locked',
        date: at ? new Date(at).toLocaleDateString('zh-TW') : null,
        checkpoints: fl.checkpoints.map((c) => ({ label: c.label, done: !!f[c.flag] })),
      };
    });
    const last = FLOORS[FLOORS.length - 1].floor;
    for (let k = 1; k <= LOCKED_SHOWN; k++) list.push({ floor: last + k, name: '？？？', state: 'locked', date: null, checkpoints: [] });
    return list;
  }

  /** 目前攻略到第幾層（最高的「攻略中」或已攻略的下一層） */
  current() {
    const open = this.floors().filter((f) => f.state !== 'locked');
    return open.length ? open[open.length - 1] : null;
  }

  /** 「目前攻略進度」的文字：最高一層已攻略就寫「已攻略」 */
  progressText() {
    const cur = this.current();
    if (!cur) return '第 1 層 攻略中';
    return `第 ${cur.floor} 層 ${cur.state === 'clear' ? '已攻略' : '攻略中'}`;
  }

  refresh() {
    const lines = this.floors().map((f) => ({
      text: `第 ${f.floor} 層　${f.name}`,
      sub: f.state === 'clear' ? `已攻略　${f.date || ''}` : f.state === 'open' ? '攻略中' : '未開放',
      state: f.state,
    }));
    this.stele.refresh('攻略之碑', lines);
  }

  /** InteractionSystem 用的可互動目標 */
  interactables() {
    return [{ kind: 'stele', obj: this.stele, r: this.stele.radius, text: '查看攻略之碑' }];
  }

  openStele() {
    this.refresh();
    this.game.openOverlay('stele');
  }

  snapshot() {
    return { floors: this.floors(), progress: this.progressText() };
  }

  /** NPC 是否要畫在地圖上 */
  npcVisible(npc) {
    return !npc.data.hidden || !!this.flags.foundNpcs[npc.id];
  }

  update() {
    const g = this.game;
    const p = g.player.pos;
    for (const n of g.npcs) {
      if (!n.data.hidden || this.flags.foundNpcs[n.id]) continue;
      if (Math.hypot(p.x - n.pos.x, p.z - n.pos.z) < FIND_R) {
        this.flags.foundNpcs[n.id] = true;
        g.effects.toast(`發現了 ${n.name}！之後會標在地圖上`, '#ffd27a');
        g.events.emit('progress');
      }
    }
    this.refresh(); // 讀檔、重置後石碑跟著更新（內容沒變不會重畫）
  }
}
