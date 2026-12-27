import * as THREE from 'three';
import { towerLayout, towerAreaAt } from '../../world/tower/towerLayout.js';

/**
 * 迷宮高塔：塔門、樓梯、出口等傳送點（按 E），以及玩家目前在塔內哪一區（player.area）。
 * 塔內和外面的地圖分開（world/tower/towerInterior.js），所以進出都是瞬間移動。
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
      // 最上層的出口是魔王之門（靠近按 E，確認後才進王座之間）
      ...L.floors.map((f, i) => ({
        id: `up${i}`, pos: f.exit, r: f.gate ? 2.8 : 1.4, text: f.gate ? '魔王之門' : `登上 ${i + 2} 樓`, to: up(i), area: L.floors[i + 1]?.id || 'towerTop',
        ...(f.gate && { gate: true, confirm: { title: '魔王之門', text: '門後傳來低沉的呼吸聲。確定要進入 Boss 房間嗎？', yes: '推開大門進入' } }),
      })),
      ...L.floors.map((f) => ({ id: `out${f.floor}`, pos: f.entry, r: 1.4, text: '離開高塔', to: L.outside, area: null })),
      // 王座之間南牆的魔王之門（內側）：確認後退回三樓門前
      { id: 'throneBack', pos: L.throne.gate, r: 2.4, text: '魔王之門', to: L.floors[L.floors.length - 1].gate.back, area: L.floors[L.floors.length - 1].id, confirm: { title: '魔王之門', text: '確定要離開 Boss 房間嗎？', yes: '推開大門離開' } },
      // 王座後方的螺旋階梯：往第二層（打倒領主後才開放）
      { id: 'throneUp', pos: L.throne.up, r: 2, text: '螺旋階梯：往第二層', to: null, area: null, stairsUp: true },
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

  /**
   * 除錯版用：每層往上的樓梯冒出一道穿牆可見的金色光柱（關掉就移除）。
   * 由 debug/DebugMode.js 呼叫；正式版不會出現。
   */
  setDebugGlow(on) {
    if (!on) {
      this.beams?.forEach((m) => m.removeFromParent());
      this.beams = null;
      return;
    }
    if (this.beams) return;
    const geo = new THREE.CylinderGeometry(0.9, 1.6, 60, 16, 1, true);
    geo.translate(0, 30, 0);
    const mat = new THREE.MeshBasicMaterial({ color: '#ffd24a', transparent: true, opacity: 0.45, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    this.beams = this.portals
      .filter((p) => p.id.startsWith('up'))
      .map((p) => {
        const m = new THREE.Mesh(geo, mat);
        m.position.copy(p.pos);
        m.renderOrder = 10;
        this.game.scene.add(m);
        return m;
      });
  }

  /** 可以使用的傳送點（InteractionSystem 用） */
  available() {
    const f = this.game.char.flags;
    return this.portals.filter((p) => !p.needs || f[p.needs]);
  }

  /** 按 E：有 confirm 的先跳確認對話框 */
  use(p) {
    const g = this.game;
    if (p.stairsUp) return this.climbToSecond();
    if (!p.confirm) return this.go(p);
    g.dialogs.current = {
      name: p.confirm.title,
      text: p.confirm.text,
      options: [
        { kind: 'yes', label: p.confirm.yes, highlight: true },
        { kind: 'close', label: '先不要' },
      ],
      handler: (opt) => {
        g.resume();
        if (opt.kind === 'yes') this.go(p);
      },
    };
    g.openOverlay('dialog');
  }

  /** 螺旋階梯：打倒領主前被封住；第二層還沒做 */
  climbToSecond() {
    const g = this.game;
    if (!g.char.flags.lordDefeated) g.effects.banner('階梯被一道紅色的封印擋住了，先打倒樓層頭目', 'warn', 1.8);
    else g.effects.banner('第二層尚未開放，敬請期待', 'zone', 1.8);
  }

  /** 傳送 */
  go(p) {
    const g = this.game;
    g.movePlayerTo([p.to[0], 0, p.to[1]]);
    if (p.area === 'towerTop') g.player.facing = Math.PI; // 面向王座
    if (p.id === 'throneBack') g.player.facing = this.layout.floors[this.layout.floors.length - 1].gate.ry + Math.PI; // 背對魔王之門
    g.effects.flash?.();
    if (p.gate) {
      g.camera.shake(0.5);
      g.audio.roar?.();
      g.effects.banner('魔王之門開啟了', 'warn', 1.6);
    }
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
    if (this.beams) this.beams[0].material.opacity = 0.35 + Math.sin(t * 4) * 0.15;
  }
}
