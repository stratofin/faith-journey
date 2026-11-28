// 房間同步狀態（Colyseus Schema）。
// 這裡的每個欄位都是「當局狀態」：房間關閉就消失，永遠不會寫進資料庫。

import { schema, t, type SchemaType } from '@colyseus/schema';

export const PlayerState = schema(
  {
    nickname: t.string(),
    slot: t.uint8(),
    x: t.number(),
    y: t.number(),
    facing: t.int8(),
    onGround: t.boolean(),
    stamina: t.uint8(),
    carrying: t.string(),
    connected: t.boolean(),
  },
  'PlayerState',
);
export type PlayerState = SchemaType<typeof PlayerState>;

export const GateState = schema(
  {
    open: t.boolean(),
    /** 0–100，已維持的進度 */
    progress: t.uint8(),
    /** 位元旗標：第 i 塊踏板是否有人 */
    occupiedMask: t.uint8(),
  },
  'GateState',
);
export type GateState = SchemaType<typeof GateState>;

/** Ekklesia 群體發展：六個面向，沒有建築等級 */
export const EkklesiaState = schema(
  {
    stage: t.string(),
    teamwork: t.uint8(),
    truth: t.uint8(),
    care: t.uint8(),
    burden: t.uint8(),
    discipleship: t.uint8(),
    sending: t.uint8(),
  },
  'EkklesiaState',
);
export type EkklesiaState = SchemaType<typeof EkklesiaState>;

export const MissionState = schema(
  {
    runId: t.string(),
    roomCode: t.string(),
    levelId: t.string(),
    phase: t.string(),
    elapsedSeconds: t.number(),
    turmoil: t.uint8(),
    /** 目前有幾個投影旁觀連線 */
    spectators: t.uint8(),
    players: t.map(PlayerState),
    gates: t.map(GateState),
    ekklesia: EkklesiaState,
  },
  'MissionState',
);
export type MissionState = SchemaType<typeof MissionState>;

// ───────── 生存關卡房間 ─────────
// 同步狀態只放「大廳資訊」。遊戲畫面的狀態變化很快、數量不固定，改用快照訊息傳送。

export const ArenaSeat = schema(
  {
    nickname: t.string(),
    slot: t.uint8(),
    connected: t.boolean(),
    /** 角色（RoleId）；出發前自己可以改 */
    character: t.string(),
  },
  'ArenaSeat',
);
export type ArenaSeat = SchemaType<typeof ArenaSeat>;

export const ArenaRoomState = schema(
  {
    runId: t.string(),
    roomCode: t.string(),
    stageId: t.string(),
    /** gathering：等人；playing：進行中；settlement：結算 */
    phase: t.string(),
    hostId: t.string(),
    /** easy：簡單；hard：困難。房主在出發前可以改 */
    difficulty: t.string(),
    spectators: t.uint8(),
    players: t.map(ArenaSeat),
  },
  'ArenaRoomState',
);
export type ArenaRoomState = SchemaType<typeof ArenaRoomState>;
