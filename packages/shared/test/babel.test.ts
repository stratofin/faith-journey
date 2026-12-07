import { describe, expect, it } from 'vitest';
import { ArenaSim, STAGES, STAGE_ORDER, autoPick, autoPlay, babelFloor, babelReachable, newAutoPlayerState, type ArenaEvent } from '../src';

const goalOf = (s: ReturnType<typeof babelFloor>) => {
  const g = s.objectives[1];
  if (g?.kind !== 'reach') throw new Error('第二個目標應該是走到階梯');
  return g.zone;
};

describe('無限巴別：隨機地圖', () => {
  it('同一個種子、同一層，地圖一定一樣；換一層就不一樣', () => {
    expect(babelFloor(7, 3)).toEqual(babelFloor(7, 3));
    expect(babelFloor(7, 3).obstacles).not.toEqual(babelFloor(7, 4).obstacles);
  });

  it('每一層的階梯都離起點夠遠、而且走得到；起點和階梯旁邊沒有障礙物', () => {
    for (let seed = 1; seed <= 25; seed++) {
      for (let floor = 1; floor <= 12; floor++) {
        const s = babelFloor(seed, floor);
        const z = goalOf(s);
        expect(Math.hypot(z.x - s.start.x, z.y - s.start.y)).toBeGreaterThan(1400);
        expect(babelReachable(s.start, z, s.obstacles)).toBe(true);
        for (const o of s.obstacles) {
          const c = { x: o.x + o.w / 2, y: o.y + o.h / 2 };
          expect(Math.hypot(c.x - s.start.x, c.y - s.start.y)).toBeGreaterThan(200);
        }
      }
    }
  });

  it('越高層，小黑黑種類越多、出現得越快', () => {
    const f1 = babelFloor(1, 1).objectives[0]!.spawn!;
    const f8 = babelFloor(1, 8).objectives[0]!.spawn!;
    expect(new Set(f8.kinds).size).toBeGreaterThan(new Set(f1.kinds).size);
    expect(f8.every).toBeLessThan(f1.every);
    expect(f8.max).toBeGreaterThan(f1.max);
  });

  it('不在一般關卡的順序裡，但找得到', () => {
    expect(STAGES.babel?.endless).toBe(true);
    expect((STAGE_ORDER as readonly string[]).includes('babel')).toBe(false);
  });
});

describe('無限巴別：一層一層往上爬，倒下一次就結束', () => {
  it('撐過時間 → 走上階梯 → 換成下一層的新地圖；一直玩下去，倒下的那一刻就結束並記下層數', { timeout: 120000 }, () => {
    const sim = new ArenaSim(STAGES.babel!, [{ id: 'a', name: '甲', look: 'villager', role: 'villager', mode: 'assist' }], 22, 'easy');
    const first = sim.stage;
    const st = newAutoPlayerState();
    const floors: number[] = [];
    for (let i = 0; i < 900 * 30; i++) {
      const snap = sim.snapshot();
      if (snap.phase === 'complete') break;
      const k = autoPick(snap, 'a');
      if (k) sim.pickUpgrade('a', k.offerId, k.choice);
      sim.setInput('a', autoPlay(snap, 'a', st));
      sim.step(1 / 30);
      for (const e of sim.drainEvents() as ArenaEvent[]) if (e.type === 'floor') floors.push(e.floor);
    }
    expect(floors.slice(0, 3)).toEqual([2, 3, 4]);
    expect(sim.stage).not.toBe(first);
    expect(sim.snapshot().floor).toBe(sim.floor);
    // 等級與升級會帶上去
    expect(sim.snapshot().run.level).toBeGreaterThan(3);
    // 打到倒下為止（簡單也終究會被淹沒）
    if (sim.phase !== 'complete') {
      // 體力歸零：下一次被碰到就倒下
      const me = (sim as unknown as { players: Map<string, { hp: number; inv: number; blessT: number }> }).players.get('a')!;
      for (let i = 0; i < 60 * 30 && (sim.phase as string) !== 'complete'; i++) {
        me.hp = 1;
        me.inv = 0;
        me.blessT = 0;
        const p = sim.snapshot().players[0]!;
        if (i % 15 === 0) sim.spawnShadow('anxiety', p.x + 12, p.y);
        sim.step(1 / 30);
      }
    }
    expect(sim.phase).toBe('complete');
    expect(sim.outcome).toBe('failed');
    expect(sim.stats.falls).toBe(1);
  });
});
