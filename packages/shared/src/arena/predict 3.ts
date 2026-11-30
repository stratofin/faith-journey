// 連線時，前端先用和伺服器一樣的規則移動自己的角色（不等伺服器回覆），按下去馬上就動。
// 伺服器仍然是唯一的權威：這裡算出來的只用來畫畫面，之後會被伺服器的位置校正。

import { ROLES, kitOf } from './roles';
import { APATHY_AURA, ARENA, BOAT, moveCircleIn } from './sim';
import type { ArenaInput, ArenaSnapshot, PlayerSnap, StageDef, Vec } from './types';

const GONG_HASTE = ROLES.villager.kit.burst.type === 'gong' ? ROLES.villager.kit.burst.haste : 1;

/** 現在走路的速度（世界單位／秒）：和模擬裡的規則相同——泥地、冷漠的拖慢、鑼聲的加速 */
export function walkSpeed(stage: StageDef, snap: ArenaSnapshot, me: PlayerSnap, at: Vec): number {
  const inRect = (r: { x: number; y: number; w: number; h: number }) => at.x > r.x && at.x < r.x + r.w && at.y > r.y && at.y < r.y + r.h;
  let slowed = false;
  if (!kitOf(me.role).traits.sureFooted) slowed = stage.traps.some((t) => t.kind === 'mud' && inRect(t));
  if (!slowed) slowed = snap.shadows.some((s) => s.kind === 'apathy' && Math.hypot(s.x - at.x, s.y - at.y) < APATHY_AURA);
  return ARENA.moveSpeed * (slowed ? ARENA.mudSlow : 1) * (me.haste ? GONG_HASTE : 1) * (me.speedMul ?? 1);
}

/** 依照操作把自己的角色往前走 dt 秒（只處理走路；衝刺、被擊退、倒下由伺服器的位置決定） */
export function predictWalk(stage: StageDef, snap: ArenaSnapshot, me: PlayerSnap, pos: Vec, input: ArenaInput, dt: number) {
  let mx = input.moveX;
  let my = input.moveY;
  const l = Math.hypot(mx, my);
  if (l > 1) {
    mx /= l;
    my /= l;
  }
  // 船晃起來時被推動（和模擬的規則相同，見 sim.ts 的 BOAT），站著不動也會被推
  const deck = stage.boat?.deck;
  const push = deck && snap.sway > BOAT.calmSway && pos.x > deck.x && pos.x < deck.x + deck.w ? Math.sin(snap.t * BOAT.rockSpeed) * (snap.sway - BOAT.calmSway) * BOAT.rockPush : 0;
  if (l <= 0.12 && !push) return;
  const v = l <= 0.12 ? 0 : walkSpeed(stage, snap, me, pos);
  moveCircleIn(stage, pos, mx * v * dt, my * v * dt + push * dt, ARENA.playerRadius);
}

/** 位置一下子差這麼多就不補順，直接對齊（世界單位） */
export const PREDICT_SNAP_DISTANCE = 110;
/** 一格畫面最多算多久（毫秒）。更久的卡頓就當作暫停，交給伺服器的位置校正 */
const MAX_FRAME_MS = 250;

/**
 * 自己角色的預測與對帳（連線用）。
 *
 * - step()：每一格畫面呼叫，依照操作先把自己往前走，回傳要畫的位置。
 * - noteSent()／onSnapshot()：送出操作與收到快照時呼叫。
 * - 對帳：快照裡寫著「伺服器已經收到我的第幾次操作，而且那次操作已經生效了多久」。
 *   我是在送出的那一刻就照著那次操作預測的，所以這份快照的位置，應該等於我在
 *  「送出那次操作的時間 ＋ 它已經生效的時間」那一刻的預測位置。差多少就分幾次修掉。
 *   這樣不需要猜網路延遲，延遲忽大忽小也不會把角色拉來拉去。
 *   衝刺、倒下、被拉回安全點由伺服器決定，直接對齊。
 */
export class SelfPredictor {
  /** 畫面上的自己比伺服器快照領先多久（毫秒）：大約是一來一回的網路延遲。只用在還沒送出任何操作的時候，以及偵錯 */
  lag = 120;
  private pos: Vec | null = null;
  private history: { t: number; x: number; y: number }[] = [];
  private sentAt = new Map<number, number>();

  constructor(
    private stage: StageDef,
    private myId: string,
  ) {}

  /**
   * 送出一次新的操作。這一格畫面會用新的操作走完整格的時間（按下去馬上動），
   * 等於把操作當成從上一格畫面就開始了；所以這裡記下的是「這一格的開始」，對帳的時間軸才對得上。
   * 不這樣做，畫面越慢（每秒格數越少），走路時就會一直被往回拉、停下來後又往前滑。
   */
  noteSent(seq: number, now: number, frameMs: number) {
    this.sentAt.set(seq, now - Math.min(MAX_FRAME_MS, Math.max(0, frameMs)));
  }

  onSnapshot(snap: ArenaSnapshot, now: number) {
    const me = snap.players.find((p) => p.id === this.myId);
    const ack = snap.acks?.[this.myId];
    // 這份快照相當於我自己時間軸上的哪一刻
    let ref = now - this.lag;
    const sent = ack ? this.sentAt.get(ack.seq) : undefined;
    if (ack && sent !== undefined) {
      ref = sent + ack.age;
      this.lag = this.lag * 0.8 + Math.max(0, Math.min(800, now - ref)) * 0.2;
      for (const k of [...this.sentAt.keys()]) if (k < ack.seq) this.sentAt.delete(k);
    }
    if (!me || !this.pos) return;
    const past = this.at(ref) ?? this.pos;
    const ex = me.x - past.x;
    const ey = me.y - past.y;
    const err = Math.hypot(ex, ey);
    if (me.down || me.dashing || err > PREDICT_SNAP_DISTANCE) {
      this.pos = { x: me.x, y: me.y };
      this.history = [];
    } else if (err > 1) {
      const k = 0.3;
      this.pos.x += ex * k;
      this.pos.y += ey * k;
      for (const h of this.history) {
        h.x += ex * k;
        h.y += ey * k;
      }
    }
  }

  /** 某個時間點我預測的位置（兩筆紀錄之間取內插） */
  private at(t: number): Vec | null {
    const h = this.history;
    if (h.length === 0) return null;
    if (t <= h[0]!.t) return h[0]!;
    for (let i = h.length - 1; i >= 0; i--) {
      const a = h[i]!;
      if (a.t > t) continue;
      const b = h[i + 1];
      if (!b || b.t === a.t) return a;
      const k = (t - a.t) / (b.t - a.t);
      return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
    }
    return h[0]!;
  }

  /** 往前走一格畫面的時間，回傳要畫的位置；快照裡沒有自己時回傳 null */
  step(snap: ArenaSnapshot, input: ArenaInput, dt: number, now: number): { x: number; y: number; walking: boolean } | null {
    const me = snap.players.find((p) => p.id === this.myId);
    if (!me) return null;
    if (!this.pos) this.pos = { x: me.x, y: me.y };
    const walking = snap.phase === 'playing' && !me.down && !me.dashing && me.connected;
    if (walking) {
      // 一格太長（畫面卡了一下）就切成幾小步，才不會穿過障礙物
      const total = Math.min(MAX_FRAME_MS / 1000, Math.max(0, dt));
      const steps = Math.max(1, Math.ceil(total / (1 / 30)));
      for (let i = 0; i < steps; i++) predictWalk(this.stage, snap, me, this.pos, input, total / steps);
    } else {
      this.pos = { x: me.x, y: me.y };
    }
    this.history.push({ t: now, x: this.pos.x, y: this.pos.y });
    while (this.history.length > 2 && this.history[0]!.t < now - 1200) this.history.shift();
    return { x: this.pos.x, y: this.pos.y, walking };
  }
}
