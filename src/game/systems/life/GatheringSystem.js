import * as THREE from 'three';
import { placements } from '../../world/nature/placements.js';
import { MATERIALS } from '../../../data/items.js';
import { GatherNode } from '../../entities/town/GatherNode.js';

const randInt = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

/**
 * 採集類生活技能：採集（藥草叢）、挖礦（礦脈）、釣魚（池塘）。
 * - 採集／挖礦：站著讀條，時間到就收穫；移動、攻擊、衝刺或被打都會中斷
 * - 釣魚：拋竿後等待上鉤，「！」出現時在時限內按 E 收竿；太早按會把魚嚇跑
 * 玩家在進行時處於 'work' 狀態（Player.workKind = 熟練度 id，動畫依此切換）。
 * 收穫的材料進 game.char.materials，熟練度交給 ProficiencySystem。
 */
export class GatheringSystem {
  constructor(game) {
    this.game = game;
    this.nodes = placements().gatherNodes.map(([type, pos, opts]) => new GatherNode(game.scene, type, pos, game.collision, opts));
    this.active = null; // { node, kind, t, time } 或釣魚 { node, kind:'fishing', phase:'wait'|'bite', t, waitTime, window }
    this.buildFishingLine(game.scene);
  }

  /** 釣線（竿尖 → 浮標）與浮標，只在釣魚時顯示 */
  buildFishingLine(scene) {
    const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    this.line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: '#f3f6fb' }));
    this.line.frustumCulled = false;
    this.bobber = new THREE.Group();
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), new THREE.MeshBasicMaterial({ color: '#ff5a4a' }));
    const bottom = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
    this.bobber.add(top, bottom);
    this.line.visible = this.bobber.visible = false;
    scene.add(this.line, this.bobber);
  }

  updateFishingLine(a) {
    const on = a?.kind === 'fishing';
    this.line.visible = this.bobber.visible = on;
    if (!on) return;
    const tip = this.game.player.rodTipWorld(new THREE.Vector3(), this.game);
    const b = this.bobberPos(a);
    const t = performance.now() / 1000;
    b.y = a.phase === 'bite' ? -0.06 + Math.sin(t * 40) * 0.04 : 0.07 + Math.sin(t * 3) * 0.02;
    this.bobber.position.copy(b);
    const pos = this.line.geometry.attributes.position;
    pos.setXYZ(0, tip.x, tip.y, tip.z);
    pos.setXYZ(1, b.x, b.y + 0.06, b.z);
    pos.needsUpdate = true;
  }

  get busy() {
    return !!this.active;
  }

  reset() {
    this.active = null;
    this.nodes.forEach((n) => n.reset());
  }

  /** InteractionSystem 在玩家按 E 時呼叫 */
  start(node) {
    const g = this.game;
    const p = g.player;
    if (!node.available || this.active || (p.state !== 'idle' && p.state !== 'move')) return false;
    const cfg = node.cfg;
    const skill = cfg.skill;
    p.facing = Math.atan2(node.pos.x - p.pos.x, node.pos.z - p.pos.z);
    p.workKind = skill;
    p.workBite = false;
    p.setState('work');

    if (skill === 'fishing') {
      const f = g.proficiency.fishing();
      const [a, b] = cfg.wait;
      this.active = { node, kind: skill, phase: 'wait', t: 0, waitTime: (a + Math.random() * (b - a)) * f.waitMult, window: cfg.window + f.windowBonus };
      g.audio.dodge();
    } else {
      this.active = { node, kind: skill, t: 0, time: cfg.time * g.proficiency.gatherTimeMult(skill), tick: 0 };
    }
    return true;
  }

  cancel(message) {
    if (!this.active) return;
    const p = this.game.player;
    this.active = null;
    p.workBite = false;
    if (p.state === 'work') p.setState('idle');
    if (message) this.game.effects.toast(message, '#aab6c8');
  }

  update(dt) {
    // 遠的採集點不畫（大地圖上有幾百個）
    const p = this.game.player.pos;
    for (const n of this.nodes) {
      n.update(dt);
      n.model.root.visible = Math.abs(n.pos.x - p.x) < 220 && Math.abs(n.pos.z - p.z) < 220;
    }
    const a = this.active;
    this.updateFishingLine(a);
    if (!a || dt <= 0) return;
    const g = this.game;
    // 被打、衝刺、攻擊等讓玩家離開 work 狀態 → 中斷
    if (g.player.state !== 'work') return this.cancel(`${a.node.cfg.verb}中斷了`);
    a.t += dt;
    if (a.kind === 'fishing') this.updateFishing(a);
    else this.updateGather(a, dt);
  }

  updateGather(a) {
    const g = this.game;
    // 每 0.5 秒一次採集／敲擊的音效與粒子
    if (a.t >= a.tick) {
      a.tick += 0.5;
      const pos = new THREE.Vector3(a.node.pos.x, 0.6, a.node.pos.z);
      if (a.kind === 'mining') {
        g.audio.block();
        g.effects.sparks(pos, '#ffd9a0', 6, 3);
      } else {
        g.audio.dodge();
        g.effects.sparks(pos, '#9fe07a', 5, 2);
      }
    }
    if (a.t >= a.time) this.complete(a);
  }

  updateFishing(a) {
    const g = this.game;
    const pressed = g.input.consume('KeyE');
    if (a.phase === 'wait') {
      if (pressed) return this.fail('太早收竿了，魚被嚇跑了……');
      if (a.t >= a.waitTime) {
        a.phase = 'bite';
        a.t = 0;
        g.player.workBite = true;
        g.audio.warn();
        g.effects.sparks(this.bobberPos(a), '#e6f6ff', 12, 3);
      }
    } else if (a.phase === 'bite') {
      if (pressed) return this.complete(a);
      if (a.t >= a.window) this.fail('魚跑掉了……');
    }
  }

  /** 浮標位置：玩家與池塘中心連線上、離岸邊一段距離的水面 */
  bobberPos(a) {
    const p = this.game.player.pos;
    const c = a.node.pos;
    const dx = p.x - c.x;
    const dz = p.z - c.z;
    const d = Math.hypot(dx, dz) || 1;
    const r = Math.max(0.5, Math.min(2.4, d - 1.6));
    return new THREE.Vector3(c.x + (dx / d) * r, 0.1, c.z + (dz / d) * r);
  }

  fail(message) {
    const g = this.game;
    g.proficiency.gain('fishing', 3); // 失敗也有一點經驗
    this.cancel(message);
  }

  /** 收穫：依熟練度決定材料，採完的點進入重生倒數 */
  complete(a) {
    const g = this.game;
    const { node, kind } = a;
    const cfg = node.cfg;
    const lv = g.proficiency.level(kind);
    const got = {};
    const add = (id, n) => (got[id] = (got[id] || 0) + n);

    if (kind === 'fishing') {
      const pick = cfg.yields.find((y) => (!y.minLevel || lv >= y.minLevel) && (y.chance === undefined || Math.random() < y.chance));
      add(pick.id, randInt(...pick.n));
    } else {
      for (const y of cfg.yields) {
        if (y.minLevel && lv < y.minLevel) continue;
        if (y.chance !== undefined && Math.random() >= y.chance) continue;
        add(y.id, randInt(...y.n));
      }
      if (Math.random() < g.proficiency.bonusYieldChance(kind)) add(cfg.yields[0].id, 1);
    }

    for (const [id, n] of Object.entries(got)) {
      g.char.addMaterial(id, n);
      g.effects.toast(`獲得 ${MATERIALS[id].name} ×${n}`, MATERIALS[id].color);
    }
    g.effects.sparks(new THREE.Vector3(node.pos.x, node.pos.y + 1, node.pos.z), '#ffe27a', 14, 3);
    g.audio.heal();
    node.deplete();
    this.active = null;
    g.player.workBite = false;
    if (g.player.state === 'work') g.player.setState('idle');
    g.proficiency.gain(kind, cfg.xp);
    g.events.emit('materialsChanged');
    g.events.emit('progress');
  }

  /** HUD 顯示用 */
  snapshot() {
    const a = this.active;
    if (!a) return null;
    const verb = a.node.cfg.verb;
    if (a.kind === 'fishing') return { kind: a.kind, phase: a.phase, label: a.phase === 'bite' ? '上鉤了！按 E 收竿' : '等待魚上鉤……', progress: a.phase === 'bite' ? 1 - a.t / a.window : null };
    return { kind: a.kind, phase: 'work', label: `${verb}中……`, progress: Math.min(1, a.t / a.time) };
  }
}
