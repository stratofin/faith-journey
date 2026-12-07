// 生存關卡的「畫面來源」。
// 單人時模擬直接在手機上跑；連線時模擬在伺服器跑。畫面與介面只認 ArenaSource，不管是哪一種。

import { Client, type Room } from '@colyseus/sdk';
import { getControlMode, subscribeControlMode } from '../game/input/controlMode';
import {
  ARENA_C2S,
  ARENA_ROOM,
  ARENA_S2C,
  ArenaSim,
  DEFAULT_DIFFICULTY,
  DEFAULT_ROLE,
  PREDICT_SNAP_DISTANCE,
  SelfPredictor,
  isRoleId,
  unpackSnapshot,
  type ControlMode,
  type PackedSnapshot,
  isDifficulty,
  STAGES,
  computeArenaResult,
  deriveStage,
  stageVillage,
  type ArenaEvent,
  type ArenaInput,
  type ArenaSettlement,
  type ArenaSnapshot,
  type Difficulty,
  type RoleId,
  type JoinRole,
  type SignalId,
  type StageDef,
} from '@faith/shared';

export interface LobbyInfo {
  code: string;
  phase: 'gathering' | 'playing' | 'settlement';
  hostId: string;
  difficulty: Difficulty;
  spectators: number;
  players: { id: string; nickname: string; slot: number; connected: boolean; character: RoleId }[];
}

export type ConnectionStatus = 'connected' | 'reconnecting' | 'closed';

/** 單人模擬一小步最長多久（秒）。一格畫面比這個長就切成幾步 */
const MAX_STEP = 1 / 60;
const SNAP_DISTANCE = PREDICT_SNAP_DISTANCE;

export interface ArenaSource {
  readonly stage: StageDef;
  readonly myId: string;
  readonly role: JoinRole;
  readonly online: boolean;
  /** 要畫在畫面上的狀態；還沒開始時是 null */
  snapshot(): ArenaSnapshot | null;
  /**
   * 每一個畫面更新呼叫一次：交出這一刻的操作，並把狀態推進到現在。
   * 單人：直接用這一格的時間推進模擬，按下去的同一格就會動。
   * 連線：操作一有變化立刻送出；自己的角色先行預測，其他人與黑影在兩份快照之間內插。
   * input 是 null 表示只看不操作（投影旁觀）。
   */
  frame(deltaMs: number, input: ArenaInput | null): void;
  /** 回應信仰事件 */
  choose(optionId: string): void;
  signal(kind: SignalId): void;
  /** 房主出發（連線用） */
  start(): void;
  /** 房主在出發前選難度（連線用） */
  setDifficulty(difficulty: Difficulty): void;
  /** 出發前改自己的角色（連線用） */
  setCharacter(character: RoleId): void;
  lobby(): LobbyInfo | null;
  onEvents(cb: (events: ArenaEvent[]) => void): () => void;
  onSettlement(cb: (s: ArenaSettlement) => void): () => void;
  onLobby(cb: (l: LobbyInfo) => void): () => void;
  onStatus(cb: (s: ConnectionStatus) => void): () => void;
  /** 切換自己的操作模式（輔助／全自動） */
  setControlMode(mode: ControlMode): void;
  /** 選升級（三選一） */
  pickUpgrade(offerId: number, choice: string): void;
  /** 暫停（只有單人做得到；連線時其他人還在玩，不會停） */
  setPaused(paused: boolean): void;
  stop(): void;
}

class Emitter<T> {
  private subs = new Set<(v: T) => void>();
  on(cb: (v: T) => void) {
    this.subs.add(cb);
    return () => this.subs.delete(cb);
  }
  emit(v: T) {
    this.subs.forEach((cb) => cb(v));
  }
}


/** 單人：模擬在本機跑，不需要伺服器 */
export class LocalArenaSource implements ArenaSource {
  /** 這一關（無限巴別：每爬上一層就換成新的地圖） */
  get stage(): StageDef {
    return this.sim.stage;
  }
  readonly myId = 'me';
  readonly role = 'player' as const;
  readonly online = false;
  private sim: ArenaSim;
  private events = new Emitter<ArenaEvent[]>();
  private settlement = new Emitter<ArenaSettlement>();
  private settled = false;
  private view: ArenaSnapshot;
  private paused = false;
  private offMode: () => void;
  /** 每一趟自己的編號（成績紀錄用來分辨不同的一趟） */
  private readonly runId = `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

  constructor(nickname: string, difficulty: Difficulty = DEFAULT_DIFFICULTY, role: RoleId = DEFAULT_ROLE, stageId = stageVillage.id) {
    this.sim = new ArenaSim(STAGES[stageId] ?? stageVillage, [{ id: this.myId, name: nickname, look: 'p1', role, mode: getControlMode() }], Math.floor(Math.random() * 1e9), difficulty);
    this.view = this.sim.snapshot();
    // 設定裡切換操作模式：下一步就生效
    this.offMode = subscribeControlMode(() => this.setControlMode(getControlMode()));
  }

  /**
   * 跟著畫面更新推進模擬：這一格讀到的操作，這一格就生效、這一格就畫出來，中間沒有等待。
   * 一格的時間太長（畫面卡了一下）就切成幾小步，碰撞才不會穿過去；最多補 0.1 秒，再長就當作暫停。
   * 分頁被切到背景時畫面不更新，遊戲也跟著停住。
   */
  frame = (deltaMs: number, input: ArenaInput | null) => {
    if (input) this.sim.setInput(this.myId, input);
    if (!this.paused) {
      const dt = Math.min(0.1, Math.max(0, deltaMs / 1000));
      const steps = Math.max(1, Math.ceil(dt / MAX_STEP));
      for (let i = 0; i < steps; i++) this.advance(dt / steps);
    }
    this.view = this.sim.snapshot();
  };

  private advance(dt: number) {
    this.sim.step(dt);
    const events = this.sim.drainEvents();
    if (events.length > 0) this.events.emit(events);
    if (this.sim.phase === 'complete' && !this.settled) {
      this.settled = true;
      const result = computeArenaResult(this.sim.stats, 1, Object.keys(this.sim.choices).length, this.sim.outcome);
      this.settlement.emit({
        runId: this.runId,
        stageId: this.stage.id,
        stats: { ...this.sim.stats, seconds: Math.round(this.sim.stats.seconds) },
        outcome: this.sim.outcome,
        playerCount: 1,
        difficulty: this.sim.difficulty,
        ekklesia: { ...result.ekklesia },
        ekklesiaStage: deriveStage(result.ekklesia),
        xpGranted: result.xp,
        // 單人離線沒有經過伺服器，成長不會被保存
        totalXp: null,
        skillPoints: null,
        level: this.sim.level,
        floor: this.stage.endless ? this.sim.floor : undefined,
        players: this.sim.playerRuns(),
      });
    }
  }

  snapshot = () => this.view;
  choose = (optionId: string) => this.sim.resolveEvent(optionId);
  signal = () => {};
  start = () => {};
  setDifficulty = () => {};
  setCharacter = () => {};
  lobby = () => null;
  onEvents = (cb: (e: ArenaEvent[]) => void) => this.events.on(cb);
  onSettlement = (cb: (s: ArenaSettlement) => void) => this.settlement.on(cb);
  onLobby = () => () => {};
  onStatus = () => () => {};
  setControlMode = (mode: ControlMode) => this.sim.setControlMode(this.myId, mode);
  pickUpgrade = (offerId: number, choice: string) => {
    this.sim.pickUpgrade(this.myId, offerId, choice);
    this.view = this.sim.snapshot();
  };
  /** 教學：先擋住第 index 個目標以後的目標（null 放行） */
  setGate = (index: number | null) => this.sim.setGate(index);
  /** 教學：讓大絕招馬上集滿（教到「!」那一步時） */
  fillCharge = () => this.sim.setCharge(this.myId, 100);
    setPaused = (paused: boolean) => {
    this.paused = paused;
  };
  stop = () => this.offMode();
}

const serverUrl = import.meta.env.VITE_SERVER_URL ?? `ws://${location.hostname}:2567`;

interface RoomStateView {
  roomCode: string;
  stageId: string;
  phase: LobbyInfo['phase'];
  hostId: string;
  difficulty?: string;
  spectators: number;
  players?: { forEach(cb: (p: { nickname: string; slot: number; connected: boolean; character?: string }, id: string) => void): void };
}

/** 連線：模擬在伺服器跑，這裡只收快照、送操作 */
export class NetArenaSource implements ArenaSource {
  readonly online = true;
  /** 最新、以及前一份伺服器快照 */
  private snap: ArenaSnapshot | null = null;
  private prev: ArenaSnapshot | null = null;
  private snapAt = 0;
  /** 兩份快照之間隔多久（毫秒，持續估計） */
  private interval = 50;
  /** 這一格要畫的狀態：其他人與黑影是內插出來的，自己是預測出來的 */
  private view: ArenaSnapshot | null = null;
  private events = new Emitter<ArenaEvent[]>();
  private settlement = new Emitter<ArenaSettlement>();
  private lobbyChanged = new Emitter<LobbyInfo>();
  private status = new Emitter<ConnectionStatus>();
  private lastSettlement: ArenaSettlement | null = null;
  /** 自己角色的預測與對帳 */
  private predictor: SelfPredictor | null = null;
  private lastKey = '';
  private seq = 0;
  private offMode: () => void = () => {};

  /** 從送出操作到在快照裡看到結果，大約要多久（毫秒；偵錯用） */
  get lag() {
    return this.predictor?.lag ?? 0;
  }

  private constructor(
    private room: Room,
    readonly role: JoinRole,
  ) {
    room.onMessage(ARENA_S2C.snap, (s: PackedSnapshot) => this.receive(unpackSnapshot(s)));
    if (role === 'player') {
      this.room.send(ARENA_C2S.mode, { mode: getControlMode() });
      this.offMode = subscribeControlMode(() => this.setControlMode(getControlMode()));
    }
    room.onMessage(ARENA_S2C.events, (e: ArenaEvent[]) => this.events.emit(e));
    room.onMessage(ARENA_S2C.settlement, (s: ArenaSettlement) => {
      this.lastSettlement = s;
      this.settlement.emit(s);
    });
    room.onStateChange(() => {
      const l = this.lobby();
      if (l) this.lobbyChanged.emit(l);
    });
    room.onDrop(() => this.status.emit('reconnecting'));
    room.onReconnect(() => this.status.emit('connected'));
    room.onLeave(() => this.status.emit('closed'));
  }

  static async create(nickname: string, character: RoleId = DEFAULT_ROLE, levelId: string = stageVillage.id): Promise<NetArenaSource> {
    return new NetArenaSource(await new Client(serverUrl).create(ARENA_ROOM, { nickname, role: 'player', character, levelId }), 'player');
  }

  static async join(code: string, nickname: string, role: JoinRole, character: RoleId = DEFAULT_ROLE): Promise<NetArenaSource> {
    return new NetArenaSource(await new Client(serverUrl).joinById(code.trim().toUpperCase(), { nickname, role, character }), role);
  }

  get myId() {
    return this.room.sessionId;
  }

  get stage(): StageDef {
    return STAGES[(this.room.state as RoomStateView | undefined)?.stageId ?? ''] ?? stageVillage;
  }

  snapshot = () => this.view ?? this.snap;

  private receive(s: ArenaSnapshot) {
    const now = performance.now();
    if (this.snap) this.interval = this.interval * 0.8 + Math.min(200, now - this.snapAt) * 0.2;
    this.prev = this.snap;
    this.snap = s;
    this.snapAt = now;

    this.predictor?.onSnapshot(s, now);
  }

  frame = (deltaMs: number, input: ArenaInput | null) => {
    const snap = this.snap;
    if (!snap) return;
    const now = performance.now();

    // 操作：一有變化立刻送出，不等固定的間隔
    if (input && this.role === 'player') {
      const key = `${input.moveX},${input.moveY},${input.fire}`;
      if (key !== this.lastKey || input.dash || input.burst) {
        this.lastKey = key;
        this.seq += 1;
        (this.predictor ??= new SelfPredictor(this.stage, this.myId)).noteSent(this.seq, now, deltaMs);
        this.room.send(ARENA_C2S.input, { ...input, seq: this.seq });
      }
    }

    // 其他人、黑影、暗球：畫在前一份與最新一份快照之間，動作才是連續的
    const prev = this.prev;
    const a = prev ? Math.min(1, (now - this.snapAt) / this.interval) : 1;
    const mix = <T extends { id: string | number; x: number; y: number }>(cur: T[], old: T[] | undefined): T[] => {
      if (!old || a >= 1) return cur;
      const byId = new Map(old.map((o) => [o.id, o]));
      return cur.map((c) => {
        const o = byId.get(c.id);
        // 一下子移動很遠（被推開、回到安全點）就不內插，直接跳過去
        if (!o || Math.hypot(c.x - o.x, c.y - o.y) > SNAP_DISTANCE) return c;
        return { ...c, x: o.x + (c.x - o.x) * a, y: o.y + (c.y - o.y) * a };
      });
    };
    const view: ArenaSnapshot = { ...snap, players: mix(snap.players, prev?.players), shadows: mix(snap.shadows, prev?.shadows), shots: mix(snap.shots, prev?.shots) };
    // 特別關卡：耶穌與飛來的石頭也在兩份快照之間內插
    if (snap.escort) {
      const e = snap.escort;
      const o = prev?.escort;
      const near = o && a < 1 && Math.hypot(e.x - o.x, e.y - o.y) < SNAP_DISTANCE;
      view.escort = {
        ...e,
        x: near ? o.x + (e.x - o.x) * a : e.x,
        y: near ? o.y + (e.y - o.y) * a : e.y,
        flying: mix(e.flying, o?.flying),
      };
    }

    // 自己：按下去馬上動，不等伺服器
    if (input && this.role === 'player') {
      const mine = (this.predictor ??= new SelfPredictor(this.stage, this.myId)).step(snap, input, deltaMs / 1000, now);
      if (mine) {
        view.players = view.players.map((p) => {
          if (p.id !== this.myId) return p;
          const real = snap.players.find((q) => q.id === this.myId) ?? p;
          const moving = mine.walking ? Math.hypot(input.moveX, input.moveY) > 0.12 : real.moving;
          const facing = mine.walking && Math.abs(input.moveX) > 0.12 ? (input.moveX > 0 ? 1 : -1) : real.facing;
          return { ...real, x: mine.x, y: mine.y, moving, facing };
        });
      }
    }
    this.view = view;
  };

  choose = (optionId: string) => {
    if (this.role === 'player') this.room.send(ARENA_C2S.choice, { optionId });
  };

  signal = (kind: SignalId) => {
    if (this.role === 'player') this.room.send(ARENA_C2S.signal, { kind });
  };

  start = () => this.room.send(ARENA_C2S.start);
  setDifficulty = (difficulty: Difficulty) => this.room.send(ARENA_C2S.difficulty, { difficulty });
  setCharacter = (character: RoleId) => this.room.send(ARENA_C2S.character, { character });

  /** 第一次同步完成前狀態還是空的，那段時間回傳 null */
  lobby = (): LobbyInfo | null => {
    const s = this.room.state as RoomStateView | undefined;
    if (!s?.players || !s.roomCode) return null;
    const players: LobbyInfo['players'] = [];
    s.players.forEach((p, id) => players.push({ id, nickname: p.nickname, slot: p.slot, connected: p.connected, character: isRoleId(p.character) ? p.character : DEFAULT_ROLE }));
    players.sort((a, b) => a.slot - b.slot);
    return { code: s.roomCode, phase: s.phase, hostId: s.hostId, difficulty: isDifficulty(s.difficulty) ? s.difficulty : DEFAULT_DIFFICULTY, spectators: s.spectators, players };
  };

  onEvents = (cb: (e: ArenaEvent[]) => void) => this.events.on(cb);
  onSettlement = (cb: (s: ArenaSettlement) => void) => {
    if (this.lastSettlement) cb(this.lastSettlement);
    return this.settlement.on(cb);
  };
  onLobby = (cb: (l: LobbyInfo) => void) => {
    const l = this.lobby();
    if (l) cb(l);
    return this.lobbyChanged.on(cb);
  };
  onStatus = (cb: (s: ConnectionStatus) => void) => this.status.on(cb);
  setControlMode = (mode: ControlMode) => {
    if (this.role === 'player') this.room.send(ARENA_C2S.mode, { mode });
  };
  pickUpgrade = (offerId: number, choice: string) => {
    if (this.role === 'player') this.room.send(ARENA_C2S.upgrade, { offerId, choice });
  };
  setPaused = () => {};
  stop = () => {
    this.offMode();
    void this.room.leave();
  };
}

/** 目前這一局的來源。標題或大廳建立後放在這裡，場景與介面從這裡取用。 */
export const arena: { current: ArenaSource | null } = { current: null };

// 自動化測試用：網址加上 ?debug 才會掛上
if (new URLSearchParams(location.search).has('debug')) {
  (window as unknown as { __arena?: typeof arena }).__arena = arena;
}
