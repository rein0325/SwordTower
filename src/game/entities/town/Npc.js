import * as THREE from 'three';
import { heightAt } from '../../world/nature/height.js';
import { buildPlayerModel, updateBlink } from '../player/playerModel.js';
import { angleLerp } from '../../utils/math.js';

/** 城鎮 NPC：固定站位，玩家靠近時轉頭面向玩家 */
export class Npc {
  constructor(scene, data, overlay) {
    this.data = data;
    this.id = data.id;
    this.name = data.name;
    this.pos = new THREE.Vector3(...data.pos);
    this.pos.y = heightAt(this.pos.x, this.pos.z);
    this.radius = 0.5;
    this.model = buildPlayerModel({ ...data.look, sword: false });
    this.model.root.position.copy(this.pos);
    this.facing = Math.PI;
    scene.add(this.model.root);

    this.label = document.createElement('div');
    this.label.className = 'npc-label';
    this.label.innerHTML = `<div class="npc-mark"></div><div class="npc-name">${data.name}</div>`;
    this.markEl = this.label.querySelector('.npc-mark');
    overlay.appendChild(this.label);
    this.t = Math.random() * 10;
  }

  update(realDt, game) {
    this.t += realDt;
    const p = game.player.pos;
    const d = Math.hypot(p.x - this.pos.x, p.z - this.pos.z);
    const want = d < 7 ? Math.atan2(p.x - this.pos.x, p.z - this.pos.z) : Math.PI;
    this.facing = angleLerp(this.facing, want, 4 * realDt);
    const m = this.model;
    m.root.rotation.y = this.facing;
    m.body.position.y = m.bodyPivot + Math.sin(this.t * 2) * 0.015;
    // 輕微、不同步的村民待機動作：呼吸、重心與手臂放鬆擺動。
    // 只更新既有骨架群組，不建立新 Mesh 或動畫系統。
    const breathe = Math.sin(this.t * 1.35 + String(this.id).length) ;
    const sway = Math.sin(this.t * 0.72 + this.pos.x * 0.3) ;
    m.body.rotation.z = sway * 0.012;
    m.rightArm.rotation.x = 0.035 + breathe * 0.018;
    m.rightArm.rotation.z = -0.10 + sway * 0.025;
    m.leftArm.rotation.x = -0.02 - breathe * 0.015;
    m.leftArm.rotation.z = 0.12 - sway * 0.025;
    if (m.legs?.length >= 2) {
      m.legs[0].rotation.x = Math.sin(this.t * 0.85 + 1.2) * 0.008;
      m.legs[1].rotation.x = -Math.sin(this.t * 0.85 + 1.2) * 0.008;
    }
    updateBlink(m, this.t, this.pos.x);
  }

  /** mark: '!' 有新任務、'?' 可回報、'' 無 */
  updateUI(game, mark) {
    const sp = game.state === 'title' ? null : game.effects.project(this.pos.x, this.pos.y + 2.25, this.pos.z);
    const d = Math.hypot(game.player.pos.x - this.pos.x, game.player.pos.z - this.pos.z);
    if (!sp || d > 30) {
      this.label.style.display = 'none';
      return;
    }
    this.label.style.display = 'block';
    this.label.style.transform = `translate(${sp.x}px, ${sp.y}px) translate(-50%, -100%)`;
    this.markEl.textContent = mark;
    this.markEl.className = `npc-mark ${mark === '?' ? 'ready' : ''}`;
  }

  dispose(scene) {
    scene.remove(this.model.root);
    this.label.remove();
  }
}
