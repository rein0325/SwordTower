import * as THREE from 'three';
import { towerLayout, towerAreaAt } from '../world/towerLayout.js';

/**
 * 迷宮高塔：塔門、樓梯、出口等傳送點（按 E），以及玩家目前在塔內哪一區（player.area）。
 * 塔內和外面的地圖分開（world/towerInterior.js），所以進出都是瞬間移動。
 * 最上層打倒鏽牙領主後，王座前會出現「回到塔下小鎮」的出口。
 */
export class TowerSystem {
  constructor(game) {
    this.game = game;
    const L = towerLayout();
    this.layout = L;
    const up = (f) => L.floors[f + 1] ? L.floors[f + 1].entry : L.throne.entry;
    this.portals = [
      { id: 'door', pos: L.door, r: 1.6, text: '進入迷宮高塔', to: L.floors[0].entry, area: 'tower1' },
      ...L.floors.map((f, i) => ({ id: `up${i}`, pos: f.exit, r: 1.4, text: i + 1 < L.floors.length ? `登上 ${i + 2} 樓` : '登上塔頂', to: up(i), area: L.floors[i + 1]?.id || 'towerTop' })),
      ...L.floors.map((f) => ({ id: `out${f.floor}`, pos: f.entry, r: 1.4, text: '離開高塔', to: L.outside, area: null })),
      { id: 'throneOut', pos: L.throne.exit, r: 1.6, text: '回到塔下小鎮', to: L.outside, area: null, needs: 'lordDefeated' },
    ].map((p) => ({ ...p, pos: new THREE.Vector3(p.pos[0], 0, p.pos[1]) }));
    this.marks = this.portals.map((p) => this.buildMark(p));
  }

  /** 傳送點的地面光圈 */
  buildMark(p) {
    const mat = new THREE.MeshBasicMaterial({ color: p.area === null ? '#9fe0ff' : '#ffd27a', transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending });
    const m = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.3, 32), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(p.pos.x, 0.06, p.pos.z);
    this.game.scene.add(m);
    return m;
  }

  /** 可以使用的傳送點（InteractionSystem 用） */
  available() {
    const f = this.game.char.flags;
    return this.portals.filter((p) => !p.needs || f[p.needs]);
  }

  use(p) {
    const g = this.game;
    g.movePlayerTo([p.to[0], 0, p.to[1]]);
    if (p.area === 'towerTop') g.player.facing = Math.PI; // 面向王座
    g.effects.flash?.();
  }

  /** 重生、讀檔後：依位置決定 area */
  sync() {
    const p = this.game.player;
    p.area = towerAreaAt(p.pos.x, p.pos.z);
  }

  update() {
    const g = this.game;
    const t = g.time;
    const open = g.char.flags.lordDefeated;
    this.portals.forEach((p, i) => {
      const m = this.marks[i];
      m.visible = !p.needs || !!open;
      m.material.opacity = 0.4 + Math.sin(t * 3 + i) * 0.15;
    });
  }
}
