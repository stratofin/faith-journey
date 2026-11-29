import { describe, expect, it } from 'vitest';
import { ArenaSim, ESCORT, stageVillage, autoPlay, autoPick, computeArenaResult, newAutoPlayerState, stageGolgotha, type Difficulty } from '../src';

/** 自動玩家陪耶穌走完整條路，回傳結果（給難度量測與回歸測試用） */
function run(difficulty: Difficulty, players: number, seed: number) {
  const ids = Array.from({ length: players }, (_, i) => `p${i}`);
  const sim = new ArenaSim(stageGolgotha, ids.map((id, i) => ({ id, name: id, look: 'p1', role: (['villager', 'pastor', 'evangelist'] as const)[i % 3] })), seed, difficulty);
  const states = Object.fromEntries(ids.map((id) => [id, newAutoPlayerState()]));
  const dt = 1 / 20;
  let stops = 0;
  let maxLoad = 0;
  for (let t = 0; t < 20 * 60 * 14 && sim.phase === 'playing'; t++) {
    const snap = sim.snapshot();
    for (const id of ids) { const k = autoPick(snap, id); if (k) sim.pickUpgrade(id, k.offerId, k.choice); }
    for (const id of ids) sim.setInput(id, autoPlay(snap, id, states[id]!));
    sim.step(dt);
    for (const e of sim.drainEvents()) if (e.type === 'jesus-stop') stops += 1;
    maxLoad = Math.max(maxLoad, snap.escort!.load);
  }
  return { sim, snap: sim.snapshot(), stops, maxLoad };
}

describe('特別關卡：往各各他的路', () => {
  it('每個目標都有經文（附出處）與「我們也」開頭的任務；路旁的經文人物也附出處', () => {
    for (const o of stageGolgotha.objectives) {
      expect(o.kind).toBe('escort');
      expect(o.jesus.source).toBe('scripture');
      expect(o.jesus.reference).toBeTruthy();
      expect(o.text.startsWith('我們也')).toBe(true);
    }
    for (const c of stageGolgotha.escort!.crowd) {
      if (c.line?.source === 'scripture') expect(c.line.reference).toBeTruthy();
    }
    expect(stageGolgotha.escort!.far.length).toBeGreaterThan(80);
  });

  it('限時：簡單 6 分鐘、困難 12 分鐘', () => {
    const e = stageGolgotha.escort!;
    expect(e.timeLimit.easy).toBe(360);
    expect(e.timeLimit.hard).toBe(720);
    // 沒有阻礙時一定走得完
    expect(e.walkSeconds.easy).toBeLessThan(e.timeLimit.easy);
    expect(e.walkSeconds.hard).toBeLessThan(e.timeLimit.hard);
  });

  it('耶穌自己沿著路往前走；重擔越多走越慢，太多就停下來，清掉才繼續', () => {
    const sim = new ArenaSim(stageGolgotha, [{ id: 'a', name: 'a', look: 'p1' }], 3, 'easy');
    // 讓玩家站得遠遠的，不去搬石頭
    sim.step(ESCORT.startDelay + 0.1);
    const x0 = sim.snapshot().escort!.x;
    for (let i = 0; i < 20; i++) sim.step(0.05);
    const free = sim.snapshot().escort!.x - x0;
    expect(free).toBeGreaterThan(0);

    sim.debugEscort({ stuck: 4 });
    const x1 = sim.snapshot().escort!.x;
    for (let i = 0; i < 20; i++) sim.step(0.05);
    const heavy = sim.snapshot().escort!.x - x1;
    expect(heavy).toBeGreaterThan(0);
    expect(heavy).toBeLessThan(free * 0.85);

    sim.debugEscort({ stuck: 8 });
    sim.step(0.05);
    expect(sim.snapshot().escort!.stopped).toBe(true);
    const x2 = sim.snapshot().escort!.x;
    for (let i = 0; i < 10; i++) sim.step(0.05);
    expect(sim.snapshot().escort!.x).toBe(x2);
    // 清到 resumeAt 以下才繼續走
    sim.debugEscort({ stuck: 3 });
    sim.step(0.05);
    expect(sim.snapshot().escort!.stopped).toBe(true);
    sim.debugEscort({ stuck: 2 });
    sim.step(0.05);
    expect(sim.snapshot().escort!.stopped).toBe(false);
  });

  it('站在耶穌身邊，會把壓在身上的石頭一顆一顆搬開', () => {
    const sim = new ArenaSim(stageGolgotha, [{ id: 'a', name: 'a', look: 'p1' }], 3, 'easy');
    const j = sim.snapshot().escort!;
    sim.debugEscort({ stuck: 3 });
    // 走到耶穌身邊
    for (let i = 0; i < 80; i++) {
      const p = sim.snapshot().players[0]!;
      const e = sim.snapshot().escort!;
      const dx = e.x - p.x;
      const dy = e.y - 40 - p.y;
      const d = Math.hypot(dx, dy) || 1;
      sim.setInput('a', { moveX: d > 10 ? dx / d : 0, moveY: d > 10 ? dy / d : 0, fire: false, dash: false, burst: false });
      sim.step(0.05);
    }
    expect(j).toBeTruthy();
    expect(sim.snapshot().escort!.stones).toBeLessThan(3);
    expect(sim.stats.lifted).toBeGreaterThan(0);
  });

  it('一般關卡走完沒有 outcome（結算畫面不會出現特別關卡的結尾）', () => {
    const sim = new ArenaSim(stageVillage, [{ id: 'a', name: 'a', look: 'p1' }], 3, 'easy');
    expect(sim.snapshot().escort).toBeNull();
    expect(sim.outcome).toBeNull();
  });

  it('時間到了就結束，結束方式是 timeout', () => {
    const sim = new ArenaSim(stageGolgotha, [{ id: 'a', name: 'a', look: 'p1' }], 3, 'easy');
    sim.debugEscort({ time: 359.9 });
    sim.step(0.2);
    expect(sim.phase).toBe('complete');
    expect(sim.outcome).toBe('timeout');
    const r = computeArenaResult(sim.stats, 1, 0, sim.outcome);
    expect(r.ekklesia.sending ?? 0).toBe(0);
    expect(r.xp).toBeGreaterThan(0);
  });

  it('走到各各他：結束方式是 arrived', () => {
    const sim = new ArenaSim(stageGolgotha, [{ id: 'a', name: 'a', look: 'p1' }], 3, 'easy');
    sim.debugEscort({ s: 1e9 });
    for (let i = 0; i < 10 && sim.phase === 'playing'; i++) sim.step(0.05);
    expect(sim.phase).toBe('complete');
    expect(sim.outcome).toBe('arrived');
    expect(computeArenaResult(sim.stats, 1, 0, sim.outcome).ekklesia.sending).toBe(1);
  });

  for (const difficulty of ['easy', 'hard'] as const) {
    it(`自動玩家（1 人、3 人）陪耶穌走完全程：${difficulty}`, () => {
      for (const n of [1, 3]) {
        const results = [11, 12, 13].map((seed) => run(difficulty, n, seed));
        const arrived = results.filter((r) => r.sim.outcome === 'arrived').length;
        const secs = results.map((r) => Math.round(r.snap.stats.seconds));
        const stops = results.map((r) => r.stops);
        console.log(`${difficulty} ${n}人：抵達 ${arrived}/3，秒數 ${secs.join('、')}，停下 ${stops.join('、')} 次，最大重擔 ${results.map((r) => r.maxLoad).join('、')}，倒下 ${results.map((r) => r.snap.stats.falls).join('、')}`);
        if (difficulty === 'easy') {
          expect(arrived).toBeGreaterThanOrEqual(2);
        } else {
          // 困難要比自動玩家能輕鬆過關的程度更難：不要求自動玩家走到，但一定要吃足苦頭
          const struggled = results.filter((r) => r.sim.outcome !== 'arrived' || r.snap.stats.falls >= 5 || r.stops >= 1).length;
          if (n === 1) expect(struggled).toBeGreaterThanOrEqual(2);
        }
      }
    }, 120000);
  }
});
