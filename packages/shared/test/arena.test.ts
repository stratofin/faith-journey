import { describe, expect, it } from 'vitest';
import {

  ARENA,
  ArenaSim,
  DEFAULT_DIFFICULTY,
  EMPTY_INPUT,
  autoPlay,
  autoPick,
  newAutoPlayerState,
  computeArenaResult,
  deriveStage,
  sanitizeArenaInput,
  stageVillage,
  type ArenaInput,
  type ArenaSnapshot,
  type StageDef,
} from '../src';

/** 測試用的小地圖不需要經文（正式關卡的經文另有測試把關） */
const J = { source: 'creative' as const, text: '' };

const DT = 1 / 30;
const me = { id: 'a', name: '甲', look: 'p1' };

function play(sim: ArenaSim, ids: string[], maxSeconds: number) {
  const states = new Map(ids.map((id) => [id, newAutoPlayerState()]));
  for (let i = 0; i < maxSeconds * 30; i++) {
    const snap = sim.snapshot();
    if (snap.phase === 'complete') break;
    if (snap.phase === 'event') sim.resolveEvent('listen');
    for (const id of ids) { const k = autoPick(snap, id); if (k) sim.pickUpgrade(id, k.offerId, k.choice); }
    for (const id of ids) sim.setInput(id, autoPlay(snap, id, states.get(id)!));
    sim.step(DT);
  }
  return sim.snapshot();
}

describe('第一章的任務文字：耶穌怎麼做，我們也這樣做', () => {
  it('每一個目標都有一句經文（和合本，附出處），以及「我們也……」的任務', () => {
    for (const o of stageVillage.objectives) {
      expect(o.jesus.source).toBe('scripture');
      expect(o.jesus.reference).toMatch(/^(馬太|馬可|路加|約翰)福音 \d+:\d+$/);
      expect(o.jesus.text.length).toBeGreaterThan(5);
      expect(o.text.startsWith('我們也')).toBe(true);
    }
    const sim = new ArenaSim(stageVillage, [{ id: 'a', name: '甲', look: 'p1' }], 1);
    expect(sim.snapshot().objective.jesus?.reference).toBe('馬太福音 9:36');
  });
});

describe('生存關卡：整關流程', () => {
  it('單人可以從頭走到完成：救出田裡的三人與走散的那一個、回應信仰事件、守住燈臺、救出村裡的人、守住村口、回到聚集點', () => {
    const sim = new ArenaSim(stageVillage, [me], 7);
    const end = play(sim, ['a'], 900);
    expect(end.phase).toBe('complete');
    expect(end.stats.rescued).toBe(6);
    expect(end.outcome).toBeNull(); // 一般關卡沒有「結束的方式」，結算不會顯示特別關卡的結尾
    expect(sim.choices['faith-event-overtime']).toBe('listen');
    expect(end.stats.dispelled).toBeGreaterThan(10);
    // 難度檢查：一個很笨的自動玩家不應該倒下太多次
    expect(end.stats.falls).toBeLessThanOrEqual(6);
  });

  it('三人也能完成，黑影數量會隨人數增加', () => {
    const ids = ['a', 'b', 'c'];
    const sim = new ArenaSim(stageVillage, ids.map((id, i) => ({ id, name: id, look: `p${i + 1}` })), 11);
    const end = play(sim, ids, 900);
    expect(end.phase).toBe('complete');
    const solo = play(new ArenaSim(stageVillage, [me], 11), ['a'], 900);
    expect(end.stats.dispelled).toBeGreaterThan(solo.stats.dispelled);
  });

  it('同樣的種子，結果完全相同（可重現）', () => {
    const a = play(new ArenaSim(stageVillage, [me], 3), ['a'], 200);
    const b = play(new ArenaSim(stageVillage, [me], 3), ['a'], 200);
    expect(a).toEqual(b);
  });
});

// 小型測試場地：沒有障礙物，一個不會自己完成的目標
const yard = (extra: Partial<StageDef> = {}): StageDef => ({
  id: 'yard',
  title: '測試場',
  width: 1000,
  height: 1000,
  start: { x: 500, y: 500 },
  obstacles: [],
  traps: [],
  pickups: [],
  objectives: [{ kind: 'reach', text: '走到遠處', jesus: J, zone: { x: 950, y: 950, r: 20 } }],
  ...extra,
});

const run = (sim: ArenaSim, seconds: number, each?: () => void) => {
  for (let i = 0; i < seconds * 30; i++) {
    each?.();
    sim.step(DT);
  }
};

describe('生存關卡：規則', () => {
  it('黑影碰到人會扣體力；體力歸零就倒下', () => {
    const sim = new ArenaSim(yard({ objectives: [{ kind: 'reach', text: '', jesus: J, zone: { x: 950, y: 950, r: 20 }, spawn: { kinds: ['fear'], every: 0.4, max: 12 } }] }), [me], 1, 'easy');
    run(sim, 60);
    const p = sim.snapshot().players[0]!;
    // 單人倒下後會回到安全點重來（簡單沒有次數上限）
    expect(sim.stats.falls).toBeGreaterThan(0);
    expect(p.hp).toBeGreaterThan(0);
    expect(sim.snapshot().fallsLeft).toBeNull();
  });

  it('困難：全隊倒下第 3 次就失敗，這一趟結束（要重來）', () => {
    const sim = new ArenaSim(yard({ objectives: [{ kind: 'reach', text: '', jesus: J, zone: { x: 950, y: 950, r: 20 }, spawn: { kinds: ['fear'], every: 0.4, max: 12 } }] }), [me], 1, 'hard');
    expect(sim.snapshot().fallsLeft).toBe(3);
    run(sim, 240);
    expect(sim.stats.falls).toBe(3);
    expect(sim.phase).toBe('complete');
    expect(sim.outcome).toBe('failed');
    expect(sim.snapshot().fallsLeft).toBe(0);
  });

  it('提燈照向背後一片寬三角形：範圍內的黑影都被照到，前方的、太遠的照不到', () => {
    const sim = new ArenaSim(yard(), [me], 1);
    // 往右踏一步：前進方向是右，光照向左（背後）
    sim.setInput('a', { ...EMPTY_INPUT, moveX: 1 });
    sim.step(DT);
    const p = sim.snapshot().players[0]!;
    sim.spawnShadow('fear', p.x - 140, p.y); // 正後方
    sim.spawnShadow('fear', p.x - 130, p.y + 70); // 後方偏下，還在三角形裡
    sim.spawnShadow('fear', p.x + 140, p.y); // 正前方
    sim.spawnShadow('fear', p.x - ARENA.coneRange - 80, p.y); // 後方但超出射程
    sim.setInput('a', { ...EMPTY_INPUT, fire: true });
    sim.step(DT);
    const snap = sim.snapshot();
    expect(sim.stats.dispelled).toBe(2); // 一次照到兩個
    expect(snap.shadows.some((s) => s.x > p.x)).toBe(true);
    expect(snap.shadows.some((s) => s.x < p.x - ARENA.coneRange)).toBe(true);
    expect(snap.players[0]!.flash).toBe(true);
    expect(snap.players[0]!.aimX).toBeCloseTo(-1, 1);
  });

  it('按著提燈改變方向：光是掃過去的，不是跳過去；手機與電腦都由同一條規則決定', () => {
    const sim = new ArenaSim(yard(), [me], 1);
    run(sim, 0.2, () => sim.setInput('a', { ...EMPTY_INPUT, moveX: 1, fire: true }));
    expect(sim.snapshot().players[0]!.aimX).toBeCloseTo(-1, 1); // 往右走，光朝左
    // 改成往下走：光要轉到朝上，中途會經過中間的角度
    sim.setInput('a', { ...EMPTY_INPUT, moveY: 1, fire: true });
    run(sim, 0.15);
    const mid = sim.snapshot().players[0]!;
    expect(mid.aimX).toBeLessThan(-0.3);
    expect(mid.aimY).toBeLessThan(-0.3);
    run(sim, 0.4);
    expect(sim.snapshot().players[0]!.aimY).toBeCloseTo(-1, 1);
    // 沒按提燈時不用等：下一次按下直接照向背後
    sim.setInput('a', { ...EMPTY_INPUT, moveX: -1 });
    run(sim, 0.1);
    sim.setInput('a', { ...EMPTY_INPUT, moveX: -1, fire: true });
    sim.step(DT);
    expect(sim.snapshot().players[0]!.aimX).toBeCloseTo(1, 1);
  });

  it('難度：困難的黑影比簡單多，受的傷也比較重；結算的經驗不受難度影響', () => {
    const count = (difficulty: 'easy' | 'hard') => {
      const stage = yard({ objectives: [{ kind: 'reach', text: '', jesus: J, zone: { x: 950, y: 950, r: 20 }, spawn: { kinds: ['apathy'], every: 0.4, max: 10 } }] });
      const sim = new ArenaSim(stage, [me], 3, difficulty);
      run(sim, 12, () => sim.setInput('a', { ...EMPTY_INPUT, dash: true })); // 一直衝刺保持無敵，只數黑影
      return sim.snapshot().shadows.length;
    };
    expect(count('hard')).toBeGreaterThan(count('easy'));

    const hpAfterThorns = (difficulty: 'easy' | 'hard') => {
      const stage = yard({ traps: [{ id: 't', kind: 'thorns', x: 0, y: 0, w: 1000, h: 1000, period: 1000, active: 999, offset: 0 }] });
      const sim = new ArenaSim(stage, [me], 1, difficulty);
      run(sim, 3);
      return sim.snapshot().players[0]!.hp;
    };
    expect(hpAfterThorns('hard')).toBeLessThan(hpAfterThorns('easy'));
    expect(new ArenaSim(yard(), [me], 1).snapshot().difficulty).toBe(DEFAULT_DIFFICULTY);
    expect(sanitizeArenaInput({ aimX: 1, aimY: 1, fire: true })).toEqual({ ...EMPTY_INPUT, fire: true }); // 不能指定方向
  });

  it('晨光朝前進的方向放出弧形的光：往前推（攻），到最遠處停留成光牆（守）', () => {
    const sim = new ArenaSim(yard(), [me], 1);
    const p = sim.snapshot().players[0]!;
    // 先往下走一步，確立前進方向是「下」
    sim.setInput('a', { ...EMPTY_INPUT, moveY: 1 });
    sim.step(DT);
    const y0 = sim.snapshot().players[0]!.y;
    sim.spawnShadow('apathy', p.x, y0 + 150); // 前方
    sim.spawnShadow('fear', p.x, y0 - 150); // 後方
    sim.setCharge('a', 100);
    sim.setInput('a', { ...EMPTY_INPUT, burst: true });
    sim.step(DT);
    let snap = sim.snapshot();
    expect(snap.waves).toHaveLength(1);
    expect(snap.waves[0]!.angle).toBeCloseTo(Math.PI / 2, 1); // 朝下
    expect(snap.players[0]!.charge).toBe(0);
    const r0 = snap.waves[0]!.r;
    // 這段時間不讓黑影靠近玩家：只看光的效果
    for (let i = 0; i < 20; i++) sim.step(DT);
    snap = sim.snapshot();
    expect(snap.waves[0]!.r).toBeGreaterThan(r0 + 150); // 光往前推
    // 前方的「冷漠」有 5 點，被光照到扣 3，還在；後方的沒被碰到
    expect(sim.stats.dispelled).toBe(0);
    for (let i = 0; i < 60; i++) sim.step(DT);
    expect(sim.snapshot().waves).toHaveLength(0); // 停留一會兒之後消失
  });

  it('晨光的光牆會擋下暗球；被光掃過的隊友恢復體力、倒下的被扶起', () => {
    // 兩個人：甲在左、乙在右。乙先在荊棘裡倒下，甲朝右放出晨光
    const stage = yard({ start: { x: 300, y: 300 }, traps: [{ id: 't', kind: 'thorns', x: 320, y: 100, w: 680, h: 500, period: 1000, active: 9, offset: 0 }] });
    const sim = new ArenaSim(stage, [me, { id: 'b', name: '乙', look: 'p2' }], 1, 'hard');
    run(sim, 9.5, () => sim.setInput('b', { ...EMPTY_INPUT, moveX: 0.25 }));
    const b = sim.snapshot().players.find((p) => p.id === 'b')!;
    expect(b.down).toBe(true);
    const a = sim.snapshot().players.find((p) => p.id === 'a')!;
    expect(b.x - a.x).toBeGreaterThan(60); // 不在「站旁邊扶起」的範圍內
    expect(b.x - a.x).toBeLessThan(ARENA.waveMax);
    // 甲往右踏一步確立方向，然後放晨光
    sim.setInput('a', { ...EMPTY_INPUT, moveX: 1 });
    sim.step(DT);
    sim.setCharge('a', 100);
    sim.setInput('a', { ...EMPTY_INPUT, burst: true });
    run(sim, 1);
    expect(sim.snapshot().players.find((p) => p.id === 'b')!.down).toBe(false);

    // 暗球：謠言在右邊遠處對著甲吐暗球，光牆擋在中間
    const solo = new ArenaSim(yard(), [me], 1);
    solo.setInput('a', { ...EMPTY_INPUT, moveX: 1 });
    solo.step(DT);
    const p = solo.snapshot().players[0]!;
    solo.spawnShadow('rumor', p.x + 400, p.y);
    solo.setCharge('a', 100);
    solo.setInput('a', { ...EMPTY_INPUT, burst: true });
    run(solo, 1.9); // 光牆還在的期間
    expect(solo.snapshot().players[0]!.hp).toBe(ARENA.maxHp);
  });

  it('提燈的光會驅散黑影，並累積晨光', () => {
    const sim = new ArenaSim(yard({ objectives: [{ kind: 'reach', text: '', jesus: J, zone: { x: 950, y: 950, r: 20 }, spawn: { kinds: ['fear'], every: 0.5, max: 6 } }] }), [me], 2);
    // 繞著圈跑：黑影追在後面，正好在光裡
    let k = 0;
    run(sim, 30, () => {
      k += 1;
      sim.setInput('a', { ...EMPTY_INPUT, moveX: Math.cos(k / 40), moveY: Math.sin(k / 40), fire: true });
    });
    const snap = sim.snapshot();
    expect(snap.stats.dispelled).toBeGreaterThan(5);
    expect(snap.players[0]!.charge).toBeGreaterThan(0);
  });

  it('盾牌衝刺：移動一段距離、期間不受傷、之後要冷卻', () => {
    const sim = new ArenaSim(yard(), [me], 1);
    const x0 = sim.snapshot().players[0]!.x;
    sim.setInput('a', { ...EMPTY_INPUT, moveX: 1, dash: true });
    run(sim, 0.2, () => sim.setInput('a', { ...EMPTY_INPUT, moveX: 1 }));
    const p = sim.snapshot().players[0]!;
    expect(p.x - x0).toBeGreaterThan(ARENA.dashSpeed * ARENA.dashTime * 0.9);
    expect(p.dashReady).toBeLessThan(1);
  });

  it('荊棘只在冒出來的時候傷人；泥地會拖慢', () => {
    const thorns = yard({ start: { x: 300, y: 300 }, traps: [{ id: 't', kind: 'thorns', x: 250, y: 250, w: 100, h: 100, period: 3, active: 1, offset: 0 }] });
    const sim = new ArenaSim(thorns, [me], 1);
    run(sim, 1.5); // 開場有短暫的保護，之後會被刺到一次
    run(sim, 3);
    expect(sim.snapshot().players[0]!.hp).toBeLessThan(ARENA.maxHp);

    const mud = new ArenaSim(yard({ traps: [{ id: 'm', kind: 'mud', x: 0, y: 0, w: 1000, h: 1000 }] }), [me], 1);
    const dry = new ArenaSim(yard(), [me], 1);
    for (const s of [mud, dry]) run(s, 1, () => s.setInput('a', { ...EMPTY_INPUT, moveX: 1 }));
    expect(mud.snapshot().players[0]!.x).toBeLessThan(dry.snapshot().players[0]!.x - 30);
  });

  it('石頭擋路，人走不過去', () => {
    const sim = new ArenaSim(yard({ start: { x: 300, y: 500 }, obstacles: [{ kind: 'rock', x: 400, y: 300, w: 60, h: 400 }] }), [me], 1);
    run(sim, 3, () => sim.setInput('a', { ...EMPTY_INPUT, moveX: 1 }));
    expect(sim.snapshot().players[0]!.x).toBeLessThanOrEqual(400 - ARENA.playerRadius + 1);
  });

  it('隊友倒下後，站在旁邊一段時間可以把他扶起來', () => {
    // 荊棘只在前 9 秒冒出來，之後就安全了
    const stage = yard({ start: { x: 300, y: 300 }, traps: [{ id: 't', kind: 'thorns', x: 320, y: 100, w: 680, h: 500, period: 1000, active: 9, offset: 0 }] });
    const sim = new ArenaSim(stage, [me, { id: 'b', name: '乙', look: 'p2' }], 1, 'hard');
    // 乙一直往荊棘裡走，直到倒下；甲留在外面
    run(sim, 9.5, () => sim.setInput('b', { ...EMPTY_INPUT, moveX: 1 }));
    let snap = sim.snapshot();
    const b = snap.players.find((p) => p.id === 'b')!;
    expect(b.down).toBe(true);
    expect(snap.players.find((p) => p.id === 'a')!.down).toBe(false);
    // 甲走到乙身邊，站著等
    run(sim, 8, () => {
      const a = sim.snapshot().players.find((p) => p.id === 'a')!;
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      sim.setInput('a', d > 30 ? { ...EMPTY_INPUT, moveX: (b.x - a.x) / d, moveY: (b.y - a.y) / d } : EMPTY_INPUT);
    });
    snap = sim.snapshot();
    expect(snap.players.find((p) => p.id === 'b')!.down).toBe(false);
    expect(snap.players.find((p) => p.id === 'b')!.hp).toBe(ARENA.reviveHp);
    expect(sim.stats.revives).toBe(1);
    expect(sim.stats.falls).toBe(0);
  });

  it('遇到信仰事件時模擬暫停，黑影散去，回應後才繼續', () => {
    const stage = yard({
      objectives: [
        { kind: 'event', text: '', jesus: J, npc: { id: 'n', look: 'weary', x: 480, y: 500 }, eventId: 'e1' },
        { kind: 'reach', text: '', jesus: J, zone: { x: 950, y: 950, r: 20 } },
      ],
    });
    const sim = new ArenaSim(stage, [me], 1);
    sim.step(DT);
    expect(sim.snapshot().phase).toBe('event');
    expect(sim.snapshot().eventId).toBe('e1');
    const t = sim.snapshot().t;
    run(sim, 2);
    expect(sim.snapshot().t).toBe(t); // 時間沒有前進
    sim.resolveEvent('meal');
    expect(sim.snapshot().phase).toBe('playing');
    expect(sim.snapshot().objective.index).toBe(1);
    expect(sim.choices.e1).toBe('meal');
  });

  it('不可信的輸入會被整理到安全範圍', () => {
    expect(sanitizeArenaInput({ moveX: 99, moveY: 'x', fire: 1, dash: true })).toEqual({ ...EMPTY_INPUT, moveX: 1, dash: true });
    expect(sanitizeArenaInput(null)).toEqual(EMPTY_INPUT);
  });
});

describe('生存關卡：結算', () => {
  it('經驗來自救人與完成使命，不來自驅散了多少黑影', () => {
    const base = { rescued: 2, falls: 0, revives: 0, seconds: 300 };
    expect(computeArenaResult({ ...base, dispelled: 5 }, 1, 1).xp).toBe(computeArenaResult({ ...base, dispelled: 500 }, 1, 1).xp);
    expect(computeArenaResult({ ...base, dispelled: 5 }, 1, 1).xp).toBeGreaterThan(computeArenaResult({ ...base, rescued: 0, dispelled: 5 }, 1, 1).xp);
  });

  it('單人不會讓「彼此配搭」成長；一起走、彼此扶持才會進入建造階段', () => {
    const stats = { dispelled: 40, rescued: 2, falls: 0, revives: 1, seconds: 300 };
    const solo = computeArenaResult({ ...stats, revives: 0 }, 1, 1).ekklesia;
    const team = computeArenaResult(stats, 3, 1).ekklesia;
    expect(solo.teamwork).toBe(0);
    expect(deriveStage(solo)).toBe('gathering');
    expect(team.teamwork).toBe(2);
    expect(deriveStage(team)).toBe('building');
  });
});
