import { describe, expect, it } from 'vitest';
import { ArenaSim, STAGES, STAGE_ORDER, autoPick, autoPlay, newAutoPlayerState, stageTutorial } from '../src';

const DT = 1 / 30;

describe('教學關', () => {
  it('不在關卡選單裡，但找得到', () => {
    expect(STAGES.tutorial).toBe(stageTutorial);
    expect((STAGE_ORDER as readonly string[]).includes('tutorial')).toBe(false);
  });

  it('教學卡擋住第二個目標時，照散小黑黑的途中會升級、大絕招集滿；放行之後走得完', () => {
    const sim = new ArenaSim(stageTutorial, [{ id: 'a', name: '甲', look: 'villager', role: 'villager', mode: 'assist' }], 3, 'easy');
    sim.setGate(1);
    const st = newAutoPlayerState();
    let fullCharge = false;
    let leveled = false;
    for (let i = 0; i < 240 * 30; i++) {
      const snap = sim.snapshot();
      if (snap.phase === 'complete') break;
      if ((snap.players[0]?.charge ?? 0) >= 100) fullCharge = true;
      // 教學卡：升級過、大絕招集滿過之後才放行
      if (leveled && fullCharge) sim.setGate(null);
      expect(snap.objective.index <= 1 || (leveled && fullCharge)).toBe(true);
      const k = autoPick(snap, 'a');
      if (k) {
        leveled = true;
        sim.pickUpgrade('a', k.offerId, k.choice);
      }
      sim.setInput('a', autoPlay(snap, 'a', st));
      sim.step(DT);
    }
    const end = sim.snapshot();
    expect(end.phase).toBe('complete');
    expect(leveled).toBe(true);
    expect(fullCharge).toBe(true);
    expect(end.stats.seconds).toBeLessThan(240);
  });
});
