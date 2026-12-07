import { WORLD } from '../../data/config.js';

/**
 * 營地安全區規則：
 * - 敵人進不來（CollisionSystem 會把敵人推出去）
 * - 敵人不會追擊區內的玩家（Slime / Boss 會呼叫 isSafe）
 * - 區內不受傷（CombatSystem 會檢查）
 */
export class SafeZoneSystem {
  constructor(game) {
    this.game = game;
    this.center = { x: WORLD.camp[0], z: WORLD.camp[2] };
    this.radius = WORLD.safeRadius;
    this.inside = undefined;
  }

  reset() {
    this.inside = undefined;
  }

  isSafe(pos) {
    return Math.hypot(pos.x - this.center.x, pos.z - this.center.z) < this.radius;
  }

  /** 玩家進出時顯示提示 */
  update() {
    const safe = this.isSafe(this.game.player.pos);
    if (this.inside !== undefined && safe !== this.inside) {
      this.game.effects.toast(safe ? '進入安全區域：營地' : '離開安全區域', safe ? '#7dff9a' : '#ffb35c');
    }
    this.inside = safe;
  }
}
