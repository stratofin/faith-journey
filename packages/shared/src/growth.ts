// 個人成長規則（規格 09、11、15）。純函式，伺服器的 GrowthService 會呼叫。
//
// 守則：
//   - 技能等級是遊戲內的互動解鎖，不代表真實屬靈程度。
//   - 經驗只在「一局結算」時由伺服器發放一次，不能靠反覆點擊禱告刷。
//   - 救恩不是積分換來的：這裡沒有、也不可以加入任何「得救進度」欄位。

import type { LifeSkillId } from './constants';
import { MAX_SKILL_LEVEL } from './constants';
import type { PermanentProfile } from './model';

/** 每累積這麼多經驗獲得 1 點技能點 */
export const XP_PER_SKILL_POINT = 100;

/** 單局結算可發放的經驗上限（防止異常數值） */
export const MAX_XP_PER_RUN = 300;

export interface GrowthGrant {
  /** 冪等鍵：同一把鍵只會生效一次。格式 `${runId}:${accountId}` */
  idempotencyKey: string;
  accountId: string;
  runId: string;
  xp: number;
  reason: 'missionSettlement' | 'tutorialCompleted';
  milestone?: string;
}

export function grantKey(runId: string, accountId: string): string {
  return `${runId}:${accountId}`;
}

/** 套用一筆經驗發放，回傳新的 profile（不修改原本的）。 */
export function applyGrant(profile: PermanentProfile, grant: GrowthGrant): PermanentProfile {
  const xp = Math.max(0, Math.min(MAX_XP_PER_RUN, Math.floor(grant.xp)));
  const before = Math.floor(profile.totalXp / XP_PER_SKILL_POINT);
  const totalXp = profile.totalXp + xp;
  const after = Math.floor(totalXp / XP_PER_SKILL_POINT);
  const milestones =
    grant.milestone && !profile.milestones.includes(grant.milestone)
      ? [...profile.milestones, grant.milestone]
      : profile.milestones;
  return { ...profile, totalXp, skillPoints: profile.skillPoints + (after - before), milestones };
}

export type SpendResult =
  | { ok: true; profile: PermanentProfile }
  | { ok: false; reason: 'noPoints' | 'maxLevel' };

/** 花 1 點技能點升級一項生命技能。 */
export function spendSkillPoint(profile: PermanentProfile, skill: LifeSkillId): SpendResult {
  if (profile.skillPoints < 1) return { ok: false, reason: 'noPoints' };
  if (profile.skills[skill] >= MAX_SKILL_LEVEL) return { ok: false, reason: 'maxLevel' };
  return {
    ok: true,
    profile: {
      ...profile,
      skillPoints: profile.skillPoints - 1,
      skills: { ...profile.skills, [skill]: profile.skills[skill] + 1 },
    },
  };
}
