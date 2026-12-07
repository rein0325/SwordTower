import { WORLD } from '../../data/config.js';

/** 圓形碰撞：障礙物、NPC、安全區、地圖邊界、角色互推 */
export class CollisionSystem {
  constructor(game) {
    this.game = game;
  }

  /** 把 body 推出以 (x, z) 為圓心、半徑 r 的圓 */
  static pushFromCircle(body, x, z, r) {
    const dx = body.pos.x - x;
    const dz = body.pos.z - z;
    const d = Math.hypot(dx, dz);
    const min = r + body.radius;
    if (d < min && d > 1e-4) {
      body.pos.x = x + (dx / d) * min;
      body.pos.z = z + (dz / d) * min;
    }
  }

  update() {
    const g = this.game;
    const [cx, cz] = WORLD.center;
    const bodies = [g.player, ...g.enemies.filter((e) => e.alive)];

    for (const b of bodies) {
      for (const o of g.world.obstacles) CollisionSystem.pushFromCircle(b, o.x, o.z, o.r);
      for (const n of g.npcs) CollisionSystem.pushFromCircle(b, n.pos.x, n.pos.z, n.radius);
      if (b !== g.player) {
        const z = g.safeZone;
        CollisionSystem.pushFromCircle(b, z.center.x, z.center.z, z.radius); // 敵人進不了安全區
      }

      // 地圖邊界
      const dx = b.pos.x - cx;
      const dz = b.pos.z - cz;
      const d = Math.hypot(dx, dz);
      if (d > WORLD.boundsRadius) {
        b.pos.x = cx + (dx / d) * WORLD.boundsRadius;
        b.pos.z = cz + (dz / d) * WORLD.boundsRadius;
      }
    }

    // 角色互推（BOSS 不會被推動）
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i];
        const b = bodies[j];
        const dx = b.pos.x - a.pos.x;
        const dz = b.pos.z - a.pos.z;
        const d = Math.hypot(dx, dz);
        const min = a.radius + b.radius;
        if (d >= min || d < 1e-4) continue;
        const push = min - d;
        const nx = dx / d;
        const nz = dz / d;
        const wa = a.isBoss ? 0 : b.isBoss ? 1 : 0.5;
        const wb = b.isBoss ? 0 : a.isBoss ? 1 : 0.5;
        a.pos.x -= nx * push * wa;
        a.pos.z -= nz * push * wa;
        b.pos.x += nx * push * wb;
        b.pos.z += nz * push * wb;
      }
    }
  }
}
