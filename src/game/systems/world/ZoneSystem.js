import * as THREE from 'three';
import { zoneAt, ZONES } from '../../../data/worldMap.js';
import { inTunnel } from '../../world/core/layout.js';

/**
 * 區域：玩家走進新區域時畫面中央顯示區域名稱（data/worldMap.js › ZONES），發出 'zoneChanged' 事件。
 * 礦坑隧道裡光線變暗，玩家身上亮起一盞提燈。
 */
export class ZoneSystem {
  constructor(game) {
    this.game = game;
    this.zone = null;
    this.dark = 0;
    this.torch = new THREE.PointLight('#ffc77a', 0, 14, 1.2);
    game.scene.add(this.torch);
    this.base = { hemi: game.world.hemi.intensity, sun: game.world.sun.intensity };
  }

  reset() {
    this.zone = null;
  }

  get info() {
    return ZONES[this.zone] || null;
  }

  update(dt) {
    const g = this.game;
    const p = g.player.pos;
    const z = g.player.area ? g.player.area : zoneAt(p.x, p.z);
    if (z !== this.zone) {
      const first = this.zone === null;
      this.zone = z;
      const info = ZONES[z];
      if (info && !first) g.effects.banner(info.name, 'zone', 1.8);
      g.events.emit('zoneChanged', z);
    }
    // 隧道裡變暗（進出時慢慢過渡）
    const want = z === 'tunnel' && inTunnel(p.x, p.z, 2) ? 1 : z.startsWith('tower') && z !== 'tower' ? 0.35 : 0;
    this.dark += (want - this.dark) * Math.min(1, dt * 2.5);
    const base = g.dayNight?.base || this.base; // 日夜交替的亮度（DayNightSystem）
    g.world.hemi.intensity = base.hemi * (1 - 0.72 * this.dark);
    g.world.sun.intensity = base.sun * (1 - 0.85 * this.dark);
    this.torch.intensity = 5 * this.dark;
    this.torch.position.set(p.x, p.y + 2.4, p.z);
  }
}
