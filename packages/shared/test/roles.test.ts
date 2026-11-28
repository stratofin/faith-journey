import { describe, expect, it } from 'vitest';
import { ARENA, ArenaSim, EMPTY_INPUT, ROLES, ROLE_IDS, autoPlay, autoPick, newAutoPlayerState, stageVillage, type RoleId, type StageDef } from '../src';

/** 測試用的小地圖不需要經文（正式關卡的經文另有測試把關） */
const J = { source: 'creative' as const, text: '' };

const DT = 1 / 30;
const yard = (extra: Partial<StageDef> = {}): StageDef => ({
  id: 'yard',
  title: '測試場',
  width: 1000,
  height: 1000,
  start: { x: 500, y: 500 },
  obstacles: [],
  traps: [],
  pickups: [],
  objectives: [{ kind: 'reach', text: '', jesus: J, zone: { x: 950, y: 950, r: 20 } }],
  ...extra,
});
const one = (role: RoleId, stage = yard(), difficulty: 'easy' | 'hard' = 'easy') => new ArenaSim(stage, [{ id: 'a', name: '甲', look: 'p1', role }], 1, difficulty);
const run = (sim: ArenaSim, seconds: number, each?: () => void) => {
  for (let i = 0; i < seconds * 30; i++) {
    each?.();
    sim.step(DT);
  }
};
const me = (sim: ArenaSim) => sim.snapshot().players[0]!;
const tap = (sim: ArenaSim, input: Partial<typeof EMPTY_INPUT>) => {
  sim.setInput('a', { ...EMPTY_INPUT, ...input });
  sim.step(DT);
  sim.setInput('a', { ...EMPTY_INPUT });
};

describe('角色', () => {
  it('五個角色都有三個技能的說明、按鈕上的字不超過兩個字，造型跟著角色', () => {
    expect(ROLE_IDS).toEqual(['villager', 'teacher', 'pastor', 'evangelist', 'apostle']);
    for (const id of ROLE_IDS) {
      const r = ROLES[id];
      for (const k of ['light', 'move', 'burst'] as const) {
        expect(r.skills[k].short.length).toBeLessThanOrEqual(2);
        expect(r.skills[k].text.length).toBeGreaterThan(8);
      }
      expect(r.traits.length).toBeGreaterThan(0);
      expect(me(one(id)).look).toBe(id);
      expect(me(one(id)).role).toBe(id);
    }
  });

  it('村民・拒絕：以自己為圓心，四面八方的黑影都被照到並推開；遠處的不受影響', () => {
    const sim = one('villager');
    const p = me(sim);
    sim.spawnShadow('apathy', p.x + 100, p.y);
    sim.spawnShadow('apathy', p.x - 100, p.y);
    sim.spawnShadow('apathy', p.x, p.y - 100);
    sim.spawnShadow('fear', p.x + 60, p.y + 60);
    sim.spawnShadow('apathy', p.x + 400, p.y);
    tap(sim, { fire: true });
    const snap = sim.snapshot();
    expect(sim.stats.dispelled).toBe(1); // 恐懼只有 1 點，直接散了
    const near = snap.shadows.filter((s) => Math.hypot(s.x - p.x, s.y - p.y) < 380);
    expect(near).toHaveLength(3);
    for (const s of near) expect(Math.hypot(s.x - p.x, s.y - p.y)).toBeGreaterThan(190); // 被推開了
    expect(sim.drainEvents().some((e) => e.type === 'refuse')).toBe(true);
    // 要等一下才能再用
    tap(sim, { fire: true });
    expect(sim.drainEvents().some((e) => e.type === 'refuse')).toBe(false);
  });

  it('技能二是被動：不用按，村民與郵差跑得比較快，村民體力低時跑得更快', () => {
    const walk = (role: RoleId, hp?: number) => {
      const s = one(role);
      if (hp !== undefined) (s as unknown as { players: Map<string, { hp: number }> }).players.get('a')!.hp = hp;
      const x0 = me(s).x;
      run(s, 1, () => s.setInput('a', { ...EMPTY_INPUT, moveX: 1 }));
      return me(s).x - x0;
    };
    const teacher = walk('teacher');
    expect(walk('villager')).toBeGreaterThan(teacher * 1.05);
    expect(walk('evangelist')).toBeGreaterThan(teacher * 1.1);
    expect(walk('villager', 20)).toBeGreaterThan(walk('villager') * 1.15);
    // 按「技能二」不會有任何動作（沒有衝刺）
    const s = one('apostle');
    const x0 = me(s).x;
    tap(s, { dash: true });
    run(s, 0.3);
    expect(Math.abs(me(s).x - x0)).toBeLessThan(1);
  });

  it('村民・敲鑼：全場黑影停住，自己跑得更快；時間到了恢復', () => {
    const sim = one('villager');
    const p = me(sim);
    sim.spawnShadow('fear', p.x + 300, p.y);
    sim.setCharge('a', 100);
    tap(sim, { burst: true });
    expect(sim.snapshot().shadows[0]!.stun).toBe(true);
    const sx = sim.snapshot().shadows[0]!.x;
    const x0 = me(sim).x;
    run(sim, 1, () => sim.setInput('a', { ...EMPTY_INPUT, moveX: -1 }));
    expect(sim.snapshot().shadows[0]!.x).toBe(sx); // 沒有動
    expect(x0 - me(sim).x).toBeGreaterThan(ARENA.moveSpeed * 1.2); // 比平常快
    expect(me(sim).haste).toBe(true);
    run(sim, 2.5, () => sim.setInput('a', { ...EMPTY_INPUT }));
    expect(sim.snapshot().shadows[0]!.stun).toBe(false);
    expect(me(sim).haste).toBe(false);
  });

  it('村民・躲藏：貼著石頭站著不動，黑影找不到；一動就失效；躲太久也會失效', () => {
    const stage = yard({ obstacles: [{ kind: 'rock', x: 490, y: 470, w: 80, h: 60 }] });
    const sim = one('villager', stage);
    expect(me(sim).hidden).toBe(false);
    run(sim, 1.2);
    expect(me(sim).hidden).toBe(true);
    sim.spawnShadow('fear', 200, 500);
    const sx = sim.snapshot().shadows[0]!.x;
    run(sim, 1);
    expect(sim.snapshot().shadows[0]!.x).toBe(sx); // 沒有目標，黑影停在原地
    expect(me(sim).hp).toBe(ARENA.maxHp);
    tap(sim, { moveX: -1 });
    expect(me(sim).hidden).toBe(false);
    run(sim, 0.5);
    expect(sim.snapshot().shadows.length === 0 || sim.snapshot().shadows[0]!.x > sx).toBe(true); // 黑影又追過來了
    // 躲太久
    const long = one('villager', stage);
    run(long, 6);
    expect(me(long).hidden).toBe(false);
    // 別的角色不會躲
    const other = one('pastor', stage);
    run(other, 2);
    expect(me(other).hidden).toBe(false);
  });

  it('村民：走泥地不會變慢；別的角色會', () => {
    const stage = yard({ traps: [{ id: 'm', kind: 'mud', x: 0, y: 0, w: 1000, h: 1000 }] });
    const walk = (role: RoleId) => {
      const sim = one(role, stage);
      const x0 = me(sim).x;
      run(sim, 1, () => sim.setInput('a', { ...EMPTY_INPUT, moveX: 1 }));
      return me(sim).x - x0;
    };
    expect(walk('villager')).toBeGreaterThan(walk('apostle') * 1.5);
  });

  it('教師・講解：又窄又遠，一次 2 點；偏一點就照不到', () => {
    const sim = one('teacher');
    tap(sim, { moveX: 1 }); // 前進方向朝右，光朝左
    const p = me(sim);
    sim.spawnShadow('rumor', p.x - 200, p.y); // 遠，但在正後方
    sim.spawnShadow('rumor', p.x - 100, p.y + 55); // 近，但偏了
    tap(sim, { fire: true });
    expect(sim.stats.dispelled).toBe(1); // 謠言 2 點，一次散掉
    expect(sim.snapshot().shadows).toHaveLength(1);
    expect(sim.snapshot().shadows[0]!.y).toBeGreaterThan(p.y + 25);
  });

  it('老師・穩住：受到的傷害比別人少', () => {
    const lost = (role: RoleId) => {
      const s = one(role);
      run(s, 1.2); // 開場的無敵過了
      const p = me(s);
      s.spawnShadow('apathy', p.x + 20, p.y);
      s.step(DT);
      return ARENA.maxHp - me(s).hp;
    };
    expect(lost('teacher')).toBeLessThan(lost('evangelist'));
  });

  it('教師・解開：暗球消失，謠言受創而且吐不出暗球；暗球對教師的傷害減半', () => {
    const sim = one('teacher');
    const p = me(sim);
    sim.spawnShadow('rumor', p.x + 250, p.y);
    sim.spawnShadow('apathy', p.x - 300, p.y - 300);
    run(sim, 1.4);
    expect(sim.snapshot().shots.length).toBeGreaterThan(0);
    sim.setCharge('a', 100);
    tap(sim, { burst: true });
    expect(sim.snapshot().shots).toHaveLength(0);
    expect(sim.stats.dispelled).toBe(1); // 謠言 2 點，散了；冷漠不受影響
    expect(sim.snapshot().shadows).toHaveLength(1);

    // 暗球傷害：教師比別人少
    const hit = (role: RoleId) => {
      const s = one(role, yard(), 'hard');
      const q = me(s);
      s.spawnShadow('rumor', q.x + 230, q.y);
      run(s, 4);
      return ARENA.maxHp - me(s).hp;
    };
    expect(hit('teacher')).toBeGreaterThan(0);
    expect(hit('teacher')).toBeLessThan(hit('apostle'));
  });

  it('牧師・牧杖：身邊很寬的光，側面也照得到；正前方照不到', () => {
    const sim = one('pastor');
    tap(sim, { moveX: 1 });
    const p = me(sim);
    sim.spawnShadow('fear', p.x, p.y + 55); // 正側面
    sim.spawnShadow('fear', p.x - 55, p.y); // 背後
    sim.spawnShadow('fear', p.x + 60, p.y); // 正前方
    tap(sim, { fire: true });
    expect(sim.stats.dispelled).toBe(2);
    expect(sim.snapshot().shadows.some((s) => s.x > p.x + 30)).toBe(true);
  });

  it('牧羊人・照顧：自己與身邊的同伴慢慢回血；安歇讓倒下的人起來；扶人比較快', () => {
    const sim = new ArenaSim(yard(), [{ id: 'a', name: '甲', look: 'p1', role: 'pastor' }, { id: 'b', name: '乙', look: 'p2', role: 'evangelist' }], 1);
    const ps = () => (sim as unknown as { players: Map<string, { hp: number }> }).players;
    ps().get('a')!.hp = 50;
    ps().get('b')!.hp = 50;
    run(sim, 5);
    const [a, b] = sim.snapshot().players;
    expect(a!.hp).toBeGreaterThan(54);
    expect(b!.hp).toBeGreaterThan(53);
    sim.setCharge('a', 100);
    tap(sim, { burst: true });
    expect(sim.snapshot().zones[0]!.kind).toBe('rest');

    // 扶人的速度：牧羊人比點燈人快
    const reviveTime = (role: RoleId) => {
      const st = yard({ start: { x: 300, y: 300 }, traps: [{ id: 't', kind: 'thorns', x: 322, y: 100, w: 678, h: 500, period: 1000, active: 9, offset: 0 }] });
      const s = new ArenaSim(st, [{ id: 'a', name: '甲', look: 'p1', role }, { id: 'b', name: '乙', look: 'p2', role: 'teacher' }], 1, 'hard');
      run(s, 12, () => s.setInput('b', { ...EMPTY_INPUT, moveX: 0.25 }));
      const downAt = s.snapshot().t;
      if (!s.snapshot().players[1]!.down) return -1;
      for (let k = 0; k < 30 * 20; k++) {
        const snap = s.snapshot();
        const A = snap.players[0]!;
        const B = snap.players[1]!;
        if (!B.down) return snap.t - downAt;
        const d = Math.hypot(B.x - A.x, B.y - A.y);
        s.setInput('a', d > 40 ? { ...EMPTY_INPUT, moveX: (B.x - A.x) / d, moveY: (B.y - A.y) / d } : { ...EMPTY_INPUT });
        s.step(DT);
      }
      return 99;
    };
    const pastor = reviveTime('pastor');
    const apostle = reviveTime('apostle');
    expect(pastor).toBeGreaterThan(0);
    expect(pastor).toBeLessThan(apostle);
  });

  it('牧師・安歇：站在圈裡持續恢復體力', () => {
    const stage = yard({ traps: [{ id: 't', kind: 'thorns', x: 0, y: 0, w: 1000, h: 1000, period: 1000, active: 2, offset: 0 }] });
    const sim = one('pastor', stage, 'hard');
    run(sim, 2.2);
    const hurt = me(sim).hp;
    expect(hurt).toBeLessThan(ARENA.maxHp);
    sim.setCharge('a', 100);
    tap(sim, { burst: true });
    run(sim, 3);
    expect(me(sim).hp).toBeGreaterThan(hurt + 15);
  });

  it('郵差・熱切：連續移動後光多 1 點', () => {
    const s2 = one('evangelist');
    expect(me(s2).fervent).toBe(false);
    run(s2, 1.7, () => s2.setInput('a', { ...EMPTY_INPUT, moveX: 1 }));
    expect(me(s2).fervent).toBe(true);
    const q = me(s2);
    s2.spawnShadow('rumor', q.x - 150, q.y); // 2 點：平常要照兩次
    s2.setInput('a', { ...EMPTY_INPUT, moveX: 1, fire: true });
    s2.step(DT);
    expect(s2.stats.dispelled).toBe(1);
  });

  it('傳道・傳出去：光飛得很遠，不停留成光牆', () => {
    const sim = one('evangelist', yard({ start: { x: 100, y: 500 } }));
    tap(sim, { moveX: 1 });
    const p = me(sim);
    sim.spawnShadow('apathy', p.x + 600, p.y);
    sim.setCharge('a', 100);
    tap(sim, { burst: true });
    expect(sim.snapshot().waves[0]!.half).toBeCloseTo(0.5);
    let maxR = 0;
    for (let k = 0; k < 90 && sim.snapshot().waves.length; k++) {
      maxR = Math.max(maxR, sim.snapshot().waves[0]!.r);
      sim.step(DT);
    }
    expect(maxR).toBeGreaterThan(600);
    expect(sim.snapshot().waves).toHaveLength(0);
    expect(sim.snapshot().shadows[0] ? true : sim.stats.dispelled === 1).toBe(true);
  });

  it('點燈人・耐走：體力恢復得快；立燈臺：人走開了，燈還在照', () => {
    const r = one('apostle');
    (r as unknown as { players: Map<string, { hp: number }> }).players.get('a')!.hp = 40;
    run(r, 4);
    expect(me(r).hp).toBeGreaterThan(45);

    const sim = one('apostle', yard({ start: { x: 300, y: 500 } }));
    const p = me(sim);
    sim.setCharge('a', 100);
    tap(sim, { burst: true });
    expect(sim.snapshot().zones[0]!.kind).toBe('lamp');
    run(sim, 2, () => sim.setInput('a', { ...EMPTY_INPUT, moveX: 1 }));
    sim.spawnShadow('rumor', p.x - 100, p.y);
    run(sim, 1.5, () => sim.setInput('a', { ...EMPTY_INPUT }));
    expect(sim.stats.dispelled).toBe(1);
    run(sim, 10);
    expect(sim.snapshot().zones).toHaveLength(0);
  });

  it('使徒：在場守燈臺比較快', () => {
    const hold = (role: RoleId) => {
      const stage = yard({ objectives: [{ kind: 'hold', text: '', jesus: J, zone: { x: 500, y: 500, r: 100 }, seconds: 10 }, { kind: 'reach', text: '', jesus: J, zone: { x: 950, y: 950, r: 10 } }] });
      const s = one(role, stage);
      run(s, 5);
      return s.snapshot().objective.progress;
    };
    expect(hold('apostle')).toBeGreaterThan(hold('teacher') * 1.15);
  });

  it('每個角色的自動玩家都能把第一章走完（簡單）', () => {
    for (const role of ROLE_IDS) {
      const sim = new ArenaSim(stageVillage, [{ id: 'a', name: '甲', look: 'p1', role }], 5, 'easy');
      const st = newAutoPlayerState();
      for (let k = 0; k < 900 * 30; k++) {
        const snap = sim.snapshot();
        if (snap.phase === 'complete') break;
        if (snap.phase === 'event') sim.resolveEvent('listen');
        { const k = autoPick(snap, 'a'); if (k) sim.pickUpgrade('a', k.offerId, k.choice); }
        sim.setInput('a', autoPlay(snap, 'a', st));
        sim.step(DT);
      }
      expect(sim.snapshot().phase, role).toBe('complete');
    }
  });
});
