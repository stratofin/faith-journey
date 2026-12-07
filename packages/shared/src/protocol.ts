// 前端 ↔ 伺服器的通訊協定。兩邊都只能使用這裡定義的訊息名稱與格式。

import type { SignalId } from './constants';
import type { InputFrame } from './sim';

export const ROOM_NAME = 'mission';

/** 加入房間時帶的資料 */
/** player：三位玩家之一；spectator：投影旁觀，只接收狀態 */
export type JoinRole = 'player' | 'spectator';

/** 加入被拒絕時的錯誤代碼 */
export const JOIN_ERROR = {
  roomFull: 4101,
  missionStarted: 4102,
  spectatorsFull: 4103,
} as const;

export interface JoinOptions {
  nickname: string;
  /** 預設為 player */
  role?: JoinRole;
  /** 建立房間時指定關卡；加入既有房間時忽略 */
  levelId?: string;
  /** 建立房間時指定難度（'easy' | 'hard'）；房主在出發前還可以改 */
  difficulty?: string;
  /** 想用的角色（RoleId）；出發前還可以改 */
  character?: string;
  /** Supabase 登入後的 access token（Phase 4 啟用驗證） */
  accessToken?: string;
}

/** 前端 → 伺服器 */
export const C2S = {
  input: 'input',
  interact: 'interact',
  signal: 'signal',
} as const;

export interface C2SPayloads {
  [C2S.input]: InputFrame;
  [C2S.interact]: { targetId: string };
  [C2S.signal]: { kind: SignalId };
}

/** 伺服器 → 前端（狀態同步以外的一次性通知） */
export const S2C = {
  notice: 'notice',
  settlement: 'settlement',
  signal: 'signal',
} as const;

export interface SettlementPayload {
  runId: string;
  xpGranted: number;
  totalXp: number;
  skillPoints: number;
  /** 提醒玩家：當局狀態不會保留 */
  runStateDiscarded: true;
}

export interface S2CPayloads {
  [S2C.notice]: { text: string };
  [S2C.settlement]: SettlementPayload;
  [S2C.signal]: { sessionId: string; kind: SignalId };
}

// ───────── 生存關卡房間 ─────────

export const ARENA_ROOM = 'arena';

/** 前端 → 伺服器 */
export const ARENA_C2S = {
  /** 房主按下出發（1～3 人都可以） */
  start: 'start',
  /** 房主在出發前選難度：{ difficulty: 'easy' | 'hard' } */
  difficulty: 'difficulty',
  /** 出發前選自己的角色：{ character: RoleId } */
  character: 'character',
  input: 'in',
  /** 回應信仰事件 */
  choice: 'choice',
  signal: 'signal',
  /** 切換自己的操作模式：{ mode: 'assist' | 'auto' }（出發前後都可以） */
  mode: 'mode',
  /** 選升級：{ offerId, choice }（只接受自己佇列裡第一張卡上的選項） */
  upgrade: 'upgrade',
} as const;

/** 伺服器 → 前端 */
export const ARENA_S2C = {
  /** 整個畫面的狀態快照：精簡格式（PackedSnapshot），收到後用 unpackSnapshot 還原成 ArenaSnapshot */
  snap: 'snap',
  /** 這段時間發生的事件（ArenaEvent[]） */
  events: 'ev',
  settlement: 'settlement',
} as const;

export interface ArenaSettlement {
  runId: string;
  stageId: string;
  stats: { dispelled: number; rescued: number; falls: number; revives: number; seconds: number; blocked?: number; lifted?: number; fed?: number; gathered?: number };
  /** 特別關卡：走到了（arrived），或時間到了（timeout）；一般關卡為 null */
  outcome?: 'arrived' | 'timeout' | 'failed' | null;
  /** 困難模式最多能全隊倒下幾次（超過就失敗） */
  fallLimit?: number | null;
  playerCount: number;
  difficulty: 'easy' | 'hard';
  /** 這一局 Ekklesia 六個面向的成長（只存在這一局） */
  ekklesia: Record<string, number>;
  ekklesiaStage: string;
  xpGranted: number;
  /** 個人累積；null 表示沒有經過伺服器（單人離線），成長沒有被保存 */
  totalXp: number | null;
  skillPoints: number | null;
  /** 這一趟升到第幾級（光點，只存在當局） */
  level?: number;
  /** 無限巴別：爬到第幾層 */
  floor?: number;
  /** 每個人這一趟做了什麼：產生旅人圖卡（不影響經驗與成長） */
  players?: { id: string; name: string; role: string | null; run: import('./arena/runStats').PlayerRunStats }[];
}
