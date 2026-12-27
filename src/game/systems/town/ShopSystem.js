import { MATERIALS, RARITY, rollItem } from '../../../data/items.js';
import { CONSUMABLES } from '../../../data/consumables.js';
import { SHOPS, RESTOCK, BUY_MULT, MATERIAL_BUY_MULT, CONSUMABLE_PRICE } from '../../../data/shops.js';
import { CURRENCY, MATERIAL_PRICE, MAP_INFO, itemPrice } from '../../../data/economy.js';
import { MAP_INFO_NAMES } from '../world/ExplorationSystem.js';

/**
 * 商店：賣地圖情報、補給、裝備，收購材料與裝備。每家店賣什麼在 data/shops.js。
 * NPC 的 service: 'shop' 會在對話多一個「交易」選項 → open() → game.state = 'shop'（ui/panels/ShopPanel.jsx）。
 */
export class ShopSystem {
  constructor(game) {
    this.game = game;
    this.npcName = '';
    this.tab = 'maps';
    this.shopId = 'info';
    this.stock = {}; // 店 id → { period, items }：裝備進貨
  }

  open(npc) {
    this.npcName = npc.name;
    this.shopId = npc.data.shop || 'info';
    this.tab = this.def.tabs[0];
    this.restock();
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

  get def() {
    return SHOPS[this.shopId];
  }

  /** 裝備每 RESTOCK 秒遊玩時間換一批 */
  restock() {
    const gear = this.def.gear;
    if (!gear) return;
    const period = Math.floor(this.game.stats.playTime / RESTOCK);
    if (this.stock[this.shopId]?.period === period) return;
    const level = Math.min(gear.level, this.char.level + 1);
    this.stock[this.shopId] = { period, items: Array.from({ length: gear.n }, () => rollItem(level, gear.minRarity)) };
  }

  goodPrice(id) {
    return CONSUMABLE_PRICE[id] || (MATERIAL_PRICE[id] || 1) * MATERIAL_BUY_MULT;
  }

  buyGood(id, n = 1) {
    if (!this.def.goods?.includes(id) || !this.pay(this.goodPrice(id) * n)) return this.done();
    if (CONSUMABLES[id]) this.char.addConsumable(id, n);
    else {
      this.char.addMaterial(id, n);
      this.game.events.emit('materialsChanged');
    }
    this.done(true);
  }

  buyItem(uid) {
    const st = this.stock[this.shopId];
    const item = st?.items.find((i) => i.uid === uid);
    if (!item) return this.done();
    if (this.char.bagFull) {
      this.game.effects.toast('背包已滿', '#ff8a7a');
      return this.done();
    }
    if (!this.pay(itemPrice(item) * BUY_MULT)) return this.done();
    st.items = st.items.filter((i) => i !== item);
    this.game.progression.giveItem(item);
    this.done(true);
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
      tabs: this.def.tabs,
      goods: (this.def.goods || []).map((id) => {
        const d = CONSUMABLES[id] || MATERIALS[id];
        return { id, name: d.name, color: d.color, desc: d.desc, price: this.goodPrice(id), have: (CONSUMABLES[id] ? c.consumables : c.materials)[id] || 0 };
      }),
      gear: (this.stock[this.shopId]?.items || []).map((it) => ({ item: it, price: itemPrice(it) * BUY_MULT })),
      equipment: { ...c.equipment },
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
