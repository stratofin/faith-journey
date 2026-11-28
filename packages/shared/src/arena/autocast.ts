// 自動施放：Survivors 式的操作。玩家只管移動，光與技能由模擬依情況自動放出。
// 所有判斷都在這裡、由模擬（連線時是伺服器）呼叫，所以手機、電腦、單人、連線的規則完全一樣。
//
// 三種模式：
// - manual：原本的手動操作（只留給測試與舊的自動玩家用，介面上不提供）
// - assist：輔助——技能一、二自動放，技能三集滿後由玩家按（只決定「什麼時候」，方向一樣自動瞄準）
// - auto：全自動——只控制移動，三個技能都自動放

import type { RoleKit } from './roles';
import type { ShadowKind, Vec } from './types';

export type ControlMode = 'manual' | 'assist' | 'auto';
export const CONTROL_MODES: ControlMode[] = ['assist', 'auto'];
export const DEFAULT_CONTROL_MODE: ControlMode = 'assist';
export const isControlMode = (v: unknown): v is ControlMode => v === 'manual' || v === 'assist' || v === 'auto';

/** 自動施放的數值（可以調） */
export const AUTO = {
  /** 有方向的光：把一圈切成幾個方向來比較 */
  directions: 16,
  /** 拒絕：半徑內有幾隻就放；或有一隻貼得這麼近 */
  refuseCount: 2,
  refuseClose: 70,
  /** 衝刺：黑影離身體多近、暗球幾秒內會打到，就算「危險」 */
  threatGap: 26,
  threatShotSeconds: 0.4,
  /** 穿越：路線上能穿過幾隻才衝 */
  throughCount: 3,
  /** 劃重點：附近幾隻才放 */
  markCount: 3,
  /** 技能三（全自動模式） */
  waveCount: 8,
  waveCountFar: 10,
  gongCount: 15,
  gongRange: 400,
  unravelShots: 6,
  unravelRumors: 2,
  unravelRange: 480,
  lampCount: 12,
} as const;

export interface AutoShadow extends Vec {
  kind: ShadowKind;
  r: number;
}
export interface AutoShot extends Vec {
  vx: number;
  vy: number;
}
export interface AutoAlly extends Vec {
  id: string;
  down: boolean;
  hp: number;
}

/** 自動施放看得到的世界（由模擬整理好傳進來） */
export interface AutoWorld {
  shadows: readonly AutoShadow[];
  shots: readonly AutoShot[];
  allies: readonly AutoAlly[];
  /** 最近需要幫助的人（倒下的隊友、被困住的人）；沒有就是 null */
  inNeed: Vec | null;
  /** 站在「守住」目標的範圍裡 */
  holding: boolean;
  /** 衝刺的落點不安全（荊棘、落石區、地圖外） */
  unsafe: (x: number, y: number) => boolean;
}

export interface AutoSelf extends Vec {
  id: string;
  kit: RoleKit;
  hp: number;
  maxHp: number;
  radius: number;
  moving: boolean;
  /** 移動方向（沒在動時是 0） */
  moveX: number;
  moveY: number;
  headX: number;
  headY: number;
  /** 上一次光照的角度（平手時偏向它，畫面才不會抖） */
  aimAngle: number;
  /** 衝刺能跑多遠 */
  dashReach: number;
  /** 正在無敵（剛受傷、撿到聖經、衝刺中），不需要閃 */
  safe: boolean;
}

/** 這一步要做什麼。aim、burstAim 是角度（弧度）；null 表示照原本的方向 */
export interface AutoPlan {
  fire: boolean;
  aim: number | null;
  dash: boolean;
  dashDir: Vec | null;
  burst: boolean;
  burstAim: number | null;
}

export const NO_PLAN: AutoPlan = { fire: false, aim: null, dash: false, dashDir: null, burst: false, burstAim: null };

const TAU = Math.PI * 2;
const angleDiff = (a: number, b: number) => {
  let d = Math.abs(a - b) % TAU;
  if (d > Math.PI) d = TAU - d;
  return d;
};
const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);

/** 一個黑影是否在扇形（三角形）的光裡：身體有一部分在裡面就算 */
export function inCone(from: Vec, s: AutoShadow, angle: number, range: number, half: number): boolean {
  const d = dist(from, s);
  if (d > range + s.r) return false;
  const margin = d > 1 ? Math.asin(Math.min(1, s.r / d)) : Math.PI;
  return angleDiff(Math.atan2(s.y - from.y, s.x - from.x), angle) <= half + margin;
}

/**
 * 朝哪個方向照最划算：把一圈切成 AUTO.directions 個方向，每個方向算光裡有幾隻黑影（近的分數高）。
 * 平手時取最接近 prev 的方向。沒有任何黑影時 score 為 0。
 */
export function bestDirection(from: Vec, shadows: readonly AutoShadow[], range: number, half: number, prev: number): { angle: number; score: number; count: number } {
  const n = AUTO.directions;
  let best = { angle: prev, score: 0, count: 0 };
  // 只看射程內的黑影，先挑出來
  const near = shadows.filter((s) => dist(from, s) <= range + s.r);
  if (near.length === 0) return best;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU - Math.PI;
    let score = 0;
    let count = 0;
    for (const s of near) {
      if (!inCone(from, s, a, range, half)) continue;
      count += 1;
      score += 1 + (1 - Math.min(1, dist(from, s) / range));
    }
    const better = score > best.score + 1e-6 || (Math.abs(score - best.score) <= 1e-6 && score > 0 && angleDiff(a, prev) < angleDiff(best.angle, prev));
    if (better) best = { angle: a, score, count };
  }
  return best;
}

/** 危險：最近 0.4 秒內會碰到身體的黑影或暗球。回傳危險的來源位置（用來決定往哪裡閃） */
export function threatOf(self: AutoSelf, world: AutoWorld): Vec | null {
  let worst: Vec | null = null;
  let worstD = Infinity;
  for (const s of world.shadows) {
    if (s.kind === 'grasp') continue; // 小黑黑不找人
    const gap = dist(self, s) - s.r - self.radius;
    if (gap < AUTO.threatGap && gap < worstD) {
      worst = s;
      worstD = gap;
    }
  }
  for (const shot of world.shots) {
    // 暗球沿直線飛：算接下來一小段時間裡離自己最近的距離
    const rx = shot.x - self.x;
    const ry = shot.y - self.y;
    const vv = shot.vx * shot.vx + shot.vy * shot.vy || 1;
    const t = Math.max(0, Math.min(AUTO.threatShotSeconds, -(rx * shot.vx + ry * shot.vy) / vv));
    const cx = rx + shot.vx * t;
    const cy = ry + shot.vy * t;
    const miss = Math.hypot(cx, cy);
    if (miss < self.radius + 10 && t < worstD) {
      worst = shot;
      worstD = t;
    }
  }
  return worst;
}

/** 從 from 沿 dir 衝 reach 遠，路線上會穿過幾隻黑影 */
function alongPath(from: Vec, dir: Vec, reach: number, shadows: readonly AutoShadow[], pad: number): number {
  let n = 0;
  for (const s of shadows) {
    const rx = s.x - from.x;
    const ry = s.y - from.y;
    const t = rx * dir.x + ry * dir.y;
    if (t < 0 || t > reach) continue;
    if (Math.abs(rx * dir.y - ry * dir.x) <= s.r + pad) n += 1;
  }
  return n;
}

/** 閃躲的方向：在動就照移動的方向；沒在動就背離危險。落點不安全時試試左右兩側 */
function escapeDir(self: AutoSelf, from: Vec, world: AutoWorld): Vec | null {
  const tries: Vec[] = [];
  if (self.moving) tries.push({ x: self.moveX, y: self.moveY });
  const ax = self.x - from.x;
  const ay = self.y - from.y;
  const al = Math.hypot(ax, ay) || 1;
  tries.push({ x: ax / al, y: ay / al }, { x: -ay / al, y: ax / al }, { x: ay / al, y: -ax / al });
  for (const d of tries) {
    const l = Math.hypot(d.x, d.y) || 1;
    const u = { x: d.x / l, y: d.y / l };
    if (!world.unsafe(self.x + u.x * self.dashReach, self.y + u.y * self.dashReach)) return u;
  }
  return null;
}

const countWithin = (from: Vec, list: readonly Vec[], r: number) => list.reduce((n, q) => (dist(from, q) <= r ? n + 1 : n), 0);

/**
 * 決定這一步要放哪些技能。need 告訴這次要考慮哪幾個（冷卻還沒好的就不用算，省時間）。
 * burst 只有在 mode 為 auto 時才會自己決定；assist 時由玩家按，這裡只負責瞄準。
 */
export function planAuto(self: AutoSelf, world: AutoWorld, mode: ControlMode, need: { fire: boolean; dash: boolean; burst: boolean }): AutoPlan {
  if (mode === 'manual') return NO_PLAN;
  const kit = self.kit;
  const plan: AutoPlan = { ...NO_PLAN };

  // ── 技能一：光 ──
  if (need.fire) {
    const light = kit.light;
    if (light.type === 'refuse') {
      const n = world.shadows.filter((s) => dist(self, s) <= light.radius + s.r).length;
      const close = world.shadows.some((s) => s.kind !== 'grasp' && dist(self, s) - s.r <= AUTO.refuseClose);
      const shotNear = world.shots.some((s) => dist(self, s) <= light.radius * 0.7);
      plan.fire = n >= AUTO.refuseCount || close || shotNear;
    } else {
      const best = bestDirection(self, world.shadows, light.range, light.half, self.aimAngle);
      if (best.count > 0) {
        plan.fire = true;
        plan.aim = best.angle;
      }
    }
  }

  // ── 技能二：位移或佈置 ──
  if (need.dash && kit.move.type !== 'passive') {
    const move = kit.move;
    if (move.type === 'mark') {
      plan.dash = world.shadows.filter((s) => dist(self, s) <= move.radius + s.r).length >= AUTO.markCount;
    } else if (move.type === 'dash' && move.seek && world.inNeed && dist(self, world.inNeed) > 90) {
      // 尋回：有人需要幫助就衝過去（方向由模擬決定）
      plan.dash = true;
    } else if (!self.safe) {
      const threat = threatOf(self, world);
      if (threat) {
        const dir = escapeDir(self, threat, world);
        if (dir) {
          plan.dash = true;
          plan.dashDir = dir;
        }
      }
    }
    if (!plan.dash && move.type === 'dash' && move.through && self.moving) {
      // 穿越：前方路線上能穿過好幾隻黑影就衝
      const dir = { x: self.moveX, y: self.moveY };
      const l = Math.hypot(dir.x, dir.y) || 1;
      const u = { x: dir.x / l, y: dir.y / l };
      if (alongPath(self, u, self.dashReach, world.shadows, 20) >= AUTO.throughCount && !world.unsafe(self.x + u.x * self.dashReach, self.y + u.y * self.dashReach)) {
        plan.dash = true;
        plan.dashDir = u;
      }
    }
  }

  // ── 技能三：集滿的大招 ──
  if (need.burst) {
    const burst = kit.burst;
    if (burst.type === 'wave') {
      const best = bestDirection(self, world.shadows, burst.max, burst.half, Math.atan2(self.headY, self.headX));
      plan.burstAim = best.count > 0 ? best.angle : null;
      plan.burst = best.count >= (burst.max > 400 ? AUTO.waveCountFar : AUTO.waveCount);
    } else if (burst.type === 'gong') {
      const n = countWithin(self, world.shadows, AUTO.gongRange);
      const allyInDanger = world.allies.some((a) => a.id !== self.id && a.down && world.shadows.some((s) => s.kind !== 'grasp' && dist(a, s) < 160));
      plan.burst = n >= AUTO.gongCount || allyInDanger;
    } else if (burst.type === 'unravel') {
      const rumors = world.shadows.filter((s) => s.kind === 'rumor' && dist(self, s) <= AUTO.unravelRange).length;
      plan.burst = world.shots.length >= AUTO.unravelShots || rumors >= AUTO.unravelRumors;
    } else if (burst.type === 'rest') {
      const inside = world.allies.filter((a) => dist(self, a) <= burst.radius * 0.85);
      const downed = inside.some((a) => a.id !== self.id && a.down);
      const tired = inside.filter((a) => !a.down && a.hp < self.maxHp / 2).length;
      const alone = world.allies.length <= 1;
      plan.burst = downed || tired >= 2 || (alone && self.hp < self.maxHp * 0.4);
    } else {
      plan.burst = world.holding || countWithin(self, world.shadows, burst.radius * 1.5) >= AUTO.lampCount;
    }
    if (mode !== 'auto') plan.burst = false; // 輔助模式：什麼時候放由玩家決定
  }
  return plan;
}
