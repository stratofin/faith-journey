// 自動玩家：只給測試與難度量測用，遊戲裡不會出現（本遊戲不使用 AI 隊友）。
// 玩法很單純：朝目標走；到了就繞著目標打轉（提燈照向背後，繞圈才照得到四周）；
// 黑影貼近就衝刺；晨光集滿就放；隊友倒下先去扶。

import { EMPTY_INPUT, type ArenaInput, type ArenaSnapshot } from './types';

export interface AutoPlayerState {
  lastX: number;
  lastY: number;
  stuck: number;
  /** 被擋住時往旁邊繞一陣子（格數）與方向 */
  detour?: number;
  detourX?: number;
  detourY?: number;
  /** 離目標最近到過多遠、多久沒有更近 */
  best?: number;
  idle?: number;
  side?: number;
}

export const newAutoPlayerState = (): AutoPlayerState => ({ lastX: 0, lastY: 0, stuck: 0 });

const ORBIT = 34;

export function autoPlay(snap: ArenaSnapshot, id: string, state: AutoPlayerState): ArenaInput {
  const p = snap.players.find((q) => q.id === id);
  const input: ArenaInput = { ...EMPTY_INPUT, fire: true };
  if (!p) return input;
  const fallen = snap.players.find((q) => q.down && q.id !== id);
  // 穩住船：去追船上最近的黑影（站在中間打不到在旁邊繞圈的）
  const hunt = (snap.objective.kind === 'steady' || snap.objective.kind === 'survive') && snap.shadows.length ? snap.shadows.reduce((a, b) => (Math.hypot(a.x - p.x, a.y - p.y) <= Math.hypot(b.x - p.x, b.y - p.y) ? a : b)) : null;
  const t = fallen ?? hunt ?? snap.objective.target;
  if (t) {
    const dx = t.x - p.x;
    const dy = t.y - p.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d > ORBIT + 12) {
      input.moveX = dx / d;
      input.moveY = dy / d;
    } else {
      // 繞著目標走：切線方向，加一點向內或向外的修正，維持在固定的半徑上
      const pull = (d - ORBIT) / ORBIT;
      const mx = -dy / d + (dx / d) * pull;
      const my = dx / d + (dy / d) * pull;
      const n = Math.hypot(mx, my) || 1;
      input.moveX = mx / n;
      input.moveY = my / n;
    }
  }
  // 被障礙物卡住時往旁邊繞
  if (Math.hypot(p.x - state.lastX, p.y - state.lastY) < 1 && (input.moveX || input.moveY)) state.stuck += 1;
  else state.stuck = Math.max(0, state.stuck - 1);
  state.lastX = p.x;
  state.lastY = p.y;
  if (state.stuck > 5) [input.moveX, input.moveY] = [-input.moveY, input.moveX];
  // 一直沒有更接近目標（例如目標在水池的另一邊，沿著池邊滑來滑去）：往旁邊繞一段，再回頭朝目標走
  if (t && !state.detour) {
    const d = Math.hypot(t.x - p.x, t.y - p.y);
    if (state.best === undefined || d < state.best - 4) {
      state.best = d;
      state.idle = 0;
    } else state.idle = (state.idle ?? 0) + 1;
    if (d < ORBIT + 40) state.idle = 0;
  }
  if (((state.idle ?? 0) > 90 || state.stuck > 40) && !state.detour) {
    state.idle = 0;
    state.best = undefined;
    // 往目標的垂直方向繞，左右輪流試
    const tx = t ? t.x - p.x : input.moveX;
    const ty = t ? t.y - p.y : input.moveY;
    const n = Math.hypot(tx, ty) || 1;
    state.side = -(state.side ?? -1);
    state.detour = 75;
    state.detourX = (-ty / n) * state.side;
    state.detourY = (tx / n) * state.side;
    state.stuck = 0;
  }
  if (state.detour) {
    state.detour -= 1;
    input.moveX = state.detourX ?? input.moveX;
    input.moveY = state.detourY ?? input.moveY;
  }
  if (snap.shadows.some((s) => Math.hypot(s.x - p.x, s.y - p.y) < 70) && p.dashReady >= 1) input.dash = true;
  if (p.charge >= 100) input.burst = true;
  return input;
}

/** 自動玩家選升級：照固定的偏好挑（只給測試與量難度用） */
const PICK_ORDER = ['light', 'orbit', 'seeker', 'echo', 'move', 'swift', 'magnet', 'steady', 'burst', 'mend', 'helper', 'heal', 'charge'];
export function autoPick(snap: ArenaSnapshot, id: string): { offerId: number; choice: string } | null {
  const offer = snap.players.find((p) => p.id === id)?.offer;
  if (!offer) return null;
  const choice = [...offer.choices].sort((a, b) => PICK_ORDER.indexOf(a) - PICK_ORDER.indexOf(b))[0]!;
  return { offerId: offer.offerId, choice };
}
