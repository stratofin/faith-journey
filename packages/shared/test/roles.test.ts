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

  it('村民・拔腿就跑：可以連續衝刺兩次，第三次要等', () => {
    const sim = one('villager');
    expect(me(sim).dashCount).toBe(2);
    const x0 = me(sim).x;
    tap(sim, { moveX: 1, dash: true });
    run(sim, 0.3);
    const x1 = me(sim).x;
    expect(x1 - x0).toBeGreaterThan(100);
    expect(me(sim).dashCount).toBe(1);
    tap(sim, { moveX: 1, dash: true });
    run(sim, 0.3);
    const x2 = me(sim).x;
    expect(x2 - x1).toBeGreaterThan(100);
    expect(me(sim).dashCount).toBe(0);
    tap(sim, { moveX: 1, dash: true });
    run(sim, 0.3);
    expect(me(sim).x - x2).toBeLessThan(20);
    // 原本的那一套只有一次
    const base = new ArenaSim(yard(), [{ id: 'a', name: '甲', look: 'p1' }], 1);
    expect(base.snapshot().players[0]!.dashCount).toBe(1);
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
    sim.spawnShadow('rumor', p.x - 400, p.y); // 遠，但在正後方
    sim.spawnShadow('rumor', p.x - 200, p.y + 110); // 近，但偏了
    tap(sim, { fire: true });
    expect(sim.stats.dispelled).toBe(1); // 謠言 2 點，一次散掉
    expect(sim.snapshot().shadows).toHaveLength(1);
    expect(sim.snapshot().shadows[0]!.y).toBeGreaterThan(p.y + 50);
  });

  it('教師・劃重點：留下光圈，圈內的黑影變慢、多受 1 點；教師不會衝刺', () => {
    const sim = one('teacher');
    const p = me(sim);
    tap(sim, { moveX: 1, dash: true });
    expect(Math.abs(me(sim).x - p.x)).toBeLessThan(20); // 沒有衝出去
    const zone = sim.snapshot().zones[0]!;
    expect(zone.kind).toBe('mark');
    // 圈內與圈外各一個冷漠，都朝玩家走；圈內的慢很多
    sim.spawnShadow('apathy', zone.x - 100, zone.y - 60);
    sim.spawnShadow('apathy', zone.x - 400, zone.y + 300);
    const before = sim.snapshot().shadows.map((s) => ({ x: s.x, y: s.y }));
    run(sim, 1);
    const after = sim.snapshot().shadows;
    const moved = (i: number) => Math.hypot(after[i]!.x - before[i]!.x, after[i]!.y - before[i]!.y);
    expect(moved(0)).toBeLessThan(moved(1) * 0.6);
    run(sim, 5);
    expect(sim.snapshot().zones).toHaveLength(0); // 時間到就消失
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
    sim.spawnShadow('fear', p.x, p.y + 110); // 正側面
    sim.spawnShadow('fear', p.x - 110, p.y); // 背後
    sim.spawnShadow('fear', p.x + 120, p.y); // 正前方
    tap(sim, { fire: true });
    expect(sim.stats.dispelled).toBe(2);
    expect(sim.snapshot().shadows.some((s) => s.x > p.x + 60)).toBe(true);
  });

  it('牧師・尋回與安歇：朝倒下的隊友衝過去；安歇的圈恢復體力、讓倒下的人起來；扶人比較快', () => {
    const stage = yard({ start: { x: 300, y: 300 }, traps: [{ id: 't', kind: 'thorns', x: 420, y: 100, w: 580, h: 500, period: 1000, active: 9, offset: 0 }] });
    const sim = new ArenaSim(stage, [{ id: 'a', name: '甲', look: 'p1', role: 'pastor' }, { id: 'b', name: '乙', look: 'p2', role: 'apostle' }], 1, 'hard');
    // 乙走進荊棘倒下，甲留在原地
    run(sim, 9.5, () => sim.setInput('b', { ...EMPTY_INPUT, moveX: 0.6 }));
    const b = () => sim.snapshot().players.find((p) => p.id === 'b')!;
    const a = () => sim.snapshot().players.find((p) => p.id === 'a')!;
    expect(b().down).toBe(true);
    const gap = Math.hypot(b().x - a().x, b().y - a().y);
    expect(gap).toBeGreaterThan(150);
    // 甲面向左邊，按尋回：還是朝右邊倒下的乙衝
    tap(sim, { moveX: -1 });
    const ax = a().x;
    tap(sim, { dash: true });
    run(sim, 0.4);
    expect(a().x - ax).toBeGreaterThan(150);
    // 安歇：放在乙旁邊，乙在圈裡慢慢起來
    sim.setCharge('a', 100);
    tap(sim, { burst: true });
    expect(sim.snapshot().zones[0]!.kind).toBe('rest');

    // 扶人的速度：牧師比使徒快
    const reviveTime = (role: RoleId) => {
      const st = yard({ start: { x: 300, y: 300 }, traps: [{ id: 't', kind: 'thorns', x: 322, y: 100, w: 678, h: 500, period: 1000, active: 9, offset: 0 }] });
      const s = new ArenaSim(st, [{ id: 'a', name: '甲', look: 'p1', role }, { id: 'b', name: '乙', look: 'p2', role: 'apostle' }], 1, 'hard');
      run(s, 9.5, () => s.setInput('b', { ...EMPTY_INPUT, moveX: 0.25 }));
      const downAt = s.snapshot().t;
      if (!s.snapshot().players[1]!.down) return -1;
      // 甲走過去站在旁邊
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

  it('傳道・穿越：衝刺穿過的黑影被照到；熱切：連續移動後光多 1 點', () => {
    const sim = one('evangelist');
    const p = me(sim);
    sim.spawnShadow('rumor', p.x + 70, p.y); // 2 點
    tap(sim, { moveX: 1, dash: true });
    run(sim, 0.3);
    expect(sim.stats.dispelled).toBe(1);
    expect(me(sim).hp).toBe(ARENA.maxHp);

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

  it('使徒・奉差遣：衝得比別人遠；立燈臺：人走開了，燈還在照', () => {
    const dashLen = (role: RoleId) => {
      const s = one(role);
      const x0 = me(s).x;
      tap(s, { moveX: 1, dash: true });
      run(s, 0.6);
      return me(s).x - x0;
    };
    expect(dashLen('apostle')).toBeGreaterThan(dashLen('evangelist') * 1.4);

    const sim = one('apostle', yard({ start: { x: 300, y: 500 } }));
    const p = me(sim);
    sim.setCharge('a', 100);
    tap(sim, { burst: true });
    expect(sim.snapshot().zones[0]!.kind).toBe('lamp');
    // 人往右走開；黑影出現在燈臺旁邊（離人很遠）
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
