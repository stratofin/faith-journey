// 一趟使命結束後的結算：個人經驗，以及這一局 Ekklesia 在哪些面向成長。
// 純函式，伺服器與單機共用。

import { emptyEkklesia, growDimension, type EkklesiaProgress } from '../ekklesia';
import { MAX_XP_PER_RUN } from '../growth';
import type { ArenaOutcome, ArenaStats } from './types';

export interface ArenaResult {
  xp: number;
  ekklesia: EkklesiaProgress;
}

/**
 * 經驗來自「完成使命、救了人、扶起隊友」，不來自驅散了多少黑影——
 * 這個遊戲獎勵的是把人帶回來，不是打倒了多少東西。
 */
export function computeArenaResult(stats: ArenaStats, playerCount: number, answeredEvents: number, outcome: ArenaOutcome = null): ArenaResult {
  // 困難模式倒下太多次：這一趟沒走完。經驗少一些，但陪過、扶過的仍然算數
  if (outcome === 'failed') {
    const xp = Math.min(MAX_XP_PER_RUN, 20 + stats.rescued * 10 + stats.revives * 10 + (stats.lifted ?? 0) + (stats.blocked ?? 0));
    let ekklesia = emptyEkklesia();
    if (playerCount > 1) ekklesia = growDimension(ekklesia, 'teamwork', stats.revives > 0 ? 2 : 1);
    if (stats.rescued > 0) ekklesia = growDimension(ekklesia, 'care');
    return { xp, ekklesia };
  }
  // 特別關卡（陪耶穌走往各各他的路）：沒有救人與事件，看的是一路陪在他身邊
  if (stats.blocked !== undefined || stats.lifted !== undefined) return escortResult(stats, playerCount, outcome);
  // 五餅二魚：每餵飽一幫人（約 10 人）算一次照顧
  const cared = stats.rescued + Math.round((stats.fed ?? 0) / 10);
  const xp = Math.min(MAX_XP_PER_RUN, 60 + cared * 25 + stats.revives * 10 + answeredEvents * 15 + Math.min(30, (stats.gathered ?? 0) * 2));

  let ekklesia = emptyEkklesia();
  // 生命關懷：把被困住的人帶出來、讓餓的人吃飽
  ekklesia = growDimension(ekklesia, 'care', Math.min(2, cared));
  // 共同承擔：停下來聽弟兄說話，擔他的重擔
  if (answeredEvents > 0) ekklesia = growDimension(ekklesia, 'burden');
  // 差派服事：把使命走完，把消息帶回聚集點
  ekklesia = growDimension(ekklesia, 'sending');
  // 彼此配搭：只有和別人一起走才會成長；扶起過隊友再多一點
  if (playerCount > 1) ekklesia = growDimension(ekklesia, 'teamwork', stats.revives > 0 ? 2 : 1);
  return { xp, ekklesia };
}

/**
 * 特別關卡的結算。經驗來自「陪伴」：替他擋下的石頭、從十字架上清掉的重擔、扶起隊友。
 * 時間到了沒有走到終點，經驗少一些，但不是零——陪著走過的路仍然算數。
 */
function escortResult(stats: ArenaStats, playerCount: number, outcome: ArenaOutcome): ArenaResult {
  const arrived = outcome !== 'timeout';
  const base = arrived ? 60 : 30;
  const xp = Math.min(MAX_XP_PER_RUN, base + (stats.blocked ?? 0) * 2 + (stats.lifted ?? 0) * 2 + stats.revives * 10);
  let ekklesia = emptyEkklesia();
  // 共同承擔：一起分擔他身上的重擔
  if ((stats.lifted ?? 0) + (stats.blocked ?? 0) > 0) ekklesia = growDimension(ekklesia, 'burden', 2);
  // 差派服事：一路走到最後
  if (arrived) ekklesia = growDimension(ekklesia, 'sending');
  if (playerCount > 1) ekklesia = growDimension(ekklesia, 'teamwork', stats.revives > 0 ? 2 : 1);
  return { xp, ekklesia };
}
