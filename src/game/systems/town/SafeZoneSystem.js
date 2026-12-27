import { SAFE_ZONES } from '../../../data/worldMap.js';

/**
 * 安全區（三座城鎮，data/worldMap.js › SAFE_ZONES）：
 * - 敵人進不來（CollisionSystem 呼叫 pushOut）
 * - 敵人不會追擊區內的玩家（Enemy / Boss 會呼叫 isSafe）
 * - 區內不受傷（CombatSystem 會檢查）
 */
export class SafeZoneSystem {
  constructor(game) {
    this.game = game;
    this.zones = SAFE_ZONES;
    this.inside = undefined;
  }

  reset() {
    this.inside = undefined;
  }

  /** 所在的安全區（沒有就回傳 null） */
  zoneAt(pos) {
    if (pos.area) return null;
    for (const z of this.zones) if (Math.hypot(pos.x - z.x, pos.z - z.z) < z.radius) return z;
    return null;
  }

  isSafe(pos) {
    return !!this.zoneAt(pos);
  }

  /** 把怪物推出安全區 */
  pushOut(body) {
    for (const z of this.zones) {
      const dx = body.pos.x - z.x;
      const dz = body.pos.z - z.z;
      const d = Math.hypot(dx, dz);
      const min = z.radius + body.radius;
      if (d < min && d > 1e-4) {
        body.pos.x = z.x + (dx / d) * min;
        body.pos.z = z.z + (dz / d) * min;
      }
    }
  }

  /** 玩家進出時顯示提示 */
  update() {
    const z = this.zoneAt(this.game.player.pos);
    const id = z ? z.id : null;
    if (this.inside !== undefined && id !== this.inside) {
      this.game.effects.toast(z ? `進入安全區域：${z.name}` : '離開安全區域', z ? '#7dff9a' : '#ffb35c');
    }
    this.inside = id;
  }
}
