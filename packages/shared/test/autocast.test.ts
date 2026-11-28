import { describe, expect, it } from 'vitest';
import {
  ArenaSim,
  EMPTY_INPUT,
  ROLE_IDS,
  autoPlay,
  autoPick,
  bestDirection,
  newAutoPlayerState,
  stageVillage,
  type ArenaInput,
  type ArenaSnapshot,
  type ControlMode,
  type RoleId,
  type StageDef,
} from '../src';

const J = { source: 'creative' as const, text: '' };
const DT = 1 / 30;
const yard = (): StageDef => ({
  id: 'yard',
  title: '測試場',
  width: 1400,
  height: 1400,
  start: { x: 700, y: 700 },
  obstacles: [],
  traps: [],
  pickups: [],
  objectives: [{ kind: 'reach', text: '', jesus: J, zone: { x: 1350, y: 1350, r: 20 } }],
});
const one = (role: RoleId, mode: ControlMode, stage = yard()) => new ArenaSim(stage, [{ id: 'a', name: '甲', look: 'p1', role, mode }], 1);
const me = (sim: ArenaSim) => sim.snapshot().players[0]!;
const run = (sim: ArenaSim, seconds: number, input: Partial<ArenaInput> = {}) => {
  for (let i = 0; i < seconds * 30; i++) {
    sim.setInput('a', { ...EMPTY_INPUT, ...input });
    sim.step(DT);
  }
};

/** 只送移動：自動玩家的走法，但不按任何技能（全自動模式的玩家就是這樣玩） */
function playMoveOnly(sim: ArenaSim, ids: string[], maxSeconds: number): ArenaSnapshot {
  const states = new Map(ids.map((id) => [id, newAutoPlayerState()]));
  for (let i = 0; i < maxSeconds * 30; i++) {
    const snap = sim.snapshot();
    if (snap.phase === 'complete') break;
    if (snap.phase === 'event') sim.resolveEvent('listen');
    for (const id of ids) { const k = autoPick(snap, id); if (k) sim.pickUpgrade(id, k.offerId, k.choice); }
    for (const id of ids) {
      const a = autoPlay(snap, id, states.get(id)!);
      sim.setInput(id, { ...EMPTY_INPUT, moveX: a.moveX, moveY: a.moveY });
    }
    sim.step(DT);
  }
  return sim.snapshot();
}

describe('自動施放', () => {
  it('瞄準：選黑影最多的方向；沒有黑影就不放', () => {
    const from = { x: 0, y: 0 };
    const shadows = [
      { x: 200, y: 0, kind: 'fear' as const, r: 15 },
      { x: 0, y: 200, kind: 'fear' as const, r: 15 },
      { x: 5, y: 210, kind: 'fear' as const, r: 15 },
      { x: -5, y: 190, kind: 'fear' as const, r: 15 },
    ];
    const best = bestDirection(from, shadows, 300, 0.3, 0);
    expect(best.count).toBe(3);
    expect(Math.abs(best.angle - Math.PI / 2)).toBeLessThan(0.3);
    expect(bestDirection(from, [], 300, 0.3, 1).count).toBe(0);
  });

  it('輔助模式：不用按提燈，光自動照向黑影——就算黑影在前進的方向（舊規則照不到）', () => {
    const sim = one('evangelist', 'assist');
    const p = me(sim);
    sim.spawnShadow('rumor', p.x + 200, p.y);
    run(sim, 1.2, { moveX: 1 }); // 朝黑影走過去，沒按任何技能
    expect(sim.stats.dispelled).toBe(1);
  });

  it('手動模式維持原本的規則：不按就不照', () => {
    const sim = one('evangelist', 'manual');
    const p = me(sim);
    sim.spawnShadow('apathy', p.x + 250, p.y);
    run(sim, 1);
    expect(sim.stats.dispelled).toBe(0);
  });

  it('村民的拒絕：身邊有黑影才放；附近沒有黑影時不放（躲藏仍然有用）', () => {
    const sim = one('villager', 'assist');
    run(sim, 2);
    expect(me(sim).flash).toBe(false);
    const p = me(sim);
    sim.spawnShadow('apathy', p.x + 90, p.y);
    sim.spawnShadow('apathy', p.x - 90, p.y);
    sim.step(DT);
    expect(sim.drainEvents().some((e) => e.type === 'refuse')).toBe(true);
  });

  it('輔助模式：晨光集滿也不會自己放，按下去才放，而且朝黑影最多的方向', () => {
    const sim = one('evangelist', 'assist');
    const p = me(sim);
    for (let i = 0; i < 12; i++) sim.spawnShadow('apathy', p.x - 150 - i * 30, p.y + (i % 3) * 10);
    sim.setCharge('a', 100);
    run(sim, 0.1);
    expect(me(sim).charge).toBe(100);
    sim.setInput('a', { ...EMPTY_INPUT, burst: true });
    sim.step(DT);
    const w = sim.snapshot().waves[0]!;
    expect(w).toBeTruthy();
    expect(Math.cos(w.angle)).toBeLessThan(-0.9); // 角色面向右邊，光卻朝左邊的黑影放
  });

  it('全自動模式：黑影夠多時晨光自己放；不夠多時留著', () => {
    const sim = one('pastor', 'auto');
    sim.setCharge('a', 100);
    run(sim, 0.5);
    expect(me(sim).charge).toBe(100); // 沒有人需要恢復，不放安歇
    const sim2 = one('evangelist', 'auto');
    const p = me(sim2);
    for (let i = 0; i < 12; i++) sim2.spawnShadow('apathy', p.x + 160 + i * 25, p.y);
    sim2.setCharge('a', 100);
    sim2.step(DT);
    expect(sim2.snapshot().waves.length).toBe(1);
  });

  it('全自動模式：黑影撲上來時自動衝刺閃開（沒有角色時的盾牌衝刺）', () => {
    const sim = new ArenaSim(yard(), [{ id: 'a', name: '甲', look: 'p1', mode: 'auto' }], 1);
    const p = me(sim);
    run(sim, 1.2); // 開場的無敵過了
    sim.spawnShadow('fear', p.x + 40, p.y);
    sim.step(DT);
    expect(me(sim).dashing).toBe(true);
  });

  it('切換模式後下一步就生效', () => {
    const sim = one('evangelist', 'manual');
    const p = me(sim);
    sim.spawnShadow('apathy', p.x + 130, p.y);
    run(sim, 0.5);
    expect(me(sim).firing).toBe(false);
    sim.setControlMode('a', 'assist');
    run(sim, 0.1);
    expect(me(sim).mode).toBe('assist');
    expect(me(sim).firing).toBe(true);
  });

  it('同樣的種子與移動，全自動模式的結果完全相同', () => {
    const a = one('teacher', 'auto', stageVillage);
    const b = one('teacher', 'auto', stageVillage);
    const ea = playMoveOnly(a, ['a'], 60);
    const eb = playMoveOnly(b, ['a'], 60);
    expect(JSON.stringify(ea)).toBe(JSON.stringify(eb));
  });

  for (const mode of ['assist', 'auto'] as ControlMode[]) {
    it(`${mode === 'auto' ? '全自動' : '輔助'}模式：只控制移動也能走完第一章（五個角色，1 人與 3 人）`, () => {
      const report: string[] = [];
      for (const role of ROLE_IDS) {
        const solo = new ArenaSim(stageVillage, [{ id: 'a', name: '甲', look: 'p1', role, mode }], 3);
        const s1 = playMoveOnly(solo, ['a'], 600);
        const ids = ['a', 'b', 'c'];
        const trio = new ArenaSim(stageVillage, ids.map((id) => ({ id, name: id, look: 'p1', role, mode })), 3);
        const s3 = playMoveOnly(trio, ids, 600);
        report.push(`${role}：1 人 ${Math.round(s1.stats.seconds)} 秒、倒下 ${s1.stats.falls}；3 人 ${Math.round(s3.stats.seconds)} 秒、倒下 ${s3.stats.falls}`);
        expect(s1.phase).toBe('complete');
        expect(s3.phase).toBe('complete');
      }
      console.log(`${mode}\n${report.join('\n')}`);
    });
  }
});
