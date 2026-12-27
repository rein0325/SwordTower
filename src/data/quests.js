// 任務與 NPC 資料
import { START_TOWN, MINE_TOWN, towerTownAt } from './worldMap.js';

const town = (dx, dz) => [START_TOWN.x + dx, 0, START_TOWN.z + dz]; // 起始之鎮中心為原點
const towerTown = (lx, lz) => {
  const [x, z] = towerTownAt(lx, lz);
  return [x, 0, z];
};
// objective.kind: kill（target 可為 boar_any / boar / rockboar / boss）或 collect（target 為材料 id）
// reward：exp / col（金錢）/ item（UNIQUE_ITEMS id）/ potionsMax / consumables（{ 消耗品 id: 數量 }）

export const QUESTS = {
  main1: {
    id: 'main1',
    type: 'main',
    name: '暴躁的野豬',
    giver: 'guide',
    desc: '最近城外的野豬變得很暴躁，連商隊都不敢出城。幫我清理一下吧。',
    objective: { kind: 'kill', target: 'boar_any', count: 6, label: '討伐野豬' },
    reward: { exp: 80, col: 100, item: 'guide_coat' },
    completeText: '做得好！這件外套是我以前穿的，送給你吧。接下來……就是東北方的守衛了。',
  },
  main2: {
    id: 'main2',
    type: 'main',
    name: '苔岩廣場的守衛',
    giver: 'guide',
    requires: 'main1',
    desc: '沿著東北的大路走到山腳，苔岩守衛守在礦坑隧道前。打倒它，隧道的柵欄才會打開。它的眼睛閃紅光時，就是格檔的時機；雙手高舉的重擊擋不住，記得衝刺閃開。',
    objective: { kind: 'kill', target: 'boss', count: 1, label: '擊敗苔岩守衛' },
    reward: { exp: 300, col: 400 },
    completeText: '你真的辦到了！隧道已經打開，穿過礦坑就是礦工小鎮和東北高地，遠方那座高塔就是迷宮。',
  },
  side1: {
    id: 'side1',
    type: 'side',
    name: '獸脂收集',
    giver: 'alchemist',
    desc: '野豬獸脂是調藥膏的好材料，可以幫我收集 5 份嗎？',
    objective: { kind: 'collect', target: 'tallow', count: 5, label: '野豬獸脂' },
    consume: true,
    reward: { exp: 50, col: 60, potionsMax: 1 },
    completeText: '謝謝！作為回禮，我幫你多準備一瓶藥水。（藥水上限 +1）',
  },
  side2: {
    id: 'side2',
    type: 'side',
    name: '岩甲的威脅',
    giver: 'guide',
    desc: '東邊出現了背上長滿岩甲的野豬，牠們的衝撞很痛。眼睛閃紅光就是要衝過來了。討伐 3 隻就好，小心點。',
    objective: { kind: 'kill', target: 'rockboar', count: 3, label: '討伐岩甲野豬' },
    reward: { exp: 90, col: 80, item: 'wind_charm' },
    completeText: '辛苦了。這個護符是商隊留下的謝禮，給你吧。',
  },
  side3: {
    id: 'side3',
    type: 'side',
    name: '藥草的用途',
    giver: 'alchemist',
    desc: '城外的草叢長了不少藥草。採 4 株給我，我就教你怎麼用店裡的調藥桌。對了，隔壁鐵匠鋪的鍛造台和餐廳的烹飪爐也都能借用喔。',
    objective: { kind: 'collect', target: 'herb', count: 4, label: '藥草' },
    consume: true,
    reward: { exp: 40, col: 40, consumables: { hi_potion: 2 } },
    completeText: '採得很好！這兩瓶強效回復藥送你。以後自己調藥時，藥草加上野豬獸脂就能做出來了。',
  },
};

export const NPCS = [
  {
    id: 'guide',
    name: '嚮導 艾琳',
    pos: town(9, 8), // 中央廣場，祭壇旁
    look: { style: 'guide', coat: '#a8413a', coatDark: '#7d2f2a', pants: '#5a3a30', hair: '#3a2a20', eyes: '#3d5fa0' },
    greeting: '冒險者，歡迎來到起始之鎮。出了北門或東門往東北走，就能看到山腳下的苔岩廣場；山的另一頭，就是那座高塔。',
    quests: ['main1', 'main2', 'side2'],
  },
  {
    id: 'alchemist',
    name: '藥師 托瑪',
    pos: town(-120.9, 7.6), // 西街藥水鋪的騎樓
    look: { style: 'alchemist', coat: '#5b7f3a', coatDark: '#41602a', pants: '#41602a', hair: '#e8e0d0', eyes: '#3a6a5a' },
    greeting: '受傷了嗎？在我這裡休息一下吧，我也能幫你把藥水補滿。',
    quests: ['side3', 'side1'],
    service: 'heal',
  },
  {
    id: 'merchant',
    name: '情報商 薇拉',
    pos: town(95, -26), // 東北的死巷底（world/town/startStreets.js › TOWN.merchant）
    hidden: true, // 第一次走到面前才會出現在地圖上（TownSystem）
    look: { style: 'guide', coat: '#3a5a8a', coatDark: '#2a4266', pants: '#3a3040', hair: '#d8a040', eyes: '#5a3a2a' },
    greeting: '收購材料、裝備，也賣各地的地圖情報。沒去過的地方，先看看地圖總不會吃虧吧？',
    quests: [],
    service: 'shop',
    shop: 'info',
  },
  {
    id: 'innkeeper',
    name: '旅館老闆 博恩',
    pos: town(-64, -8.8), // 西街旅館的櫃台前
    look: { style: 'smith', coat: '#7a4a2a', coatDark: '#5a3420', pants: '#4a3a2a', hair: '#8a6a4a', eyes: '#4a3a2a' },
    greeting: '歡迎光臨！床鋪都整理好了。要休息一晚的話跟我說一聲，順便幫你把冒險紀錄記下來。',
    quests: [],
    service: 'inn',
  },
  {
    id: 'guild',
    name: '公會接待 菈妮雅',
    pos: town(-99.6, -8.8), // 西街公會的櫃台前
    service: 'board',
    look: { style: 'guide', coat: '#2e3a5a', coatDark: '#1e2840', pants: '#2a2a3a', hair: '#c8b8e8', eyes: '#5a4a8a' },
    greeting: '這裡是冒險者公會。委託板上有各式各樣的委託，完成後回來找我領報酬。做得越多，公會階級就越高喔。',
    quests: [],
  },
  // 三座城鎮的裝備店（名字先用職稱，之後要取名、寫故事直接改這裡）
  {
    id: 'smith',
    name: '鐵匠鋪老闆',
    pos: town(-67, 7.6), // 西街鐵匠鋪的騎樓
    look: { style: 'smith', coat: '#6a3a2a', coatDark: '#4a281e', pants: '#3a3230', hair: '#2a2422', eyes: '#4a3a2a' },
    greeting: '武器防具都在這，隔一陣子會換一批貨。想自己動手的話，旁邊的鍛造台隨你用。',
    quests: [],
    service: 'shop',
    shop: 'smith',
  },
  {
    id: 'mine_trader',
    name: '礦鎮補給商',
    pos: [MINE_TOWN.x + 12, 0, MINE_TOWN.z - 15], // 礦工小鎮的熔爐旁
    look: { style: 'smith', coat: '#5a5240', coatDark: '#403a2e', pants: '#3a3a3a', hair: '#9a8a70', eyes: '#3a4a3a' },
    greeting: '從隧道那頭過來的？不簡單。高地的狼跑得很快，裝備別省。',
    quests: [],
    service: 'shop',
    shop: 'mine',
  },
  {
    id: 'tower_trader',
    name: '塔下裝備商',
    pos: towerTown(-15, 8), // 塔下小鎮中央廣場的鍛造台旁
    look: { style: 'guide', coat: '#4a3a6a', coatDark: '#342a4c', pants: '#2a2a3a', hair: '#e0d8d0', eyes: '#5a4a8a' },
    greeting: '要進塔的話，藥水帶夠了嗎？塔頂那傢伙的重擊，用擋的可擋不住。',
    quests: [],
    service: 'shop',
    shop: 'tower',
  },
];
