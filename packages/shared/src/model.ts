// 資料模型（規格 11）。
// 分成兩類，務必分清楚：
//   PermanentProfile —— 永久保存，只包含個人角色成長，由伺服器寫入資料庫
//   RunSnapshot      —— 當局狀態，只存在房間記憶體內，新局全部重來

import type { LifeSkillId, TurmoilLevel } from './constants';
import { LIFE_SKILL_IDS } from './constants';
import type { EkklesiaProgress } from './ekklesia';

// ───────── 永久資料 ─────────

/** 角色外觀（規格 05）。全部是選項代碼，不含真實姓名或照片。 */
export interface Appearance {
  hairStyle: string;
  hairColor: string;
  skinTone: string;
  faceShape: string;
  expression: string;
  outfit: string;
  accessory: string | null;
  /** 角色識別色（十六進位） */
  identityColor: string;
}

export type SkillLevels = Record<LifeSkillId, number>;

export interface PermanentProfile {
  accountId: string;
  characterId: string;
  nickname: string;
  appearance: Appearance;
  skills: SkillLevels;
  totalXp: number;
  skillPoints: number;
  unlockedAbilities: string[];
  milestones: string[];
  /** 已完成的新手教學版本；null 表示尚未完成 */
  tutorialCompletedVersion: number | null;
}

export const DEFAULT_APPEARANCE: Appearance = {
  hairStyle: 'short-01',
  hairColor: 'brown',
  skinTone: 'tone-03',
  faceShape: 'round',
  expression: 'smile',
  outfit: 'tunic-sage',
  accessory: null,
  identityColor: '#EFA89B',
};

export function emptySkills(): SkillLevels {
  return Object.fromEntries(LIFE_SKILL_IDS.map((id) => [id, 0])) as SkillLevels;
}

export function createProfile(accountId: string, nickname: string): PermanentProfile {
  return {
    accountId,
    characterId: `char-${accountId}`,
    nickname,
    appearance: { ...DEFAULT_APPEARANCE },
    skills: emptySkills(),
    totalXp: 0,
    skillPoints: 0,
    unlockedAbilities: [],
    milestones: [],
    tutorialCompletedVersion: null,
  };
}

// ───────── 當局資料（每局重置） ─────────

export type RunPhase = 'gathering' | 'mission' | 'settlement';

export interface RunPlayerSnapshot {
  sessionId: string;
  nickname: string;
  slot: number;
  x: number;
  y: number;
  stamina: number;
  carrying: string | null;
  connected: boolean;
}

export interface RunSnapshot {
  runId: string;
  roomCode: string;
  levelId: string;
  phase: RunPhase;
  elapsedSeconds: number;
  turmoil: TurmoilLevel;
  supplies: Record<string, number>;
  ekklesia: EkklesiaProgress;
  players: RunPlayerSnapshot[];
}
