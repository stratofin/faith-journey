// 成績紀錄：每一關結算時自動存一筆在這台裝置的瀏覽器（localStorage）。
// 還沒有帳號系統，所以只存在本機；之後接上雲端時，這裡的格式就是要上傳的內容。
// 只記錄、不排名次：畫面上依關卡列出每一趟，不比高低。
import type { ArenaSettlement, Difficulty, PlayerRunStats } from '@faith/shared';

const KEY = 'faith-journey.records.v1';
/** 最多保留幾筆（舊的先丟） */
const MAX = 300;

export type RunOutcome = 'done' | 'arrived' | 'timeout' | 'failed';

export interface RunRecord {
  /** 結算的 runId（同一趟不重複記） */
  id: string;
  /** 結束的時間（毫秒） */
  at: number;
  stageId: string;
  difficulty: Difficulty;
  outcome: RunOutcome;
  seconds: number;
  nickname: string;
  /** 自己的角色 id */
  role: string | null;
  playerCount: number;
  level: number | null;
  /** 無限巴別：爬到第幾層 */
  floor?: number | null;
  stats: ArenaSettlement['stats'];
  /** 自己這一趟做了什麼（看紀錄時重新產生旅人圖卡的稱號，跟著目前語言） */
  run: PlayerRunStats | null;
  online: boolean;
}

/** 這一趟算「走完」嗎：一般關卡結算就是走完；特別關卡要走到 */
export const finished = (r: RunRecord) => r.outcome === 'done' || r.outcome === 'arrived';

export function readRecords(): RunRecord[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(raw) ? (raw as RunRecord[]).filter((r) => r && typeof r.stageId === 'string') : [];
  } catch {
    return [];
  }
}

function write(list: RunRecord[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(-MAX)));
  } catch {
    // 存不了（私密瀏覽、空間滿）就算了，不影響遊戲
  }
}

/** 結算時呼叫：把自己這一趟存起來 */
export function saveRecord(s: ArenaSettlement, myId: string, online: boolean): RunRecord {
  const me = s.players?.find((p) => p.id === myId) ?? s.players?.[0];
  const rec: RunRecord = {
    id: s.runId || `${Date.now()}`,
    at: Date.now(),
    stageId: s.stageId,
    difficulty: s.difficulty,
    outcome: s.outcome ?? 'done',
    seconds: Math.round(s.stats.seconds),
    nickname: me?.name ?? '',
    role: me?.role ?? null,
    playerCount: s.playerCount,
    level: s.level ?? null,
    floor: s.floor ?? null,
    stats: s.stats,
    run: me?.run ?? null,
    online,
  };
  const list = readRecords().filter((r) => r.id !== rec.id);
  list.push(rec);
  write(list);
  return rec;
}

export function clearRecords() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // 沒關係
  }
}
