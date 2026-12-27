import { placements } from '../../world/nature/placements.js';
import { Waypoint } from '../../entities/town/Waypoint.js';
import { SAFE_ZONES } from '../../../data/worldMap.js';

const UNLOCK_R = 7; // 走到這個距離內就開啟

/**
 * 傳送石：起始之鎮、苔岩廣場、礦工小鎮、塔下小鎮各一座。
 * - 第一次走到附近就開啟（存在 char.flags.waypoints）
 * - 按 E 打開選單，傳送到任一座已開啟的傳送石
 * - 進入城鎮時記住「最後到過的城鎮」（char.flags.lastTown），死亡後在那裡醒來
 */
export class WaypointSystem {
  constructor(game) {
    this.game = game;
    this.stones = placements().waypoints.map((d) => new Waypoint(game.scene, d));
    this.defs = placements().waypoints;
  }

  get flags() {
    const f = this.game.char.flags;
    if (!f.waypoints) f.waypoints = {};
    return f;
  }

  isOpen(id) {
    return !!this.defs.find((d) => d.id === id)?.open || !!this.flags.waypoints[id];
  }

  /** 讀檔或重置後同步外觀 */
  refresh() {
    for (const s of this.stones) s.setOpen(this.isOpen(s.id));
  }

  /** 重生點：最後到過的城鎮的傳送石旁 */
  respawnPoint() {
    const id = this.flags.lastTown && this.isOpen(this.flags.lastTown) ? this.flags.lastTown : 'start';
    const s = this.stones.find((w) => w.id === id) || this.stones[0];
    const x = s.pos.x;
    const z = s.pos.z + 3;
    return [x, this.game.collision.groundAt(x, z, 50), z]; // 站在台子上（起始之鎮的祭壇）
  }

  /** 重生城鎮的名字（死亡畫面） */
  respawnName() {
    const id = this.flags.lastTown || 'start';
    return SAFE_ZONES.find((z) => z.id === id)?.name || '起始之鎮';
  }

  update(dt) {
    const g = this.game;
    const p = g.player.pos;
    for (const s of this.stones) {
      s.update(g.time);
      if (!this.isOpen(s.id) && Math.hypot(p.x - s.pos.x, p.z - s.pos.z) < UNLOCK_R) {
        this.flags.waypoints[s.id] = true;
        s.setOpen(true);
        g.effects.banner('傳送石已開啟', 'zone', 1.6);
        g.effects.toast(`傳送石「${s.name}」已開啟，可以從任一座傳送石傳送過來`, '#7fd8ff');
        g.audio.levelUp?.();
        g.events.emit('progress');
      }
    }
    // 記住最後到過的城鎮
    const town = g.safeZone.zoneAt(p);
    if (town && SAFE_ZONES.some((z) => z.id === town.id) && this.flags.lastTown !== town.id) {
      this.flags.lastTown = town.id;
      g.events.emit('progress');
    }
  }

  /** E 鍵：打開傳送選單（借用對話框） */
  open(stone) {
    const g = this.game;
    const options = this.stones
      .filter((s) => s !== stone && this.isOpen(s.id))
      .map((s) => ({ kind: 'teleport', id: s.id, label: `傳送到 ${s.name}`, highlight: true }));
    options.push({ kind: 'close', label: '離開' });
    g.dialogs.current = {
      name: `傳送石 · ${stone.name}`,
      text: options.length > 1 ? '水晶微微發亮。要傳送到哪裡？' : '水晶微微發亮。其他地方的傳送石還沒開啟，走到那裡就能開啟。',
      options,
      handler: (opt) => {
        if (opt.kind === 'teleport') this.teleport(opt.id);
        else g.resume();
      },
    };
    g.openOverlay('dialog');
  }

  teleport(id) {
    const g = this.game;
    const s = this.stones.find((w) => w.id === id);
    if (!s) return;
    g.resume();
    g.movePlayerTo([s.pos.x, 0, s.pos.z + 3]);
    g.camera.yaw = Math.PI; // 背對傳送石
    g.effects.flash(0.7);
    g.effects.banner(s.name, 'zone', 1.6);
  }
}
