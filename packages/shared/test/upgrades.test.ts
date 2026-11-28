import { describe, expect, it } from 'vitest';
import { ArenaSim, EMPTY_INPUT, LIGHT, SLOTS, UPGRADES, candidates, computeArenaResult, rollOffer, type Loadout, type StageDef, type UpgradeId } from '../src';

const J = { source: 'creative' as const, text: '' };
const DT = 1 / 30;
const yard = (): StageDef => ({
  id: 'yard', title: '測試場', width: 1400, height: 1400, start: { x: 700, y: 700 },
  obstacles: [], traps: [], pickups: [],
  objectives: [{ kind: 'reach', text: '', jesus: J, zone: { x: 1350, y: 1350, r: 20 } }],
});
const sim1 = () => new ArenaSim(yard(), [{ id: 'a', name: '甲', look: 'p1', role: 'evangelist', mode: 'assist' }], 1);
const steps = (sim: ArenaSim, n: number) => {
  for (let i = 0; i < n; i++) sim.step(DT);
};

describe('光點與當局升級', () => {
  it('黑影散去留下光點；走近會被吸過來撿起', () => {
    const sim = sim1();
    const p = sim.snapshot().players[0]!;
    sim.spawnShadow('apathy', p.x + 200, p.y);
    steps(sim, 60);
    const snap = sim.snapshot();
    expect(sim.stats.dispelled).toBe(1);
    expect(snap.motes.length + snap.run.light).toBeGreaterThan(0);
    // 走過去撿
    for (let i = 0; i < 60; i++) {
      sim.setInput('a', { ...EMPTY_INPUT, moveX: 1 });
      sim.step(DT);
    }
    expect(sim.snapshot().motes.length).toBe(0);
    expect(sim.snapshot().run.light).toBe(3); // 冷漠值 3 個光點
  });

  it('光點集滿就升級：單人暫停，三個不重複的選項；選錯的一律忽略，選對才繼續', () => {
    const sim = sim1();
    sim.addLight(LIGHT.nextAt(1));
    const snap = sim.snapshot();
    expect(snap.run.level).toBe(2);
    expect(snap.run.paused).toBe(true);
    const offer = snap.players[0]!.offer!;
    expect(new Set(offer.choices).size).toBe(3);
    const t = snap.t;
    steps(sim, 30);
    expect(sim.snapshot().t).toBe(t); // 暫停中，時間不動
    expect(sim.pickUpgrade('a', offer.offerId + 99, offer.choices[0]!)).toBe(false);
    expect(sim.pickUpgrade('a', offer.offerId, 'not-real')).toBe(false);
    const notOffered = (Object.keys(UPGRADES) as UpgradeId[]).find((u) => !offer.choices.includes(u))!;
    expect(sim.pickUpgrade('a', offer.offerId, notOffered)).toBe(false);
    expect(sim.pickUpgrade('a', offer.offerId, offer.choices[0]!)).toBe(true);
    expect(sim.snapshot().run.paused).toBe(false);
    steps(sim, 30);
    expect(sim.snapshot().t).toBeGreaterThan(t);
  });

  it('連線：光點全隊共享，每個人都拿到升級卡；遊戲不暫停', () => {
    const sim = new ArenaSim(yard(), ['a', 'b', 'c'].map((id) => ({ id, name: id, look: 'p1', role: 'teacher' as const, mode: 'auto' as const })), 1);
    sim.addLight(LIGHT.nextAt(1) + LIGHT.nextAt(2));
    const snap = sim.snapshot();
    expect(snap.run.level).toBe(3);
    expect(snap.run.paused).toBe(false);
    for (const p of snap.players) expect(p.offers).toBe(2);
    steps(sim, 3);
    expect(sim.snapshot().t).toBeGreaterThan(snap.t);
  });

  it('升級不影響結算：光點與等級不進 stats，經驗與 Ekklesia 完全相同', () => {
    const a = sim1();
    const b = sim1();
    b.addLight(2000);
    for (const sim of [a, b]) while (sim.snapshot().players[0]!.offer) {
      const o = sim.snapshot().players[0]!.offer!;
      sim.pickUpgrade('a', o.offerId, o.choices[0]!);
    }
    expect(b.snapshot().run.level).toBeGreaterThan(10);
    expect(a.stats).toEqual(b.stats);
    expect(computeArenaResult(a.stats, 1, 0)).toEqual(computeArenaResult(b.stats, 1, 0));
    expect(Object.keys(a.stats)).not.toContain('level');
  });

  it('欄位有上限：共用技能最多 3 個、被動最多 4 個；滿級的不會再出現；全部拿滿只剩一次性的選項', () => {
    let l: Loadout = {};
    let rand = 0.37;
    const r = () => (rand = (rand * 9301 + 49297) % 233280 / 233280);
    for (let i = 0; i < 200; i++) {
      const pick = rollOffer(l, r)[0]!;
      if (UPGRADES[pick].kind !== 'once') l = { ...l, [pick]: (l[pick] ?? 0) + 1 };
      for (const [id, n] of Object.entries(l)) expect(n).toBeLessThanOrEqual(UPGRADES[id as UpgradeId].levels.length);
      const kinds = (k: string) => Object.keys(l).filter((id) => UPGRADES[id as UpgradeId].kind === k).length;
      expect(kinds('skill')).toBeLessThanOrEqual(SLOTS.skill);
      expect(kinds('passive')).toBeLessThanOrEqual(SLOTS.passive);
    }
    expect(candidates(l)).toEqual([]);
    expect(rollOffer(l, r)).toEqual(['heal', 'charge']);
  });

  it('環繞的光、回聲、尋路的光：拿到之後自動照散黑影', () => {
    for (const skill of ['orbit', 'echo', 'seeker'] as UpgradeId[]) {
      const sim = new ArenaSim(yard(), [{ id: 'a', name: '甲', look: 'p1', role: 'teacher', mode: 'manual' }], 1);
      sim.addLight(LIGHT.nextAt(1));
      const o = sim.snapshot().players[0]!.offer!;
      // 直接塞一個指定的選項進去測試：從自己的卡片裡選不到時，重抽直到有
      if (!o.choices.includes(skill)) (o.choices as UpgradeId[])[0] = skill;
      (sim as unknown as { players: Map<string, { offers: { offerId: number; choices: UpgradeId[] }[] }> }).players.get('a')!.offers[0]!.choices = o.choices;
      expect(sim.pickUpgrade('a', o.offerId, skill)).toBe(true);
      const p = sim.snapshot().players[0]!;
      sim.spawnShadow('fear', p.x + 70, p.y);
      sim.spawnShadow('fear', p.x - 70, p.y + 10);
      steps(sim, 120);
      expect(sim.stats.dispelled, skill).toBeGreaterThan(0);
    }
  });
});
