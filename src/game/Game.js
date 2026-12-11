import * as THREE from 'three';
import { WORLD, BOSS } from '../data/config.js';
import { NPCS } from '../data/quests.js';

import { EventBus } from './core/EventBus.js';
import { Input } from './core/Input.js';
import { buildWorld } from './world/world.js';
import { Effects } from './fx/Effects.js';
import { ItemIcons } from './fx/ItemIcons.js';
import { Sfx } from './fx/audio.js';
import { PostFX } from './fx/PostFX.js';

import { Player } from './entities/Player.js';
import { Enemy } from './entities/Enemy.js';
import { Boss } from './entities/Boss.js';
import { Npc } from './entities/Npc.js';
import { LootManager } from './entities/LootManager.js';

import { Character } from './model/Character.js';
import { QuestLog } from './model/QuestLog.js';

import { CameraController } from './systems/CameraController.js';
import { CombatSystem } from './systems/CombatSystem.js';
import { CollisionSystem } from './systems/CollisionSystem.js';
import { SafeZoneSystem } from './systems/SafeZoneSystem.js';
import { ProgressionSystem } from './systems/ProgressionSystem.js';
import { QuestSystem } from './systems/QuestSystem.js';
import { DialogSystem } from './systems/DialogSystem.js';
import { ProficiencySystem } from './systems/ProficiencySystem.js';
import { BuffSystem } from './systems/BuffSystem.js';
import { ConsumableSystem } from './systems/ConsumableSystem.js';
import { GatheringSystem } from './systems/GatheringSystem.js';
import { CraftingSystem } from './systems/CraftingSystem.js';
import { InteractionSystem } from './systems/InteractionSystem.js';
import { SaveSystem } from './systems/SaveSystem.js';
import { buildHudSnapshot } from './systems/HudSnapshot.js';

/**
 * 遊戲主控：建立所有模組、跑主迴圈、管理遊戲狀態（標題／遊玩／選單…）。
 * 具體的規則都在 systems/ 底下，這裡只負責組裝與流程。
 *
 * 模組存取方式（各 entity / system 透過 game 取得）：
 *   game.input / events / effects / audio / camera
 *   game.player / enemies / fieldEnemies / boss / npcs / loot
 *   game.char（角色成長資料） / questLog（任務狀態資料） / stats（遊玩統計）
 *   game.combat / collision / safeZone / progression / questSystem / dialogs / saves
 *   game.proficiency / buffs / consumables / gathering / crafting / interaction
 */
export class Game {
  constructor(container, overlay) {
    this.container = container;
    this.initRenderer(container);

    // 核心
    this.events = new EventBus();
    this.input = new Input(this.canvas);
    this.audio = new Sfx();
    this.effects = new Effects(this.scene, this.threeCamera, overlay);
    this.world = buildWorld(this.scene);

    // 資料
    this.char = new Character();
    this.questLog = new QuestLog();
    this.stats = { playTime: 0, kills: 0, parries: 0 };

    // 場景物件
    this.player = new Player(this.scene);
    this.player.loadVrmModel(); // 有 public/models/player.vrm 就換成 VRM 人物（第一人稱下不顯示身體）
    this.post = new PostFX(this.renderer, this.scene, this.threeCamera, this.player.view); // 後製＋第一人稱手臂
    this.fieldEnemies = WORLD.enemies.map(([type, pos]) => new Enemy(this.scene, type, pos, this));
    this.boss = new Boss(this.scene, WORLD.bossSpawn);
    this.enemies = [...this.fieldEnemies, this.boss];
    this.npcs = NPCS.map((d) => new Npc(this.scene, d, overlay));
    this.loot = new LootManager(this.scene);

    // 系統（ProgressionSystem 要在 QuestSystem 之前建立：事件處理順序）
    this.camera = new CameraController(this);
    this.itemIcons = new ItemIcons(); // 背包裝備縮圖
    this.combat = new CombatSystem(this);
    this.collision = new CollisionSystem(this);
    this.safeZone = new SafeZoneSystem(this);
    this.progression = new ProgressionSystem(this);
    this.questSystem = new QuestSystem(this);
    this.dialogs = new DialogSystem(this);
    this.proficiency = new ProficiencySystem(this);
    this.buffs = new BuffSystem(this);
    this.consumables = new ConsumableSystem(this);
    this.gathering = new GatheringSystem(this);
    this.crafting = new CraftingSystem(this);
    this.interaction = new InteractionSystem(this);
    this.saves = new SaveSystem(this);

    this.events.on('bossFirstKill', () => this.beginEnding('victory', 3));

    // 流程狀態
    this.state = 'title';
    this.menuTab = 'character';
    this.listeners = new Set();
    this.hudTimer = 0;
    this.progression.applyStats();
    this.resetWorld();

    this.bindDomEvents();
    this.clock = new THREE.Clock();
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
  }

  initRenderer(container) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);
    this.canvas = this.renderer.domElement;
    this.scene = new THREE.Scene();
    // Three.js 相機；鏡頭控制器是 this.camera（CameraController）
    this.threeCamera = new THREE.PerspectiveCamera(60, 1, 0.1, 600);
  }

  bindDomEvents() {
    this.onResize = () => this.resize();
    window.addEventListener('resize', this.onResize);
    this.resize();

    // 遊戲中失去滑鼠鎖定（按 Esc）→ 暫停
    this.onLockChange = () => {
      const locked = document.pointerLockElement === this.canvas;
      if (!locked && this.state === 'playing' && this.wasLocked) this.setState('paused');
      this.wasLocked = locked;
    };
    document.addEventListener('pointerlockchange', this.onLockChange);
    this.onCanvasClick = () => {
      if (this.state === 'playing' && document.pointerLockElement !== this.canvas) this.lockPointer();
    };
    this.canvas.addEventListener('click', this.onCanvasClick);
  }

  // ---------- 流程（UI 呼叫） ----------
  newGame() {
    this.char.reset();
    this.questLog.reset();
    this.stats = { playTime: 0, kills: 0, parries: 0 };
    this.resetWorld();
    this.saves.save();
    this.enterPlay();
    this.effects.banner('第一層 試煉之野', 'boss', 2);
    this.effects.toast('先和營地的嚮導艾琳說話吧（靠近按 E）', '#ffe27a');
    this.effects.toast('營地後方有鍛造台、營火鍋和調藥桌，野外可以採集與挖礦', '#ffd27a');
  }

  continueGame() {
    this.saves.load();
    this.resetWorld();
    this.enterPlay();
  }

  /** 從暫停、選單、對話、製作、通關畫面回到遊戲 */
  resume() {
    this.dialogs.close();
    this.crafting.close();
    this.enterPlay();
  }

  respawn() {
    this.resetWorld({ keepLoot: true });
    this.enterPlay();
    this.effects.toast('你在營地醒了過來', '#cfe3ff');
  }

  openMenu(tab = this.menuTab) {
    this.menuTab = tab;
    this.openOverlay('menu');
  }

  setMenuTab(tab) {
    this.menuTab = tab;
    this.emitHud();
  }

  /** 開啟會暫停遊戲的介面（選單、對話），並釋放滑鼠 */
  openOverlay(state) {
    this.input.clear();
    this.setState(state);
    if (document.pointerLockElement) document.exitPointerLock();
  }

  // ---------- 內部流程 ----------
  /** 重置場景（角色成長資料保留） */
  resetWorld({ keepLoot = false } = {}) {
    this.time = 0;
    this.hitstop = 0;
    this.slowmo = 0;
    this.endTimer = 0;
    this.buffs.clear(); // 料理、藥劑效果不保留
    this.player.reset(WORLD.playerSpawn, this.char.potionsMax);
    this.progression.applyStats();
    this.player.hp = this.char.stats.hp;
    this.fieldEnemies.forEach((s) => s.reset());
    this.boss.reset();
    if (!keepLoot) this.loot.clear();
    this.effects.clear();
    this.input.clear();
    this.safeZone.reset();
    this.gathering.reset();
    this.consumables.cooldown = 0;
    this.camera.reset(this.player.pos);
  }

  enterPlay() {
    this.audio.ensure();
    this.input.clear();
    this.setState('playing');
    this.lockPointer();
  }

  setState(s) {
    this.state = s;
    this.emitHud();
  }

  /** 進入結束演出（死亡、首殺 BOSS），delay 秒後切換到結果畫面 */
  beginEnding(result, delay) {
    this.state = 'ending';
    this.endTimer = delay;
    this.pendingEnd = result;
    if (result === 'victory') {
      this.effects.banner('樓層守衛 擊破！', 'victory', 2.6);
      this.audio.victory();
    }
  }

  lockPointer() {
    try {
      const r = this.canvas.requestPointerLock?.();
      if (r && r.catch) r.catch(() => {});
    } catch {
      /* 有些環境不支援滑鼠鎖定，仍可遊玩 */
    }
  }

  // ---------- 主迴圈 ----------
  loop() {
    this.raf = requestAnimationFrame(this.loop);
    this.frame(Math.min(this.clock.getDelta(), 0.05));
  }

  /** 推進一幀（測試時可直接呼叫 game.frame(1/60)） */
  frame(realDt) {
    if (this.state === 'playing' || this.state === 'ending') this.update(realDt);
    else this.effects.update(0, realDt);

    this.camera.update(realDt);
    this.npcs.forEach((n) => n.update(realDt, this));
    this.enemies.forEach((e) => e.updateUI(this));
    this.npcs.forEach((n) => n.updateUI(this, this.questSystem.npcMark(n)));
    this.updateFire();
    this.world.grass.update(performance.now() / 1000, this.player.pos);
    // 第一人稱手臂：標題畫面與第三人稱時不畫
    this.post.overlayPass.enabled = this.state !== 'title' && this.camera.mode === 'first';
    this.post.render();

    this.hudTimer -= realDt;
    if (this.hudTimer <= 0) {
      this.hudTimer = 1 / 15;
      this.emitHud();
    }
  }

  update(realDt) {
    // 時間倍率：打擊停頓 → 0、完美格檔慢動作 → 0.25
    let scale = 1;
    if (this.slowmo > 0) {
      this.slowmo -= realDt;
      scale = 0.25;
    }
    if (this.hitstop > 0) {
      this.hitstop -= realDt;
      scale = 0;
    }
    const dt = realDt * scale;
    this.time += dt;
    this.stats.playTime += realDt;

    this.player.update(dt, this);
    this.gathering.update(dt);
    this.crafting.update(dt);
    this.buffs.update(dt);
    this.consumables.update(dt);
    for (const e of this.enemies) e.update(dt, this);
    this.collision.update();
    this.loot.update(dt, realDt, this);
    this.effects.update(dt, realDt);
    this.updateBossRespawn(dt);

    if (this.state === 'playing') {
      this.safeZone.update();
      this.interaction.update();
      if (this.state !== 'playing') return; // 剛開啟對話或製作介面
      if (this.input.consume('Tab') || this.input.consume('KeyC') || this.input.consume('KeyI')) {
        this.openMenu();
        return;
      }
      if (this.player.dead) this.beginEnding('dead', 1.8);
    } else if (this.state === 'ending') {
      this.endTimer -= realDt;
      if (this.endTimer <= 0) {
        if (document.pointerLockElement) document.exitPointerLock();
        this.setState(this.pendingEnd);
      }
    }
  }

  updateBossRespawn(dt) {
    const b = this.boss;
    if (b.alive) return;
    b.deadTime += dt;
    const far = Math.hypot(this.player.pos.x - b.spawn.x, this.player.pos.z - b.spawn.z) > 25;
    if (b.deadTime > BOSS.respawnTime && far) b.reset();
  }

  updateFire() {
    const f = this.world.fire;
    const t = performance.now() / 1000;
    const k = 1 + Math.sin(t * 13) * 0.08 + Math.sin(t * 7.3) * 0.06;
    f.light.intensity = 6 * k;
    f.flame.scale.set(1, k, 1);
    f.flame2.scale.set(1, 2 - k, 1);
  }

  // ---------- HUD ----------
  subscribe(fn) {
    this.listeners.add(fn);
    fn(this.snapshot());
    return () => this.listeners.delete(fn);
  }

  emitHud() {
    const s = this.snapshot();
    this.listeners.forEach((fn) => fn(s));
  }

  snapshot() {
    return buildHudSnapshot(this);
  }

  resize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    this.renderer.setSize(w, h);
    this.threeCamera.aspect = w / h;
    this.threeCamera.updateProjectionMatrix();
    this.player.view.resize(w / h);
    this.post?.setSize(w, h);
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('pointerlockchange', this.onLockChange);
    this.canvas.removeEventListener('click', this.onCanvasClick);
    this.input.dispose();
    this.itemIcons.dispose();
    this.events.clear();
    this.enemies.forEach((e) => e.dispose(this.scene));
    this.npcs.forEach((n) => n.dispose(this.scene));
    this.loot.clear();
    this.effects.clear();
    this.post.dispose();
    this.renderer.dispose();
    this.canvas.remove();
  }
}
