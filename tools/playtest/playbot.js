/**
 * 自動試玩機器人：用「按鍵」實際操作遊戲，從新的冒險打到通關，檢查流程走得通、難度合理。
 * 用法（開發伺服器開著，在 /debug.html 的主控台或 Claude 的瀏覽器工具）：
 *   const { playthrough } = await import('/tools/playtest/playbot.js');
 *   await playthrough(__game);             // 回傳 { log, deaths, minutes… }
 *   await playthrough(__game, { skill: 0.4 }); // 反應比較差的玩家
 * 不畫畫面、時間快轉。會蓋掉「目前這個網址」的存檔，所以一定要在 debug.html 跑（存檔分開）。
 * 長距離移動預設用瞬移＋補上走路時間；walkRoute() 另外用尋路實際走一遍主要路線。
 */
import * as THREE from 'three';

const DT = 1 / 60;
const RUN = 8.2; // 跑步速度，估算移動時間用

export class Playbot {
  constructor(g, { skill = 0.65 } = {}) {
    if (!location.pathname.includes('debug')) throw new Error('請在 /debug.html 執行，才不會蓋掉正式存檔');
    this.g = g;
    this.skill = skill; // 看到攻擊時成功閃避的機率
    this.travel = 0; // 省略掉的走路秒數
    this.log = [];
    this.deaths = [];
    this.kills = 0;
    g.events.on('levelUp', () => this.note('升級'));
    g.events.on('enemyKilled', () => this.kills++);
    // 時間快轉：不畫畫面、不出聲
    cancelAnimationFrame(g.raf);
    this.render = g.post.render;
    g.post.render = () => {};
    this.debug = g.debugState; // 除錯版預設無敵，不關掉的話難度完全測不準
    if (this.debug) this.debug.god = false;
  }

  finish() {
    if (this.debug) this.debug.god = true;
    this.g.post.render = this.render;
    this.g.loop();
  }

  get maxHp() {
    return this.g.char.stats.hp;
  }

  get minutes() {
    return +((this.g.stats.playTime + this.travel) / 60).toFixed(1);
  }

  note(text) {
    const c = this.g.char;
    const s = c.stats;
    this.log.push(`${this.minutes} 分｜Lv ${c.level}｜HP ${Math.round(s.hp)} 攻 ${Math.round(s.atk)} 防 ${Math.round(s.def)}｜${c.col} col｜${text}`);
  }

  press(code) {
    this.g.input.pressed.set(code, performance.now());
  }

  hold(code, on) {
    if (on) this.g.input.keys.add(code);
    else this.g.input.keys.delete(code);
  }

  face(x, z) {
    const p = this.g.player.pos;
    this.g.camera.yaw = Math.atan2(-(x - p.x), -(z - p.z));
  }

  tick() {
    this.onTick?.();
    this.g.frame(DT);
  }

  wait(sec) {
    for (let t = 0; t < sec; t += DT) this.tick();
  }

  teleport(x, z) {
    const p = this.g.player.pos;
    const far = z > 5000 !== p.z > 5000; // 高塔內部放在很遠的座標，不算走路
    if (!far) this.travel += Math.hypot(p.x - x, p.z - z) / RUN;
    this.g.movePlayerTo([x, this.g.collision.groundAt(x, z, 60), z]);
  }

  /** 換上比較好的裝備、把點數配掉 */
  upkeep() {
    const { g } = this;
    const c = g.char;
    const score = (it) => (it ? Object.entries(it.stats).reduce((s, [k, v]) => s + v * ({ atk: 3, def: 1.5, hp: 0.3, stamina: 0.2 }[k] ?? 40), 0) : 0);
    for (const it of [...c.inventory]) {
      if (it.slot === 'accessory') {
        const free = !c.equipment.acc1 || !c.equipment.acc2 || !c.equipment.acc3;
        if (free) g.progression.equip(it.uid);
      } else if (score(it) > score(c.equipment[it.slot])) g.progression.equip(it.uid);
    }
    let i = 0;
    while (c.points > 0 && i < 200) g.progression.allocate(['str', 'vit', 'str', 'agi'][i++ % 4]) || g.progression.allocate(Object.keys(c.attrs)[i % Object.keys(c.attrs).length]);
    // 背包快滿就賣掉
    if (c.inventory.length > 16) for (const it of c.inventory.filter((x) => !x.unique).slice(0, 14)) g.shop.sellItem(it.uid);
  }

  /** 打一隻怪；回傳 'win' | 'dead' | 'timeout' */
  fight(e, limit = 120) {
    const { g } = this;
    const p = g.player;
    let react = null; // 這一次攻擊決定怎麼應付
    const t0 = g.time;
    let stuck = 0;
    let side = 1;
    while (e.alive && !p.dead && g.time - t0 < limit) {
      const dx = e.pos.x - p.pos.x;
      const dz = e.pos.z - p.pos.z;
      const d = Math.hypot(dx, dz);
      this.face(e.pos.x, e.pos.z);
      const reach = 1.5 + e.radius * 0.6;
      this.hold('KeyW', d > reach);
      this.hold('ShiftLeft', d > 10);
      const before = p.pos.clone();
      const winding = e.state === 'windup' || (e.state === 'attack' && e.stateTime < 2);
      if (winding && !react) react = Math.random() < this.skill ? 'dodge' : 'none';
      if (!winding) react = null;
      this.hold('KeyS', false);
      this.hold('KeyA', false);
      if (winding && react === 'dodge') {
        const wind = e.isBoss ? e.cfg.attacks[e.atk?.type]?.windup * (e.phase2 ? e.cfg.phase2.windupMult : 1) : e.cfg.attack.windup;
        const flash = e.stateTime > wind - 0.1;
        if (flash && p.stamina > 25) {
          this.hold('KeyW', false);
          this.hold('KeyA', true);
          this.press('ShiftLeft');
          react = 'done';
        }
      } else if (d <= reach + 0.9) {
        if (p.hp < this.maxHp * 0.4 && p.potions > 0) this.press('KeyQ');
        else {
          for (const k of ['KeyG', 'KeyR', 'KeyT']) this.press(k);
          this.press('Mouse0');
        }
      }
      if (p.hp < this.maxHp * 0.35 && p.potions > 0 && d > 4) this.press('KeyQ');
      this.tick();
      if (g.state === 'ending' || g.state !== 'playing') break;
      if (d > reach && p.pos.distanceTo(before) < 0.01) {
        if (++stuck > 40) {
          // 卡住：往旁邊繞
          this.g.camera.yaw += side * 1.4;
          this.hold('KeyW', true);
          for (let i = 0; i < 40; i++) this.tick();
          side = -side;
          stuck = 0;
        }
      } else stuck = 0;
    }
    for (const k of ['KeyW', 'KeyA', 'KeyS', 'ShiftLeft']) this.hold(k, false);
    return p.dead ? 'dead' : e.alive ? 'timeout' : 'win';
  }

  /** 死掉：等演出結束、按「醒來」 */
  revive(why) {
    this.deaths.push(`${this.minutes} 分 Lv ${this.g.char.level}：${why}`);
    for (let i = 0; i < 400 && this.g.state === 'ending'; i++) this.tick();
    if (this.g.state !== 'dead') throw new Error('死亡後沒有進到死亡畫面：' + this.g.state);
    this.g.respawn();
  }

  /** 在野外打 types 的怪，直到 done() */
  hunt(types, done, limitMin = 40) {
    const { g } = this;
    const start = this.minutes;
    const used = new Set();
    while (!done()) {
      if (this.minutes - start > limitMin) return this.note(`⚠ 打 ${types} 超過 ${limitMin} 分鐘還沒達成`);
      const p = g.player.pos;
      const dist = (gr) => Math.hypot(gr.def.x - p.x, gr.def.z - p.z);
      let groups = g.spawns.groups.filter((gr) => types.includes(gr.def.type) && !used.has(gr));
      if (!groups.length) {
        used.clear();
        groups = g.spawns.groups.filter((gr) => types.includes(gr.def.type));
      }
      const gr = groups.sort((a, b) => dist(a) - dist(b))[0];
      used.add(gr);
      // 找一個站得住的起點（隧道、塔裡通道很窄）
      const spot = [[14, 6], [-12, 8], [7, 0], [-7, 0], [0, 7], [0, -7], [4, 0], [-4, 0], [0, 4], [0, -4]].find(([a, b]) => this.walkable(gr.def.x + a, gr.def.z + b)) || [0, 0];
      this.teleport(gr.def.x + spot[0], gr.def.z + spot[1]);
      for (const e of gr.list || []) {
        if (!e.alive || done()) continue;
        const r = this.fight(e, 60);
        if (r === 'timeout') this.timeouts = (this.timeouts || 0) + 1;
        if (r === 'dead') {
          this.revive(e.name || e.cfg.name);
          break;
        }
        this.collect();
        this.upkeep();
      }
      // 血少就回城補（休息會重置怪物，和真的玩家一樣）
      if (g.player.hp < this.maxHp * 0.35 && g.player.potions === 0) this.rest();
    }
  }

  rest() {
    const w = this.g.waypoints.respawnPoint();
    this.teleport(w[0], w[2]);
    this.g.player.hp = this.maxHp;
    this.g.player.potions = this.g.char.potionsMax;
    this.travel += 10;
  }

  collect() {
    const { g } = this;
    for (const l of g.loot.serialize()) {
      if (Math.hypot(l.x - g.player.pos.x, l.z - g.player.pos.z) > 12) continue;
      this.walk([[l.x, l.z]], 4, 0.8);
      this.press('KeyE');
      this.wait(0.1);
    }
  }

  /** 沿著點走過去；走不動就停。回傳是否走到 */
  walk(points, limit = 30, near = 1.2, run = true) {
    const { g } = this;
    const p = g.player.pos;
    for (const [x, z] of points) {
      let t = 0;
      while (Math.hypot(p.x - x, p.z - z) > near) {
        this.face(x, z);
        this.hold('KeyW', true);
        this.hold('ShiftLeft', run);
        this.tick();
        if ((t += DT) > limit || g.state !== 'playing') {
          this.hold('KeyW', false);
          this.hold('ShiftLeft', false);
          return false;
        }
      }
    }
    this.hold('KeyW', false);
    this.hold('ShiftLeft', false);
    return true;
  }

  // ---------- 尋路（檢查主要路線走得通） ----------
  walkable(x, z) {
    const c = { blocked: (a, b) => this.g.collision.near(a, b).some((o) => !o.step && !o.off && this.hit(o, a, b)) };
    if (c.blocked(x, z) || c.blocked(x + 0.45, z) || c.blocked(x - 0.45, z) || c.blocked(x, z + 0.45) || c.blocked(x, z - 0.45)) return false;
    const body = { pos: new THREE.Vector3(x, 0, z), radius: 0.45 };
    for (const f of this.g.world.constraints) f(body);
    return Math.hypot(body.pos.x - x, body.pos.z - z) < 0.05;
  }

  /** 台階（step）走得上去，不算障礙 */
  hit(o, x, z) {
    if (o.ax === undefined) return Math.hypot(x - o.x, z - o.z) < o.r;
    const one = { near: () => [o] };
    return this.g.collision.blocked.call(one, x, z);
  }

  path(from, to, cell = 1) {
    const key = (i, j) => i * 100003 + j;
    const start = [Math.round(from[0] / cell), Math.round(from[1] / cell)];
    const goal = [Math.round(to[0] / cell), Math.round(to[1] / cell)];
    const h = (i, j) => Math.hypot(i - goal[0], j - goal[1]) * 1.4; // 稍微貪心，快很多
    const heap = [[h(...start), 0, start[0], start[1], null]];
    const push = (n) => {
      let i = heap.push(n) - 1;
      while (i && heap[(i - 1) >> 1][0] > heap[i][0]) [heap[i], heap[(i - 1) >> 1], i] = [heap[(i - 1) >> 1], heap[i], (i - 1) >> 1];
    };
    const pop = () => {
      const top = heap[0];
      const last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        for (let i = 0; ; ) {
          let c = i * 2 + 1;
          if (c >= heap.length) break;
          if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
          if (heap[i][0] <= heap[c][0]) break;
          [heap[i], heap[c]] = [heap[c], heap[i]];
          i = c;
        }
      }
      return top;
    };
    const seen = new Set();
    let n = 0;
    while (heap.length && n++ < 900000) {
      const node = pop();
      const [, cost, i, j] = node;
      if (seen.has(key(i, j))) continue;
      seen.add(key(i, j));
      if (Math.hypot(i - goal[0], j - goal[1]) < 2.5 / cell) {
        const out = [];
        for (let q = node; q; q = q[4]) out.push([q[2] * cell, q[3] * cell]);
        return out.reverse();
      }
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const a = i + di;
        const b = j + dj;
        if (seen.has(key(a, b)) || !this.walkable(a * cell, b * cell) || !this.walkable((a - di / 2) * cell, (b - dj / 2) * cell)) continue; // 中點也要通，才不會穿過薄牆
        push([cost + Math.hypot(di, dj) + h(a, b), cost + Math.hypot(di, dj), a, b, node]);
      }
    }
    return null;
  }

  /** 用按鍵實際走到 to；怪物不會攻擊（只測路） */
  walkRoute(name, to, retry = 4) {
    const { g } = this;
    const p = g.player.pos;
    const pts = this.path([p.x, p.z], to);
    if (!pts) return this.note(`✘ ${name}：找不到路`);
    const t0 = g.stats.playTime;
    const keepHp = (() => (g.player.hp = this.maxHp));
    let ok = true;
    for (let i = 1; ok && i < pts.length; i++) {
      keepHp();
      ok = this.walk([pts[i]], 4, 1) || this.walk([pts[i]], 6, 0.6, false);
    }
    if (!ok && retry > 0) return this.walkRoute(name, to, retry - 1); // 在節點旁繞圈或擦到樹：從現在的位置重新找路
    this.note(`${ok ? '✔' : '✘'} ${name}：${ok ? `走了 ${Math.round(g.stats.playTime - t0)} 秒` : `卡在 (${p.x.toFixed(0)}, ${p.z.toFixed(0)}) 狀態 ${g.state}`}`);
    return ok;
  }
}

/** 塔內：沿著走道中線（caps 的端點）找路，從入口走到出口 */
Playbot.prototype.walkMaze = function walkMaze(f) {
  const { g } = this;
  const ends = new Map(); // 走道端點與折點
  const at = (x, z) => {
    const k = `${x.toFixed(1)},${z.toFixed(1)}`;
    if (!ends.has(k)) ends.set(k, { x, z });
    return ends.get(k);
  };
  const link = new Map();
  for (const c of f.caps) {
    const [a, b] = [at(c.ax, c.az), at(c.bx, c.bz)];
    for (const [m, n] of [[a, b], [b, a]]) link.set(m, [...(link.get(m) || []), n]);
  }
  const near = ([x, z]) => [...ends.values()].reduce((a, n) => (Math.hypot(n.x - x, n.z - z) < Math.hypot(a.x - x, a.z - z) ? n : a));
  const start = near(f.entry);
  const goal = near(f.exit);
  const from = new Map([[start, null]]);
  for (const n of from.keys()) for (const m of link.get(n)) if (!from.has(m)) from.set(m, n);
  if (!from.has(goal)) return this.note(`✘ 高塔 ${f.floor} 樓：迷宮不連通`);
  const pts = [];
  for (let n = goal; n; n = from.get(n)) pts.unshift([n.x, n.z]);
  const t0 = g.stats.playTime;
  const ok = this.walk([...pts, f.exit], 20, 1.5);
  const p = g.player.pos;
  this.note(`${ok ? '✔' : '✘'} 高塔 ${f.floor} 樓：入口 → 出口：${ok ? `走了 ${Math.round(g.stats.playTime - t0)} 秒` : `卡在 (${p.x.toFixed(0)}, ${p.z.toFixed(0)})`}`);
  return ok;
};

/** 走一遍主要路線（隧道、鎮、塔、塔內三層） */
export async function routes(g) {
  const bot = new Playbot(g);
  g.newGame();
  g.finishBoot('走路測試');
  g.spawns.reset();
  g.spawns.update = () => {}; // 只測路，不要怪物（測完要重新整理頁面）
  for (const b of g.bosses) b.update = () => {};
  g.char.level = 20;
  g.char.recalc();
  g.char.flags.bossDefeated = true;
  g.world.tunnelGate.setOpen(true);
    const { BOSS_PLAZA, MINE_TOWN, TOWER_TOWN } = await import('/src/data/worldMap.js');
  const L = g.tower.layout;
  const npc = (id) => g.npcs.find((n) => n.id === id).pos;
  const T = (id) => [npc(id).x, npc(id).z];
  for (const [name, to] of [
    ['廣場 → 公會', T('guild')], ['公會 → 鐵匠鋪', T('smith')], ['鐵匠鋪 → 情報商', T('merchant')], ['情報商 → 旅館', T('innkeeper')], ['旅館 → 藥劑師', T('alchemist')],
    ['起始之鎮 → 苔岩廣場', [BOSS_PLAZA.x, BOSS_PLAZA.z]],
    ['苔岩廣場 → 礦工小鎮（隧道）', [MINE_TOWN.x, MINE_TOWN.z]],
    ['礦工小鎮 → 補給商', T('mine_trader')],
    ['礦工小鎮 → 塔下小鎮', [TOWER_TOWN.x, TOWER_TOWN.z]],
    ['塔下小鎮 → 裝備商', T('tower_trader')],
    ['裝備商 → 高塔門口', L.door],
  ]) if (!bot.walkRoute(name, to)) {
    bot.teleport(...to);
  }
  for (const f of L.floors) {
    g.tower.go(g.tower.portals.find((p) => p.id === (f.floor === 1 ? 'door' : `up${f.floor - 2}`)));
    bot.walkMaze(f);
  }
  bot.finish();
  return bot.log;
}

/** 完整流程：新的冒險 → 主線 → 隧道 → 高地 → 高塔 → 領主 → 通關 → 讀檔 */
export async function playthrough(g, opts) {
  const bot = new Playbot(g, opts);
  const npc = (id) => g.npcs.find((n) => n.id === id);
  const talk = (id, ...kinds) => {
    const n = npc(id);
    bot.teleport(n.pos.x + 1.5, n.pos.z + 1.5);
    bot.face(n.pos.x, n.pos.z);
    g.dialogs.open(n);
    for (const k of kinds) {
      const opt = g.dialogs.current?.options.find((o) => o.kind === k);
      if (!opt) {
        bot.note(`⚠ ${id} 沒有「${k}」選項`);
        break;
      }
      g.dialogs.action(opt);
    }
    if (g.state !== 'playing') g.resume();
  };
  const buyGear = (id) => {
    g.shop.open(npc(id));
    for (const { item, price } of g.shop.snapshot().gear.sort((a, b) => b.price - a.price)) {
      const cur = g.char.equipment[item.slot];
      if (item.slot !== 'accessory' && price < g.char.col * 0.6 && (!cur || cur.level < item.level)) g.shop.buyItem(item.uid);
    }
    g.resume();
    bot.upkeep();
  };
  const { BOSS_PLAZA, MINE_TOWN, TOWER_TOWN } = await import('/src/data/worldMap.js');

  g.newGame();
  g.finishBoot('機器人');
  bot.note(`開始；目標：${g.guide.current().text}`);
  talk('guide', 'offer', 'accept');
  talk('alchemist', 'offer', 'accept');
  bot.hunt(['boar'], () => g.questLog.status('main1') === 'ready');
  bot.note(`野豬打完；目標：${g.guide.current().text}`);
  talk('guide', 'turnin');
  if (g.questLog.status('main1') !== 'completed') bot.note('⚠ main1 沒有交成功');
  talk('guide', 'offer', 'accept');

  const jobs = () => {
    g.commissions.open();
    for (const c of [...g.commissions.active]) g.commissions.turnIn(c.key);
    while (g.commissions.active.length < 3 && g.commissions.offers.some((o) => g.commissions.tpl(o).kind === 'kill')) {
      const before = g.commissions.active.length;
      g.commissions.accept(g.commissions.offers.find((o) => g.commissions.tpl(o).kind === 'kill').key);
      if (g.commissions.active.length === before) break;
    }
    g.resume();
  };
  jobs();
  bot.hunt(['boar', 'wolf', 'rockboar'], () => g.char.level >= 5);
  jobs();
  buyGear('smith');
  bot.rest();
  bot.note(`準備打守衛；目標：${g.guide.current().text}`);

  const bossTry = (b, x, z, max = 8) => {
    for (let i = 1; i <= max; i++) {
      bot.teleport(x, z);
      const t0 = g.stats.playTime;
      const pots = g.player.potions;
      let low = 1;
      const watch = (() => (low = Math.min(low, g.player.hp / bot.maxHp)));
      bot.onTick = watch;
      const r = bot.fight(b, 420);
      bot.onTick = null;
      if (r === 'win') return bot.note(`✔ 打倒 ${b.cfg.name || b.name}：第 ${i} 次、${Math.round(g.stats.playTime - t0)} 秒、最低血量 ${Math.round(low * 100)}%、藥水用 ${pots - g.player.potions}`);
      if (r === 'dead') {
        bot.note(`✘ 敗給 ${b.name}（剩 ${Math.round((b.hp / b.cfg.maxHp) * 100)}%）`);
        bot.revive(b.name);
        bot.upkeep();
      } else bot.note(`⚠ ${b.name} 打了 420 秒沒結果 狀態 ${b.state}`);
    }
    bot.note(`⚠ ${b.name} 試了 ${max} 次都沒過`);
  };
  bossTry(g.boss, BOSS_PLAZA.x + 6, BOSS_PLAZA.z + 14);
  bot.wait(4);
  talk('guide', 'turnin');
  bot.hunt(['kobold_miner'], () => g.char.level >= 7);
  bot.teleport(MINE_TOWN.x, MINE_TOWN.z);
  bot.wait(1);
  const ways = (id) => {
    const s = g.waypoints.stones.find((w) => w.id === id);
    if (s && !g.waypoints.isOpen(id)) {
      bot.teleport(s.pos.x + 1.5, s.pos.z);
      bot.face(s.pos.x, s.pos.z);
      bot.wait(0.3);
      bot.press('KeyE');
      bot.wait(0.2);
      if (g.state !== 'playing') g.resume();
    }
    bot.note(`傳送石 ${id}：${g.waypoints.isOpen(id) ? '開通' : '⚠ 沒開通'}；目標：${g.guide.current().text}`);
  };
  ways('mine');
  buyGear('mine_trader');
  jobs();
  bot.hunt(['greywolf', 'kobold_scout'], () => g.char.level >= 10, 60);
  jobs();
  bot.teleport(TOWER_TOWN.x, TOWER_TOWN.z);
  ways('tower');
  buyGear('tower_trader');
  bot.hunt(['kobold_warrior'], () => g.char.level >= 11, 60);
  bot.rest();
  bot.note(`準備挑戰領主；目標：${g.guide.current().text}`);
  const lord = g.bosses.find((b) => b !== g.boss);
  bossTry(lord, g.tower.layout.throne.entry[0], g.tower.layout.throne.entry[1]);
  for (let i = 0; i < 600 && g.state === 'ending'; i++) bot.tick();
  bot.note(`結束狀態：${g.state}；目標：${g.guide.current().text}`);
  if (g.state === 'victory') g.resume();

  // 存檔 → 標題 → 讀檔，進度要一樣
  const snap = () => JSON.stringify([g.char.serialize(), g.questLog.serialize(), g.commissions.serialize(), g.loot.serialize().length]);
  const a = snap();
  g.exitToTitle();
  g.continueGame();
  g.finishBoot();
  bot.note(snap() === a ? '✔ 存檔讀檔一致' : '⚠ 讀檔後資料不同');
  g.char.level && bot.note(`公會貢獻 ${g.commissions.points}、完成 ${g.commissions.done} 張、${g.commissions.snapshot().rank}；等級 ${g.char.level}；擊倒 ${bot.kills}、打不到 ${bot.timeouts || 0}`);
  bot.finish();
  return { log: bot.log, deaths: bot.deaths, minutes: bot.minutes };
}
