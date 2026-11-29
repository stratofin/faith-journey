import { describe, expect, it } from 'vitest';
import { ArenaSim, DELIVER, stageLoaves, stageProdigal, STAGES, STAGE_ORDER, autoPick, autoPlay, newAutoPlayerState, EMPTY_INPUT, type Difficulty, type StageDef } from '../src/arena';

/** 自動玩家單人玩一趟 */
function play(stage: StageDef, difficulty: Difficulty, role: 'villager' | 'pastor' | 'apostle', seed = 5) {
  const sim = new ArenaSim(stage, [{ id: 'a', name: 'a', look: 'p1', role, mode: 'assist' }], seed, difficulty);
  const st = newAutoPlayerState();
  let falls = 0;
  let was = false;
  for (let t = 0; t < 20 * 60 * 15 && sim.phase !== 'complete'; t++) {
    const s = sim.snapshot();
    if (s.phase === 'event') sim.resolveEvent('listen');
    const k = autoPick(s, 'a');
    if (k) sim.pickUpgrade('a', k.offerId, k.choice);
    const i = autoPlay(s, 'a', st);
    if (s.players[0]!.charge >= 100) i.burst = true;
    sim.setInput('a', i);
    sim.step(1 / 20);
    const d = s.players[0]!.down;
    if (d && !was) falls++;
    was = d;
  }
  return { sim, snap: sim.snapshot(), falls };
}

describe('第四章、第五章：經文與任務文字', () => {
  it('每個目標都有和合本經文（附出處）與「我們也」開頭的任務；關卡都在選單上', () => {
    for (const stage of [stageLoaves, stageProdigal]) {
      expect(STAGES[stage.id]).toBe(stage);
      expect(STAGE_ORDER).toContain(stage.id);
      for (const o of stage.objectives) {
        expect(o.jesus.source).toBe('scripture');
        expect(o.jesus.reference).toMatch(/^(馬可|約翰|路加)福音 \d+:\d+$/);
        expect(o.text.startsWith('我們也')).toBe(true);
      }
    }
    // 浪子回家是比喻：結尾要說清楚
    expect(stageProdigal.escort!.ending!.arrived.note).toContain('比喻');
    expect(stageProdigal.escort!.ending!.arrived.verse.reference).toBe('路加福音 15:24');
  });
});

describe('第四章：送餅和魚', () => {
  it('在耶穌那裡拿到餅和魚，走到一幫人旁邊分出去；被黑影碰到會掉一份', () => {
    const stage: StageDef = { ...stageLoaves, objectives: [stageLoaves.objectives[2]!] };
    const sim = new ArenaSim(stage, [{ id: 'a', name: 'a', look: 'p1' }], 1, 'easy');
    const o = stage.objectives[0]!;
    if (o.kind !== 'deliver') throw new Error('第三個目標應該是送食物');
    const me = () => (sim as unknown as { players: Map<string, { x: number; y: number; carry: number; inv: number }> }).players.get('a')!;
    // 站到耶穌那裡
    Object.assign(me(), { x: o.source.x, y: o.source.y });
    sim.setInput('a', { ...EMPTY_INPUT });
    sim.step(1 / 20);
    expect(sim.snapshot().players[0]!.carry).toBe(DELIVER.carry);
    // 走到第一幫人旁邊：分出兩份就吃飽
    const g = o.groups[0]!;
    Object.assign(me(), { x: g.x + 40, y: g.y });
    for (let i = 0; i < 20; i++) sim.step(1 / 20);
    const fed = sim.snapshot().npcs.find((n) => n.id === g.id)!;
    expect(fed.state).toBe('fed');
    expect(sim.snapshot().players[0]!.carry).toBe(DELIVER.carry - 2);
    expect(sim.stats.fed).toBe(g.size);
  });

  it('自動玩家單人：簡單走得完', () => {
    for (const role of ['villager', 'pastor', 'apostle'] as const) {
      const r = play(stageLoaves, 'easy', role);
      expect(r.sim.phase).toBe('complete');
      expect(r.snap.npcs.filter((n) => n.state === 'fed')).toHaveLength(12);
    }
  }, 120000);
});

describe('第五章：回家的路', () => {
  it('自動玩家單人：簡單走得到；困難至少有一個角色走不到或倒下很多次', () => {
    for (const role of ['villager', 'pastor', 'apostle'] as const) {
      const r = play(stageProdigal, 'easy', role);
      expect(r.sim.outcome).toBe('arrived');
    }
    const hard = (['villager', 'pastor', 'apostle'] as const).map((role) => play(stageProdigal, 'hard', role));
    expect(hard.some((r) => r.sim.outcome === 'timeout' || r.falls >= 5)).toBe(true);
  }, 150000);
});
