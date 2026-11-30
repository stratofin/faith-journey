// 房間連線封裝。介面層與場景只透過這裡使用連線，不直接碰 Colyseus SDK。

import { Client, type Room } from '@colyseus/sdk';
import {
  C2S,
  JOIN_ERROR,
  ROOM_NAME,
  S2C,
  type InputFrame,
  type JoinRole,
  type SettlementPayload,
  type SignalId,
} from '@faith/shared';
import { t } from '../i18n';

const serverUrl = import.meta.env.VITE_SERVER_URL ?? `ws://${location.hostname}:2567`;

// ── 伺服器同步狀態在前端看到的樣子（對應 apps/server/src/rooms/schema.ts） ──
export interface PlayerView {
  nickname: string;
  slot: number;
  x: number;
  y: number;
  facing: number;
  onGround: boolean;
  connected: boolean;
}
export interface GateView {
  open: boolean;
  progress: number;
  occupiedMask: number;
}
export interface EkklesiaView {
  stage: string;
  teamwork: number;
  truth: number;
  care: number;
  burden: number;
  discipleship: number;
  sending: number;
}
interface MapLike<T> {
  size: number;
  get(key: string): T | undefined;
  forEach(cb: (value: T, key: string) => void): void;
}
export interface MissionStateView {
  roomCode: string;
  levelId: string;
  phase: 'gathering' | 'mission' | 'settlement';
  elapsedSeconds: number;
  turmoil: number;
  spectators: number;
  players: MapLike<PlayerView>;
  gates: MapLike<GateView>;
  ekklesia: EkklesiaView;
}

export type ConnectionStatus = 'connected' | 'reconnecting' | 'closed';

export interface RoomHandlers {
  onState?: (state: MissionStateView) => void;
  onSignal?: (m: { sessionId: string; kind: SignalId }) => void;
  onNotice?: (text: string) => void;
  onSettlement?: (p: SettlementPayload) => void;
  onStatus?: (status: ConnectionStatus) => void;
}

/** 把加入失敗的原因轉成給玩家看的話 */
export function describeJoinError(e: unknown): string {
  const code = (e as { code?: number } | null)?.code;
  if (code === JOIN_ERROR.roomFull) return t('這個房間已經有三位玩家了。');
  if (code === JOIN_ERROR.missionStarted) return t('這一趟使命已經開始，沒辦法中途加入。');
  if (code === JOIN_ERROR.spectatorsFull) return t('這個房間的旁觀連線已經滿了。');
  const message = (e as { message?: string } | null)?.message ?? '';
  if (/not found|invalid|locked/i.test(message)) return t('找不到這個房間，請確認代碼。');
  return t('連不上伺服器，請確認網路後再試一次。');
}

export class RoomClient {
  private client = new Client(serverUrl);
  private handlers: RoomHandlers = {};
  room: Room | null = null;
  role: JoinRole = 'player';

  get sessionId(): string {
    return this.room?.sessionId ?? '';
  }

  /** 第一次同步完成前，狀態物件已經存在但內容還是空的；那段時間一律當作「還沒有狀態」。 */
  get state(): MissionStateView | null {
    const s = this.room?.state as Partial<MissionStateView> | undefined;
    return s && s.players && s.gates && s.ekklesia && s.roomCode ? (s as MissionStateView) : null;
  }

  /** 建立新房間，回傳要分享給隊友的房間代碼 */
  async create(nickname: string, levelId: string): Promise<string> {
    return this.attach(await this.client.create(ROOM_NAME, { nickname, levelId, role: 'player' }), 'player');
  }

  /** 用房間代碼加入；role 為 spectator 時是投影旁觀 */
  async join(roomCode: string, nickname: string, role: JoinRole = 'player'): Promise<string> {
    return this.attach(await this.client.joinById(roomCode.trim().toUpperCase(), { nickname, role }), role);
  }

  /** 介面與場景各自註冊想聽的事件（後註冊的會合併進來） */
  listen(handlers: RoomHandlers) {
    this.handlers = { ...this.handlers, ...handlers };
    if (this.state && handlers.onState) handlers.onState(this.state);
  }

  sendInput(frame: InputFrame) {
    if (this.role === 'player') this.room?.send(C2S.input, frame);
  }

  sendSignal(kind: SignalId) {
    if (this.role === 'player') this.room?.send(C2S.signal, { kind });
  }

  async leave() {
    const room = this.room;
    this.room = null;
    this.handlers = {};
    await room?.leave();
  }

  private attach(room: Room, role: JoinRole): string {
    this.room = room;
    this.role = role;
    room.onStateChange(() => {
      const state = this.state;
      if (state) this.handlers.onState?.(state);
    });
    room.onMessage(S2C.signal, (m) => this.handlers.onSignal?.(m));
    room.onMessage(S2C.notice, (m: { text: string }) => this.handlers.onNotice?.(m.text));
    room.onMessage(S2C.settlement, (p: SettlementPayload) => this.handlers.onSettlement?.(p));
    // 非自願斷線時 SDK 會自動重連；伺服器保留座位 RECONNECT_SECONDS 秒
    room.onDrop(() => this.handlers.onStatus?.('reconnecting'));
    room.onReconnect(() => this.handlers.onStatus?.('connected'));
    room.onLeave(() => this.handlers.onStatus?.('closed'));
    return room.roomId;
  }
}

/** 目前這一局的連線。大廳建立後放在這裡，連線場景與介面從這裡取用。 */
export const session: { current: RoomClient | null } = { current: null };

// 自動化測試用：網址加上 ?debug 才會掛上
if (new URLSearchParams(location.search).has('debug')) {
  (window as unknown as { __faithNet?: typeof session }).__faithNet = session;
}
