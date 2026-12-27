import { MATERIALS, ACC_KINDS } from '../../../data/items.js';
import { CONSUMABLES } from '../../../data/consumables.js';
import { ATTRIBUTES } from '../../../data/progression.js';

/**
 * 產生給 React 介面的快照（純資料，不含 Three.js 物件）。
 * 介面要顯示新資訊時，在這裡加欄位，再到 ui/ 讀取 hud.欄位。
 */
export function buildHudSnapshot(g) {
  const p = g.player;
  const b = g.boss;
  const c = g.char;
  const s = c.stats;

  const snap = {
    state: g.state,
    view: g.camera.mode, // 'first' / 'third'
    hasSave: g.saves.hasSave,
    col: c.col,
    boot: g.state === 'boot' ? g.boot : null,
    playerName: c.name,
    // 玩家
    hp: p.hp,
    maxHp: s.hp,
    stamina: p.stamina,
    maxStamina: s.stamina,
    level: c.level,
    exp: c.exp,
    expNext: c.expToNext,
    points: c.points,
    skills: g.skills.snapshot(),
    fps: g.settings.get('showFps') ? g.quality.fps : null,
    potions: p.potions,
    potionsMax: c.potionsMax,
    quickItem: c.quickItem ? { id: c.quickItem, name: CONSUMABLES[c.quickItem].name, kind: CONSUMABLES[c.quickItem].kind, color: CONSUMABLES[c.quickItem].color, n: c.consumables[c.quickItem] || 0 } : null,
    buffs: g.buffs.list(),
    work: g.gathering.snapshot(),
    // BOSS 血條（交戰中才顯示）
    boss:
      b.engaged && (b.alive || g.state !== 'playing')
        ? { name: b.name, level: b.level, hp: b.hp, maxHp: b.cfg.maxHp, phase2: b.phase2, staggered: b.isStaggered() }
        : null,
    // 小地圖、大地圖：static 是固定的地圖資料（同一個物件），其餘每次更新
    map: {
      static: g.mapData,
      fog: g.explore, // 迷霧（canvas＋version）
      fogVersion: g.explore.version,
      zone: g.zones.info?.name || '',
      x: p.pos.x,
      z: p.pos.z,
      yaw: g.camera.yaw,
      // 在城鎮或高塔某一層裡：小地圖只畫這一區
      area: p.area || g.safeZone.zoneAt(p.pos)?.id || null,
      waypoints: g.waypoints.stones.map((w) => [w.pos.x, w.pos.z, g.waypoints.isOpen(w.id), w.name]),
      enemies: g.fieldEnemies.filter((e) => e.alive).map((e) => [e.pos.x, e.pos.z]),
      boss: g.bosses.filter((x) => x.alive).map((x) => [x.pos.x, x.pos.z]),
      npcs: g.npcs.filter((n) => g.town.npcVisible(n)).map((n) => [n.pos.x, n.pos.z, g.questSystem.npcMark(n)]), // 隱藏 NPC 找到前不畫
    },
    // 任務與互動
    tracked: g.questSystem.tracked(),
    goal: g.guide.snapshot(), // 攻略目標
    interact: g.interaction.target && g.state === 'playing' ? g.interaction.target.text : null,
    // 統計
    kills: g.stats.kills,
    parries: g.stats.parries,
    playTime: g.stats.playTime,
  };

  if (g.state === 'menu') {
    snap.menu = {
      tab: g.menuTab,
      stats: { ...s },
      attrs: ATTRIBUTES.map((a) => ({ ...a, value: c.attrs[a.id] })),
      equipment: { ...c.equipment },
      inventory: [...c.inventory],
      materials: Object.entries(c.materials)
        .filter(([, n]) => n > 0)
        .map(([id, n]) => ({ id, n, ...MATERIALS[id] })),
      quests: g.questSystem.all(),
      consumables: g.consumables.list(),
      skills: g.proficiency.list(),
      accCounts: Object.fromEntries(Object.keys(ACC_KINDS).map((k) => [k, c.accCount(k)])),
    };
  }
  if (['title', 'paused', 'menu'].includes(g.state)) snap.settings = g.settings.snapshot();
  if (g.state === 'title') snap.saveInfo = g.saves.info();
  if (g.state === 'dead') snap.respawnTown = g.waypoints.respawnName();
  if (g.state === 'dialog') snap.dialog = g.dialogs.current;
  if (g.state === 'craft') snap.craft = g.crafting.snapshot();
  if (g.state === 'shop') snap.shop = g.shop.snapshot();
  if (g.state === 'board') snap.board = g.commissions.snapshot();
  if (g.state === 'stele') snap.stele = g.town.snapshot();
  return snap;
}
