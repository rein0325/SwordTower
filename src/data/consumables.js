// 消耗品：料理（烹飪）與藥劑（製藥）
// heal：固定回復；healPct：回復生命上限的比例
// buff：持續效果。同一個 buff.id 只能存在一個，再次使用會刷新時間。
//   stats：直接加到能力值（同 STATS 的 key）；atkPct：攻擊力百分比
//   regen：每秒回復生命；staminaRegen：耐力回復速度加成

export const CONSUMABLES = {
  grilled_fish: {
    name: '烤河魚',
    kind: 'food',
    color: '#ffb36b',
    desc: '回復 40 生命，之後 60 秒內每秒回復 2 生命。',
    heal: 40,
    buff: { id: 'food', name: '飽足', duration: 60, regen: 2 },
  },
  berry_pie: {
    name: '野莓派',
    kind: 'food',
    color: '#ff7fa8',
    desc: '90 秒內耐力回復速度 +40%。',
    buff: { id: 'food', name: '元氣', duration: 90, staminaRegen: 0.4 },
  },
  fish_soup: {
    name: '銀鱗魚湯',
    kind: 'food',
    color: '#9fe0ff',
    desc: '回復 30 生命，120 秒內攻擊力 +15%。',
    heal: 30,
    buff: { id: 'food', name: '力量湧現', duration: 120, atkPct: 0.15 },
  },
  hi_potion: {
    name: '強效回復藥',
    kind: 'potion',
    color: '#7dffa0',
    desc: '立即回復 50% 生命。',
    healPct: 0.5,
  },
  iron_tonic: {
    name: '鐵壁藥劑',
    kind: 'potion',
    color: '#d8c39a',
    desc: '120 秒內防禦力 +12。',
    buff: { id: 'tonic', name: '鐵壁', duration: 120, stats: { def: 12 } },
  },
  moon_elixir: {
    name: '月光藥劑',
    kind: 'potion',
    color: '#c9b8ff',
    desc: '120 秒內暴擊率 +10%、暴擊傷害 +20%。',
    buff: { id: 'tonic', name: '月光', duration: 120, stats: { crit: 0.1, critDmg: 0.2 } },
  },
};

export const CONSUMABLE_USE_COOLDOWN = 1; // 快捷鍵使用的冷卻秒數
