// 生存關卡房間（1～3 位玩家 + 投影旁觀）。
// 伺服器是唯一的權威：模擬在這裡跑，前端只送操作、只收畫面快照。

import { randomUUID } from 'node:crypto';
import { Room, ServerError, type Client } from 'colyseus';
import {
  ARENA_C2S,
  ARENA_S2C,
  ArenaSim,
  JOIN_ERROR,
  MAX_SPECTATORS,
  RECONNECT_SECONDS,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  SIGNALS,
  SIGNAL_COOLDOWN_MS,
  STAGES,
  TEAM_SIZE,
  computeArenaResult,
  deriveStage,
  grantKey,
  sanitizeArenaInput,
  stageVillage,
  tutorialChoiceEvents,
  type ArenaEvent,
  type ArenaSettlement,
  DEFAULT_DIFFICULTY,
  DEFAULT_ROLE,
  isRoleId,
  isDifficulty,
  isControlMode,
  packSnapshot,
  DEFAULT_CONTROL_MODE,
  type ControlMode,
  type JoinOptions,
  type JoinRole,
  type SignalId,
  type StageDef,
} from '@faith/shared';
import { services } from './MissionRoom';
import { ArenaRoomState, ArenaSeat } from './schema';

const SIM_HZ = 30;
/** 每秒送幾次畫面快照 */
/** 每秒送幾次快照。前端會在兩份快照之間內插，自己的角色則是先行預測，所以不需要更高 */
const SNAP_HZ = 20;
const LOOKS = ['p1', 'p2', 'p3'];
/** 只給自動化測試用：模擬加速幾倍（環境變數 FAITH_SIM_SPEED，預設 1）。第一章約 15 分鐘，冒煙測試用 4 倍跑 */
const SIM_SPEED = Math.max(1, Math.min(8, Number(process.env.FAITH_SIM_SPEED) || 1));

function makeRoomCode(): string {
  let code = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) code += ROOM_CODE_ALPHABET[Math.floor(Math.random() * ROOM_CODE_ALPHABET.length)];
  return code;
}

interface Auth {
  role: JoinRole;
  accountId: string;
  nickname: string;
}

export class ArenaRoom extends Room<{ state: ArenaRoomState }> {
  maxClients = TEAM_SIZE + MAX_SPECTATORS;
  state = new ArenaRoomState();

  private stage: StageDef = stageVillage;
  private sim: ArenaSim | null = null;
  private accounts = new Map<string, string>();
  private spectators = new Set<string>();
  private lastSignalAt = new Map<string, number>();
  private pendingEvents: ArenaEvent[] = [];
  private snapAccumulator = 0;
  private acks: Record<string, { seq: number; age: number }> = {};
  private settled = false;
  /** 每位玩家的操作模式（出發前選的先記在這裡） */
  private modes = new Map<string, ControlMode>();

  messages = {
    [ARENA_C2S.start]: (client: Client) => {
      // 只有房主能按出發；一個人也可以出發
      if (client.sessionId !== this.state.hostId || this.state.phase !== 'gathering') return;
      this.startRun();
    },
    [ARENA_C2S.difficulty]: (client: Client, raw: unknown) => {
      // 只有房主能改，而且只能在出發之前
      if (client.sessionId !== this.state.hostId || this.state.phase !== 'gathering') return;
      const difficulty = (raw as { difficulty?: unknown } | null)?.difficulty;
      if (isDifficulty(difficulty)) this.state.difficulty = difficulty;
    },
    [ARENA_C2S.character]: (client: Client, raw: unknown) => {
      // 每個人只能改自己的，而且只能在出發之前
      const seat = this.state.players.get(client.sessionId);
      const character = (raw as { character?: unknown } | null)?.character;
      if (seat && this.state.phase === 'gathering' && isRoleId(character)) seat.character = character;
    },
    [ARENA_C2S.input]: (client: Client, raw: unknown) => {
      this.sim?.setInput(client.sessionId, sanitizeArenaInput(raw));
      // 記下這是第幾次操作，隨快照送回去：前端用它估計延遲、校正自己角色的預測
      const seq = (raw as { seq?: unknown } | null)?.seq;
      if (typeof seq === 'number' && Number.isFinite(seq)) this.acks[client.sessionId] = { seq, age: 0 };
    },
    [ARENA_C2S.choice]: (client: Client, raw: unknown) => {
      const sim = this.sim;
      if (!sim || sim.phase !== 'event' || !this.accounts.has(client.sessionId)) return;
      const eventId = sim.snapshot().eventId;
      const optionId = (raw as { optionId?: unknown } | null)?.optionId;
      // 只接受這個事件真的有的選項；同一個事件只有第一個回應算數
      const valid = eventId && tutorialChoiceEvents[eventId]?.options.some((o) => o.id === optionId);
      if (valid) sim.resolveEvent(optionId as string);
    },
    [ARENA_C2S.mode]: (client: Client, raw: unknown) => {
      if (!this.accounts.has(client.sessionId)) return; // 旁觀者沒有角色
      const mode = (raw as { mode?: unknown } | null)?.mode;
      if (!isControlMode(mode) || mode === 'manual') return; // 介面只提供輔助與全自動
      this.modes.set(client.sessionId, mode);
      this.sim?.setControlMode(client.sessionId, mode);
    },
    [ARENA_C2S.upgrade]: (client: Client, raw: unknown) => {
      if (!this.accounts.has(client.sessionId)) return;
      const r = (raw ?? {}) as { offerId?: unknown; choice?: unknown };
      if (typeof r.offerId !== 'number' || typeof r.choice !== 'string') return;
      this.sim?.pickUpgrade(client.sessionId, r.offerId, r.choice); // 模擬會確認這張卡與選項真的是他的
    },
    [ARENA_C2S.signal]: (client: Client, raw: unknown) => {
      if (!this.accounts.has(client.sessionId)) return; // 旁觀者不能發訊號
      const kind = (raw as { kind?: unknown } | null)?.kind;
      if (!SIGNALS.some((s) => s.id === kind)) return;
      const now = Date.now();
      if (now - (this.lastSignalAt.get(client.sessionId) ?? 0) < SIGNAL_COOLDOWN_MS) return;
      this.lastSignalAt.set(client.sessionId, now);
      this.pendingEvents.push({ type: 'signal', id: client.sessionId, kind: kind as SignalId });
    },
  };

  onCreate(options: JoinOptions) {
    this.stage = STAGES[options?.levelId ?? ''] ?? stageVillage;
    this.roomId = makeRoomCode();
    this.state.runId = randomUUID();
    this.state.roomCode = this.roomId;
    this.state.stageId = this.stage.id;
    this.state.phase = 'gathering';
    this.state.hostId = '';
    this.state.difficulty = isDifficulty(options?.difficulty) ? options.difficulty : DEFAULT_DIFFICULTY;
    this.state.spectators = 0;
    this.setSimulationInterval((dtMs) => this.tick(dtMs / 1000), 1000 / SIM_HZ);
  }

  onAuth(client: Client, options: JoinOptions): Auth {
    // TODO(Phase 4)：用 Supabase 驗證 options.accessToken，取得真正的帳號 ID。
    const role: JoinRole = options?.role === 'spectator' ? 'spectator' : 'player';
    this.assertCanJoin(role);
    return { role, accountId: `guest-${client.sessionId}`, nickname: String(options?.nickname ?? '旅人').slice(0, 12) };
  }

  private assertCanJoin(role: JoinRole) {
    if (role === 'spectator') {
      if (this.spectators.size >= MAX_SPECTATORS) throw new ServerError(JOIN_ERROR.spectatorsFull, '旁觀連線已滿');
      return;
    }
    if (this.accounts.size >= TEAM_SIZE) throw new ServerError(JOIN_ERROR.roomFull, '這個房間已經有三位玩家');
    if (this.state.phase !== 'gathering') throw new ServerError(JOIN_ERROR.missionStarted, '這一趟使命已經開始');
  }

  onJoin(client: Client, options: JoinOptions, auth: Auth) {
    this.assertCanJoin(auth.role);
    if (auth.role === 'spectator') {
      this.spectators.add(client.sessionId);
      this.state.spectators = this.spectators.size;
      // 中途加入的旁觀者馬上拿到目前的畫面
      if (this.sim) client.send(ARENA_S2C.snap, packSnapshot(this.sim.snapshot()));
      return;
    }
    const used = new Set([...this.state.players.values()].map((p) => p.slot));
    const seat = new ArenaSeat();
    seat.nickname = auth.nickname;
    seat.slot = [0, 1, 2].find((s) => !used.has(s)) ?? 0;
    seat.connected = true;
    seat.character = isRoleId(options?.character) ? options.character : DEFAULT_ROLE;
    this.state.players.set(client.sessionId, seat);
    this.accounts.set(client.sessionId, auth.accountId);
    if (!this.state.hostId) this.state.hostId = client.sessionId;
  }

  onDrop(client: Client) {
    const seat = this.state.players.get(client.sessionId);
    if (seat) seat.connected = false;
    this.sim?.setConnected(client.sessionId, false);
    this.allowReconnection(client, RECONNECT_SECONDS);
  }

  onReconnect(client: Client) {
    const seat = this.state.players.get(client.sessionId);
    if (seat) seat.connected = true;
    this.sim?.setConnected(client.sessionId, true);
    if (this.sim) client.send(ARENA_S2C.snap, packSnapshot(this.sim.snapshot()));
  }

  onLeave(client: Client) {
    if (this.spectators.delete(client.sessionId)) {
      this.state.spectators = this.spectators.size;
      return;
    }
    this.state.players.delete(client.sessionId);
    this.accounts.delete(client.sessionId);
    this.lastSignalAt.delete(client.sessionId);
    this.modes.delete(client.sessionId);
    this.sim?.removePlayer(client.sessionId);
    // 房主離開：交給下一位
    if (this.state.hostId === client.sessionId) this.state.hostId = [...this.state.players.keys()][0] ?? '';
  }

  private startRun() {
    const players = [...this.state.players.entries()]
      .sort((a, b) => a[1].slot - b[1].slot)
      .map(([id, seat]) => ({ id, name: seat.nickname, look: LOOKS[seat.slot % 3]!, role: isRoleId(seat.character) ? seat.character : DEFAULT_ROLE, mode: this.modes.get(id) ?? DEFAULT_CONTROL_MODE }));
    if (players.length === 0) return;
    this.sim = new ArenaSim(this.stage, players, Math.floor(Math.random() * 1e9), isDifficulty(this.state.difficulty) ? this.state.difficulty : DEFAULT_DIFFICULTY);
    this.state.phase = 'playing';
  }

  private tick(dt: number) {
    const sim = this.sim;
    if (!sim || this.state.phase !== 'playing') return;
    for (let i = 0; i < SIM_SPEED; i++) sim.step(dt);
    for (const ack of Object.values(this.acks)) ack.age += dt * 1000; // 這次操作在模擬裡又生效了這麼久
    this.pendingEvents.push(...sim.drainEvents());

    this.snapAccumulator += dt;
    if (this.snapAccumulator >= 1 / SNAP_HZ || sim.phase !== 'playing') {
      this.snapAccumulator = 0;
      this.broadcast(ARENA_S2C.snap, packSnapshot({ ...sim.snapshot(), acks: this.acks }));
      if (this.pendingEvents.length > 0) {
        this.broadcast(ARENA_S2C.events, this.pendingEvents);
        this.pendingEvents = [];
      }
    }
    if (sim.phase === 'complete') void this.settle(sim);
  }

  /** 結算：只把個人成長寫入永久資料；當局狀態（含 Ekklesia 發展）一律丟棄。 */
  private async settle(sim: ArenaSim) {
    if (this.settled) return;
    this.settled = true;
    this.state.phase = 'settlement';
    const playerCount = sim.playerCount;
    const result = computeArenaResult(sim.stats, playerCount, Object.keys(sim.choices).length, sim.outcome);
    const base: Omit<ArenaSettlement, 'xpGranted' | 'totalXp' | 'skillPoints'> = {
      runId: this.state.runId,
      stageId: this.stage.id,
      stats: { ...sim.stats, seconds: Math.round(sim.stats.seconds) },
      outcome: sim.outcome,
      playerCount,
      difficulty: sim.difficulty,
      ekklesia: { ...result.ekklesia },
      ekklesiaStage: deriveStage(result.ekklesia),
      level: sim.level,
      players: sim.playerRuns(),
    };
    for (const client of this.clients) {
      const accountId = this.accounts.get(client.sessionId);
      if (!accountId || !services.growth) {
        client.send(ARENA_S2C.settlement, { ...base, xpGranted: 0, totalXp: null, skillPoints: null } satisfies ArenaSettlement);
        continue;
      }
      const { applied, profile } = await services.growth.grant(
        { idempotencyKey: grantKey(this.state.runId, accountId), accountId, runId: this.state.runId, xp: result.xp, reason: 'missionSettlement' },
        this.state.players.get(client.sessionId)?.nickname,
      );
      client.send(ARENA_S2C.settlement, {
        ...base,
        xpGranted: applied ? result.xp : 0,
        totalXp: profile.totalXp,
        skillPoints: profile.skillPoints,
      } satisfies ArenaSettlement);
    }
  }
}
