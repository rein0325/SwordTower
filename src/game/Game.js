import * as THREE from 'three';
import { BOSS, LORD, MENU_KEYS } from '../data/config.js';
import { BOSS_PLAZA } from '../data/worldMap.js';
import { NPCS } from '../data/quests.js';

import { EventBus } from './core/EventBus.js';
import { Input } from './core/Input.js';
import { buildWorld } from './world/world.js';
import { buildMapData } from './world/core/mapData.js';
import { Effects } from './fx/Effects.js';
import { ItemIcons } from './fx/ItemIcons.js';
import { Sfx } from './fx/audio.js';
import { PostFX } from './fx/PostFX.js';

import { Player } from './entities/player/Player.js';
import { Boss } from './entities/enemies/Boss.js';
import { buildKoboldSample } from './entities/enemies/lowpoly/koboldSamples.js';
import { towerLayout } from './world/tower/towerLayout.js';
import { Npc } from './entities/town/Npc.js';
import { LootManager } from './entities/items/LootManager.js';

import { Character } from './model/Character.js';
import { QuestLog } from './model/QuestLog.js';

import { CameraController } from './systems/app/CameraController.js';
import { CombatSystem } from './systems/combat/CombatSystem.js';
import { CollisionSystem } from './systems/world/CollisionSystem.js';
import { SafeZoneSystem } from './systems/town/SafeZoneSystem.js';
import { ProgressionSystem } from './systems/growth/ProgressionSystem.js';
import { QuestSystem } from './systems/quest/QuestSystem.js';
import { DialogSystem } from './systems/quest/DialogSystem.js';
import { CommissionSystem } from './systems/quest/CommissionSystem.js';
import { GuideSystem } from './systems/quest/GuideSystem.js';
import { ProficiencySystem } from './systems/growth/ProficiencySystem.js';
import { BuffSystem } from './systems/combat/BuffSystem.js';
import { ConsumableSystem } from './systems/combat/ConsumableSystem.js';
import { GatheringSystem } from './systems/life/GatheringSystem.js';
import { CraftingSystem } from './systems/life/CraftingSystem.js';
import { InteractionSystem } from './systems/world/InteractionSystem.js';
import { SaveSystem } from './systems/app/SaveSystem.js';
import { ZoneSystem } from './systems/world/ZoneSystem.js';
import { DayNightSystem } from './systems/world/DayNightSystem.js';
import { TownLifeSystem } from './systems/town/TownLifeSystem.js';
import { WORLD_TIME } from './world/core/materials.js';
import { applyPbrEnvironment } from './world/core/pbrLook.js';
import { SkillSystem } from './systems/combat/SkillSystem.js';
import { SpawnSystem } from './systems/combat/SpawnSystem.js';
import { WaypointSystem } from './systems/world/WaypointSystem.js';
import { TowerSystem } from './systems/world/TowerSystem.js';
import { TownSystem } from './systems/town/TownSystem.js';
import { ExplorationSystem } from './systems/world/ExplorationSystem.js';
import { ShopSystem } from './systems/town/ShopSystem.js';
import { QualitySystem } from './systems/app/QualitySystem.js';
import { SoundscapeSystem } from './systems/app/SoundscapeSystem.js';
import { SettingsSystem } from './systems/app/SettingsSystem.js';
import { buildHudSnapshot } from './systems/app/HudSnapshot.js';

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
 *   game.zones（區域、隧道照明） / spawns（怪物出現與收起） / waypoints（傳送石）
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
    this.mapData = buildMapData(this.world.obstacles); // 小地圖、大地圖的靜態資料（含建築輪廓）

    // 資料
    this.char = new Character();
    this.questLog = new QuestLog();
    this.stats = { playTime: 0, kills: 0, parries: 0 };

    // 場景物件
    this.player = new Player(this.scene);
    this.player.loadVrmModel(); // 有 public/models/player.vrm 就換成 VRM 人物（第一人稱下不顯示身體）
    this.post = new PostFX(this.renderer, this.scene, this.threeCamera, this.player.view); // 後製＋第一人稱手臂
    this.fieldEnemies = []; // 野外怪物由 SpawnSystem 依玩家位置建立
    this.boss = new Boss(this.scene, [BOSS_PLAZA.x, 0, BOSS_PLAZA.z]); // 小 BOSS：苔岩守衛
    const throne = towerLayout().throne;
    this.lord = new Boss(this.scene, [throne.boss[0], 0, throne.boss[1]], LORD, () => buildKoboldSample('lord', '#8a5c38')); // 樓層頭目：鏽牙領主
    this.bosses = [this.boss, this.lord];
    this.enemies = [...this.bosses];
    this.npcs = NPCS.map((d) => new Npc(this.scene, d, overlay));
    this.loot = new LootManager(this.scene);

    // 系統（ProgressionSystem 要在 QuestSystem 之前建立：事件處理順序）
    this.camera = new CameraController(this);
    this.itemIcons = new ItemIcons(); // 背包裝備縮圖
    this.combat = new CombatSystem(this);
    this.collision = new CollisionSystem(this);
    this.world.scatter.onObstacle = (o) => this.collision.add(o); // 野外植被載入時加進碰撞
    this.safeZone = new SafeZoneSystem(this);
    this.progression = new ProgressionSystem(this);
    this.questSystem = new QuestSystem(this);
    this.commissions = new CommissionSystem(this); // 公會委託
    this.guide = new GuideSystem(this); // 攻略目標（下一步去哪）
    this.dialogs = new DialogSystem(this);
    this.proficiency = new ProficiencySystem(this);
    this.skills = new SkillSystem(this); // 主動技能 R/T/F/G
    this.buffs = new BuffSystem(this);
    this.consumables = new ConsumableSystem(this);
    this.gathering = new GatheringSystem(this);
    this.crafting = new CraftingSystem(this);
    this.interaction = new InteractionSystem(this);
    this.explore = new ExplorationSystem(this); // 地圖迷霧（要在 SaveSystem 之前，讀檔時才接得上）
    this.shop = new ShopSystem(this);
    this.quality = new QualitySystem(this);
    this.settings = new SettingsSystem(this);
    this.saves = new SaveSystem(this);
    this.dayNight = new DayNightSystem(this);
    this.zones = new ZoneSystem(this);
    this.spawns = new SpawnSystem(this);
    this.waypoints = new WaypointSystem(this);
    this.tower = new TowerSystem(this);
    this.town = new TownSystem(this); // 黑鐵宮石碑、隱藏 NPC
    this.soundscape = new SoundscapeSystem(this); // 配樂與環境音
    this.townLife = new TownLifeSystem(this); // 長椅（坐下）、城門警衛

    // 小 BOSS 首殺：礦坑隧道的柵欄打開
    this.events.on('bossFirstKill', () => {
      this.world.tunnelGate.setOpen(true);
      this.effects.banner('樓層守衛 擊破！', 'victory', 2.6);
      this.audio.victory();
      this.effects.toast('礦坑隧道的柵欄打開了！穿過隧道就是礦工小鎮', '#ffe27a');
    });

    // 樓層頭目首殺：第一層攻略完成
    this.events.on('lordFirstKill', () => this.beginEnding('victory', 4));

    // 流程狀態
    this.state = 'title';
    this.menuTab = null; // 選單目前的分頁；null = 只顯示角色與分頁列表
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
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap; // 新版 three 已移除 PCFSoftShadowMap（會自動改用這個並警告）
    container.appendChild(this.renderer.domElement);
    this.canvas = this.renderer.domElement;
    this.scene = new THREE.Scene();
    applyPbrEnvironment(this.renderer, this.scene); // 半寫實外觀的環境反射（data/config.js › LOOK.pbr 關掉時不做事）
    // Three.js 相機；鏡頭控制器是 this.camera（CameraController）
    this.threeCamera = new THREE.PerspectiveCamera(60, 1, 0.1, 3200); // 遠山與高塔在很遠的地方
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
    this.explore.reset();
    this.commissions.reset();
    this.shop.stock = {};
    this.stats = { playTime: 0, kills: 0, parries: 0 };
    this.resetWorld();
    this.startBoot(true);
  }

  continueGame() {
    this.saves.load();
    this.resetWorld();
    this.saves.restoreLoot();
    this.startBoot(false);
  }

  /** 進入登入演出「登塔同步」（ui/screens/BootSequence.jsx），每次進遊戲都會播 */
  startBoot(isNew) {
    this.audio.ensure();
    this.input.clear();
    this.boot = { isNew, name: this.char.name, needName: isNew || !this.char.name };
    this.setState('boot');
    if (document.pointerLockElement) document.exitPointerLock();
  }

  /** 登入演出結束（由 BootSequence 呼叫）；name 是玩家輸入的名字 */
  finishBoot(name) {
    const isNew = this.boot?.isNew;
    if (name) this.char.name = name;
    this.boot = null;
    this.saves.save();
    this.enterPlay();
    if (isNew) {
      this.effects.banner('第一層 試煉之地', 'boss', 2);
      this.effects.toast('先和廣場中央祭壇旁的嚮導艾琳說話吧（靠近按 E）', '#ffe27a');
      this.effects.toast('西街有鐵匠鋪、餐廳和藥水鋪，可以鍛造、烹飪、調藥；按 M 看地圖', '#ffd27a');
    }
  }

  /** 選單 › 離開遊戲：存檔後回到標題畫面 */
  exitToTitle() {
    this.saves.save();
    this.dialogs.close();
    this.crafting.close();
    this.input.clear();
    if (document.pointerLockElement) document.exitPointerLock();
    this.setState('title');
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
    this.effects.toast(`你在${this.safeZone.zoneAt(this.player.pos)?.name || '城鎮'}醒了過來`, '#cfe3ff');
  }

  /**
   * 打開 Tab 選單。tab = null：只顯示左邊角色與右邊分頁列表（每次重開都不記上次的分頁）；
   * 快捷鍵直接打開某一頁：M 地圖、B 背包、V 裝備武器。
   */
  openMenu(tab = null) {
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
    this.skills.reset();
    this.buffs.clear(); // 料理、藥劑效果不保留
    this.player.reset(this.waypoints.respawnPoint(), this.char.potionsMax);
    this.progression.applyStats();
    this.player.hp = this.char.stats.hp;
    this.spawns.reset();
    for (const b of this.bosses) b.reset();
    this.world.tunnelGate.setOpen(!!this.char.flags.bossDefeated);
    this.waypoints.refresh();
    this.zones.reset();
    if (!keepLoot) this.loot.clear();
    this.effects.clear();
    this.input.clear();
    this.safeZone.reset();
    this.gathering.reset();
    this.consumables.cooldown = 0;
    this.camera.reset();
    this.camera.yaw = Math.PI; // 背對傳送石，看向城鎮
    this.tower.sync();
    this.world.scatter.warm(this.player.pos.x, this.player.pos.z);
    this.spawns.update(0, true);
  }

  /** 瞬間移動玩家（傳送石）：附近的植被與怪物立刻準備好 */
  movePlayerTo(pos) {
    const p = this.player;
    p.pos.set(...pos);
    p.vy = 0;
    p.onGround = true;
    p.vel.set(0, 0, 0);
    p.setState('idle');
    this.tower.sync(); // 塔內外的區域跟著位置走
    this.camera.reset(p.pos);
    this.world.scatter.warm(p.pos.x, p.pos.z);
    this.spawns.update(0, true);
    this.input.clear();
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
      this.effects.banner('樓層頭目 擊破！', 'victory', 2.6);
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
    this.quality.update();
    this.frame(Math.min(this.clock.getDelta(), 0.05));
  }

  /** 推進一幀（測試時可直接呼叫 game.frame(1/60)） */
  frame(realDt) {
    WORLD_TIME.value = performance.now() / 1000;
    if (this.state === 'playing' || this.state === 'ending') this.update(realDt);
    else this.effects.update(0, realDt);

    this.soundscape.update(realDt);
    this.camera.update(realDt);
    this.npcs.forEach((n) => n.update(realDt, this));
    this.enemies.forEach((e) => e.updateUI(this));
    this.npcs.forEach((n) => n.updateUI(this, this.questSystem.npcMark(n)));
    this.world.scatter.update(this.player.pos.x, this.player.pos.z);
    this.world.grass.update(performance.now() / 1000, this.player.pos);
    this.world.grass.mesh.visible = !this.player.area; // 塔內沒有草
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
    this.skills.update(dt);
    this.buffs.update(dt);
    this.consumables.update(dt);
    for (const e of this.enemies) e.update(dt, this);
    this.collision.update();
    this.loot.update(dt, realDt, this);
    this.effects.update(dt, realDt);
    this.updateBossRespawn(dt);
    this.dayNight.update(dt);
    this.zones.update(dt);
    this.waypoints.update(dt);
    this.town.update();
    this.townLife.update(dt);
    this.tower.update(dt);
    this.spawns.update(dt);
    this.explore.update(dt);

    if (this.state === 'playing') {
      this.safeZone.update();
      this.interaction.update();
      if (this.state !== 'playing') return; // 剛開啟對話或製作介面
      if (this.input.consume('Tab') || this.input.consume('KeyC') || this.input.consume('KeyI')) {
        this.openMenu();
        return;
      }
      for (const [key, tab] of MENU_KEYS) {
        if (this.input.consume(key)) {
          this.openMenu(tab);
          return;
        }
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
    for (const b of this.bosses) {
      if (b.alive) continue;
      b.deadTime += dt;
      const far = Math.hypot(this.player.pos.x - b.spawn.x, this.player.pos.z - b.spawn.z) > 40;
      if (b.deadTime > b.cfg.respawnTime && far) b.reset();
    }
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
    this.saves.dispose();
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
