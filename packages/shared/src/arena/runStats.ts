// 每個人這一趟做了什麼（只存在當局）：結算時拿來產生「旅人圖卡」，讓玩家存圖分享。
// 這些數字不影響經驗與成長（結算 computeArenaResult 不讀它們）。

import type { SourcedText } from '../content';

export interface PlayerRunStats {
  /** 技能二用了幾次（衝刺、劃重點） */
  dashes: number;
  /** 躲起來（村民）幾秒 */
  hideSeconds: number;
  /** 撿到的麵包 */
  breadEaten: number;
  /** 分給隊友的麵包（村民的分著吃） */
  breadShared: number;
  /** 扶起隊友 */
  revives: number;
  /** 救人時在旁邊陪著 */
  rescued: number;
  /** 分出去的餅和魚（第四章） */
  fed: number;
  /** 照散的黑影 */
  dispelled: number;
  /** 撿到的聖經 */
  bibles: number;
  /** 技能三放了幾次 */
  bursts: number;
  /** 走了多遠（世界單位） */
  distance: number;
  /** 倒下幾次 */
  downs: number;
}

export const emptyRunStats = (): PlayerRunStats => ({
  dashes: 0,
  hideSeconds: 0,
  breadEaten: 0,
  breadShared: 0,
  revives: 0,
  rescued: 0,
  fed: 0,
  dispelled: 0,
  bibles: 0,
  bursts: 0,
  distance: 0,
  downs: 0,
});

/** 旅人圖卡的內容 */
export interface TravelerCard {
  /** 例如「會回頭拉人一把的村民」 */
  title: string;
  /** 最有代表性的三個數字 */
  lines: string[];
  /** 一句不說教的短句（遊戲創作內容） */
  quote: SourcedText;
}

type Trait = { key: keyof PlayerRunStats; score: (s: PlayerRunStats) => number; title: string; line: (s: PlayerRunStats) => string; quote: string };

const creative = (text: string): SourcedText => ({ source: 'creative', text });

/** 依「這個人最常做的事」決定類型。分數是大致換算成同一個尺度，不是精確的評分 */
const TRAITS: Trait[] = [
  { key: 'revives', score: (s) => s.revives * 3, title: '會回頭拉人一把', line: (s) => `扶起隊友 ${s.revives} 次`, quote: '倒下沒關係，總有人會回頭。' },
  { key: 'rescued', score: (s) => s.rescued * 2.2, title: '把人一個一個帶回來', line: (s) => `陪 ${s.rescued} 個人撐到黑影散去`, quote: '有人在找你，從來沒有放棄。' },
  { key: 'breadShared', score: (s) => s.breadShared * 2, title: '麵包一定分出去', line: (s) => `分出 ${s.breadShared} 塊麵包`, quote: '一塊麵包分著吃，比較暖。' },
  { key: 'hideSeconds', score: (s) => s.hideSeconds / 5, title: '躲在石頭後面喘口氣', line: (s) => `躲了 ${Math.round(s.hideSeconds)} 秒`, quote: '累了就先停一下，光還在。' },
  { key: 'fed', score: (s) => s.fed * 1.2, title: '把餅和魚一份一份送到', line: (s) => `分出 ${s.fed} 份餅和魚`, quote: '一點點拿出來，就夠很多人吃。' },
  // 技能二改成被動之後，只有沒選角色時（盾牌衝刺）才會累積
  { key: 'dashes', score: (s) => s.dashes / 7, title: '拔腿就跑、從不戀戰', line: (s) => `閃開 ${s.dashes} 次`, quote: '跑不動的時候，也有人陪你走。' },
  { key: 'bibles', score: (s) => s.bibles * 2, title: '一路撿到好多句話', line: (s) => `撿到 ${s.bibles} 本聖經`, quote: '有些話，剛好是那天需要的。' },
  { key: 'bursts', score: (s) => s.bursts * 1.3, title: '把大招留到最需要的時候', line: (s) => `放了 ${s.bursts} 次大招`, quote: '最暗的時候，光反而看得最清楚。' },
  { key: 'dispelled', score: (s) => s.dispelled / 140, title: '把黑夜一點一點照亮', line: (s) => `照散 ${s.dispelled} 團黑影`, quote: '黑夜再長，也會等到天亮。' },
  { key: 'distance', score: (s) => s.distance / 6000, title: '整張地圖都走過一遍', line: (s) => `走了 ${Math.round(s.distance / 100) / 10} 公里`, quote: '繞了很遠的路，還是回到了營火邊。' },
];

/** 產生旅人圖卡。roleLabel：角色在畫面上的名字（例如「村民」） */
export function travelerCard(stats: PlayerRunStats, roleLabel: string): TravelerCard {
  const ranked = TRAITS.map((t) => ({ t, v: t.score(stats) })).sort((a, b) => b.v - a.v);
  const top = ranked[0]!;
  if (top.v < 1) {
    return { title: `穩穩走完全程的${roleLabel}`, lines: ranked.slice(0, 3).map((r) => r.t.line(stats)), quote: creative('直到晨光來臨。') };
  }
  return {
    title: `${top.t.title}的${roleLabel}`,
    lines: ranked.filter((r) => r.v > 0).slice(0, 3).map((r) => r.t.line(stats)),
    quote: creative(top.t.quote),
  };
}
