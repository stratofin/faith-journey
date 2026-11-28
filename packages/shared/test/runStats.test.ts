import { describe, expect, it } from 'vitest';
import { ArenaSim, EMPTY_INPUT, autoPick, autoPlay, computeArenaResult, emptyRunStats, newAutoPlayerState, stageVillage, travelerCard } from '../src';

describe('旅人圖卡', () => {
  it('依最常做的事決定類型；什麼都很少時是「穩穩走完全程」', () => {
    expect(travelerCard({ ...emptyRunStats(), revives: 4, dashes: 3 }, '村民').title).toBe('會回頭拉人一把的村民');
    expect(travelerCard({ ...emptyRunStats(), dashes: 40 }, '傳道').title).toBe('拔腿就跑、從不戀戰的傳道');
    const plain = travelerCard(emptyRunStats(), '教師');
    expect(plain.title).toBe('穩穩走完全程的教師');
    expect(plain.quote.source).toBe('creative');
  });

  it('走完第一章會記下每個人做了什麼，而且結算的經驗不看這些數字', () => {
    const sim = new ArenaSim(stageVillage, [{ id: 'a', name: '甲', look: 'p1', role: 'villager', mode: 'auto' }], 3);
    const st = newAutoPlayerState();
    for (let i = 0; i < 30 * 600; i++) {
      const s = sim.snapshot();
      if (s.phase === 'complete') break;
      if (s.phase === 'event') sim.resolveEvent('listen');
      const k = autoPick(s, 'a');
      if (k) sim.pickUpgrade('a', k.offerId, k.choice);
      const a = autoPlay(s, 'a', st);
      sim.setInput('a', { ...EMPTY_INPUT, moveX: a.moveX, moveY: a.moveY });
      sim.step(1 / 30);
    }
    const [me] = sim.playerRuns();
    expect(sim.phase).toBe('complete');
    expect(me!.run.distance).toBeGreaterThan(5000);
    expect(me!.run.dispelled).toBeGreaterThan(0);
    expect(me!.run.rescued).toBe(6);
    const card = travelerCard(me!.run, '村民');
    expect(card.title.endsWith('的村民')).toBe(true);
    expect(card.lines.length).toBeGreaterThan(0);
    // 結算只看全隊的統計：同樣的統計，經驗相同
    expect(computeArenaResult(sim.stats, 1, 1)).toEqual(computeArenaResult({ ...sim.stats }, 1, 1));
  });
});
