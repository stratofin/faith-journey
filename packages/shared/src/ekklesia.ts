// Ekklesia（ἐκκλησία）群體發展模型（規格 02、03）。
//
// 設計原則：
//   1. Ekklesia 是「一群屬基督的人」，不是建築物。這裡完全沒有「建築等級」欄位。
//   2. 發展階段由六個群體生活面向共同決定，取「最弱的一項」而不是加總，
//      所以不能只靠投入物資或反覆做同一件事來升級。
//   3. 狀態只存在當局房間內，每局重新開始。

export const EKKLESIA_DIMENSIONS = [
  'teamwork', // 彼此配搭
  'truth', // 真理學習
  'care', // 生命關懷
  'burden', // 共同承擔
  'discipleship', // 門徒培育
  'sending', // 差派服事
] as const;

export type EkklesiaDimension = (typeof EKKLESIA_DIMENSIONS)[number];

/**
 * 畫面上的名稱。2026-11-28 起目標玩家以還沒信主的朋友為主，畫面改用日常的說法；
 * 程式裡的代號與規則不變（括號是原本的教會用語）。
 */
export const EKKLESIA_DIMENSION_LABELS: Record<EkklesiaDimension, string> = {
  teamwork: '一起合作', // 彼此配搭
  truth: '一起學習', // 真理學習
  care: '關心身邊的人', // 生命關懷
  burden: '一起分擔', // 共同承擔
  discipleship: '陪人長大', // 門徒培育
  sending: '走出去', // 差派服事
};

export type EkklesiaStage = 'gathering' | 'building' | 'sending';

export const EKKLESIA_STAGE_LABELS: Record<EkklesiaStage, string> = {
  gathering: '圍著營火', // 聚集
  building: '彼此扶持', // 建造
  sending: '一起出發', // 差派
};

export type EkklesiaProgress = Record<EkklesiaDimension, number>;

export const EKKLESIA_DIMENSION_MAX = 3;

export function emptyEkklesia(): EkklesiaProgress {
  return Object.fromEntries(EKKLESIA_DIMENSIONS.map((d) => [d, 0])) as EkklesiaProgress;
}

/** 進入「建造」需要的面向（聚集階段學的事） */
const BUILDING_REQUIRES: EkklesiaDimension[] = ['teamwork', 'care', 'burden'];

/**
 * 由各面向推導目前階段。
 * - 建造：配搭、關懷、承擔都至少 1
 * - 差派：六個面向都至少 2
 */
export function deriveStage(p: EkklesiaProgress): EkklesiaStage {
  const all = EKKLESIA_DIMENSIONS.map((d) => p[d]);
  if (Math.min(...all) >= 2) return 'sending';
  if (BUILDING_REQUIRES.every((d) => p[d] >= 1)) return 'building';
  return 'gathering';
}

/** 某個面向成長一點（有上限）。回傳新的物件，不修改原本的。 */
export function growDimension(p: EkklesiaProgress, d: EkklesiaDimension, by = 1): EkklesiaProgress {
  return { ...p, [d]: Math.min(EKKLESIA_DIMENSION_MAX, p[d] + by) };
}
