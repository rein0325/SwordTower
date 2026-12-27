import { MAP_RADIUS, ZONES, SAFE_ZONES, zoneAt } from '../../../data/worldMap.js';
import { EXPLORE_RADIUS, MAP_INFO } from '../../../data/economy.js';

const GRID = 320; // 迷霧格子：全圖 4000 公尺 ÷ 320 ＝ 每格 12.5 公尺
const CELL = (MAP_RADIUS * 2) / GRID;

/**
 * 地圖探索（戰爭迷霧）：走過的範圍才會在小地圖、大地圖上亮起，沒去過的地方是黑的。
 * - 玩家周圍 EXPLORE_RADIUS 公尺內點亮；走進城鎮（安全區）時整座城鎮點亮。
 * - 向情報商購買地圖情報（data/economy.js › MAP_INFO）可以一次點亮整個區域。
 * - 高塔內部在地圖圈外，不受迷霧影響。
 * 畫面用 this.canvas（GRID×GRID，未探索＝黑、已探索＝透明），version 變了就代表要重畫。
 * 存檔：serialize() / load()。
 */
export class ExplorationSystem {
  constructor(game) {
    this.game = game;
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvas.height = GRID;
    this.ctx = this.canvas.getContext('2d');
    this.image = this.ctx.createImageData(GRID, GRID);
    this.zoneCells = null; // 每格屬於哪個區域（第一次買情報時才算）
    this.timer = 0;
    this.reset();
  }

  reset() {
    this.cells = new Uint8Array(GRID * GRID);
    this.bought = new Set();
    this.townsSeen = new Set();
    const d = this.image.data;
    for (let i = 0; i < GRID * GRID; i++) {
      d[i * 4 + 3] = 255; // 全黑
    }
    this.dirty = true;
    this.version = 0;
    this.flush();
  }

  /** 世界座標 → 格子索引；地圖圈外回傳 -1 */
  index(x, z) {
    const i = Math.floor((x + MAP_RADIUS) / CELL);
    const j = Math.floor((z + MAP_RADIUS) / CELL);
    if (i < 0 || j < 0 || i >= GRID || j >= GRID) return -1;
    return j * GRID + i;
  }

  isRevealed(x, z) {
    const k = this.index(x, z);
    return k < 0 ? true : this.cells[k] === 1;
  }

  setCell(k) {
    if (this.cells[k]) return;
    this.cells[k] = 1;
    this.image.data[k * 4 + 3] = 0;
    this.dirty = true;
  }

  revealCircle(x, z, r) {
    const i0 = Math.max(0, Math.floor((x - r + MAP_RADIUS) / CELL));
    const i1 = Math.min(GRID - 1, Math.floor((x + r + MAP_RADIUS) / CELL));
    const j0 = Math.max(0, Math.floor((z - r + MAP_RADIUS) / CELL));
    const j1 = Math.min(GRID - 1, Math.floor((z + r + MAP_RADIUS) / CELL));
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const cx = -MAP_RADIUS + (i + 0.5) * CELL;
        const cz = -MAP_RADIUS + (j + 0.5) * CELL;
        if ((cx - x) ** 2 + (cz - z) ** 2 <= r * r) this.setCell(j * GRID + i);
      }
    }
  }

  /** 點亮整個區域（ZONES 的 key） */
  revealZones(ids) {
    if (!this.zoneCells) {
      this.zoneCells = new Array(GRID * GRID);
      for (let j = 0; j < GRID; j++) {
        for (let i = 0; i < GRID; i++) {
          const x = -MAP_RADIUS + (i + 0.5) * CELL;
          const z = -MAP_RADIUS + (j + 0.5) * CELL;
          this.zoneCells[j * GRID + i] = Math.hypot(x, z) > MAP_RADIUS ? null : zoneAt(x, z);
        }
      }
    }
    const set = new Set(ids);
    for (let k = 0; k < this.zoneCells.length; k++) if (set.has(this.zoneCells[k])) this.setCell(k);
    this.flush();
  }

  /** 買下地圖情報（ShopSystem 呼叫） */
  buyInfo(id) {
    const info = MAP_INFO.find((m) => m.id === id);
    if (!info || this.bought.has(id)) return false;
    this.bought.add(id);
    this.revealZones(info.zones);
    return true;
  }

  /** 某區域探索了幾成（0～1），給商店顯示 */
  zoneProgress(ids) {
    this.revealZones([]); // 確保 zoneCells 已建立
    const set = new Set(ids);
    let total = 0;
    let seen = 0;
    for (let k = 0; k < this.zoneCells.length; k++) {
      if (!set.has(this.zoneCells[k])) continue;
      total++;
      seen += this.cells[k];
    }
    return total ? seen / total : 1;
  }

  update(dt) {
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 0.25;
    const p = this.game.player.pos;
    this.revealCircle(p.x, p.z, EXPLORE_RADIUS);
    // 走進城鎮：整座城鎮點亮
    for (const t of SAFE_ZONES) {
      if (this.townsSeen.has(t.id) || Math.hypot(p.x - t.x, p.z - t.z) > t.radius) continue;
      this.townsSeen.add(t.id);
      this.revealCircle(t.x, t.z, t.radius + 10);
    }
    this.flush();
  }

  /** 有變動就更新迷霧圖 */
  flush() {
    if (!this.dirty) return;
    this.ctx.putImageData(this.image, 0, 0);
    this.dirty = false;
    this.version++;
  }

  // ---------- 存檔 ----------
  serialize() {
    // 每 8 格壓成 1 個位元組，再轉 base64
    const bytes = new Uint8Array(Math.ceil(this.cells.length / 8));
    for (let k = 0; k < this.cells.length; k++) if (this.cells[k]) bytes[k >> 3] |= 1 << (k & 7);
    let s = '';
    for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return { cells: btoa(s), bought: [...this.bought], towns: [...this.townsSeen] };
  }

  load(d) {
    this.reset();
    if (!d?.cells) return;
    try {
      const s = atob(d.cells);
      for (let k = 0; k < this.cells.length; k++) if ((s.charCodeAt(k >> 3) >> (k & 7)) & 1) this.setCell(k);
    } catch {
      /* 壞掉的資料就當沒探索過 */
    }
    this.bought = new Set(d.bought || []);
    this.townsSeen = new Set(d.towns || []);
    this.flush();
  }
}

export const MAP_INFO_NAMES = Object.fromEntries(MAP_INFO.map((m) => [m.id, m.zones.map((z) => ZONES[z].name).join('、')]));
