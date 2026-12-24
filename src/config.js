// 《鬼影實錄》線上試玩版：所有可調整的規則都在這個檔案。改完重新產生（node build.mjs）即可。
// 標「暫定」的是還沒定案、線上版先選一種跑的寫法。

// 人數 → 活人數、亡者數、五回合小隊人數（兩種玩法共用）
export const TABLE = {
  5: { live: 3, dead: 2, team: [2, 3, 2, 3, 3] },
  6: { live: 4, dead: 2, team: [2, 3, 4, 3, 4] },
  7: { live: 4, dead: 3, team: [2, 3, 3, 4, 4] },
  8: { live: 5, dead: 3, team: [3, 4, 4, 5, 5] },
  9: { live: 6, dead: 3, team: [3, 4, 4, 5, 5] },
  10: { live: 6, dead: 4, team: [3, 4, 4, 5, 5] },
};

// 每種人數的預設角色（暫定：規則書還沒有對照表，這裡以平衡值加總為 0 來排）
export const DEFAULT_ROLES = {
  5: ['07', '01', '06', '19', '13'],
  6: ['07', '01', '06', '08', '19', '13'],
  7: ['07', '01', '02', '06', '19', '13', '20'],
  8: ['07', '01', '02', '06', '08', '19', '13', '20'],
  9: ['07', '01', '02', '06', '08', '09', '19', '13', '20'],
  10: ['07', '01', '02', '05', '06', '08', '19', '13', '20', '21'],
};

// 開房時的預設規則，房主可以在大廳改
export const DEFAULT_RULES = {
  mode: 'polaroid',       // polaroid 拍立得玩法 / digital 數位相機玩法
  possess: true,          // 拍到鬼後有逃跑階段與中邪（只在拍立得玩法）
  possessLong: true,      // true 中邪到用符咒解除為止，同時最多一人 / false 只停下一次
  min3: false,            // 拍立得玩法每次至少 3 人上車（原表是 2 人的場次改成 3 人）
  charm: true,            // 符咒：查一個人是不是亡者，或救一個中邪的人（數位相機玩法只能查）
  keep: 'out',            // 拍立得玩法留一張在相機裡不洗（隊長選）：out 隊長不在車上時才留 / always 每次都留 / none 都不留。洗出的張數等於小隊人數
  leaderMust: false,      // 拍立得玩法：隊長一定上車（中邪時除外）。預設關：隊長可以不上車，把自己的照片交給一名隊員代放（小隊人數不變，照片多一張）
  guard: 'amulet',        // 7 人以上才有作用：amulet 護身符 / star 第 4 次要兩張靈異才算拍到鬼 / none 都不要
  retakeShowsKept: true,  // 暫定：重拍翻開的照片包含隊長擋下的那一張（keep 不是 none 才有作用）
};
export const AMULET_ROUNDS = [2, 3, 4]; // 護身符：第 3～5 回合，整局一次，剛好一張靈異照片時由當回合隊長決定
export const STAR_ROUND = 3;      // 第 4 回合（從 0 算）
export const STAR_FROM = 7;       // 幾人以上才有護身符、標＊，符咒改成三張並由持有者傳下去
export const MAX_REJECT = 4;      // 連續流標幾次後，下一隊直接出發
export const WIN = 3;             // 三張正常／三次拍到鬼
export const CHARM_ROUNDS = [1, 2, 3]; // 7 人以上：第 2～4 回合結束各一次機會。5、6 人局每回合結束都能決定
export const CHARMS = { big: 3, small: 1 }; // 符咒張數：7 人以上／5、6 人
export const PLACES = [
  ['lobby', '大廳', '23:40', '歡迎光臨'], ['stairs', '樓梯間', '00:52', '他爬下來了'],
  ['banquet', '宴會廳', '01:33', '每桌都坐滿了'], ['corr', '長廊', '02:14', '那是誰'],
  ['room', '頂樓客房', '03:26', '天花板上有人'],
];

// 角色。camp: L 活人 / D 亡者；ghost: can 可選、must 只能靈異、no 不能、early 前三回合才能
export const ROLES = {
  '07': { name: '驅魔少女', camp: 'L', bal: 1, need: true, text: '開局知道所有亡者，但看不到無影鬼。終局被厲鬼認出就輸。' },
  '01': { name: '乩童學徒', camp: 'L', bal: 1, text: '開局知道驅魔少女與假靈媒是哪兩人，但分不出真假。' },
  '02': { name: '導播', camp: 'L', bal: 1, text: '開局知道首位隊長的陣營。' },
  '03': { name: '酒店管理員', camp: 'L', bal: 1, card: 'switch', text: '專屬卡「拉下電閘」：下一回合所有專屬卡、查驗與揭示身分都不能使用。' },
  '04': { name: '剪接師', camp: 'L', bal: 0, card: 'retake', text: '專屬卡「重拍」：洗出來時，這次拍照整個作廢，換下一位隊長重拍同一場。限用一次。' },
  '05': { name: '膽小的收音師', camp: 'L', bal: -1, text: '被查驗時一律顯示為亡者。' },
  '06': { name: '場務 郝累', camp: 'L', bal: 0, text: '工作人員。沒有特殊能力。' },
  '08': { name: '燈光 梅電', camp: 'L', bal: 0, text: '工作人員。沒有特殊能力。' },
  '09': { name: '司機 游有錢', camp: 'L', bal: 0, text: '工作人員。沒有特殊能力。' },
  '10': { name: '道具 賈崁德', camp: 'L', bal: 0, text: '工作人員。沒有特殊能力。' },
  '11': { name: '便當 范統', camp: 'L', bal: 0, text: '工作人員。沒有特殊能力。' },
  '12': { name: '實習生 吳所謂', camp: 'L', bal: 0, text: '工作人員。沒有特殊能力。' },
  '30': { name: '金牌主持人', camp: 'L', bal: -1, min: 7, mode: 'polaroid', text: '活人獲勝時，你整局要中邪過至少一次，才跟大家一起贏。被符咒救回來也算。沒中邪過，只有你算輸。' },
  '19': { name: '厲鬼老闆娘', camp: 'D', bal: -1, need: true, ghost: 'can', text: '與亡者相認。終局負責指認驅魔少女。' },
  '13': { name: '假靈媒', camp: 'D', bal: -1, ghost: 'can', text: '與亡者相認。會混淆乩童學徒，讓他分不出誰是真的驅魔少女。' },
  '20': { name: '無影鬼', camp: 'D', bal: -1, ghost: 'can', text: '與亡者相認。驅魔少女看不到他。' },
  '21': { name: '遊魂', camp: 'D', bal: 1, ghost: 'can', lone: true, text: '不與亡者相認，但驅魔少女看得到他。逃跑階段不睜眼。' },
  '22': { name: '搗蛋鬼', camp: 'D', bal: 0, ghost: 'no', text: '與亡者相認。不能出靈異照片。（新能力待定）' },
  '23': { name: '變臉鬼', camp: 'D', bal: -1, ghost: 'can', liar: true, text: '與亡者相認。被查驗時可以說謊。' },
  '25': { name: '怨靈', camp: 'D', bal: 1, ghost: 'must', text: '與亡者相認。每次出任務只能出靈異照片。' },
  '26': { name: '怕天亮的鬼', camp: 'D', bal: 1, ghost: 'early', text: '與亡者相認。只有前三回合能出靈異照片。' },
};
export const CARDS = {
  switch: { name: '拉下電閘', text: '下一回合所有專屬卡、查驗與揭示身分都不能使用。' },
  retake: { name: '重拍', text: '這次拍照作廢。換下一位隊長，重拍同一場。' },
};
export const POWER_NAME = { L: '活人', D: '亡者' };
