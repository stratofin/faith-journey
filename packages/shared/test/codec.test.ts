import { describe, expect, it } from 'vitest';
import { ArenaSim, EMPTY_INPUT, isPackedSnapshot, packSnapshot, stageVillage, unpackSnapshot } from '../src';

describe('連線用的精簡快照', () => {
  it('來回轉換完全一致；三百隻黑影時一份遠小於原本', () => {
    const sim = new ArenaSim(stageVillage, ['a', 'b', 'c'].map((id) => ({ id, name: id, look: 'p1', role: 'apostle' as const, mode: 'auto' as const })), 3, 'hard');
    const p = sim.snapshot().players[0]!;
    for (let i = 0; i < 300; i++) sim.spawnShadow((['fear', 'rumor', 'apathy'] as const)[i % 3]!, p.x + 900 + (i % 20) * 30, p.y - 300 + Math.floor(i / 20) * 40);
    for (let i = 0; i < 20; i++) {
      for (const id of ['a', 'b', 'c']) sim.setInput(id, { ...EMPTY_INPUT });
      sim.step(1 / 30);
    }
    const snap = sim.snapshot();
    expect(snap.shadows.length).toBeGreaterThan(250);
    const packed = packSnapshot(snap);
    expect(isPackedSnapshot(packed)).toBe(true);
    expect(isPackedSnapshot(snap)).toBe(false);
    // 經過 JSON（相當於網路）之後還原
    const back = unpackSnapshot(JSON.parse(JSON.stringify(packed)));
    expect(back).toEqual(JSON.parse(JSON.stringify(snap)));
    const before = JSON.stringify(snap).length;
    const after = JSON.stringify(packed).length;
    console.log(`快照：${before} → ${after} 位元組`);
    expect(after).toBeLessThan(before * 0.4);
  });
});
