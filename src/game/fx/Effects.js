import * as THREE from 'three';
import { heightAt } from '../world/nature/height.js';

const _v = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _c = new THREE.Color();
const MAX_SPARKS = 400;

/** 粒子、衝擊波、傷害數字、畫面閃光、橫幅文字 */
export class Effects {
  constructor(scene, camera, overlay) {
    this.scene = scene;
    this.camera = camera;
    this.overlay = overlay;
    this.particles = [];
    this.rings = [];
    this.numbers = [];
    this.sprites = []; // 命中閃光、煙塵（面向鏡頭的貼圖）
    this.starTex = makeTexture(drawStar);
    this.puffTex = makeTexture(drawPuff);
    this.sparkMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.09, 0.09, 0.09),
      new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
      MAX_SPARKS
    );
    this.sparkMesh.setColorAt(0, _c.set('#ffffff'));
    this.sparkMesh.count = 0;
    this.sparkMesh.visible = false;
    this.sparkMesh.frustumCulled = false;
    scene.add(this.sparkMesh);

    this.flashEl = document.createElement('div');
    this.flashEl.className = 'screen-flash';
    overlay.appendChild(this.flashEl);
    this.flashAlpha = 0;

    this.vignetteEl = document.createElement('div');
    this.vignetteEl.className = 'hurt-vignette';
    overlay.appendChild(this.vignetteEl);
    this.vignette = 0;

    this.bannerEl = document.createElement('div');
    this.bannerEl.className = 'banner';
    overlay.appendChild(this.bannerEl);
    this.bannerLife = 0;

    this.toastBox = document.createElement('div');
    this.toastBox.className = 'toasts';
    overlay.appendChild(this.toastBox);
  }

  /** rainbow：神話稀有度用，文字與邊框循環變色 */
  toast(text, color = '#ffffff', rainbow = false) {
    const el = document.createElement('div');
    el.className = rainbow ? 'toast rainbow-text rainbow-border' : 'toast';
    el.textContent = text;
    el.style.borderLeftColor = color;
    el.style.color = color;
    this.toastBox.appendChild(el);
    while (this.toastBox.children.length > 6) this.toastBox.firstChild.remove();
    setTimeout(() => el.classList.add('out'), 3800);
    setTimeout(() => el.remove(), 4300);
  }

  /** 火花：全部共用一個 InstancedMesh（一次繪製），超過上限就蓋掉最舊的 */
  sparks(pos, color, count = 10, speed = 4) {
    const floor = heightAt(pos.x, pos.z) + 0.03;
    for (let i = 0; i < count; i++) {
      const life = 0.35 + Math.random() * 0.35;
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8 + 0.1, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.4 + Math.random() * 0.8));
      this.particles.push({ p: pos.clone(), v, life, max: life, floor, c: _c.set(color).clone() });
    }
    if (this.particles.length > MAX_SPARKS) this.particles.splice(0, this.particles.length - MAX_SPARKS);
  }

  /** 命中瞬間的十字閃光；crit 時更大、帶黃色 */
  impact(pos, crit = false) {
    const mat = new THREE.SpriteMaterial({ map: this.starTex, color: crit ? '#ffe680' : '#ffffff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false });
    mat.rotation = Math.random() * 0.6 - 0.3;
    const s = new THREE.Sprite(mat);
    s.position.copy(pos);
    this.scene.add(s);
    const size = crit ? 2.2 : 1.4;
    this.sprites.push({ s, life: 0.16, max: 0.16, from: size * 0.4, to: size, rise: 0, fade: 1 });
  }

  /** 地面煙塵：擊退、刨地、落地用 */
  dust(pos, count = 5, color = '#d8c8a4') {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.SpriteMaterial({ map: this.puffTex, color, transparent: true, depthWrite: false, opacity: 0.75 });
      const s = new THREE.Sprite(mat);
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 0.5;
      s.position.set(pos.x + Math.cos(a) * r, pos.y + 0.25 + Math.random() * 0.2, pos.z + Math.sin(a) * r);
      this.scene.add(s);
      const life = 0.5 + Math.random() * 0.35;
      this.sprites.push({ s, life, max: life, from: 0.4, to: 1.1 + Math.random() * 0.6, rise: 0.6, fade: 0.75 });
    }
  }

  ring(pos, color, radius, life = 0.35) {
    const m = new THREE.Mesh(
      new THREE.RingGeometry(0.85, 1, 48),
      new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
    );
    m.rotation.x = -Math.PI / 2;
    m.position.set(pos.x, Math.max(pos.y, heightAt(pos.x, pos.z)) + 0.12, pos.z);
    this.scene.add(m);
    this.rings.push({ m, radius, life, max: life });
  }

  project(x, y, z) {
    _v.set(x, y, z).project(this.camera);
    if (_v.z > 1) return null;
    const w = this.overlay.clientWidth;
    const h = this.overlay.clientHeight;
    return { x: (_v.x * 0.5 + 0.5) * w, y: (-_v.y * 0.5 + 0.5) * h };
  }

  damageNumber(pos, text, kind = 'normal') {
    const el = document.createElement('div');
    el.className = `dmg dmg-${kind}`;
    el.textContent = text;
    if (kind === 'crit') {
      const tag = document.createElement('span');
      tag.className = 'dmg-tag';
      tag.textContent = '爆擊!';
      el.appendChild(tag);
    }
    this.overlay.appendChild(el);
    this.numbers.push({ el, pos: pos.clone(), life: 0.9, max: 0.9, dx: (Math.random() - 0.5) * 30 });
  }

  flash(strength = 0.6) {
    this.flashAlpha = Math.max(this.flashAlpha, strength);
  }

  hurt(strength = 0.7) {
    this.vignette = Math.max(this.vignette, strength);
  }

  banner(text, kind = 'normal', life = 1.3) {
    this.bannerEl.textContent = text;
    this.bannerEl.className = `banner banner-${kind} show`;
    void this.bannerEl.offsetWidth;
    this.bannerLife = life;
  }

  update(dt, realDt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.v.y -= 9 * dt;
      p.p.addScaledVector(p.v, dt);
      if (p.p.y < p.floor) {
        p.p.y = p.floor;
        p.v.multiplyScalar(0.5);
      }
    }
    this.particles.forEach((p, i) => {
      const k = Math.max(0.01, p.life / p.max);
      this.sparkMesh.setMatrixAt(i, _m.makeScale(k, k, k).setPosition(p.p));
      this.sparkMesh.setColorAt(i, p.c);
    });
    this.sparkMesh.count = this.particles.length;
    this.sparkMesh.visible = this.particles.length > 0;
    if (this.sparkMesh.visible) {
      this.sparkMesh.instanceMatrix.needsUpdate = true;
      this.sparkMesh.instanceColor.needsUpdate = true;
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      const k = 1 - r.life / r.max;
      r.m.scale.setScalar(0.2 + r.radius * k);
      r.m.material.opacity = 1 - k;
      if (r.life <= 0) {
        this.scene.remove(r.m);
        r.m.geometry.dispose();
        r.m.material.dispose();
        this.rings.splice(i, 1);
      }
    }
    for (let i = this.sprites.length - 1; i >= 0; i--) {
      const p = this.sprites[i];
      p.life -= realDt; // 用真實時間：頓幀時閃光照樣播
      const k = 1 - Math.max(0, p.life) / p.max;
      p.s.scale.setScalar(p.from + (p.to - p.from) * Math.sqrt(k));
      p.s.position.y += p.rise * realDt;
      p.s.material.opacity = p.fade * (1 - k);
      if (p.life <= 0) {
        this.scene.remove(p.s);
        p.s.material.dispose();
        this.sprites.splice(i, 1);
      }
    }
    for (let i = this.numbers.length - 1; i >= 0; i--) {
      const n = this.numbers[i];
      n.life -= realDt;
      const k = 1 - n.life / n.max;
      const sp = this.project(n.pos.x, n.pos.y + k * 0.8, n.pos.z);
      if (sp) {
        n.el.style.transform = `translate(${sp.x + n.dx * k}px, ${sp.y}px) translate(-50%, -50%) scale(${k < 0.12 ? 1.5 - k * 4 : 1})`;
        n.el.style.opacity = n.life < 0.3 ? n.life / 0.3 : 1;
      } else n.el.style.opacity = 0;
      if (n.life <= 0) {
        n.el.remove();
        this.numbers.splice(i, 1);
      }
    }
    this.flashAlpha = Math.max(0, this.flashAlpha - realDt * 3);
    this.flashEl.style.opacity = this.flashAlpha;
    this.vignette = Math.max(0, this.vignette - realDt * 1.5);
    this.vignetteEl.style.opacity = this.vignette;
    if (this.bannerLife > 0) {
      this.bannerLife -= realDt;
      if (this.bannerLife <= 0) this.bannerEl.classList.remove('show');
    }
  }

  clear() {
    for (const r of this.rings) this.scene.remove(r.m);
    for (const n of this.numbers) n.el.remove();
    for (const p of this.sprites) {
      this.scene.remove(p.s);
      p.s.material.dispose();
    }
    this.sprites = [];
    this.particles = [];
    this.rings = [];
    this.numbers = [];
    this.flashAlpha = 0;
    this.vignette = 0;
    this.bannerLife = 0;
    this.bannerEl.classList.remove('show');
  }
}

/** 用 2D canvas 畫一張 64×64 的小貼圖 */
function makeTexture(draw) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 四角星：細長十字＋短斜十字 */
function drawStar(ctx) {
  ctx.translate(32, 32);
  ctx.fillStyle = '#ffffff';
  const star = (long, wide) => {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = i % 2 === 0 ? long : wide;
      const a = (i * Math.PI) / 4;
      ctx.lineTo(Math.sin(a) * r, -Math.cos(a) * r);
    }
    ctx.closePath();
    ctx.fill();
  };
  star(31, 5);
  ctx.globalAlpha = 0.6;
  ctx.rotate(Math.PI / 4);
  star(16, 4);
}

/** 柔邊圓形煙塵 */
function drawPuff(ctx) {
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  g.addColorStop(0, '#ffffffcc');
  g.addColorStop(0.6, '#ffffff66');
  g.addColorStop(1, '#ffffff00');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
}
