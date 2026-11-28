// 三人合作任務房間。伺服器是唯一的權威：
//   - 前端只送「操作」（搖桿方向、跳躍），位置由伺服器模擬後同步回去
//   - 合作機關是否開啟、任務是否完成、發多少經驗，全部由伺服器判定

import { randomUUID } from 'node:crypto';
import { Room, ServerError, type Client } from 'colyseus';
import {
  C2S,
  JOIN_ERROR,
  LEVELS,
  MAX_SPECTATORS,
  RECONNECT_SECONDS,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  S2C,
  SIGNALS,
  SIGNAL_COOLDOWN_MS,
  TEAM_SIZE,
  TICK_RATE,
  bodyRect,
  coopSandboxLevel,
  createBody,
  createGateRuntime,
  deriveStage,
  emptyEkklesia,
  grantKey,
  growDimension,
  sanitizeInput,
  stepBody,
  stepCoopGate,
  type BodyState,
  type CoopGateRuntime,
  type EkklesiaProgress,
  type InputFrame,
  type JoinOptions,
  type JoinRole,
  type LevelData,
  type SettlementPayload,
} from '@faith/shared';
import type { GrowthService } from '../services/GrowthService';
import { EkklesiaState, GateState, MissionState, PlayerState } from './schema';

/** 由 index.ts 注入，房間不自己建立服務 */
export const services: { growth?: GrowthService } = {};

function makeRoomCode(): string {
  let code = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    code += ROOM_CODE_ALPHABET[Math.floor(Math.random() * ROOM_CODE_ALPHABET.length)];
  }
  return code;
}

interface Seat {
  accountId: string;
  body: BodyState;
  input: InputFrame;
}

export class MissionRoom extends Room<{ state: MissionState }> {
  // 連線上限 = 三位玩家 + 投影旁觀。玩家名額另外在 onAuth / onJoin 把關，永遠只有三位。
  maxClients = TEAM_SIZE + MAX_SPECTATORS;
  state = new MissionState();

  private level: LevelData = coopSandboxLevel;
  private seats = new Map<string, Seat>();
  /** 投影旁觀的連線：只接收狀態，送來的任何操作都會被忽略 */
  private spectators = new Set<string>();
  private lastSignalAt = new Map<string, number>();
  private gateRuntime = new Map<string, CoopGateRuntime>();
  private ekklesia: EkklesiaProgress = emptyEkklesia();
  private settled = false;

  messages = {
    [C2S.input]: (client: Client, raw: unknown) => {
      const seat = this.seats.get(client.sessionId);
      if (!seat) return;
      const next = sanitizeInput(raw);
      // 跳躍是「按下」事件：保留到下一次模擬消耗掉為止，避免漏接
      seat.input = { moveX: next.moveX, jump: seat.input.jump || next.jump };
    },
    [C2S.signal]: (client: Client, raw: unknown) => {
      if (!this.seats.has(client.sessionId)) return; // 旁觀者不能發訊號
      const kind = (raw as { kind?: unknown } | null)?.kind;
      if (!SIGNALS.some((s) => s.id === kind)) return;
      const now = Date.now();
      if (now - (this.lastSignalAt.get(client.sessionId) ?? 0) < SIGNAL_COOLDOWN_MS) return;
      this.lastSignalAt.set(client.sessionId, now);
      this.broadcast(S2C.signal, { sessionId: client.sessionId, kind });
    },
  };

  onCreate(options: JoinOptions) {
    this.level = LEVELS[options?.levelId ?? ''] ?? coopSandboxLevel;
    this.roomId = makeRoomCode(); // 房間代碼就是 roomId，朋友輸入代碼即可加入

    // 每次開房都是全新的一局：新的 runId、世界動盪歸 1、Ekklesia 從聚集開始
    this.state.runId = randomUUID();
    this.state.roomCode = this.roomId;
    this.state.levelId = this.level.id;
    this.state.phase = 'gathering';
    this.state.elapsedSeconds = 0;
    this.state.turmoil = 1;
    this.state.spectators = 0;
    this.state.ekklesia = new EkklesiaState();
    this.syncEkklesia();

    for (const gate of this.level.coopGates) {
      this.gateRuntime.set(gate.id, createGateRuntime(gate));
      this.state.gates.set(gate.id, new GateState());
    }

    this.setSimulationInterval((dtMs) => this.tick(dtMs / 1000), 1000 / TICK_RATE);
  }

  onAuth(client: Client, options: JoinOptions) {
    // TODO(Phase 4)：用 Supabase 驗證 options.accessToken，取得真正的帳號 ID。
    // 目前是開發模式：以連線的 sessionId 當作臨時帳號，成長資料只存在記憶體。
    const role: JoinRole = options?.role === 'spectator' ? 'spectator' : 'player';
    this.assertCanJoin(role);
    return { role, accountId: `guest-${client.sessionId}`, nickname: String(options?.nickname ?? '旅人').slice(0, 12) };
  }

  private assertCanJoin(role: JoinRole) {
    if (role === 'spectator') {
      if (this.spectators.size >= MAX_SPECTATORS) throw new ServerError(JOIN_ERROR.spectatorsFull, '旁觀連線已滿');
      return;
    }
    if (this.seats.size >= TEAM_SIZE) throw new ServerError(JOIN_ERROR.roomFull, '這個房間已經有三位玩家');
    if (this.state.phase !== 'gathering') throw new ServerError(JOIN_ERROR.missionStarted, '這一趟使命已經開始');
  }

  onJoin(client: Client, _options: JoinOptions, auth: { role: JoinRole; accountId: string; nickname: string }) {
    this.assertCanJoin(auth.role); // 兩個人同時加入時，onAuth 可能都通過，這裡再把關一次
    if (auth.role === 'spectator') {
      this.spectators.add(client.sessionId);
      this.state.spectators = this.spectators.size;
      return;
    }

    const usedSlots = new Set([...this.state.players.values()].map((p) => p.slot));
    const slot = [0, 1, 2].find((s) => !usedSlots.has(s)) ?? 0;
    const spawn = this.level.spawns[slot] ?? this.level.spawns[0]!;

    const player = new PlayerState();
    player.nickname = auth.nickname;
    player.slot = slot;
    player.x = spawn.x;
    player.y = spawn.y;
    player.facing = 1;
    player.onGround = false;
    player.stamina = 100;
    player.carrying = '';
    player.connected = true;
    this.state.players.set(client.sessionId, player);

    this.seats.set(client.sessionId, {
      accountId: auth.accountId,
      body: createBody(spawn.x, spawn.y),
      input: { moveX: 0, jump: false },
    });

    // 三位真實玩家到齊才開始任務（規格 08：正式遊戲不以 AI 隊友取代）
    if (this.state.players.size === TEAM_SIZE && this.state.phase === 'gathering') {
      this.state.phase = 'mission';
      this.broadcast(S2C.notice, { text: '三人到齊，使命開始。' });
    }
  }

  /** 非自願斷線：保留座位，等玩家重連 */
  onDrop(client: Client) {
    const player = this.state.players.get(client.sessionId);
    if (player) player.connected = false;
    const seat = this.seats.get(client.sessionId);
    if (seat) seat.input = { moveX: 0, jump: false };
    this.allowReconnection(client, RECONNECT_SECONDS);
  }

  onReconnect(client: Client) {
    const player = this.state.players.get(client.sessionId);
    if (player) player.connected = true;
  }

  onLeave(client: Client) {
    if (this.spectators.delete(client.sessionId)) {
      this.state.spectators = this.spectators.size;
      return;
    }
    this.state.players.delete(client.sessionId);
    this.seats.delete(client.sessionId);
    this.lastSignalAt.delete(client.sessionId);
  }

  private tick(dt: number) {
    if (this.state.phase !== 'gathering') this.state.elapsedSeconds += dt;

    // 尚未開啟的閘門是實心障礙
    const solids = [...this.level.solids];
    for (const gate of this.level.coopGates) {
      if (!this.gateRuntime.get(gate.id)?.open) solids.push(gate.barrier);
    }

    for (const [sessionId, seat] of this.seats) {
      const player = this.state.players.get(sessionId);
      if (!player) continue;
      stepBody(seat.body, seat.input, solids, dt, {
        worldWidth: this.level.width,
        speedFactor: player.carrying ? 0.75 : 1,
      });
      seat.input = { ...seat.input, jump: false };
      player.x = Math.round(seat.body.x);
      player.y = Math.round(seat.body.y);
      player.facing = seat.body.facing;
      player.onGround = seat.body.onGround;
    }

    if (this.state.phase !== 'mission') return;

    const rects = [...this.seats.values()].map((s) => bodyRect(s.body));
    for (const gate of this.level.coopGates) {
      const rt = this.gateRuntime.get(gate.id)!;
      const wasOpen = rt.open;
      stepCoopGate(gate, rt, rects, dt);
      const gs = this.state.gates.get(gate.id)!;
      gs.open = rt.open;
      gs.progress = Math.min(100, Math.round((rt.held / gate.holdSeconds) * 100));
      gs.occupiedMask = rt.occupied.reduce((mask, on, i) => (on ? mask | (1 << i) : mask), 0);
      if (rt.open && !wasOpen) this.onGateOpened();
    }
  }

  private onGateOpened() {
    // 三人一起完成機關 → 群體在「彼此配搭」「共同承擔」上成長（不是因為投入物資）
    this.ekklesia = growDimension(growDimension(this.ekklesia, 'teamwork'), 'burden');
    this.syncEkklesia();
    this.broadcast(S2C.notice, { text: '橋通了！三個人一起才做得到。' });
    // 驗證場景：機關全部開啟即結算。正式關卡會改由任務系統決定何時結算。
    if ([...this.gateRuntime.values()].every((g) => g.open)) void this.settle();
  }

  private syncEkklesia() {
    const e = this.state.ekklesia;
    e.stage = deriveStage(this.ekklesia);
    e.teamwork = this.ekklesia.teamwork;
    e.truth = this.ekklesia.truth;
    e.care = this.ekklesia.care;
    e.burden = this.ekklesia.burden;
    e.discipleship = this.ekklesia.discipleship;
    e.sending = this.ekklesia.sending;
  }

  /** 結算：只把個人成長寫入永久資料；當局狀態一律丟棄。 */
  private async settle() {
    if (this.settled) return;
    this.settled = true;
    this.state.phase = 'settlement';
    const growth = services.growth;
    if (!growth) return;

    for (const client of this.clients) {
      const seat = this.seats.get(client.sessionId);
      const player = this.state.players.get(client.sessionId);
      if (!seat || !player) continue;
      const { applied, profile } = await growth.grant(
        {
          idempotencyKey: grantKey(this.state.runId, seat.accountId),
          accountId: seat.accountId,
          runId: this.state.runId,
          xp: 100,
          reason: 'missionSettlement',
        },
        player.nickname,
      );
      const payload: SettlementPayload = {
        runId: this.state.runId,
        xpGranted: applied ? 100 : 0,
        totalXp: profile.totalXp,
        skillPoints: profile.skillPoints,
        runStateDiscarded: true,
      };
      client.send(S2C.settlement, payload);
    }
  }
}
