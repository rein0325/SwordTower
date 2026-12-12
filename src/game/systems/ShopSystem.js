import { MATERIALS, RARITY } from '../../data/items.js';
import { CURRENCY, MATERIAL_PRICE, MAP_INFO, itemPrice } from '../../data/economy.js';
import { MAP_INFO_NAMES } from './ExplorationSystem.js';

/**
 * 商店（情報商）：賣地圖情報、收購材料與裝備。
 * NPC 的 service: 'shop' 會在對話多一個「交易」選項 → open() → game.state = 'shop'（ui/ShopPanel.jsx）。
 */
export class ShopSystem {
  constructor(game) {
    this.game = game;
    this.npcName = '';
    this.tab = 'maps';
  }

  open(npc) {
    this.npcName = npc.name;
    this.game.dialogs.close();
    this.game.openOverlay('shop');
  }

  setTab(tab) {
    this.tab = tab;
    this.game.emitHud();
  }

  get char() {
    return this.game.char;
  }

  pay(n) {
    if (this.char.col < n) {
      this.game.effects.toast(`${CURRENCY} 不夠`, '#ff8a7a');
      return false;
    }
    this.char.col -= n;
    return true;
  }

  buyMapInfo(id) {
    const info = MAP_INFO.find((m) => m.id === id);
    const ex = this.game.explore;
    if (!info || ex.bought.has(id) || !this.pay(info.price)) return this.done();
    ex.buyInfo(id);
    this.game.effects.toast(`取得地圖情報：${MAP_INFO_NAMES[id]}`, '#7fd8ff');
    this.game.audio.heal();
    this.done(true);
  }

  sellMaterial(id, n = 1) {
    const have = this.char.materials[id] || 0;
    n = Math.min(n, have);
    if (n <= 0 || !this.char.useMaterial(id, n)) return this.done();
    this.game.progression.addCol(n * (MATERIAL_PRICE[id] || 1), true);
    this.game.events.emit('materialsChanged');
    this.done(true);
  }

  sellItem(uid) {
    const item = this.char.inventory.find((i) => i.uid === uid);
    if (!item || RARITY[item.rarity]?.rainbow) return this.done(); // 神話武器不能賣
    this.char.discard(uid);
    this.game.progression.addCol(itemPrice(item), true);
    this.done(true);
  }

  done(changed = false) {
    if (changed) {
      this.game.audio.blockUp();
      this.game.events.emit('progress');
    }
    this.game.emitHud();
  }

  snapshot() {
    const c = this.char;
    const ex = this.game.explore;
    return {
      npcName: this.npcName,
      tab: this.tab,
      col: c.col,
      maps: MAP_INFO.map((m) => ({
        id: m.id,
        name: MAP_INFO_NAMES[m.id],
        price: m.price,
        bought: ex.bought.has(m.id),
        explored: Math.round(ex.zoneProgress(m.zones) * 100),
      })),
      materials: Object.entries(c.materials)
        .filter(([, n]) => n > 0)
        .map(([id, n]) => ({ id, n, name: MATERIALS[id].name, color: MATERIALS[id].color, price: MATERIAL_PRICE[id] || 1 })),
      items: c.inventory.map((it) => ({ item: it, price: itemPrice(it), locked: !!RARITY[it.rarity]?.rainbow })),
    };
  }
}
