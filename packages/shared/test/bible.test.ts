import { describe, expect, it } from 'vitest';
import { ARENA, ArenaSim, stageGolgotha, stageVillage } from '../src';

describe('聖經：隨機掉在地上的道具', () => {
  it('這一關的經文就是每個目標的「耶穌怎麼做」', () => {
    const sim = new ArenaSim(stageVillage, [{ id: 'a', name: 'a', look: 'p1' }], 1);
    expect(sim.verses.length).toBe(stageVillage.objectives.length);
    expect(sim.verses.every((v) => v.source === 'scripture' && v.reference)).toBe(true);
    expect(new ArenaSim(stageGolgotha, [{ id: 'a', name: 'a', look: 'p1' }], 1).verses.length).toBe(4);
  });

  it('過一陣子就會在玩家附近掉一本聖經，沒人撿會消失', () => {
    const sim = new ArenaSim(stageVillage, [{ id: 'a', name: 'a', look: 'p1' }], 4);
    let t = 0;
    while (sim.snapshot().bibles.length === 0 && t < 40) {
      sim.step(0.1);
      t += 0.1;
    }
    expect(t).toBeGreaterThan(ARENA.bibleFirst - 0.5);
    expect(t).toBeLessThan(ARENA.bibleFirst + 0.5);
    const b = sim.snapshot().bibles[0]!;
    const p = sim.snapshot().players[0]!;
    const d = Math.hypot(b.x - p.x, b.y - p.y);
    expect(d).toBeGreaterThan(150);
    expect(d).toBeLessThan(460);
    for (let i = 0; i < (ARENA.bibleLife + 1) * 10; i++) sim.step(0.1);
    expect(sim.snapshot().bibles.find((x) => x.id === b.id)).toBeUndefined();
  });

  it('撿到聖經：跳出一句經文，無敵 10 秒（被黑影撲到也不受傷）', () => {
    const sim = new ArenaSim(stageVillage, [{ id: 'a', name: '小明', look: 'p1' }], 4);
    const p = sim.snapshot().players[0]!;
    sim.dropBible(p.x + 10, p.y);
    sim.step(0.05);
    const ev = sim.drainEvents().find((e) => e.type === 'scripture');
    expect(ev && ev.type === 'scripture' && ev.verse.source === 'scripture' && ev.name === '小明').toBe(true);
    expect(sim.snapshot().players[0]!.blessed).toBe(10);
    // 被恐懼撲到：不受傷
    sim.spawnShadow('fear', p.x + 20, p.y);
    for (let i = 0; i < 20; i++) sim.step(0.05);
    expect(sim.snapshot().players[0]!.hp).toBe(ARENA.maxHp);
    // 10 秒後恢復
    for (let i = 0; i < 200; i++) sim.step(0.05);
    expect(sim.snapshot().players[0]!.blessed).toBe(0);
  });

  it('連續兩本不會是同一句', () => {
    const sim = new ArenaSim(stageVillage, [{ id: 'a', name: 'a', look: 'p1' }], 9);
    const p = sim.snapshot().players[0]!;
    const got: string[] = [];
    for (let k = 0; k < 6; k++) {
      sim.dropBible(p.x + 5, p.y);
      sim.step(0.05);
      const ev = sim.drainEvents().find((e) => e.type === 'scripture');
      if (ev?.type === 'scripture') got.push(ev.verse.reference ?? '');
    }
    expect(got.length).toBe(6);
    for (let k = 1; k < got.length; k++) expect(got[k]).not.toBe(got[k - 1]);
  });
});
