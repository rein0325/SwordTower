/**
 * 樓層攻略紀錄：黑鐵宮的進度石碑（systems/town/TownSystem.js）讀這份。
 * checkpoints 的 flag 是 char.flags 的欄位（ProgressionSystem 在首殺時設定）。
 * 之後新增樓層時，在這裡加一筆即可，石碑會自動多刻一行。
 */
export const FLOORS = [
  {
    floor: 1,
    name: '試煉之地',
    checkpoints: [
      { label: '樓層守衛 苔岩守衛', flag: 'bossDefeated' },
      { label: '樓層頭目 鏽牙領主·葛倫多', flag: 'lordDefeated' },
    ],
    clearFlag: 'lordDefeated', // 這個打倒就算攻略完成
  },
];

/** 石碑上還沒開放的樓層要刻幾行「？？？」 */
export const LOCKED_SHOWN = 2;
