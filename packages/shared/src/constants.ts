// 全遊戲共用常數。前端與伺服器都從這裡讀取，避免兩邊數值不一致。

/** 每隊固定三位真實玩家（規格 08） */
export const TEAM_SIZE = 3;

/** 投影旁觀的連線上限（不佔玩家名額，只能看） */
export const MAX_SPECTATORS = 4;

/**
 * 快速訊號：三個人不在同一個空間時用來溝通；在現場一樣可以用。
 * 只有固定的幾句，不是自由輸入的聊天。
 */
export const SIGNALS = [
  { id: 'here', label: '這裡' },
  { id: 'wait', label: '等我' },
  { id: 'help', label: '需要幫忙' },
  { id: 'pray', label: '加油' }, // 原本是「一起禱告」；2026-11-28 改成沒信主的朋友也自然的說法（代號不變）
] as const;

export type SignalId = (typeof SIGNALS)[number]['id'];

/** 同一位玩家兩次訊號之間的最短間隔 */
export const SIGNAL_COOLDOWN_MS = 1500;

/** 伺服器模擬頻率（每秒幾次） */
export const TICK_RATE = 30;

/** 斷線後保留座位的秒數 */
export const RECONNECT_SECONDS = 60;

/** 房間代碼長度與可用字元（排除容易混淆的 0/O、1/I） */
export const ROOM_CODE_LENGTH = 5;
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** 晨光紙繪風色票（規格 12） */
export const PALETTE = {
  cream: 0xfff4df, // 奶油白
  sage: 0xa8c8a0, // 鼠尾草綠
  sky: 0xa8d8ea, // 天空藍
  apricot: 0xf5d58a, // 杏黃色
  coral: 0xefa89b, // 珊瑚橘
  lavender: 0xc7b5de, // 薰衣草紫
  /** 統一描邊色：暖棕，不使用純黑 */
  outline: 0x6b5446,
  /** 文字色 */
  ink: 0x4a3b32,
} as const;

/** 給 CSS 使用的十六進位字串 */
export const PALETTE_CSS = Object.fromEntries(
  Object.entries(PALETTE).map(([k, v]) => [k, `#${v.toString(16).padStart(6, '0')}`]),
) as Record<keyof typeof PALETTE, string>;

/** 玩家識別色（三人各一） */
export const PLAYER_COLORS = [PALETTE.coral, PALETTE.sky, PALETTE.lavender] as const;

// ───────── 八項生命技能（彼得後書 1:5–7，規格 09） ─────────

export const LIFE_SKILL_IDS = [
  'faith',
  'virtue',
  'knowledge',
  'selfControl',
  'perseverance',
  'godliness',
  'brotherlyAffection',
  'love',
] as const;

export type LifeSkillId = (typeof LIFE_SKILL_IDS)[number];

export const LIFE_SKILL_LABELS: Record<LifeSkillId, string> = {
  faith: '信心',
  virtue: '德行',
  knowledge: '知識',
  selfControl: '節制',
  perseverance: '忍耐',
  godliness: '虔敬',
  brotherlyAffection: '愛弟兄的心',
  love: '愛眾人的心',
};

export const LIFE_SKILL_SCRIPTURE = '彼得後書 1:5–7';
export const MAX_SKILL_LEVEL = 5;

// ───────── 世界動盪五級（規格 04） ─────────
// 注意：這是敘事與關卡參數，不是末日倒數計時器；不會「滿了就觸發主再來」。

export const TURMOIL_LEVELS = [
  { level: 1, label: '平靜', note: '日常需要，資源充足' },
  { level: 2, label: '不安', note: '謠言出現，部分道路受損' },
  { level: 3, label: '缺乏', note: '糧食短缺，求助增加' },
  { level: 4, label: '動搖', note: '人際信任破裂，愛心冷淡' },
  { level: 5, label: '試煉', note: '逼迫與信仰試煉' },
] as const;

export type TurmoilLevel = 1 | 2 | 3 | 4 | 5;

/** 原創當代 NPC 在玩家畫面上的統一稱呼（規格 06-B） */
/** 舊版序章的原創 NPC 稱呼（舊版仍使用）。新版的 NPC 顯示名字或身分，見各關卡的 NpcDef.name */
export const CHRISTIAN_NPC_DISPLAY_NAME = '基督徒';
