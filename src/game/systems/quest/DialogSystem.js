import { QUESTS } from '../../../data/quests.js';

/**
 * NPC 對話：產生選項、處理選擇。（偵測附近 NPC 與按 E 在 InteractionSystem）
 * 任務相關的實際動作交給 QuestSystem。
 *
 * 對話資料格式（給 UI 的 Dialog 元件）：
 *   { npcId, name, text, quest?: {name,type,objective,rewards}, options: [{ kind, label, questId?, highlight? }] }
 * 選項 kind：offer / accept / back / turnin / progress / heal / inn / shop / board / close
 */
export class DialogSystem {
  constructor(game) {
    this.game = game;
    this.current = null; // 目前顯示的對話
  }

  open(npc) {
    this.current = this.build(npc);
    this.game.openOverlay('dialog');
  }

  close() {
    this.current = null;
  }

  /** 產生 NPC 的主選單 */
  build(npc, text) {
    const quests = this.game.questLog;
    const options = [];
    for (const id of npc.data.quests) {
      const q = QUESTS[id];
      const st = quests.status(id);
      const tag = q.type === 'main' ? '主線' : '支線';
      if (st === 'ready') options.push({ kind: 'turnin', questId: id, label: `回報任務：${q.name}`, highlight: true });
      else if (st === 'available') options.push({ kind: 'offer', questId: id, label: `【${tag}】${q.name}`, highlight: true });
      else if (st === 'active') options.push({ kind: 'progress', questId: id, label: `進行中：${q.name}` });
    }
    if (npc.data.service === 'shop') options.push({ kind: 'shop', label: '交易', highlight: true });
    if (npc.data.service === 'board') options.push({ kind: 'board', label: '查看委託板', highlight: true });
    if (npc.data.service === 'heal') options.push({ kind: 'heal', label: '休息（回滿生命、補滿藥水）' });
    if (npc.data.service === 'inn') options.push({ kind: 'inn', label: '住宿休息（回滿生命、補滿藥水、存檔）', highlight: true });
    options.push({ kind: 'close', label: '離開' });
    return { npcId: npc.id, name: npc.name, text: text || npc.data.greeting, options };
  }

  /** UI 點選選項時呼叫 */
  action(opt) {
    const g = this.game;
    if (this.current?.handler) return this.current.handler(opt); // 非 NPC 的選單（例如傳送石）
    const npc = g.npcs.find((n) => n.id === this.current?.npcId);
    if (!npc || opt.kind === 'close') return g.resume();
    const q = opt.questId ? QUESTS[opt.questId] : null;

    switch (opt.kind) {
      case 'back':
        this.current = this.build(npc);
        break;
      case 'offer':
        this.current = {
          npcId: npc.id,
          name: npc.name,
          text: q.desc,
          quest: { name: q.name, type: q.type, objective: `${q.objective.label} ×${q.objective.count}`, rewards: g.questSystem.describeReward(q.reward) },
          options: [
            { kind: 'accept', questId: q.id, label: '接受任務', highlight: true },
            { kind: 'back', label: '先不要' },
          ],
        };
        break;
      case 'accept':
        g.questSystem.accept(q.id);
        this.current = this.build(npc, '拜託你了，路上小心。');
        break;
      case 'progress':
        this.current = this.build(npc, `「${q.name}」還沒完成喔。目前進度：${q.objective.label} ${g.questLog.progress(q.id)} / ${q.objective.count}`);
        break;
      case 'turnin':
        g.questSystem.turnIn(q.id);
        this.current = this.build(npc, q.completeText);
        break;
      case 'shop':
        return g.shop.open(npc);
      case 'board':
        return g.commissions.open();
      case 'heal':
        g.player.hp = g.char.stats.hp;
        g.player.stamina = g.char.stats.stamina;
        g.player.potions = g.char.potionsMax;
        g.audio.heal();
        this.current = this.build(npc, '好好休息了一下。生命與藥水都補滿了。');
        break;
      case 'inn':
        g.player.hp = g.char.stats.hp;
        g.player.stamina = g.char.stats.stamina;
        g.player.potions = g.char.potionsMax;
        g.audio.heal();
        g.saves.save();
        g.effects.toast('已存檔', '#7fd8ff');
        this.current = this.build(npc, '睡得還好嗎？生命與藥水都補滿了，冒險紀錄也幫你記好了。');
        break;
    }
    g.emitHud();
  }
}
