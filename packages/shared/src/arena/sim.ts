// 生存關卡的模擬（純邏輯，不含任何畫面）。
// 單人時在手機上直接跑；連線時在伺服器跑，結果以快照送給每個人。兩邊是同一份程式。

import type { ArenaOutcome,
  Difficulty,
  ArenaEvent,
  ArenaInput,
  ArenaPhase,
  ArenaSnapshot,
  ArenaStats,
  EscortDef,
  EscortSnap,
  NpcDef,
  ObjectiveDef,
  ShadowKind,
  StageDef,
  Vec,
} from './types';
import { EMPTY_INPUT } from './types';
import type { SourcedText } from '../content';
import { FERVENT_AFTER, HIDE, kitOf, type RoleId, type RoleKit } from './roles';
import { SpatialGrid } from './grid';
import { babelFloor } from './babel';
import { emptyRunStats, type PlayerRunStats } from './runStats';
import { LIGHT, UPGRADES, kitWith, modsOf, rollOffer, type Loadout, type RunMods, type UpgradeId } from './upgrades';
import { planAuto, NO_PLAN, type AutoPlan, type AutoShadow, type ControlMode } from './autocast';
import type { Rect } from '../sim';

// ───────── 數值 ─────────

export const ARENA = {
  playerRadius: 16,
  moveSpeed: 190,
  maxHp: 100,
  /** 提燈：按住時，每隔一小段時間朝一個方向照出一片寬三角形的光，範圍內的黑影都會被照到 */
  lightCooldown: 0.38,
  /** 光能照多遠 */
  coneRange: 300,
  /** 寬三角形的半角（弧度）；0.6 約 34 度，整片約 69 度 */
  coneHalf: 0.6,
  /** 按著提燈改變移動方向時，光轉過去的速度（弧度／秒）。轉 90 度約 0.35 秒，途中會照出一兩片光，形成掃射 */
  sweepSpeed: 4.5,
  /** 盾牌衝刺：短距離衝刺，期間不會受傷 */
  dashSpeed: 760,
  dashTime: 0.18,
  dashInvincible: 0.4,
  dashCooldown: 2.4,
  /**
   * 晨光：集滿後朝角色前進的方向放出一道弧形的光。
   * 光往前推進（攻）：碰到的黑影受到重創；推到最遠處後停留一會兒，成為一道光牆（守）：
   * 擋下暗球，碰到它的黑影也會被照到；被光掃過的隊友恢復體力，倒下的會被扶起。
   */
  waveHalf: 0.8,
  waveSpeed: 430,
  waveMax: 250,
  waveLinger: 1.6,
  waveThickness: 44,
  waveDamage: 3,
  waveHeal: 30,
  chargePerDispel: 9,
  chargePerRescue: 30,
  /** 扶起隊友 */
  reviveRange: 50,
  reviveSeconds: 2.2,
  reviveHp: 50,
  /** 全隊倒下後，幾秒回到安全點 */
  respawnSeconds: 3,
  respawnHp: 70,
  rescueRange: 70,
  rescueSeconds: 4,
  eventRange: 72,
  pickupHeal: 25,
  hurtInvincible: 0.7,
  /** 聖經：每隔一段時間隨機掉在玩家附近的地上；撿到的人無敵 blessSeconds 秒 */
  bibleFirst: 12,
  bibleEveryMin: 22,
  bibleEveryMax: 36,
  /** 掉在地上多久沒人撿就消失 */
  bibleLife: 30,
  /** 同時最多幾本 */
  bibleMax: 2,
  bibleReach: 32,
  blessSeconds: 10,
  mudSlow: 0.55,
} as const;

/** 提燈的光能照多遠（世界單位） */
export const LIGHT_RANGE = ARENA.coneRange;

interface ShadowSpec {
  hp: number;
  speed: number;
  radius: number;
  damage: number;
}

export const SHADOWS: Record<ShadowKind, ShadowSpec> = {
  /** 恐懼：小而快，直直衝過來，碰到人就散掉 */
  fear: { hp: 1, speed: 122, radius: 15, damage: 10 },
  /** 謠言：保持距離，吐出緩慢的暗球 */
  rumor: { hp: 2, speed: 74, radius: 17, damage: 8 },
  /** 冷漠：又大又慢，靠近它的人會被拖慢 */
  apathy: { hp: 5, speed: 46, radius: 28, damage: 18 },
  /** 焦慮：小小的，跑得快但歪歪扭扭，一直抖；一碰就散 */
  anxiety: { hp: 1, speed: 135, radius: 12, damage: 6 },
  /** 內耗：在你身邊一圈一圈繞，越繞越近 */
  rumination: { hp: 2, speed: 95, radius: 15, damage: 8 },
  /** 孤獨：慢慢跟著身邊最沒有同伴的人；靠在身邊時，體力一點一點被耗掉 */
  loneliness: { hp: 4, speed: 52, radius: 22, damage: 5 },
  /** 小黑黑（特別關卡）：不找玩家，一路往耶穌靠過去，攀在十字架上；困難時要照兩次 */
  grasp: { hp: 1, speed: 64, radius: 14, damage: 0 },
  /** 風浪（第二章）：又大又慢，要照好幾下才散；壓在船上讓船晃得特別厲害 */
  billow: { hp: 3, speed: 40, radius: 26, damage: 10 },
};

/** 特別關卡：陪耶穌走往各各他的路 */
/**
 * 船（第二章）：calmAt 預設多少個黑影開始晃；sway 低於 calmSway 算「穩住」；
 * 晃起來時推人的速度（rockPush × 超出的程度）與來回的快慢（rockSpeed）。
 */
export const BOAT = { calmAt: 12, calmSway: 0.5, rockPush: 260, rockSpeed: 2.4, billowWeight: 2 } as const;

const deckCenter = (d: Rect): Vec => ({ x: d.x + d.w / 2, y: d.y + d.h / 2 });

/** 送食物（五餅二魚）：一次最多拿幾份、要走多近才分得到、分一份要多久 */
export const DELIVER = { carry: 4, range: 110, giveSeconds: 0.35, dropEvery: 3 } as const;

export const ESCORT = {
  /** 出發前停一下，讓玩家看清楚狀況 */
  startDelay: 2.5,
  /** 重擔讓耶穌變慢：重擔到 stopAt 時，速度剩 1 - slowAtStop */
  slowAtStop: 0.6,
  /** 石頭飛行的速度；從路旁人群後面丟過來，大約兩秒後落到耶穌身上 */
  stoneSpeed: 240,
  stoneRadius: 10,
  /** 玩家替耶穌擋下石頭時受的傷（會再乘上難度） */
  stoneDamage: 7,
  /** 石頭砸中耶穌的距離 */
  stoneHit: 26,
  /** 站在耶穌身邊多近可以搬開壓在身上的石頭；一個人搬一顆要幾秒 */
  liftRange: 78,
  liftSeconds: 0.9,
  /** 小黑黑攀上來的距離 */
  graspReach: 30,
  /** 同時最多幾個小黑黑（包含已經攀著的） */
  graspMax: 16,
  /** 耶穌停下來時，石頭與小黑黑來得慢一些（給玩家清理的機會） */
  stoppedCalm: 0.45,
  /** 壓在身上的石頭最多比 stopAt 多幾顆（不會無止境地堆上去） */
  stuckOver: 3,
  /** 全隊倒下時，回到耶穌身後多遠的路上 */
  respawnBehind: 140,
} as const;

const RUMOR_SHOT = { speed: 170, life: 2.3, damage: 12, every: 2.3, radius: 8 };
export const APATHY_AURA = 95;
const ROCK = { warn: 0.95, radius: 36, damage: 20 };
const THORN_DAMAGE = 14;
const THORN_WARN = 0.55;

// ───────── 內部狀態 ─────────

interface Player {
  id: string;
  name: string;
  look: string;
  role: RoleId | null;
  kit: RoleKit;
  /** 操作模式：manual 手動、assist 輔助、auto 全自動（見 autocast.ts） */
  mode: ControlMode;
  /** 自動瞄準給的晨光方向（null：照前進的方向） */
  burstAim: number | null;
  /** 這一趟做了什麼（旅人圖卡用，只存在當局） */
  run: PlayerRunStats;
  /** 這一趟拿到的升級（只存在當局） */
  loadout: Loadout;
  mods: RunMods;
  /** 還沒選的升級（每升一級一張） */
  offers: { offerId: number; choices: UpgradeId[] }[];
  /** 共用技能的計時：環繞的光的角度、回聲與尋路的光的冷卻 */
  orbitA: number;
  echoT: number;
  seekerT: number;
  /** 環繞的光：每個黑影下一次能再被碰到的時間 */
  orbitHit: Map<number, number>;
  /** 第二顆按鈕存了幾次（可以有小數：正在恢復中） */
  dashCharges: number;
  /** 這一次衝刺已經穿過的黑影（傳道） */
  dashHit: Set<number>;
  /** 站著不動多久了（村民躲藏用） */
  stillT: number;
  hidden: boolean;
  /** 連續移動多久了（傳道的熱切） */
  movingT: number;
  /** 敲鑼的加速還剩多久 */
  hasteT: number;
  hasteMul: number;
  x: number;
  y: number;
  hp: number;
  down: boolean;
  revive: number;
  facing: number;
  moving: boolean;
  input: ArenaInput;
  wantDash: boolean;
  wantBurst: boolean;
  fireCd: number;
  dashCd: number;
  dashT: number;
  dashX: number;
  dashY: number;
  inv: number;
  hurtT: number;
  charge: number;
  aimX: number;
  aimY: number;
  /** 光照的角度；按著提燈時以固定速度轉向背後 */
  aimAngle: number;
  wasFiring: boolean;
  /** 前進的方向（最近一次移動的方向），晨光朝這裡放 */
  headX: number;
  headY: number;
  /** 剛照出一片光（畫面閃一下用） */
  flashT: number;
  /** 撿到聖經後的無敵還剩多久 */
  blessT: number;
  /** 送食物：手上拿著幾份、下一份還要等多久才能分出去 */
  carry: number;
  giveT: number;
  dropT: number;
  connected: boolean;
}

/** 晨光放出的弧形光 */
interface Wave {
  id: number;
  x: number;
  y: number;
  angle: number;
  r: number;
  /** 推到最遠處之後停留了多久 */
  linger: number;
  half: number;
  speed: number;
  max: number;
  lingerMax: number;
  damage: number;
  owner: string;
  hitShadows: Set<number>;
  touched: Set<string>;
  /** 回聲（共用技能）：只照黑影，不擋暗球、不恢復隊友 */
  echo?: boolean;
}

/** 尋路的光：飛向黑影的一道光 */
interface Bolt {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  pierce: number;
  damage: number;
  owner: string;
  hit: Set<number>;
}

/** 黑影散去後留下的光點 */
interface Mote {
  id: number;
  x: number;
  y: number;
  value: number;
}

interface Shadow {
  id: number;
  kind: ShadowKind;
  x: number;
  y: number;
  hp: number;
  hitT: number;
  shotCd: number;
  /** 被鑼聲震住還剩多久 */
  stunT: number;
  /** 吐不出暗球還剩多久（謠言） */
  silenceT: number;
  /** 小黑黑：攀在十字架上，以及攀著的位置（相對於耶穌） */
  cling?: boolean;
  ox?: number;
  oy?: number;
}

/** 飛向耶穌的石頭 */
interface Stone {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  tx: number;
  ty: number;
  life: number;
}

/** 留在地上的圈 */
interface Zone {
  id: number;
  kind: 'mark' | 'rest' | 'lamp';
  x: number;
  y: number;
  r: number;
  life: number;
  max: number;
  owner: string;
  /** 燈臺：距離下一次照亮還有多久 */
  tick: number;
  every: number;
  damage: number;
  heal: number;
  pulseT: number;
}

interface Shot {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  kind: 'dark';
  owner: string;
}

interface Rock {
  id: number;
  x: number;
  y: number;
  t: number;
}

interface Npc extends NpcDef {
  state: 'trapped' | 'rescued' | 'waiting' | 'hungry' | 'fed';
  progress: number;
}

export interface ArenaPlayerInit {
  id: string;
  name: string;
  /** 造型；有指定角色時以角色的造型為準 */
  look: string;
  /** 角色；不指定就是原本的提燈、盾牌、晨光 */
  role?: RoleId | null;
  /** 操作模式；不指定就是 manual（手動，測試用） */
  mode?: ControlMode;
}

const len = (x: number, y: number) => Math.hypot(x, y);
const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
/** 兩個角度之間的夾角（0～π） */
const angleDiff = (a: number, b: number) => {
  let d = Math.abs(a - b) % (Math.PI * 2);
  if (d > Math.PI) d = Math.PI * 2 - d;
  return d;
};
const inRect = (p: Vec, r: Rect, pad = 0) => p.x > r.x - pad && p.x < r.x + r.w + pad && p.y > r.y - pad && p.y < r.y + r.h + pad;

/** 可重現的亂數（同樣的種子，每次結果都一樣，方便測試） */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 把不可信的輸入整理成安全範圍（伺服器收到訊息時一定要先過這關） */
/**
 * 難度。只影響黑影的數量與造成的傷害；關卡內容、目標、結算的經驗都一樣
 *（獎勵的是把人帶回來，不是打倒多少東西）。
 */
export const DIFFICULTY: Record<Difficulty, { label: string; hint: string; spawnRate: number; maxShadows: number; damage: number }> = {
  easy: { label: '簡單', hint: '黑影比較少，受的傷比較輕', spawnRate: 0.75, maxShadows: 0.75, damage: 0.6 },
  hard: { label: '困難', hint: '黑影又多又快出現，受的傷比較重', spawnRate: 1.6, maxShadows: 1.6, damage: 1.5 },
};
/**
 * Survivors 式的大量黑影：在每個目標原本的出現設定上，再乘上這些倍率。
 * 上限是全場同時存在的黑影；到上限時，離所有人最遠的黑影會被收回、在玩家附近重新出現，讓壓力留在身邊。
 */
export const HORDE = {
  spawnRate: 14,
  maxShadows: 10,
  cap: { easy: 360, hard: 600 } as Record<Difficulty, number>,
  /** 多人時上限再放大，但不超過這個數 */
  coopCap: 720,
  /** 時間越久越密：每過 density 秒多 100%，最多兩倍 */
  density: 600,
  /** 離所有人超過這麼遠的黑影，到上限時會被收回 */
  recycleFar: 820,
  /** 黑影之間輕輕互相推開 */
  separation: 0.5,
} as const;

export const DEFAULT_DIFFICULTY: Difficulty = 'easy';
/** 困難模式：全隊倒下第幾次就失敗、要重來 */
export const HARD_FALL_LIMIT = 3;
export const isDifficulty = (v: unknown): v is Difficulty => v === 'easy' || v === 'hard';

/**
 * 把一個圓（角色）移動一小段，並從障礙物與地圖邊界推出去。
 * 模擬用它；連線時前端也用同一段程式預先移動自己的角色，兩邊結果才會一致。
 */
/** 特別關卡：路兩旁擠滿了人，玩家只能在路上（耶穌走的路線上下這個範圍內）活動 */
export const ESCORT_LANE = { north: 150, south: 160 } as const;

/** 路線在 x 這個位置的 y（路線是一段一段的直線） */
export function pathYAt(path: readonly Vec[], x: number): number {
  if (x <= path[0]!.x) return path[0]!.y;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]!;
    const b = path[i]!;
    if (x <= b.x) return a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x || 1);
  }
  return path[path.length - 1]!.y;
}

export function moveCircleIn(stage: StageDef, p: Vec, dx: number, dy: number, r: number) {
  p.x = clamp(p.x + dx, r, stage.width - r);
  p.y = clamp(p.y + dy, r, stage.height - r);
  if (stage.escort?.throng) {
    const py = pathYAt(stage.escort.path, p.x);
    // 過橋的地方路只有橋那麼寬，不然會被夾在路邊與溪水的角落裡
    const onBridge = stage.obstacles.some((o) => o.kind === 'water' && p.x > o.x - 70 && p.x < o.x + o.w + 70);
    const n = onBridge ? 70 : ESCORT_LANE.north;
    const s = onBridge ? 70 : ESCORT_LANE.south;
    p.y = clamp(p.y, py - n, py + s);
  }
  for (const o of stage.obstacles) {
    const cx = clamp(p.x, o.x, o.x + o.w);
    const cy = clamp(p.y, o.y, o.y + o.h);
    const ox = p.x - cx;
    const oy = p.y - cy;
    const d = len(ox, oy);
    if (d >= r) continue;
    if (d > 0.001) {
      p.x = cx + (ox / d) * r;
      p.y = cy + (oy / d) * r;
    } else {
      // 圓心在障礙物裡面：從最近的一邊推出去
      const left = p.x - o.x;
      const right = o.x + o.w - p.x;
      const top = p.y - o.y;
      const bottom = o.y + o.h - p.y;
      const m = Math.min(left, right, top, bottom);
      if (m === left) p.x = o.x - r;
      else if (m === right) p.x = o.x + o.w + r;
      else if (m === top) p.y = o.y - r;
      else p.y = o.y + o.h + r;
    }
  }
}

export function sanitizeArenaInput(raw: unknown): ArenaInput {
  const r = (raw ?? {}) as Partial<Record<keyof ArenaInput, unknown>>;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, -1, 1) : 0);
  return {
    moveX: num(r.moveX),
    moveY: num(r.moveY),
    fire: r.fire === true,
    dash: r.dash === true,
    burst: r.burst === true,
  };
}

export class ArenaSim {
  /** 這一關（無限巴別：每爬上一層就換成新的地圖） */
  stage: StageDef;
  phase: ArenaPhase = 'playing';
  /** 亂數種子（無限巴別用它生成每一層的地圖） */
  readonly seed: number;
  /** 無限巴別：現在在第幾層 */
  floor = 1;
  /** 撐下去的目標：已經撐了幾秒 */
  private surviveT = 0;
  private time = 0;
  private rand: () => number;
  private nextId = 1;
  private players = new Map<string, Player>();
  private shadows: Shadow[] = [];
  private shots: Shot[] = [];
  private waves: Wave[] = [];
  private zones: Zone[] = [];
  private rocks: Rock[] = [];
  private npcs: Npc[] = [];
  /** 照散目標：已經照散了幾個 */
  private purged = 0;
  /** 船搖晃的程度、穩住船累積的時間 */
  private sway = 0;
  private steadyT = 0;
  /** 收拾目標：地上還沒撿起來的零碎 */
  private items: Vec[] = [];
  private pickups: { id: number; x: number; y: number }[] = [];
  /** 掉在地上的聖經（verse：這一關經文裡的第幾句） */
  private bibles: { id: number; x: number; y: number; life: number; verse: number }[] = [];
  private bibleT: number = ARENA.bibleFirst;
  private lastVerse = -1;
  /** 這一關的經文：每個目標的「耶穌怎麼做」（同一處經文只算一次） */
  readonly verses: SourcedText[];
  private objectiveIndex = 0;
  /** 教學用：第 gate 個目標（含）之後先不完成，等畫面上的教學卡教完再放行；null 表示不擋 */
  private gate: number | null = null;
  private holdProgress = 0;
  private spawnT = 0;
  private rockT = new Map<string, number>();
  private allDownT = 0;
  private checkpoint: Vec;
  private pendingEvent: string | null = null;
  private events: ArenaEvent[] = [];
  // ───── 當局升級：光點全隊共享 ─────
  private motes: Mote[] = [];
  private bolts: Bolt[] = [];
  private runLevel = 1;
  private runLight = 0;
  private offerRand: () => number;
  private shadowGrid = new SpatialGrid<Shadow>(48);
  /** 信仰事件中玩家做的選擇（事件代號 → 選項代號），結算時可以回顧 */
  readonly choices: Record<string, string> = {};
  readonly stats: ArenaStats = { dispelled: 0, rescued: 0, falls: 0, revives: 0, seconds: 0 };
  /** 結束的方式（特別關卡：走到了，或時間到了） */
  outcome: ArenaOutcome = null;

  // ───── 特別關卡：耶穌走的路 ─────
  /** 路上每個路點距起點多遠 */
  private pathAt: number[] = [];
  private pathLen = 0;
  /** 耶穌已經走了多遠 */
  private jesusS = 0;
  private jesus = { x: 0, y: 0, facing: 1, moving: false };
  private stopped = false;
  /** 砸中、還壓在身上的石頭 */
  private stuck = 0;
  private liftT = 0;
  private stones: Stone[] = [];
  private stoneT = 0;
  private graspT = 0;
  private escortT = 0;

  readonly difficulty: Difficulty;

  constructor(stage: StageDef, players: ArenaPlayerInit[], seed = 1, difficulty: Difficulty = DEFAULT_DIFFICULTY) {
    this.seed = seed;
    // 無限巴別：第一層的地圖也依這一趟的亂數種子生成
    if (stage.endless) stage = babelFloor(seed, 1);
    this.stage = stage;
    this.difficulty = difficulty;
    this.rand = mulberry32(seed);
    // 升級三選一用另一條亂數，不影響黑影與陷阱的亂數序列
    this.offerRand = mulberry32((seed ^ 0x9e3779b9) >>> 0);
    this.checkpoint = { ...stage.start };
    const seen = new Set<string>();
    this.verses = stage.objectives
      .map((o) => o.jesus)
      .filter((v) => v.source === 'scripture' && !seen.has(`${v.reference}${v.text}`) && seen.add(`${v.reference}${v.text}`));
    players.forEach((p) => this.addPlayer(p));
    for (const p of stage.pickups) this.pickups.push({ id: this.nextId++, x: p.x, y: p.y });
    if (stage.escort) {
      const path = stage.escort.path;
      this.pathAt = [0];
      for (let i = 1; i < path.length; i++) this.pathAt.push(this.pathAt[i - 1]! + dist(path[i - 1]!, path[i]!));
      this.pathLen = this.pathAt[this.pathAt.length - 1]!;
      this.jesus = { x: path[0]!.x, y: path[0]!.y, facing: 1, moving: false };
      this.stats.blocked = 0;
      this.stats.lifted = 0;
    }
    this.enterObjective();
  }

  // ───────── 對外介面 ─────────

  addPlayer(init: ArenaPlayerInit) {
    const slot = this.players.size;
    const role = init.role ?? null;
    const kit = kitOf(role);
    this.players.set(init.id, {
      ...init,
      look: role ?? init.look,
      role,
      kit,
      mode: init.mode ?? 'manual',
      burstAim: null,
      run: emptyRunStats(),
      loadout: {},
      mods: modsOf({}),
      offers: [],
      orbitA: 0,
      echoT: 1,
      seekerT: 0.5,
      orbitHit: new Map(),
      dashCharges: kit.move.type === 'dash' ? kit.move.charges : 1,
      dashHit: new Set(),
      stillT: 0,
      hidden: false,
      movingT: 0,
      hasteT: 0,
      hasteMul: 1,
      x: this.checkpoint.x + (slot - 1) * 44,
      y: this.checkpoint.y + (slot % 2) * 30,
      hp: ARENA.maxHp,
      down: false,
      revive: 0,
      facing: 1,
      moving: false,
      input: { ...EMPTY_INPUT },
      wantDash: false,
      wantBurst: false,
      fireCd: 0,
      dashCd: 0,
      dashT: 0,
      dashX: 1,
      dashY: 0,
      inv: 1,
      hurtT: 0,
      charge: 0,
      aimX: -1,
      aimY: 0,
      aimAngle: Math.PI,
      wasFiring: false,
      headX: 1,
      headY: 0,
      flashT: 0,
      blessT: 0,
      carry: 0,
      giveT: 0,
      dropT: 0,
      connected: true,
    });
  }

  removePlayer(id: string) {
    this.players.delete(id);
  }

  setConnected(id: string, connected: boolean) {
    const p = this.players.get(id);
    if (!p) return;
    p.connected = connected;
    if (!connected) p.input = { ...EMPTY_INPUT };
  }

  get playerCount() {
    return this.players.size;
  }

  /** 收到玩家的操作。衝刺與晨光是「按下一次」的動作，會保留到被模擬處理為止。 */
  setInput(id: string, input: ArenaInput) {
    const p = this.players.get(id);
    if (!p) return;
    p.input = input;
    if (input.dash) p.wantDash = true;
    if (input.burst) p.wantBurst = true;
  }

  /**
   * 玩家選了一個升級。只接受他佇列裡第一張卡、而且真的在那張卡上的選項；其他一律忽略。
   * 回傳是否接受。
   */
  pickUpgrade(id: string, offerId: number, choice: string): boolean {
    const p = this.players.get(id);
    const offer = p?.offers[0];
    if (!p || !offer || offer.offerId !== offerId || !offer.choices.includes(choice as UpgradeId)) return false;
    p.offers.shift();
    const up = choice as UpgradeId;
    if (up === 'heal') p.hp = Math.min(ARENA.maxHp, p.hp + 40);
    else if (up === 'charge') p.charge = Math.max(p.charge, 50);
    else {
      p.loadout[up] = Math.min(UPGRADES[up].levels.length, (p.loadout[up] ?? 0) + 1);
      p.mods = modsOf(p.loadout);
      p.kit = kitWith(p.role, p.loadout);
      p.dashCharges = Math.min(p.dashCharges, p.kit.move.type === 'dash' ? p.kit.move.charges : 1);
    }
    this.events.push({ type: 'upgrade', id, choice: up });
    return true;
  }

  /** 每個人這一趟做了什麼（結算時產生旅人圖卡） */
  playerRuns(): { id: string; name: string; role: RoleId | null; run: PlayerRunStats }[] {
    return [...this.players.values()].map((p) => ({ id: p.id, name: p.name, role: p.role, run: { ...p.run, hideSeconds: Math.round(p.run.hideSeconds), distance: Math.round(p.run.distance) } }));
  }

  get level() {
    return this.runLevel;
  }

  /** 給測試用：直接得到光點 */
  addLight(n: number) {
    this.gainLight(n);
  }

  /** 單人時，升級卡出現就暫停，選完才繼續；連線不暫停（其他人還在玩） */
  get paused(): boolean {
    if (this.players.size !== 1) return false;
    const only = [...this.players.values()][0]!;
    return only.offers.length > 0;
  }

  /** 切換操作模式（遊戲中隨時可以切換，下一步就生效） */
  setControlMode(id: string, mode: ControlMode) {
    const p = this.players.get(id);
    if (!p) return;
    p.mode = mode;
    p.wantDash = false;
    p.wantBurst = false;
  }

  /** 玩家回應了信仰事件，遊戲繼續 */
  resolveEvent(optionId: string) {
    if (this.phase !== 'event' || !this.pendingEvent) return;
    this.choices[this.pendingEvent] = optionId;
    this.pendingEvent = null;
    this.phase = 'playing';
    this.advanceObjective();
  }

  /** 在指定位置放一個黑影（給測試與之後的關卡腳本用） */
  spawnShadow(kind: ShadowKind, x: number, y: number) {
    this.shadows.push({ id: this.nextId++, kind, x, y, hp: SHADOWS[kind].hp, hitT: 0, shotCd: 1, stunT: 0, silenceT: 0 });
  }

  /** 教學：第 index 個目標（含）之後先不完成；null 放行（教學卡教完一步才放行下一個目標） */
  setGate(index: number | null) {
    this.gate = index;
  }

  /** 直接設定晨光的集氣量（給測試與教學用） */
  setCharge(id: string, charge: number) {
    const p = this.players.get(id);
    if (p) p.charge = clamp(charge, 0, 100);
  }

  /** 取出上次呼叫之後發生的事件 */
  drainEvents(): ArenaEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  // ───────── 每一步 ─────────

  step(dt: number) {
    if (this.phase !== 'playing' || this.paused) return;
    this.time += dt;
    this.stats.seconds = this.time;
    for (const p of this.players.values()) this.stepPlayer(p, dt);
    this.stepWaves(dt);
    this.stepBolts(dt);
    this.stepZones(dt);
    this.stepDowned(dt);
    this.stepSpawns(dt);
    this.stepShadows(dt);
    this.separateShadows();
    this.stepShots(dt);
    this.stepTraps(dt);
    this.stepPickups();
    this.stepMotes(dt);
    this.stepBibles(dt);
    this.stepBoat(dt);
    if (this.stage.escort) this.stepEscort(dt, this.stage.escort);
    if (this.phase !== 'playing') return; // 時間到了
    this.stepObjective(dt);
  }

  private get alive(): Player[] {
    return [...this.players.values()].filter((p) => !p.down);
  }

  private get objective(): ObjectiveDef | undefined {
    return this.stage.objectives[this.objectiveIndex];
  }

  private stepPlayer(p: Player, dt: number) {
    const kit = p.kit;
    p.fireCd = Math.max(0, p.fireCd - dt);
    p.inv = Math.max(0, p.inv - dt);
    p.hurtT = Math.max(0, p.hurtT - dt);
    p.flashT = Math.max(0, p.flashT - dt);
    p.blessT = Math.max(0, p.blessT - dt);
    p.hasteT = Math.max(0, p.hasteT - dt);
    // 第二顆按鈕：一次一次慢慢存回來
    const moveMax = kit.move.type === 'dash' ? kit.move.charges : 1;
    p.dashCharges = Math.min(moveMax, p.dashCharges + dt / kit.move.cooldown);
    p.dashCd = Math.max(0, (1 - Math.min(1, p.dashCharges)) * kit.move.cooldown);
    if (p.down) {
      p.moving = false;
      p.hidden = false;
      p.stillT = 0;
      p.movingT = 0;
      p.wantDash = p.wantBurst = false;
      return;
    }

    const i = p.input;
    let mx = i.moveX;
    let my = i.moveY;
    const ml = len(mx, my);
    if (ml > 1) {
      mx /= ml;
      my /= ml;
    }
    p.moving = ml > 0.12;
    if (Math.abs(mx) > 0.12) p.facing = mx > 0 ? 1 : -1;
    if (p.moving) {
      const n = len(mx, my) || 1;
      p.headX = mx / n;
      p.headY = my / n;
    }
    p.movingT = p.moving ? p.movingT + dt : 0;

    // 自動施放：輔助與全自動模式下，技能一、二由模擬決定；全自動連技能三也是
    const auto = p.mode !== 'manual';
    const plan = auto ? this.autoPlanFor(p, mx, my) : NO_PLAN;
    if (auto) {
      p.wantDash = plan.dash;
      if (p.mode === 'auto') p.wantBurst = plan.burst;
      p.burstAim = plan.burstAim;
    } else {
      p.burstAim = null;
    }
    const fire = auto ? plan.fire : i.fire;

    // 村民的躲藏：貼著樹、石頭或房屋站著不動一會兒，黑影就找不到；躲太久或一有動作就失效
    const quiet = !p.moving && !fire && p.dashT <= 0 && !p.wantDash && !p.wantBurst;
    if (kit.traits.canHide && quiet && this.nearCover(p)) p.stillT += dt;
    else p.stillT = 0;
    p.hidden = p.stillT >= HIDE.after && p.stillT < HIDE.after + HIDE.lasts;
    if (p.hidden) p.run.hideSeconds += dt;

    // 第二顆按鈕
    if (p.wantDash && kit.move.type !== 'passive' && p.dashCharges >= 1 && p.dashT <= 0) {
      p.dashCharges -= 1;
      p.run.dashes += 1;
      if (kit.move.type === 'mark') {
        // 劃重點：在腳下留一個光圈
        this.zones.push(this.makeZone('mark', p, kit.move.radius, kit.move.seconds));
      } else {
        p.dashT = kit.move.time;
        p.dashHit.clear();
        p.inv = Math.max(p.inv, kit.move.time + 0.22);
        const need = kit.move.seek ? this.nearestInNeed(p) : null;
        if (need) {
          // 尋回：朝最近需要幫助的人衝過去
          const d = dist(need, p) || 1;
          p.dashX = (need.x - p.x) / d;
          p.dashY = (need.y - p.y) / d;
          p.headX = p.dashX;
          p.headY = p.dashY;
          if (Math.abs(p.dashX) > 0.12) p.facing = p.dashX > 0 ? 1 : -1;
        } else if (plan.dashDir) {
          // 自動閃躲：往安全的方向衝
          p.dashX = plan.dashDir.x;
          p.dashY = plan.dashDir.y;
          if (Math.abs(p.dashX) > 0.12) p.facing = p.dashX > 0 ? 1 : -1;
        } else if (p.moving) {
          const n = len(mx, my) || 1;
          p.dashX = mx / n;
          p.dashY = my / n;
        } else {
          p.dashX = p.facing;
          p.dashY = 0;
        }
      }
    }
    p.wantDash = false;

    let vx: number;
    let vy: number;
    if (p.dashT > 0) {
      p.dashT -= dt;
      vx = p.dashX * ARENA.dashSpeed;
      vy = p.dashY * ARENA.dashSpeed;
      // 穿越：衝刺時穿過的黑影被照到（每個黑影一次）
      if (kit.move.type === 'dash' && kit.move.through) {
        for (const s of this.shadows) {
          if (p.dashHit.has(s.id) || dist(s, p) > SHADOWS[s.kind].radius + ARENA.playerRadius + 14) continue;
          p.dashHit.add(s.id);
          this.damageShadow(s, kit.move.through, p.id);
        }
        this.shadows = this.shadows.filter((s) => s.hp > 0);
      }
    } else {
      const slow = this.isSlowed(p) ? ARENA.mudSlow : 1;
      const haste = p.hasteT > 0 ? p.hasteMul : 1;
      const passive = this.passiveSpeed(p);
      vx = mx * ARENA.moveSpeed * slow * haste * p.mods.moveSpeed * passive;
      vy = my * ARENA.moveSpeed * slow * haste * p.mods.moveSpeed * passive;
    }
    // 船晃起來：被一下推向船的這一邊、一下推向那一邊（衝刺時站得住）
    const deck = this.stage.boat?.deck;
    if (deck && p.dashT <= 0 && this.sway > BOAT.calmSway && p.x > deck.x && p.x < deck.x + deck.w) {
      vy += Math.sin(this.time * BOAT.rockSpeed) * (this.sway - BOAT.calmSway) * BOAT.rockPush;
    }
    const bx = p.x;
    const by = p.y;
    this.moveCircle(p, vx * dt, vy * dt, ARENA.playerRadius);
    p.run.distance += Math.hypot(p.x - bx, p.y - by);

    // 第一顆按鈕的光：永遠照向前進方向的反方向（邊跑邊往後照）。手機與電腦規則相同，方向不能另外指定。
    // 按著改變方向時，光是「轉過去」而不是「跳過去」，所以會掃過中間的範圍。
    // 輔助與全自動模式：光自動瞄準黑影最多的方向（取代「照向背後」）
    const back = Math.atan2(-p.headY, -p.headX);
    if (auto) {
      if (plan.aim !== null) p.aimAngle = plan.aim;
    } else if (!fire || !p.wasFiring) p.aimAngle = back;
    else {
      let diff = back - p.aimAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const stepA = ARENA.sweepSpeed * dt;
      p.aimAngle += Math.abs(diff) <= stepA ? diff : Math.sign(diff) * stepA;
    }
    p.wasFiring = fire;
    p.aimX = Math.cos(p.aimAngle);
    p.aimY = Math.sin(p.aimAngle);
    if (fire && p.fireCd <= 0) {
      const light = kit.light;
      p.fireCd = light.cooldown;
      p.flashT = light.type === 'refuse' ? 0.22 : 0.12;
      if (light.type === 'refuse') {
        // 拒絕：以自己為圓心的一圈光，把四周的黑影照到並推開，也推散飛到身邊的暗球
        this.events.push({ type: 'refuse', x: p.x, y: p.y, r: light.radius });
        for (const s of this.shadows) {
          const d = dist(s, p);
          if (d > light.radius + SHADOWS[s.kind].radius) continue;
          this.damageShadow(s, light.damage + this.markBonus(s), p.id);
          const ux = d > 1 ? (s.x - p.x) / d : 1;
          const uy = d > 1 ? (s.y - p.y) / d : 0;
          const deck = this.stage.boat?.deck;
          const onDeck = deck && inRect(s, deck, 0);
          s.x = clamp(s.x + ux * light.push, 10, this.stage.width - 10);
          s.y = clamp(s.y + uy * light.push, 10, this.stage.height - 10);
          // 第二章：從船上被推出船外，就掉進海裡散去
          if (onDeck && s.hp > 0 && !inRect(s, deck, 0)) this.damageShadow(s, s.hp, p.id);
        }
        this.shots = this.shots.filter((shot) => dist(shot, p) > light.radius);
        this.blockStones((st) => dist(st, p) <= light.radius, p.id);
      } else {
        // 站著不動時，角色轉向光照的方向；移動中則維持面向前進的方向（可以邊退邊照）
        if (!p.moving && Math.abs(p.aimX) > 0.2) p.facing = p.aimX > 0 ? 1 : -1;
        const aim = Math.atan2(p.aimY, p.aimX);
        const fervent = kit.traits.fervent && p.movingT >= FERVENT_AFTER ? 1 : 0;
        for (const s of this.shadows) {
          const d = dist(s, p);
          const r = SHADOWS[s.kind].radius;
          if (d > light.range + r) continue;
          // 黑影有大小：只要身體有一部分在三角形裡就算照到
          const margin = d > 1 ? Math.asin(Math.min(1, r / d)) : Math.PI;
          if (angleDiff(Math.atan2(s.y - p.y, s.x - p.x), aim) <= light.half + margin) {
            this.damageShadow(s, light.damage + fervent + this.markBonus(s), p.id);
          }
        }
      }
      this.shadows = this.shadows.filter((s) => s.hp > 0);
    }

    // 共用技能（升級拿到的）：環繞的光、回聲、尋路的光，都是自動的
    this.stepSharedSkills(p, dt);
    if (p.mods.regen > 0) p.hp = Math.min(ARENA.maxHp, p.hp + p.mods.regen * dt);
    // 技能二（被動）：慢慢回血、身邊的同伴也一起
    if (kit.move.type === 'passive') {
      const mv = kit.move;
      if (mv.regen) p.hp = Math.min(ARENA.maxHp, p.hp + mv.regen * dt);
      if (mv.allyRegen) for (const o of this.players.values()) if (o !== p && !o.down && dist(o, p) < 200) o.hp = Math.min(ARENA.maxHp, o.hp + mv.allyRegen * dt);
    }

    // 第三顆按鈕：集滿才能放
    if (p.wantBurst && p.charge >= 100) {
      p.charge = 0;
      p.run.bursts += 1;
      const burst = kit.burst;
      if (burst.type === 'wave') {
        this.events.push({ type: 'burst', x: p.x, y: p.y });
        this.waves.push({
          id: this.nextId++,
          x: p.x,
          y: p.y,
          angle: p.burstAim ?? Math.atan2(p.headY, p.headX),
          r: 24,
          linger: 0,
          half: burst.half,
          speed: burst.speed,
          max: burst.max,
          lingerMax: burst.linger,
          damage: burst.damage,
          owner: p.id,
          hitShadows: new Set(),
          touched: new Set(),
        });
      } else if (burst.type === 'gong') {
        // 敲鑼：全場黑影停住，所有站著的人加速
        this.events.push({ type: 'gong', x: p.x, y: p.y });
        for (const s of this.shadows) s.stunT = Math.max(s.stunT, burst.seconds);
        for (const o of this.players.values()) {
          if (o.down) continue;
          o.hasteT = burst.seconds;
          o.hasteMul = burst.haste;
        }
      } else if (burst.type === 'unravel') {
        // 解開：暗球全部消失；謠言受創，並且暫時吐不出暗球
        this.events.push({ type: 'unravel', x: p.x, y: p.y });
        this.shots = [];
        this.blockStones(() => true, p.id); // 飛在半空的石頭也一起落下
        for (const s of this.shadows) {
          if (s.kind !== 'rumor') continue;
          s.silenceT = burst.silence;
          this.damageShadow(s, burst.damage, p.id);
        }
        this.shadows = this.shadows.filter((s) => s.hp > 0);
      } else if (burst.type === 'rest') {
        this.events.push({ type: 'burst', x: p.x, y: p.y });
        const z = this.makeZone('rest', p, burst.radius, burst.seconds);
        z.heal = burst.healPerSecond;
        this.zones.push(z);
      } else {
        this.events.push({ type: 'burst', x: p.x, y: p.y });
        const z = this.makeZone('lamp', p, burst.radius, burst.seconds);
        z.every = burst.every;
        z.damage = burst.damage;
        z.tick = 0; // 立起來的那一刻就先照亮一次
        this.zones.push(z);
      }
    }
    p.wantBurst = false;
  }

  /** 技能二（被動）的移動速度加成 */
  private passiveSpeed(p: Player): number {
    const mv = p.kit.move;
    if (mv.type !== 'passive') return 1;
    return 1 + (mv.speed ?? 0) + (mv.lowHpSpeed && p.hp < ARENA.maxHp * 0.3 ? mv.lowHpSpeed : 0);
  }

  /** 共用技能：環繞的光、回聲、尋路的光 */
  private stepSharedSkills(p: Player, dt: number) {
    const m = p.mods;
    if (m.orbit) {
      p.orbitA = (p.orbitA + 3.4 * dt) % (Math.PI * 2);
      for (const o of this.orbPositions(p)) {
        for (const s of this.shadows) {
          if (dist(o, s) > SHADOWS[s.kind].radius + 12) continue;
          if ((p.orbitHit.get(s.id) ?? 0) > this.time) continue;
          p.orbitHit.set(s.id, this.time + 0.5);
          this.damageShadow(s, 1 + this.markBonus(s), p.id);
        }
      }
      if (p.orbitHit.size > 200) for (const [k, t] of p.orbitHit) if (t < this.time) p.orbitHit.delete(k);
    }
    if (m.echo) {
      p.echoT -= dt;
      if (p.echoT <= 0) {
        p.echoT = m.echo.every;
        this.waves.push({
          id: this.nextId++, x: p.x, y: p.y, angle: 0, r: 20, linger: 0, half: Math.PI, speed: 380, max: m.echo.max, lingerMax: 0.05,
          damage: m.echo.damage, owner: p.id, hitShadows: new Set(), touched: new Set(), echo: true,
        });
      }
    }
    if (m.seeker) {
      p.seekerT -= dt;
      if (p.seekerT <= 0) {
        const targets = this.shadows
          .map((s) => ({ s, d: dist(s, p) }))
          .filter((q) => q.d < 440)
          .sort((a, b) => a.d - b.d)
          .slice(0, m.seeker.count);
        if (targets.length > 0) {
          p.seekerT = m.seeker.every;
          for (const { s, d } of targets) {
            const ux = (s.x - p.x) / (d || 1);
            const uy = (s.y - p.y) / (d || 1);
            this.bolts.push({ id: this.nextId++, x: p.x, y: p.y, vx: ux * 520, vy: uy * 520, life: 1.1, pierce: m.seeker.pierce, damage: 1, owner: p.id, hit: new Set() });
          }
        }
      }
    }
    this.shadows = this.shadows.filter((s) => s.hp > 0);
  }

  private orbPositions(p: Player): Vec[] {
    const o = p.mods.orbit;
    if (!o) return [];
    return Array.from({ length: o.count }, (_, k) => {
      const a = p.orbitA + (k / o.count) * Math.PI * 2;
      return { x: p.x + Math.cos(a) * o.radius, y: p.y + Math.sin(a) * o.radius };
    });
  }

  private stepBolts(dt: number) {
    for (const b of this.bolts) {
      b.life -= dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      for (const s of this.shadows) {
        if (b.life <= 0) break;
        if (b.hit.has(s.id) || dist(b, s) > SHADOWS[s.kind].radius + 6) continue;
        b.hit.add(s.id);
        this.damageShadow(s, b.damage + this.markBonus(s), b.owner);
        if (b.pierce-- <= 0) b.life = 0;
      }
    }
    this.bolts = this.bolts.filter((b) => b.life > 0);
    this.shadows = this.shadows.filter((s) => s.hp > 0);
  }

  /** 光點：進到吸取範圍就飛向那個人，碰到就撿起來；全隊共享 */
  private stepMotes(dt: number) {
    if (this.motes.length > LIGHT.maxMotes) {
      // 太多了：最舊的一半合併成一顆大的
      const old = this.motes.splice(0, Math.floor(this.motes.length / 2));
      const first = old[0]!;
      this.motes.unshift({ id: first.id, x: first.x, y: first.y, value: old.reduce((n, m) => n + m.value, 0) });
    }
    const alive = this.alive;
    if (alive.length === 0) return;
    let gained = 0;
    for (const m of this.motes) {
      let best: Player | null = null;
      let bestD = Infinity;
      for (const p of alive) {
        const d = dist(p, m);
        if (d < LIGHT.magnet * p.mods.magnet && d < bestD) {
          best = p;
          bestD = d;
        }
      }
      if (!best) continue;
      if (bestD <= LIGHT.collect) {
        gained += m.value;
        m.value = 0;
        continue;
      }
      const step = Math.min(bestD, LIGHT.flySpeed * dt);
      m.x += ((best.x - m.x) / bestD) * step;
      m.y += ((best.y - m.y) / bestD) * step;
    }
    this.motes = this.motes.filter((m) => m.value > 0);
    if (gained > 0) this.gainLight(gained);
  }

  /** 全隊得到光點；升一級時，每個人各拿到一張三選一 */
  private gainLight(n: number) {
    this.runLight += n;
    this.events.push({ type: 'light', n });
    while (this.runLight >= LIGHT.nextAt(this.runLevel)) {
      this.runLight -= LIGHT.nextAt(this.runLevel);
      this.runLevel += 1;
      for (const p of this.players.values()) p.offers.push({ offerId: this.nextId++, choices: rollOffer(p.loadout, this.offerRand) });
      this.events.push({ type: 'levelup', level: this.runLevel });
    }
  }

  /** 把模擬的狀態整理給自動施放（只算這一步用得到的技能） */
  private autoPlanFor(p: Player, mx: number, my: number): AutoPlan {
    const kit = p.kit;
    const need = {
      fire: p.fireCd <= 0,
      dash: kit.move.type !== 'passive' && p.dashCharges >= 1 && p.dashT <= 0,
      burst: p.charge >= 100,
    };
    if (!need.fire && !need.dash && !need.burst) return NO_PLAN;
    const shadows: AutoShadow[] = this.shadows.map((s) => ({ x: s.x, y: s.y, kind: s.kind, r: SHADOWS[s.kind].radius }));
    const o = this.objective;
    const holding = o?.kind === 'hold' && dist(p, o.zone) <= o.zone.r;
    const reach = kit.move.type === 'dash' ? ARENA.dashSpeed * kit.move.time : 0;
    const w = this.stage.width;
    const h = this.stage.height;
    return planAuto(
      {
        id: p.id,
        x: p.x,
        y: p.y,
        kit,
        hp: p.hp,
        maxHp: ARENA.maxHp,
        radius: ARENA.playerRadius,
        moving: p.moving,
        moveX: p.moving ? mx : 0,
        moveY: p.moving ? my : 0,
        headX: p.headX,
        headY: p.headY,
        aimAngle: p.aimAngle,
        dashReach: reach,
        safe: p.inv > 0 || p.blessT > 0,
      },
      {
        shadows,
        shots: this.shots,
        allies: [...this.players.values()].map((q) => ({ id: q.id, x: q.x, y: q.y, down: q.down, hp: q.hp })),
        inNeed: kit.move.type === 'dash' && kit.move.seek ? this.nearestInNeed(p) : null,
        holding,
        unsafe: (x, y) =>
          x < 30 || y < 30 || x > w - 30 || y > h - 30 || this.stage.traps.some((t) => t.kind !== 'mud' && inRect({ x, y }, t, 20)),
      },
      p.mode,
      need,
    );
  }

  private makeZone(kind: Zone['kind'], at: Player, r: number, seconds: number): Zone {
    return { id: this.nextId++, kind, x: at.x, y: at.y, r, life: seconds, max: seconds, owner: at.id, tick: 0, every: 0, damage: 0, heal: 0, pulseT: 0 };
  }

  /** 黑影站在「劃重點」的圈裡：被光照到多受 1 點 */
  private markBonus(s: Shadow): number {
    return this.zones.some((z) => z.kind === 'mark' && dist(z, s) < z.r) ? 1 : 0;
  }

  /** 是否貼著樹、石頭或房屋（籬笆不算，躲不住人） */
  private nearCover(p: Vec): boolean {
    return this.stage.obstacles.some((o) => o.kind !== 'fence' && o.kind !== 'water' && inRect(p, o, ARENA.playerRadius + HIDE.near));
  }

  /** 最近的倒下隊友或被困住的人（牧師的尋回用） */
  private nearestInNeed(p: Player): Vec | null {
    let best: Vec | null = null;
    let bestD = 600;
    const consider = (q: Vec) => {
      const d = dist(q, p);
      if (d > 30 && d < bestD) {
        best = q;
        bestD = d;
      }
    };
    for (const o of this.players.values()) if (o.down && o.id !== p.id) consider(o);
    for (const n of this.npcs) if (n.state === 'trapped') consider(n);
    return best;
  }

  /** 留在地上的圈：劃重點（規則在黑影那邊）、安歇（恢復）、燈臺（定時照亮） */
  private stepZones(dt: number) {
    for (const z of this.zones) {
      z.life -= dt;
      z.pulseT = Math.max(0, z.pulseT - dt);
      if (z.kind === 'rest') {
        for (const p of this.players.values()) {
          if (dist(p, z) > z.r) continue;
          if (p.down) {
            p.revive += dt / ARENA.reviveSeconds;
            if (p.revive >= 1) this.revivePlayer(p, this.players.get(z.owner) ?? null);
          } else {
            p.hp = Math.min(ARENA.maxHp, p.hp + z.heal * dt);
          }
        }
      } else if (z.kind === 'lamp') {
        z.tick -= dt;
        if (z.tick <= 0) {
          z.tick = z.every;
          z.pulseT = 0.18;
          for (const s of this.shadows) {
            if (dist(s, z) < z.r + SHADOWS[s.kind].radius) this.damageShadow(s, z.damage + this.markBonus(s), z.owner);
          }
        }
      }
    }
    this.zones = this.zones.filter((z) => z.life > 0);
    this.shadows = this.shadows.filter((s) => s.hp > 0);
  }

  /** 一個點（加上自己的半徑）是否碰到弧形的光 */
  private waveTouches(w: Wave, q: Vec, radius: number): boolean {
    const d = dist(q, w);
    if (Math.abs(d - w.r) > ARENA.waveThickness / 2 + radius) return false;
    const margin = d > 1 ? Math.asin(Math.min(1, radius / d)) : Math.PI;
    return angleDiff(Math.atan2(q.y - w.y, q.x - w.x), w.angle) <= w.half + margin;
  }

  private stepWaves(dt: number) {
    for (const w of this.waves) {
      if (w.r < w.max) w.r = Math.min(w.max, w.r + w.speed * dt);
      else w.linger += dt;
      // 攻：每個黑影被同一道光照到一次
      for (const s of this.shadows) {
        if (w.hitShadows.has(s.id) || !this.waveTouches(w, s, SHADOWS[s.kind].radius)) continue;
        w.hitShadows.add(s.id);
        this.damageShadow(s, w.damage + this.markBonus(s), w.owner);
      }
      if (w.echo) continue;
      // 守：擋下暗球，也擋下飛向耶穌的石頭
      this.shots = this.shots.filter((shot) => !this.waveTouches(w, shot, 8));
      this.blockStones((st) => this.waveTouches(w, st, ESCORT.stoneRadius), w.owner);
      // 被光掃過的隊友：恢復體力，倒下的被扶起
      for (const o of this.players.values()) {
        if (o.id === w.owner || w.touched.has(o.id) || !this.waveTouches(w, o, ARENA.playerRadius)) continue;
        w.touched.add(o.id);
        if (o.down) this.revivePlayer(o, null);
        else o.hp = Math.min(ARENA.maxHp, o.hp + ARENA.waveHeal);
      }
    }
    this.waves = this.waves.filter((w) => w.linger < w.lingerMax);
    this.shadows = this.shadows.filter((s) => s.hp > 0);
  }

  private isSlowed(p: Player): boolean {
    if (!p.kit.traits.sureFooted) for (const t of this.stage.traps) if (t.kind === 'mud' && inRect(p, t)) return true;
    for (const s of this.shadows) if (s.kind === 'apathy' && dist(s, p) < APATHY_AURA) return true;
    return false;
  }

  /** 移動一個圓形，並把它推出障礙物與地圖邊界 */
  private moveCircle(p: Vec, dx: number, dy: number, r: number) {
    moveCircleIn(this.stage, p, dx, dy, r);
  }

  private hurt(p: Player, damage: number, fromX: number, fromY: number) {
    if (p.down || p.inv > 0) return;
    // 送食物：被黑影碰到，手上的餅和魚掉了一份（掉過之後幾秒內不會再掉）
    if (p.carry > 0 && p.dropT <= 0) {
      p.carry -= 1;
      p.dropT = DELIVER.dropEvery;
    }
    const guard = p.kit.move.type === 'passive' ? 1 - (p.kit.move.guard ?? 0) : 1;
    p.hp -= Math.round(damage * DIFFICULTY[this.difficulty].damage * p.mods.damageTaken * guard);
    p.inv = ARENA.hurtInvincible;
    p.hurtT = 0.35;
    const d = len(p.x - fromX, p.y - fromY) || 1;
    this.moveCircle(p, ((p.x - fromX) / d) * 18, ((p.y - fromY) / d) * 18, ARENA.playerRadius);
    this.events.push({ type: 'hurt', id: p.id });
    if (p.hp <= 0) {
      p.hp = 0;
      p.down = true;
      p.revive = 0;
      p.dashT = 0;
      p.run.downs += 1;
      this.events.push({ type: 'down', id: p.id });
    }
  }

  private revivePlayer(p: Player, by: Player | null) {
    p.down = false;
    p.hp = ARENA.reviveHp;
    p.revive = 0;
    p.inv = 1.5;
    this.events.push({ type: 'revive', id: p.id });
    if (by) {
      this.stats.revives += 1;
      by.run.revives += 1;
    }
  }

  /** 倒下的人：隊友靠近一段時間就能扶起；全隊都倒下則一起回到安全點 */
  private stepDowned(dt: number) {
    const all = [...this.players.values()];
    const alive = all.filter((p) => !p.down);
    for (const p of all) {
      if (!p.down) continue;
      const helpers = alive.filter((o) => dist(o, p) < ARENA.reviveRange);
      // 牧師在旁邊的話扶得比較快
      const helper = helpers.find((o) => o.kit.traits.reviveSpeed) ?? helpers[0];
      if (helper) {
        p.revive += (dt / ARENA.reviveSeconds) * (helper.kit.traits.reviveSpeed ?? 1) * helper.mods.help;
        if (p.revive >= 1) this.revivePlayer(p, helper);
      } else {
        p.revive = Math.max(0, p.revive - dt * 0.5);
      }
    }
    // 無限巴別：倒下一次就結束（連線時，最後一個人也倒下才結束）
    if (this.stage.endless && all.length > 0 && alive.length === 0) {
      this.stats.falls += 1;
      this.finish('failed');
      return;
    }
    if (all.length > 0 && alive.length === 0) {
      // 特別關卡：回到耶穌身後的路上，繼續陪他走
      if (this.stage.escort) this.checkpoint = this.pointAt(Math.max(0, this.jesusS - ESCORT.respawnBehind));
      this.allDownT += dt;
      if (this.allDownT >= ARENA.respawnSeconds) {
        this.allDownT = 0;
        this.stats.falls += 1;
        // 困難：全隊倒下到上限，這一趟就失敗（要重來）
        const limit = this.fallLimit;
        if (limit !== null && this.stats.falls >= limit) {
          this.finish('failed');
          return;
        }
        all.forEach((p, i) => {
          p.down = false;
          p.hp = ARENA.respawnHp;
          p.inv = 2;
          p.revive = 0;
          p.x = this.checkpoint.x + (i - 1) * 44;
          p.y = this.checkpoint.y + (i % 2) * 30;
        });
        // 回到安全點時，附近的黑影先散去，給玩家喘息的空間
        this.shadows = this.shadows.filter((s) => s.cling || dist(s, this.checkpoint) > 320);
        this.shots = [];
        this.waves = [];
        this.bolts = [];
        this.zones = [];
        this.events.push({ type: 'respawn' });
      }
    } else {
      this.allDownT = 0;
    }
  }

  /** 這一刻全場最多可以有幾隻黑影 */
  private shadowCap(spawn: { max: number }): number {
    if (this.stage.tutorial) return spawn.max;
    const scale = 1 + 0.95 * (this.players.size - 1);
    // 特別關卡的路很窄（兩旁擠滿了人），黑影少一點，不然根本躲不開
    const lane = this.stage.escort?.throng ? 0.7 : 1;
    // 無限巴別：前幾層黑影少一些（第一層約一半，第四層起全部），讓人先熱身
    const ramp = this.stage.endless ? Math.min(1, 0.4 + 0.15 * this.floor) : 1;
    const want = Math.round(spawn.max * scale * DIFFICULTY[this.difficulty].maxShadows * HORDE.maxShadows * this.density * lane * ramp);
    const cap = Math.min(HORDE.coopCap, Math.round(HORDE.cap[this.difficulty] * (1 + 0.5 * (this.players.size - 1))));
    return Math.min(want, cap);
  }

  /** 時間越久黑影越密（最多兩倍） */
  private get density(): number {
    return 1 + Math.min(1, this.time / HORDE.density);
  }

  private stepSpawns(dt: number) {
    const spawn = this.objective?.spawn;
    const alive = this.alive;
    if (!spawn || alive.length === 0) return;
    // 人越多，黑影越多、出現得越快；時間越久越密
    const scale = 1 + 0.95 * (this.players.size - 1);
    const level = DIFFICULTY[this.difficulty];
    this.spawnT += dt * scale * level.spawnRate * HORDE.spawnRate * this.density;
    const cap = this.shadowCap(spawn);
    while (this.spawnT >= spawn.every) {
      this.spawnT -= spawn.every;
      const around = alive[Math.floor(this.rand() * alive.length)]!;
      let x: number;
      let y: number;
      const o = this.objective;
      if (this.stage.escort?.throng) {
        // 特別關卡：從路兩旁的人群裡鑽出來
        ({ x, y } = this.fromCrowd(around.x, 120, 380));
      } else if (this.stage.boat) {
        // 船：黑影從船邊的海裡爬上來
        ({ x, y } = this.fromSea(this.stage.boat.deck));
      } else if (o?.kind === 'purge') {
        // 照散：黑影從他身上湧出來（黑影不是他，是困住他的東西）
        const a = this.rand() * Math.PI * 2;
        x = clamp(o.npc.x + Math.cos(a) * 30, 20, this.stage.width - 20);
        y = clamp(o.npc.y + Math.sin(a) * 20, 20, this.stage.height - 20);
      } else {
        const angle = this.rand() * Math.PI * 2;
        const d = 300 + this.rand() * 140;
        x = clamp(around.x + Math.cos(angle) * d, 20, this.stage.width - 20);
        y = clamp(around.y + Math.sin(angle) * d, 20, this.stage.height - 20);
      }
      const kind = spawn.kinds[Math.floor(this.rand() * spawn.kinds.length)]!;
      if (this.shadows.length >= cap) {
        // 到上限了：把離所有人最遠的那隻收回來，放到這裡
        let far: Shadow | null = null;
        let farD: number = HORDE.recycleFar;
        for (const s of this.shadows) {
          if (s.cling || s.kind === 'grasp') continue;
          let nearest = Infinity;
          for (const p of alive) nearest = Math.min(nearest, dist(p, s));
          if (nearest > farD) {
            far = s;
            farD = nearest;
          }
        }
        if (!far) continue;
        far.x = x;
        far.y = y;
        continue;
      }
      this.shadows.push({ id: this.nextId++, kind, x, y, hp: SHADOWS[kind].hp, hitT: 0, shotCd: 1 + this.rand() * 1.5, stunT: 0, silenceT: 0 });
    }
  }

  /** 黑影之間輕輕互相推開，一群一群的，不會疊成一個點 */
  private separateShadows() {
    if (this.shadows.length < 2) return;
    const grid = this.shadowGrid;
    grid.rebuild(this.shadows);
    const near: Shadow[] = [];
    for (const a of this.shadows) {
      if (a.cling || a.stunT > 0) continue;
      const ra = SHADOWS[a.kind].radius;
      for (const b of grid.near(a.x, a.y, ra + 30, near)) {
        if (b === a || b.cling || b.id < a.id) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = (ra + SHADOWS[b.kind].radius) * 0.85;
        if (d >= min || d < 0.01) continue;
        const push = ((min - d) / d) * HORDE.separation * 0.5;
        a.x -= dx * push;
        a.y -= dy * push;
        b.x += dx * push;
        b.y += dy * push;
      }
    }
  }

  private damageShadow(s: Shadow, damage: number, ownerId: string) {
    if (s.hp <= 0) return;
    s.hp -= damage;
    s.hitT = 0.15;
    if (s.hp > 0) return;
    this.stats.dispelled += 1;
    if (this.objective?.kind === 'purge') this.purged += 1;
    const owner = this.players.get(ownerId);
    if (owner) owner.run.dispelled += 1;
    if (s.cling) this.stats.lifted = (this.stats.lifted ?? 0) + 1;
    this.events.push({ type: 'dispel', x: s.x, y: s.y, kind: s.kind });
    // 驅散黑影會累積晨光：出手的人多一點，隊友也有
    for (const p of this.players.values()) {
      p.charge = Math.min(100, p.charge + (p.id === ownerId ? ARENA.chargePerDispel : ARENA.chargePerDispel / 2) * p.mods.chargeGain);
    }
    // 散去的黑影留下光點（只用來升級這一趟的技能）
    // 往各各他的路：在人群裡散去的，光點與麵包落在路邊（玩家走不進人群）
    const drop = this.intoLane(s);
    this.motes.push({ id: this.nextId++, x: drop.x, y: drop.y, value: LIGHT.drop[s.kind] ?? 1 });
    if (this.rand() < 0.1 && this.pickups.length < 8) this.pickups.push({ id: this.nextId++, x: drop.x, y: drop.y });
  }

  private stepShadows(dt: number) {
    const alive = this.alive;
    for (const s of this.shadows) {
      s.hitT = Math.max(0, s.hitT - dt);
      s.silenceT = Math.max(0, s.silenceT - dt);
      if (s.stunT > 0) {
        s.stunT -= dt; // 被鑼聲震住：不動、不傷人
        continue;
      }
      const spec = SHADOWS[s.kind];
      if (s.kind === 'grasp') {
        this.stepGrasp(s, dt);
        continue;
      }
      let target: Player | undefined;
      let targetD = Infinity;
      for (const p of alive) {
        if (p.hidden) continue; // 躲起來的村民，黑影找不到
        // 孤獨：偏向身邊沒有同伴的人（距離打折越多，越先被找上）
        const d = dist(p, s) * (s.kind === 'loneliness' ? this.companyFactor(p, alive) : 1);
        if (d < targetD) {
          target = p;
          targetD = d;
        }
      }
      if (!target) continue; // 沒有人站著：黑影停在原地
      targetD = dist(target, s);
      let dx = (target.x - s.x) / (targetD || 1);
      let dy = (target.y - s.y) / (targetD || 1);
      if (s.kind === 'anxiety') {
        // 焦慮：方向一直抖，歪歪扭扭地衝過來
        const wob = Math.sin(this.time * 9 + s.id * 1.7) * 0.9;
        const c = Math.cos(wob);
        const sn = Math.sin(wob);
        [dx, dy] = [dx * c - dy * sn, dx * sn + dy * c];
      } else if (s.kind === 'rumination' && targetD < 170) {
        // 內耗：繞著人轉圈，慢慢收緊
        const side = s.id % 2 ? 1 : -1;
        const tx = -dy * side;
        const ty = dx * side;
        const l = Math.hypot(tx * 0.9 + dx * 0.32, ty * 0.9 + dy * 0.32) || 1;
        [dx, dy] = [(tx * 0.9 + dx * 0.32) / l, (ty * 0.9 + dy * 0.32) / l];
      } else if (s.kind === 'loneliness' && targetD < 95 && this.companyFactor(target, alive) < 1 && target.inv <= 0) {
        // 孤獨：靠在沒有同伴的人身邊，體力一點一點被耗掉（有同伴在旁邊就不會）
        target.hp -= 3.5 * DIFFICULTY[this.difficulty].damage * target.mods.damageTaken * dt;
        if (target.hp <= 1) this.hurt(target, spec.damage, s.x, s.y);
      }
      let dir = 1;
      if (s.kind === 'rumor') {
        // 謠言不靠近，只在遠處放話
        dir = targetD < 190 ? -1 : targetD > 270 ? 1 : 0;
        s.shotCd -= dt;
        if (s.shotCd <= 0 && targetD < 420 && s.silenceT <= 0) {
          s.shotCd = RUMOR_SHOT.every;
          this.shots.push({
            id: this.nextId++,
            x: s.x,
            y: s.y,
            vx: dx * RUMOR_SHOT.speed,
            vy: dy * RUMOR_SHOT.speed,
            life: RUMOR_SHOT.life,
            kind: 'dark',
            owner: '',
          });
        }
      }
      // 黑影是影子，可以穿過石頭與房屋；走進「劃重點」的圈會變慢
      const speed = spec.speed * (this.markBonus(s) ? 0.4 : 1);
      s.x = clamp(s.x + dx * speed * dir * dt, 10, this.stage.width - 10);
      s.y = clamp(s.y + dy * speed * dir * dt, 10, this.stage.height - 10);

      if (targetD < spec.radius + ARENA.playerRadius && target.inv <= 0) {
        this.hurt(target, spec.damage, s.x, s.y);
        if (s.kind === 'fear') {
          // 恐懼撲到人身上就散了（不算玩家驅散的）
          s.hp = 0;
          this.events.push({ type: 'dispel', x: s.x, y: s.y, kind: s.kind });
        }
      }
    }
    this.shadows = this.shadows.filter((s) => s.hp > 0);
  }

  /** 身邊有沒有同伴：220 以內有站著的隊友回傳 1，沒有回傳 0.55（孤獨比較會找上他） */
  private companyFactor(p: Player, alive: Player[]): number {
    return alive.some((o) => o !== p && dist(o, p) < 220) ? 1 : 0.55;
  }

  private stepShots(dt: number) {
    for (const shot of this.shots) {
      shot.life -= dt;
      shot.x += shot.vx * dt;
      shot.y += shot.vy * dt;
      if (shot.life <= 0) continue;
      // 石頭、樹、房屋會擋住暗球：可以當掩護
      if (this.stage.obstacles.some((o) => o.kind !== 'fence' && o.kind !== 'water' && inRect(shot, o))) {
        shot.life = 0;
        continue;
      }
      for (const p of this.players.values()) {
        if (!p.down && dist(p, shot) < ARENA.playerRadius + RUMOR_SHOT.radius) {
          if (p.inv <= 0) this.hurt(p, RUMOR_SHOT.damage * (p.kit.traits.shotDamage ?? 1), shot.x - shot.vx, shot.y - shot.vy);
          shot.life = 0;
          break;
        }
      }
    }
    this.shots = this.shots.filter((s) => s.life > 0);
    this.shadows = this.shadows.filter((s) => s.hp > 0);
  }

  private thornState(t: { period: number; active: number; offset: number }) {
    const phase = (this.time + t.offset) % t.period;
    return { active: phase < t.active, warn: phase > t.period - THORN_WARN };
  }

  private stepTraps(dt: number) {
    const alive = this.alive;
    for (const t of this.stage.traps) {
      if (t.kind === 'thorns') {
        if (!this.thornState(t).active) continue;
        for (const p of alive) if (inRect(p, t, -4)) this.hurt(p, THORN_DAMAGE, t.x + t.w / 2, t.y + t.h / 2);
      } else if (t.kind === 'rockfall') {
        const left = (this.rockT.get(t.id) ?? t.every) - dt;
        if (left > 0) {
          this.rockT.set(t.id, left);
          continue;
        }
        this.rockT.set(t.id, t.every);
        // 有人在落石區附近時才會落石，而且偏向落在人的附近
        const near = alive.filter((p) => inRect(p, t, 120));
        if (near.length === 0) continue;
        const who = near[Math.floor(this.rand() * near.length)]!;
        this.rocks.push({
          id: this.nextId++,
          x: clamp(who.x + (this.rand() - 0.5) * 120, t.x, t.x + t.w),
          y: clamp(who.y + (this.rand() - 0.5) * 120, t.y, t.y + t.h),
          t: 0,
        });
      }
    }
    for (const r of this.rocks) {
      r.t += dt / ROCK.warn;
      if (r.t < 1) continue;
      this.events.push({ type: 'impact', x: r.x, y: r.y });
      for (const p of alive) if (dist(p, r) < ROCK.radius + ARENA.playerRadius * 0.5) this.hurt(p, ROCK.damage, r.x, r.y);
      for (const s of this.shadows) if (dist(s, r) < ROCK.radius) this.damageShadow(s, 2, ''); // 落石也會砸散黑影
    }
    this.rocks = this.rocks.filter((r) => r.t < 1);
    this.shadows = this.shadows.filter((s) => s.hp > 0);
  }

  private stepPickups() {
    for (const p of this.alive) {
      if (p.hp >= ARENA.maxHp) continue;
      const i = this.pickups.findIndex((b) => dist(b, p) < 30);
      if (i < 0) continue;
      this.pickups.splice(i, 1);
      p.hp = Math.min(ARENA.maxHp, p.hp + ARENA.pickupHeal);
      p.run.breadEaten += 1;
      this.events.push({ type: 'pickup', id: p.id });
      // 分著吃：村民撿到麵包，附近站著的隊友也一起恢復
      if (p.kit.traits.sharesBread) {
        for (const o of this.alive) {
          if (o.id === p.id || dist(o, p) >= 220) continue;
          o.hp = Math.min(ARENA.maxHp, o.hp + ARENA.pickupHeal);
          p.run.breadShared += 1;
        }
      }
    }
  }

  // ───────── 聖經：隨機掉在地上的道具 ─────────

  /** 每隔一段時間（22～36 秒，第一本約 12 秒）在某位玩家附近掉一本聖經；沒人撿，30 秒後消失 */
  private stepBibles(dt: number) {
    for (const b of this.bibles) b.life -= dt;
    this.bibles = this.bibles.filter((b) => b.life > 0);
    const alive = this.alive;
    // 撿到：跳出這一句經文，無敵 10 秒
    for (const p of alive) {
      const i = this.bibles.findIndex((b) => dist(b, p) < ARENA.bibleReach + ARENA.playerRadius);
      if (i < 0) continue;
      const [b] = this.bibles.splice(i, 1);
      const verse = this.verses[b!.verse];
      p.blessT = ARENA.blessSeconds;
      p.run.bibles += 1;
      p.inv = Math.max(p.inv, ARENA.blessSeconds);
      if (verse) this.events.push({ type: 'scripture', id: p.id, name: p.name, verse, x: b!.x, y: b!.y });
    }
    if (this.verses.length === 0 || alive.length === 0) return;
    this.bibleT -= dt;
    if (this.bibleT > 0 || this.bibles.length >= ARENA.bibleMax) return;
    this.bibleT = ARENA.bibleEveryMin + this.rand() * (ARENA.bibleEveryMax - ARENA.bibleEveryMin);
    const at = this.findBibleSpot(alive[Math.floor(this.rand() * alive.length)]!);
    if (at) this.dropBible(at.x, at.y);
  }

  /** 在玩家附近找一塊空地（不在障礙物、溪水裡） */
  private findBibleSpot(around: Vec): Vec | null {
    for (let k = 0; k < 12; k++) {
      const a = this.rand() * Math.PI * 2;
      const d = 200 + this.rand() * 220;
      const x = clamp(around.x + Math.cos(a) * d, 60, this.stage.width - 60);
      const y = clamp(around.y + Math.sin(a) * d, 60, this.stage.height - 60);
      if (this.stage.obstacles.some((o) => inRect({ x, y }, o, 40))) continue;
      // 往各各他的路：不要掉在路旁的人群裡
      const lane = this.intoLane({ x, y });
      if (lane.y !== y) continue;
      return { x, y };
    }
    return null;
  }

  /** 放一本聖經（隨機一句，不和上一句重複）。測試也用它 */
  dropBible(x: number, y: number) {
    let verse = Math.floor(this.rand() * this.verses.length);
    if (this.verses.length > 1 && verse === this.lastVerse) verse = (verse + 1) % this.verses.length;
    this.lastVerse = verse;
    this.bibles.push({ id: this.nextId++, x, y, life: ARENA.bibleLife, verse });
  }

  // ───────── 特別關卡：陪耶穌走往各各他的路 ─────────
  // 耶穌不是玩家能操控的角色：他自己沿著路往前走，不會受傷、不會倒下。
  // 玩家能做的是陪在他身邊——照散往他靠過去的小黑黑、替他擋下飛來的石頭、把壓在十字架上的東西清掉。

  /** 路上距起點 d 的那一點 */
  private pointAt(d: number): Vec {
    const path = this.stage.escort!.path;
    const at = clamp(d, 0, this.pathLen);
    for (let i = 1; i < path.length; i++) {
      if (at <= this.pathAt[i]! || i === path.length - 1) {
        const seg = this.pathAt[i]! - this.pathAt[i - 1]! || 1;
        const t = clamp((at - this.pathAt[i - 1]!) / seg, 0, 1);
        return { x: path[i - 1]!.x + (path[i]!.x - path[i - 1]!.x) * t, y: path[i - 1]!.y + (path[i]!.y - path[i - 1]!.y) * t };
      }
    }
    return { ...path[path.length - 1]! };
  }

  /** 身上的重擔：攀著的小黑黑＋砸中的石頭 */
  private get load(): number {
    let n = this.stuck;
    for (const s of this.shadows) if (s.cling) n += 1;
    return n;
  }

  /** 人越多，石頭與小黑黑越多 */
  private get crowdScale(): number {
    return 1 + 0.8 * (this.players.size - 1);
  }

  /** 小黑黑：往耶穌靠過去，碰到就攀在十字架上，跟著他走 */
  private stepGrasp(s: Shadow, dt: number) {
    const j = this.jesus;
    if (s.cling) {
      s.x = j.x + (s.ox ?? 0);
      s.y = j.y + (s.oy ?? 0);
      return;
    }
    const d = dist(s, j) || 1;
    if (d < ESCORT.graspReach) {
      s.cling = true;
      // 攀在十字架上（耶穌的背後與肩上），一個一個疊上去
      const k = this.shadows.filter((o) => o.cling).length;
      const a = -Math.PI / 2 + (k % 2 ? 1 : -1) * (0.5 + 0.35 * Math.floor(k / 2));
      s.ox = Math.cos(a) * 24 - j.facing * 6;
      s.oy = Math.sin(a) * 10 - 4;
      return;
    }
    // 浪子回家：念頭湧上來得比較快
    const rush = this.stage.escort?.walker ? 1.5 : 1;
    const speed = SHADOWS.grasp.speed * rush * (this.markBonus(s) ? 0.4 : 1);
    s.x += ((j.x - s.x) / d) * speed * dt;
    s.y += ((j.y - s.y) / d) * speed * dt;
  }

  /** 把符合條件的石頭擋下來（拒絕、晨光、解開） */
  private blockStones(hit: (st: Stone) => boolean, by: string) {
    const keep: Stone[] = [];
    for (const st of this.stones) {
      if (!hit(st)) {
        keep.push(st);
        continue;
      }
      this.stats.blocked = (this.stats.blocked ?? 0) + 1;
      this.events.push({ type: 'block', id: by, x: st.x, y: st.y });
    }
    this.stones = keep;
  }

  private stepEscort(dt: number, def: EscortDef) {
    const level = DIFFICULTY[this.difficulty];
    this.escortT += dt;
    const o = this.objective;

    // 限時：時間到了，這一趟就在這裡結束（耶穌仍然會走完這條路；結算畫面會這樣說明）
    if (this.escortT >= def.timeLimit[this.difficulty]) {
      this.finish('timeout');
      return;
    }

    // ── 耶穌往前走 ──
    const load = this.load;
    const stopAt = def.stopAt[this.difficulty];
    if (!this.stopped && load >= stopAt) {
      this.stopped = true;
      this.events.push({ type: 'jesus-stop' });
    } else if (this.stopped && load <= def.resumeAt) {
      this.stopped = false;
      this.events.push({ type: 'jesus-go' });
    }
    const started = this.escortT >= ESCORT.startDelay;
    const pace = this.pathLen / def.walkSeconds[this.difficulty];
    const slow = 1 - ESCORT.slowAtStop * Math.min(1, load / stopAt);
    const step = started && !this.stopped ? pace * slow * dt : 0;
    const before = { x: this.jesus.x, y: this.jesus.y };
    this.jesusS = Math.min(this.pathLen, this.jesusS + step);
    const at = this.pointAt(this.jesusS);
    this.jesus.x = at.x;
    this.jesus.y = at.y;
    this.jesus.moving = step > 0;
    if (Math.abs(at.x - before.x) > 0.01) this.jesus.facing = at.x > before.x ? 1 : -1;
    if (o?.kind === 'escort') {
      // 平常的安全點：耶穌身後的路上
      this.checkpoint = this.pointAt(Math.max(0, this.jesusS - ESCORT.respawnBehind));
    }

    // ── 飛來的石頭 ──
    if (o?.kind === 'escort' && started) {
      const calm = this.stopped ? ESCORT.stoppedCalm : 1;
      this.stoneT += dt * this.crowdScale * level.spawnRate * calm;
      if (this.stoneT >= o.stones) {
        this.stoneT = 0;
        this.throwStone(pace * slow);
      }
      this.graspT += dt * this.crowdScale * level.spawnRate * calm;
      if (this.graspT >= o.grasp) {
        this.graspT = 0;
        if (this.shadows.filter((x) => x.kind === 'grasp').length < ESCORT.graspMax) this.spawnGrasp();
      }
    }
    const alive = this.alive;
    const keep: Stone[] = [];
    for (const st of this.stones) {
      st.life -= dt;
      st.x += st.vx * dt;
      st.y += st.vy * dt;
      // 玩家站在石頭飛來的路上：替耶穌擋下來（衝刺、無敵時擋下不受傷）
      const blocker = alive.find((p) => dist(p, st) < ARENA.playerRadius + ESCORT.stoneRadius);
      if (blocker) {
        if (blocker.inv <= 0 && blocker.dashT <= 0) this.hurt(blocker, ESCORT.stoneDamage, st.x - st.vx, st.y - st.vy);
        this.stats.blocked = (this.stats.blocked ?? 0) + 1;
        this.events.push({ type: 'block', id: blocker.id, x: st.x, y: st.y });
        continue;
      }
      if (dist(st, this.jesus) < ESCORT.stoneHit) {
        this.stuck = Math.min(this.stuck + 1, stopAt + ESCORT.stuckOver);
        this.events.push({ type: 'stone-hit', x: this.jesus.x, y: this.jesus.y });
        continue;
      }
      if (st.life > 0) keep.push(st);
    }
    this.stones = keep;

    // ── 搬開壓在身上的石頭：站在耶穌身邊就會一顆一顆搬下來 ──
    // 也會把攀在十字架上的小黑黑一隻一隻拉下來（陪在他身邊，就是在分擔）
    const nearBy = alive.filter((p) => dist(p, this.jesus) < ESCORT.liftRange);
    const near = nearBy.length;
    // 浪子回家：攀在他身上的念頭要用光照散，站在旁邊拉不下來
    const clinging = this.stage.escort?.walker ? undefined : this.shadows.find((s) => s.cling);
    if ((this.stuck > 0 || clinging) && near > 0) {
      this.liftT += (dt / ESCORT.liftSeconds) * Math.sqrt(near);
      if (this.liftT >= 1 && clinging && (this.stuck === 0 || this.rand() < 0.5)) {
        this.liftT = 0;
        this.damageShadow(clinging, clinging.hp, nearBy[0]!.id);
      } else if (this.liftT >= 1) {
        this.liftT = 0;
        this.stuck -= 1;
        this.stats.lifted = (this.stats.lifted ?? 0) + 1;
        this.events.push({ type: 'lift', x: this.jesus.x, y: this.jesus.y });
      }
    } else {
      this.liftT = Math.max(0, this.liftT - dt);
    }
  }

  /** 從路旁人群的後面丟一顆石頭，瞄準耶穌（預估他走到哪裡） */
  private throwStone(speedNow: number) {
    const j = this.jesus;
    const side = this.rand() < 0.5 ? -1 : 1;
    const from = { x: j.x + (this.rand() - 0.35) * 560, y: j.y + side * (430 + this.rand() * 140) };
    const ahead = this.pointAt(this.jesusS + speedNow * (dist(from, j) / ESCORT.stoneSpeed));
    const d = dist(from, ahead) || 1;
    const vx = ((ahead.x - from.x) / d) * ESCORT.stoneSpeed;
    const vy = ((ahead.y - from.y) / d) * ESCORT.stoneSpeed;
    this.stones.push({ id: this.nextId++, x: from.x, y: from.y, vx, vy, tx: ahead.x, ty: ahead.y, life: d / ESCORT.stoneSpeed + 0.5 });
  }

  /**
   * 特別關卡：在人群的前幾排找一個點（離 cx 左右 near～far 之間，路的北邊或南邊），
   * 黑影從那裡鑽出來，往路上走。
   */
  private fromCrowd(cx: number, near: number, far: number): Vec {
    const path = this.stage.escort!.path;
    const dx = (near + this.rand() * (far - near)) * (this.rand() < 0.5 ? -1 : 1);
    const x = clamp(cx + dx, 40, this.stage.width - 40);
    const north = this.rand() < 0.5;
    const depth = 40 + this.rand() * 60; // 從人群的前幾排鑽出來
    const py = pathYAt(path, x);
    const y = north ? py - ESCORT_LANE.north - depth : py + ESCORT_LANE.south + depth;
    return { x, y: clamp(y, 20, this.stage.height - 20) };
  }

  /** 小黑黑從路旁的人群冒出來，往耶穌靠過去 */
  private spawnGrasp() {
    const j = this.jesus;
    let at: Vec;
    if (this.stage.escort?.throng) {
      at = this.fromCrowd(j.x, 340, 640);
    } else {
      const a = this.rand() * Math.PI * 2;
      // 浪子回家：念頭從他身邊不遠的地方冒出來（比各各他的小黑黑近得多）
      const d = this.stage.escort?.walker ? 170 + this.rand() * 120 : 360 + this.rand() * 160;
      at = { x: clamp(j.x + Math.cos(a) * d, 20, this.stage.width - 20), y: clamp(j.y + Math.sin(a) * d, 20, this.stage.height - 20) };
    }
    // 浪子回家：念頭一次湧上來一小群（簡單 2 個、困難 3 個）
    const pack = this.stage.escort?.walker ? (this.difficulty === 'hard' ? 3 : 2) : 1;
    for (let i = 0; i < pack; i++) {
      this.shadows.push({
        id: this.nextId++,
        kind: 'grasp',
        x: clamp(at.x + (i - (pack - 1) / 2) * 34, 20, this.stage.width - 20),
        y: clamp(at.y + (i % 2) * 26, 20, this.stage.height - 20),
        hp: this.difficulty === 'hard' ? (this.stage.escort?.walker ? 3 : 2) : SHADOWS.grasp.hp,
        hitT: 0,
        shotCd: 99,
        stunT: 0,
        silenceT: 0,
      });
    }
  }

  /** 結束這一趟 */
  /** 困難模式最多能全隊倒下幾次（第幾次就失敗）；簡單沒有上限 */
  get fallLimit(): number | null {
    // 無限巴別：倒下一次就結束，沒有「還剩幾次機會」
    if (this.stage.endless) return null;
    return this.difficulty === 'hard' ? HARD_FALL_LIMIT : null;
  }

  private finish(outcome: 'arrived' | 'timeout' | 'failed') {
    this.phase = 'complete';
    this.outcome = outcome;
    this.shadows = [];
    this.shots = [];
    this.waves = [];
    this.zones = [];
    this.rocks = [];
    this.stones = [];
    this.events.push({ type: 'complete' });
  }

  /** 給測試用：直接讓耶穌走到某處、或把石頭壓到身上 */
  debugEscort(opts: { s?: number; stuck?: number; time?: number }) {
    if (opts.s !== undefined) {
      this.jesusS = clamp(opts.s, 0, this.pathLen);
      const at = this.pointAt(this.jesusS);
      this.jesus.x = at.x;
      this.jesus.y = at.y;
    }
    if (opts.stuck !== undefined) this.stuck = opts.stuck;
    if (opts.time !== undefined) this.escortT = opts.time;
  }

  // ───────── 目標 ─────────

  private enterObjective() {
    const o = this.objective;
    this.holdProgress = 0;
    this.spawnT = 0;
    if (!o) return;
    if (o.kind === 'rescue') {
      for (const n of o.npcs) this.npcs.push({ ...n, state: 'trapped', progress: 0 });
    } else if (o.kind === 'deliver') {
      for (const g of o.groups) this.npcs.push({ id: g.id, look: 'p1', name: g.name, x: g.x, y: g.y, group: g.size, state: 'hungry', progress: 0 });
    } else if (o.kind === 'gather') {
      this.items = o.items.map((v) => ({ ...v }));
    } else if (o.kind === 'steady') {
      this.steadyT = 0;
    } else if (o.kind === 'purge') {
      this.purged = 0;
      if (!this.npcs.some((n) => n.id === o.npc.id)) this.npcs.push({ ...o.npc, state: 'trapped', progress: 0 });
    } else if (o.kind === 'event') {
      this.npcs.push({ ...o.npc, state: 'waiting', progress: 0 });
    } else if (o.kind === 'survive') {
      this.surviveT = 0;
    }
  }

  /** 無限巴別：走上階梯，換成下一層的新地圖。升級、光點等級、體力帶上去；地上的東西與黑影都留在下面 */
  private nextFloor() {
    this.floor += 1;
    this.stage = babelFloor(this.seed, this.floor);
    this.objectiveIndex = 0;
    this.checkpoint = { ...this.stage.start };
    for (const sh of this.shadows) this.events.push({ type: 'dispel', x: sh.x, y: sh.y, kind: sh.kind });
    this.shadows = [];
    this.shots = [];
    this.waves = [];
    this.zones = [];
    this.rocks = [];
    this.stones = [];
    this.motes = [];
    this.bolts = [];
    this.npcs = [];
    this.items = [];
    this.bibles = [];
    this.rockT.clear();
    this.pickups = this.stage.pickups.map((p) => ({ id: this.nextId++, x: p.x, y: p.y }));
    [...this.players.values()].forEach((p, i) => {
      p.x = this.checkpoint.x + (i - 1) * 44;
      p.y = this.checkpoint.y + (i % 2) * 30;
      p.inv = 2;
      if (!p.down) p.hp = Math.min(ARENA.maxHp, p.hp + 20);
    });
    this.events.push({ type: 'floor', floor: this.floor });
    this.enterObjective();
  }

  /** 教學：目標停在這一個，先不往下走 */
  private held() {
    return this.gate !== null && this.objectiveIndex >= this.gate;
  }

  private advanceObjective() {
    if (this.held()) return;
    const done = this.objective;
    // 完成一個目標：這裡成為新的安全點，大家恢復一點體力
    if (done) {
      const anchor = this.anchorOf(done);
      if (anchor) this.checkpoint = { ...anchor };
    }
    for (const p of this.players.values()) if (!p.down) p.hp = Math.min(ARENA.maxHp, p.hp + 15);
    this.objectiveIndex += 1;
    this.events.push({ type: 'objective', index: this.objectiveIndex });
    // 無限巴別：最上面沒有終點，走上階梯就是下一層
    if (this.objectiveIndex >= this.stage.objectives.length && this.stage.endless) {
      this.nextFloor();
      return;
    }
    if (this.objectiveIndex >= this.stage.objectives.length) {
      this.phase = 'complete';
      if (this.stage.escort) this.outcome = 'arrived'; // 只有特別關卡有「結束的方式」
      this.stones = [];
      // 第二章：耶穌醒了，斥責風浪（馬可福音 4:39）——風浪和剩下的小黑黑一起散去，光從船尾出來
      if (this.stage.boat) this.events.push({ type: 'burst', x: this.stage.boat.stern.x, y: this.stage.boat.stern.y });
      for (const sh of this.shadows) this.events.push({ type: 'dispel', x: sh.x, y: sh.y, kind: sh.kind });
      this.shadows = [];
      this.shots = [];
      this.waves = [];
      this.zones = [];
      this.rocks = [];
      this.events.push({ type: 'complete' });
      return;
    }
    this.enterObjective();
  }

  private anchorOf(o: ObjectiveDef): Vec | null {
    if (o.kind === 'reach' || o.kind === 'hold') return o.zone;
    if (o.kind === 'event') return { x: o.npc.x - 60, y: o.npc.y };
    if (o.kind === 'deliver') return o.source;
    if (o.kind === 'purge') return { x: o.npc.x - 80, y: o.npc.y };
    if (o.kind === 'steady' && this.stage.boat) return deckCenter(this.stage.boat.deck);
    return null; // 陪伴：安全點跟著耶穌走（見 stepEscort）
  }

  private stepObjective(dt: number) {
    const o = this.objective;
    const alive = this.alive;
    if (!o) return;
    if (o.kind === 'reach') {
      if (alive.some((p) => dist(p, o.zone) < o.zone.r)) this.advanceObjective();
    } else if (o.kind === 'survive') {
      this.surviveT += dt;
      if (this.surviveT >= o.seconds) this.advanceObjective();
    } else if (o.kind === 'rescue') {
      for (const n of this.npcs) {
        if (n.state !== 'trapped') continue;
        // 幾個人在旁邊（牧師一個人抵一個半）
        const near = alive.filter((p) => dist(p, n) < ARENA.rescueRange).reduce((sum, p) => sum + (p.kit.traits.rescueWeight ?? 1) * p.mods.help, 0);
        if (near > 0) {
          n.progress += (dt / ARENA.rescueSeconds) * (0.7 + 0.3 * near);
          if (n.progress >= 1) {
            n.state = 'rescued';
            n.progress = 1;
            this.stats.rescued += 1;
            for (const q of alive) if (dist(q, n) < ARENA.rescueRange) q.run.rescued += 1;
            this.checkpoint = { x: n.x, y: n.y + 50 };
            for (const p of this.players.values()) p.charge = Math.min(100, p.charge + ARENA.chargePerRescue);
            this.events.push({ type: 'rescued', npcId: n.id });
          }
        } else {
          n.progress = Math.max(0, n.progress - dt * 0.4);
        }
      }
      if (o.npcs.every((d) => this.npcs.find((n) => n.id === d.id)?.state === 'rescued')) this.advanceObjective();
    } else if (o.kind === 'event') {
      if (alive.some((p) => dist(p, o.npc) < ARENA.eventRange)) {
        // 停下來聽他說話：模擬暫停，黑影先散去，等玩家回應
        this.phase = 'event';
        this.pendingEvent = o.eventId;
        this.shadows = [];
        this.shots = [];
        this.waves = [];
        this.rocks = [];
        this.events.push({ type: 'event', eventId: o.eventId });
      }
    } else if (o.kind === 'deliver') {
      this.stepDeliver(o, dt);
    } else if (o.kind === 'steady') {
      // 船不晃的時候累積；晃起來時慢慢退回去
      if (this.sway < BOAT.calmSway) this.steadyT += dt;
      else this.steadyT = Math.max(0, this.steadyT - dt * 0.5);
      if (this.steadyT >= this.steadyTarget(o)) this.advanceObjective();
    } else if (o.kind === 'purge') {
      const n = this.npcs.find((x) => x.id === o.npc.id);
      const need = this.purgeTarget(o);
      if (n) n.progress = Math.min(1, this.purged / need);
      if (this.purged >= need && !this.held()) {
        if (n) {
          n.state = 'rescued';
          n.look = o.healed;
          n.progress = 1;
        }
        this.stats.rescued += 1;
        this.events.push({ type: 'rescued', npcId: o.npc.id });
        for (const s of this.shadows) this.events.push({ type: 'dispel', x: s.x, y: s.y, kind: s.kind });
        this.shadows = [];
        this.events.push({ type: 'burst', x: o.npc.x, y: o.npc.y });
        this.advanceObjective();
      }
    } else if (o.kind === 'gather') {
      const before = this.items.length;
      this.items = this.items.filter((it) => {
        const p = alive.find((q) => dist(q, it) < 52);
        if (!p) return true;
        this.events.push({ type: 'pickup', id: p.id });
        return false;
      });
      this.stats.gathered = (this.stats.gathered ?? 0) + (before - this.items.length);
      if (this.items.length === 0) this.advanceObjective();
    } else if (o.kind === 'escort') {
      const goal = this.pathAt[Math.min(o.until, this.pathAt.length - 1)] ?? this.pathLen;
      if (this.jesusS >= goal - 0.5) this.advanceObjective();
    } else if (o.kind === 'hold') {
      const holders = alive.filter((p) => dist(p, o.zone) < o.zone.r);
      const inside = holders.length;
      // 越多人一起守，燈臺亮得越快；使徒在場更快
      const steady = Math.max(1, ...holders.map((p) => p.kit.traits.holdSpeed ?? 1));
      if (inside > 0) this.holdProgress += dt * (0.85 + 0.15 * inside) * steady;
      if (this.holdProgress >= o.seconds) {
        // 燈臺完全亮起，周圍的黑影一起散去
        for (const s of this.shadows) {
          this.stats.dispelled += 1;
          this.events.push({ type: 'dispel', x: s.x, y: s.y, kind: s.kind });
        }
        this.shadows = [];
        this.events.push({ type: 'burst', x: o.zone.x, y: o.zone.y });
        this.advanceObjective();
      }
    }
  }

  /**
   * 送食物（約翰福音 6:11）：在耶穌那裡拿到餅和魚，分給一幫一幫坐著的人。
   * 餅和魚拿不完——每次回去都能再拿滿。
   */
  private stepDeliver(o: Extract<ObjectiveDef, { kind: 'deliver' }>, dt: number) {
    for (const p of this.alive) {
      p.giveT = Math.max(0, p.giveT - dt);
      p.dropT = Math.max(0, p.dropT - dt);
      if (dist(p, o.source) < o.source.r && p.carry < DELIVER.carry) {
        p.carry = DELIVER.carry;
        this.events.push({ type: 'pickup', id: p.id });
      }
      if (p.carry <= 0 || p.giveT > 0) continue;
      const g = this.npcs.find((n) => n.state === 'hungry' && dist(p, n) < DELIVER.range);
      if (!g) continue;
      p.carry -= 1;
      p.giveT = DELIVER.giveSeconds;
      p.run.fed += 1;
      // 困難：每一幫人要多分一份才吃飽
      g.progress = Math.min(1, g.progress + 1 / (o.need + (this.difficulty === 'hard' ? 1 : 0)));
      this.events.push({ type: 'lift', x: g.x, y: g.y });
      if (g.progress >= 1 - 1e-6) {
        g.state = 'fed';
        g.progress = 1;
        this.stats.fed = (this.stats.fed ?? 0) + (g.group ?? 1);
        this.checkpoint = { x: g.x, y: g.y + 60 };
        for (const q of this.players.values()) q.charge = Math.min(100, q.charge + ARENA.chargePerRescue);
        this.events.push({ type: 'rescued', npcId: g.id });
      }
    }
    if (this.npcs.every((n) => n.state !== 'hungry')) {
      for (const p of this.players.values()) p.carry = 0;
      this.advanceObjective();
    }
  }

  /** 穩住船要穩多久（困難多四分之一） */
  private steadyTarget(o: Extract<ObjectiveDef, { kind: 'steady' }>): number {
    return o.seconds * (this.difficulty === 'hard' ? 1.25 : 1);
  }

  /**
   * 船：甲板上的黑影越多，船晃得越厲害（第二章，馬可福音 4:37）。
   * 晃起來時，船上的人被一下推向這邊、一下推向那邊。
   */
  private stepBoat(dt: number) {
    const boat = this.stage.boat;
    if (!boat) return;
    const d = boat.deck;
    // 風浪一隻抵兩隻
    const onDeck = this.shadows.filter((s) => s.x > d.x - 10 && s.x < d.x + d.w + 10 && s.y > d.y - 10 && s.y < d.y + d.h + 10).reduce((n, s) => n + (s.kind === 'billow' ? BOAT.billowWeight : 1), 0);
    const o = this.objective;
    // 困難：黑影爬上來得快很多，能承受的數量也放大一些（但比例上還是比較難穩住）
    const calmAt = (o?.kind === 'steady' ? o.calmAt : BOAT.calmAt) * (this.difficulty === 'hard' ? 1.5 : 1);
    const target = clamp(onDeck / calmAt, 0, 1.5);
    this.sway += (target - this.sway) * (1 - Math.exp(-dt * 2));
  }

  /** 往各各他的路：把一個點拉回路上（玩家能走到的範圍，留一點邊）；別的關卡原樣傳回 */
  private intoLane(v: Vec): Vec {
    const e = this.stage.escort;
    if (!e?.throng) return { x: v.x, y: v.y };
    const py = pathYAt(e.path, v.x);
    return { x: v.x, y: clamp(v.y, py - ESCORT_LANE.north + 20, py + ESCORT_LANE.south - 20) };
  }

  /** 船邊的海上一點：黑影從那裡爬上船 */
  private fromSea(d: Rect): Vec {
    const side = Math.floor(this.rand() * 4);
    const off = 60 + this.rand() * 140;
    const t = this.rand();
    const p =
      side === 0 ? { x: d.x + t * d.w, y: d.y - off }
      : side === 1 ? { x: d.x + t * d.w, y: d.y + d.h + off }
      : side === 2 ? { x: d.x - off, y: d.y + t * d.h }
      : { x: d.x + d.w + off, y: d.y + t * d.h };
    return { x: clamp(p.x, 20, this.stage.width - 20), y: clamp(p.y, 20, this.stage.height - 20) };
  }

  /** 照散目標要照散幾個（困難多一半） */
  private purgeTarget(o: Extract<ObjectiveDef, { kind: 'purge' }>): number {
    return Math.round(o.count * (this.difficulty === 'hard' ? 1.5 : 1));
  }

  // ───────── 快照 ─────────

  snapshot(): ArenaSnapshot {
    const o = this.objective;
    const r = Math.round;
    let progress = 0;
    let target: Vec | null = null;
    if (o?.kind === 'hold') {
      progress = clamp(this.holdProgress / o.seconds, 0, 1);
      target = { x: o.zone.x, y: o.zone.y };
    } else if (o?.kind === 'reach') {
      target = { x: o.zone.x, y: o.zone.y };
    } else if (o?.kind === 'event') {
      target = { x: o.npc.x, y: o.npc.y };
    } else if (o?.kind === 'escort') {
      const i = this.objectiveIndex;
      const prev = i > 0 ? this.stage.objectives[i - 1] : undefined;
      const from = prev?.kind === 'escort' ? this.pathAt[prev.until] ?? 0 : 0;
      const to = this.pathAt[o.until] ?? this.pathLen;
      progress = clamp((this.jesusS - from) / (to - from || 1), 0, 1);
      target = { x: this.jesus.x, y: this.jesus.y };
    } else if (o?.kind === 'deliver') {
      const hungry = this.npcs.filter((n) => n.state === 'hungry');
      const groups = o.groups.length || 1;
      progress = 1 - hungry.reduce((s, n) => s + (1 - n.progress), 0) / groups;
      // 手上有餅：指向最近一幫還沒吃飽的人；沒有：回到耶穌那裡拿
      const holder = this.alive.find((p) => p.carry > 0);
      if (holder && hungry.length) {
        const near = hungry.reduce((a, b) => (dist(holder, a) <= dist(holder, b) ? a : b));
        target = { x: near.x, y: near.y };
      } else {
        target = { x: o.source.x, y: o.source.y };
      }
    } else if (o?.kind === 'steady') {
      progress = clamp(this.steadyT / this.steadyTarget(o), 0, 1);
      target = this.stage.boat ? deckCenter(this.stage.boat.deck) : null;
    } else if (o?.kind === 'purge') {
      progress = clamp(this.purged / this.purgeTarget(o), 0, 1);
      target = { x: o.npc.x, y: o.npc.y };
    } else if (o?.kind === 'gather') {
      progress = 1 - this.items.length / (o.items.length || 1);
      const from = this.alive[0] ?? [...this.players.values()][0];
      const near = from && this.items.length ? this.items.reduce((a, b) => (dist(from, a) <= dist(from, b) ? a : b)) : null;
      target = near ? { x: near.x, y: near.y } : null;
    } else if (o?.kind === 'survive') {
      progress = clamp(this.surviveT / o.seconds, 0, 1);
    } else if (o?.kind === 'rescue') {
      const left = this.npcs.filter((n) => n.state === 'trapped');
      progress = 1 - left.length / o.npcs.length;
      const first = left[0];
      target = first ? { x: first.x, y: first.y } : null;
    }
    return {
      t: Math.round(this.time * 100) / 100,
      phase: this.phase,
      difficulty: this.difficulty,
      objective: {
        index: this.objectiveIndex,
        total: this.stage.objectives.length,
        kind: o?.kind ?? 'done',
        text: o?.text ?? '使命完成',
        jesus: o?.jesus ?? null,
        progress: Math.round(progress * 100) / 100,
        target,
      },
      eventId: this.pendingEvent,
      floor: this.stage.endless ? this.floor : null,
      players: [...this.players.values()].map((p) => ({
        id: p.id,
        name: p.name,
        look: p.look,
        role: p.role,
        mode: p.mode,
        x: r(p.x),
        y: r(p.y),
        hp: r(p.hp),
        down: p.down,
        revive: Math.round(p.revive * 100) / 100,
        facing: p.facing,
        moving: p.moving,
        dashing: p.dashT > 0,
        firing: !p.down && (p.mode === 'manual' ? p.wasFiring : p.fireCd > 0),
        flash: p.flashT > 0,
        headX: Math.round(p.headX * 100) / 100,
        headY: Math.round(p.headY * 100) / 100,
        hurt: p.hurtT > 0,
        dashReady: Math.round(Math.min(1, p.dashCharges) * 100) / 100,
        dashCount: Math.floor(p.dashCharges + 1e-6),
        hidden: p.hidden,
        haste: p.hasteT > 0,
        fervent: !!p.kit.traits.fervent && p.movingT >= FERVENT_AFTER,
        charge: r(p.charge),
        blessed: Math.ceil(p.blessT),
        aimX: Math.round(p.aimX * 100) / 100,
        aimY: Math.round(p.aimY * 100) / 100,
        connected: p.connected,
        loadout: { ...p.loadout },
        offer: p.offers[0] ? { offerId: p.offers[0].offerId, choices: [...p.offers[0].choices] } : null,
        offers: p.offers.length,
        orbs: this.orbPositions(p).map((o) => ({ x: r(o.x), y: r(o.y) })),
        carry: p.carry,
        speedMul: Math.round(p.mods.moveSpeed * this.passiveSpeed(p) * 1000) / 1000,
      })),
      run: { level: this.runLevel, light: this.runLight, nextAt: LIGHT.nextAt(this.runLevel), paused: this.paused },
      motes: this.motes.map((m) => ({ id: m.id, x: r(m.x), y: r(m.y), v: m.value })),
      bolts: this.bolts.map((b) => ({ id: b.id, x: r(b.x), y: r(b.y), angle: Math.round(Math.atan2(b.vy, b.vx) * 100) / 100 })),
      shadows: this.shadows.map((s) => ({ id: s.id, kind: s.kind, x: r(s.x), y: r(s.y), hit: s.hitT > 0, stun: s.stunT > 0, ...(s.cling ? { cling: true } : {}) })),
      shots: this.shots.map((s) => ({ id: s.id, x: r(s.x), y: r(s.y), kind: s.kind })),
      waves: this.waves.map((w) => ({
        id: w.id,
        x: r(w.x),
        y: r(w.y),
        angle: Math.round(w.angle * 100) / 100,
        r: r(w.r),
        fade: Math.round(Math.min(1, w.linger / w.lingerMax) * 100) / 100,
        half: w.half,
        ...(w.echo ? { echo: true } : {}),
      })),
      zones: this.zones.map((z) => ({ id: z.id, kind: z.kind, x: r(z.x), y: r(z.y), r: z.r, left: Math.round((z.life / z.max) * 100) / 100, pulse: z.pulseT > 0 })),
      traps: this.stage.traps
        .filter((t) => t.kind === 'thorns')
        .map((t) => ({ id: t.id, ...(t.kind === 'thorns' ? this.thornState(t) : { active: false, warn: false }) })),
      rocks: this.rocks.map((k) => ({ id: k.id, x: r(k.x), y: r(k.y), t: Math.round(k.t * 100) / 100 })),
      npcs: this.npcs.map((n) => ({ id: n.id, look: n.look, name: n.name ?? '村民', x: n.x, y: n.y, state: n.state, progress: Math.round(n.progress * 100) / 100, ...(n.group ? { group: n.group } : {}) })),
      items: this.items.map((it) => ({ x: r(it.x), y: r(it.y) })),
      sway: this.phase === 'complete' ? 0 : Math.round(this.sway * 100) / 100,
      pickups: this.pickups.map((b) => ({ id: b.id, x: r(b.x), y: r(b.y) })),
      bibles: this.bibles.map((b) => ({ id: b.id, x: r(b.x), y: r(b.y), left: Math.round((b.life / ARENA.bibleLife) * 100) / 100 })),
      stats: { ...this.stats, seconds: r(this.time) },
      escort: this.escortSnap(),
      outcome: this.outcome,
      fallsLeft: this.fallLimit === null ? null : Math.max(0, this.fallLimit - this.stats.falls),
    };
  }

  private escortSnap(): EscortSnap | null {
    const def = this.stage.escort;
    if (!def) return null;
    const r = Math.round;
    return {
      x: r(this.jesus.x),
      y: r(this.jesus.y),
      facing: this.jesus.facing,
      moving: this.jesus.moving && this.phase === 'playing',
      stopped: this.stopped,
      load: this.load,
      stopAt: def.stopAt[this.difficulty],
      resumeAt: def.resumeAt,
      stones: this.stuck,
      lift: Math.round(this.liftT * 100) / 100,
      progress: Math.round((this.jesusS / (this.pathLen || 1)) * 1000) / 1000,
      timeLeft: Math.max(0, Math.ceil(def.timeLimit[this.difficulty] - this.escortT)),
      limit: def.timeLimit[this.difficulty],
      simon: this.objectiveIndex >= def.simonFrom,
      flying: this.stones.map((st) => ({ id: st.id, x: r(st.x), y: r(st.y), tx: r(st.tx), ty: r(st.ty) })),
    };
  }
}
