import { CURRENCY } from '../../../data/economy.js';
import { QUESTS, NPCS } from '../../../data/quests.js';
import { RARITY, makeUnique } from '../../../data/items.js';
import { CONSUMABLES } from '../../../data/consumables.js';

const npcName = (id) => NPCS.find((n) => n.id === id)?.name;

/**
 * 任務流程：擊殺／收集進度、接受、回報與發放獎勵、NPC 頭上標記。
 * 任務狀態資料存在 game.questLog（model/QuestLog.js）。
 */
export class QuestSystem {
  constructor(game) {
    this.game = game;
    // 必須在 ProgressionSystem 之後註冊，材料先入袋，收集任務才會算到
    game.events.on('enemyKilled', (e) => this.onEnemyKilled(e));
    // 採集、製作、分解讓材料數量改變 → 更新收集任務
    game.events.on('materialsChanged', () => {
      for (const q of this.log.refreshCollect(this.game.char)) this.readyToast(q);
    });
  }

  get log() {
    return this.game.questLog;
  }

  onEnemyKilled(e) {
    for (const q of this.log.onKill(e.typeId)) this.readyToast(q);
    for (const q of this.log.refreshCollect(this.game.char)) this.readyToast(q);
  }

  readyToast(q) {
    this.game.effects.toast(`任務目標達成：${q.name}（回報給 ${npcName(q.giver)}）`, '#ffe27a');
    this.game.audio.heal();
  }

  accept(id) {
    const q = QUESTS[id];
    if (!this.log.accept(id, this.game.char)) return false;
    this.game.effects.toast(`接受任務：${q.name}`, '#ffe27a');
    this.game.events.emit('progress');
    return true;
  }

  /** 回報任務並發放獎勵 */
  turnIn(id) {
    const g = this.game;
    const q = QUESTS[id];
    const o = q.objective;
    if (q.consume && o.kind === 'collect' && !g.char.useMaterial(o.target, o.count)) return false;
    if (!this.log.complete(id)) return false;

    const r = q.reward;
    if (r.item) g.progression.giveItem(makeUnique(r.item));
    if (r.potionsMax) {
      g.char.potionsMax += r.potionsMax;
      g.player.potions = g.char.potionsMax;
    }
    for (const [cid, n] of Object.entries(r.consumables || {})) {
      g.char.addConsumable(cid, n);
    }
    if (r.col) g.progression.addCol(r.col);
    if (r.exp) g.progression.gainExp(r.exp);
    g.effects.toast(`完成任務：${q.name}`, '#ffe27a');
    this.log.refreshCollect(g.char);
    g.events.emit('progress');
    return true;
  }

  /** 獎勵的文字描述（對話框用） */
  describeReward(r) {
    const out = [];
    if (r.exp) out.push(`經驗值 ${r.exp}`);
    if (r.col) out.push(`${r.col} ${CURRENCY}`);
    if (r.item) {
      const it = makeUnique(r.item);
      out.push(`【${RARITY[it.rarity].name}】${it.name}`);
    }
    if (r.potionsMax) out.push(`藥水上限 +${r.potionsMax}`);
    for (const [cid, n] of Object.entries(r.consumables || {})) out.push(`${CONSUMABLES[cid].name} ×${n}`);
    return out;
  }

  /** NPC 頭上的標記：'?' 可回報、'!' 有新任務、'' 無 */
  npcMark(npc) {
    let mark = '';
    for (const id of npc.data.quests) {
      const st = this.log.status(id);
      if (st === 'ready') return '?';
      if (st === 'available') mark = '!';
    }
    return mark;
  }

  /** HUD 任務追蹤 */
  tracked() {
    return [...this.log.tracked().map((t) => ({ ...t, giverName: npcName(t.giver) })), ...this.game.commissions.tracked()];
  }

  /** 任務清單（選單用） */
  all() {
    return this.log.all().map((q) => ({ ...q, giverName: npcName(q.giver) }));
  }
}
