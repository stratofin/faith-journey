import { describe, expect, it } from 'vitest';
import {
  BODY_H,
  BODY_W,
  TUTORIAL_STEPS,
  tutorialChoiceEvents,
  tutorialChristians,
  type TutorialEvent,
  TutorialTracker,
  applyGrant,
  aquilaCard,
  coopSandboxLevel,
  createBody,
  createGateRuntime,
  createProfile,
  deriveStage,
  emptyEkklesia,
  grantKey,
  growDimension,
  sanitizeInput,
  spendSkillPoint,
  stepBody,
  stepCoopGate,
  tutorialLevel,
  validateBiblicalCard,
  type Rect,
} from '../src';

const DT = 1 / 30;

describe('移動模擬', () => {
  it('角色會落到地面並站穩', () => {
    const body = createBody(120, 300);
    for (let i = 0; i < 60; i++) stepBody(body, { moveX: 0, jump: false }, tutorialLevel.solids, DT, { worldWidth: 2400 });
    expect(body.onGround).toBe(true);
    expect(body.y).toBe(tutorialLevel.groundY - BODY_H);
  });

  it('不跳躍會被石階擋住，跳躍才能越過', () => {
    const opts = { worldWidth: 2400 };
    const walk = createBody(400, tutorialLevel.groundY - BODY_H);
    for (let i = 0; i < 90; i++) stepBody(walk, { moveX: 1, jump: false }, tutorialLevel.solids, DT, opts);
    expect(walk.x).toBeLessThan(560);

    const jump = createBody(400, tutorialLevel.groundY - BODY_H);
    for (let i = 0; i < 90; i++) {
      // 靠近石階時起跳
      stepBody(jump, { moveX: 1, jump: jump.x > 470 }, tutorialLevel.solids, DT, opts);
    }
    expect(jump.x).toBeGreaterThan(670);
  });

  it('不可信的輸入會被整理到安全範圍', () => {
    expect(sanitizeInput({ moveX: 999, jump: 'yes' })).toEqual({ moveX: 1, jump: false });
    expect(sanitizeInput(null)).toEqual({ moveX: 0, jump: false });
    expect(sanitizeInput({ moveX: Number.NaN })).toEqual({ moveX: 0, jump: false });
  });
});

describe('三人合作機關', () => {
  const gate = coopSandboxLevel.coopGates[0]!;
  const on = (i: number): Rect => ({ x: gate.plates[i]!.x + 10, y: 600 - BODY_H, w: BODY_W, h: BODY_H });

  it('兩個人不夠，三個人各站一塊才會開', () => {
    const rt = createGateRuntime(gate);
    for (let i = 0; i < 90; i++) stepCoopGate(gate, rt, [on(0), on(1)], DT);
    expect(rt.open).toBe(false);
    for (let i = 0; i < 90; i++) stepCoopGate(gate, rt, [on(0), on(1), on(2)], DT);
    expect(rt.open).toBe(true);
  });

  it('三個人擠在同一塊踏板不算', () => {
    const rt = createGateRuntime(gate);
    for (let i = 0; i < 90; i++) stepCoopGate(gate, rt, [on(0), on(0), on(0)], DT);
    expect(rt.open).toBe(false);
  });

  it('中途有人離開就要重新計時', () => {
    const rt = createGateRuntime(gate);
    for (let i = 0; i < 30; i++) stepCoopGate(gate, rt, [on(0), on(1), on(2)], DT);
    stepCoopGate(gate, rt, [on(0), on(1)], DT);
    expect(rt.held).toBe(0);
  });
});

describe('教學步驟', () => {
  it('只有對應的操作事件才會過關，不能跳步', () => {
    const t = new TutorialTracker();
    expect(t.current?.id).toBe('move');
    expect(t.feed({ type: 'jumpedOver', obstacleId: 'stone-step' })).toBe(false); // 還沒學會移動
    expect(t.feed({ type: 'reachedX', x: 200 })).toBe(false); // 還沒走到
    expect(t.feed({ type: 'reachedX', x: 410 })).toBe(true);
    expect(t.current?.id).toBe('jump');
  });
});

describe('Ekklesia 發展', () => {
  it('只在單一面向投入不會進入下一階段', () => {
    let p = emptyEkklesia();
    for (let i = 0; i < 10; i++) p = growDimension(p, 'care');
    expect(p.care).toBe(3); // 有上限
    expect(deriveStage(p)).toBe('gathering');
  });

  it('配搭、關懷、承擔都具備才進入建造；六面向都成熟才差派', () => {
    let p = emptyEkklesia();
    p = growDimension(growDimension(growDimension(p, 'teamwork'), 'care'), 'burden');
    expect(deriveStage(p)).toBe('building');
    for (const d of ['teamwork', 'truth', 'care', 'burden', 'discipleship', 'sending'] as const) {
      p = growDimension(p, d, 2);
    }
    expect(deriveStage(p)).toBe('sending');
  });
});

describe('個人成長', () => {
  it('經驗換算技能點，技能最高 5 級', () => {
    let profile = createProfile('acc-1', '測試');
    profile = applyGrant(profile, {
      idempotencyKey: grantKey('run-1', 'acc-1'),
      accountId: 'acc-1',
      runId: 'run-1',
      xp: 250,
      reason: 'missionSettlement',
    });
    expect(profile.totalXp).toBe(250);
    expect(profile.skillPoints).toBe(2);
    const r = spendSkillPoint(profile, 'faith');
    expect(r.ok && r.profile.skills.faith).toBe(1);
    const maxed = { ...profile, skillPoints: 9, skills: { ...profile.skills, love: 5 } };
    expect(spendSkillPoint(maxed, 'love')).toEqual({ ok: false, reason: 'maxLevel' });
  });

  it('單局經驗有上限', () => {
    const p = applyGrant(createProfile('a', 'n'), {
      idempotencyKey: 'k',
      accountId: 'a',
      runId: 'r',
      xp: 999999,
      reason: 'missionSettlement',
    });
    expect(p.totalXp).toBe(300);
  });
});

describe('聖經 NPC 資料卡', () => {
  it('範例卡符合資料規範', () => {
    expect(validateBiblicalCard(aquilaCard)).toEqual([]);
  });

  it('把創作台詞列為已記載言語會被擋下', () => {
    const bad = { ...aquilaCard, recordedWords: [{ text: '自編台詞', source: 'creative' as const }] };
    expect(validateBiblicalCard(bad).length).toBeGreaterThan(0);
  });
});

describe('序章完整流程', () => {
  it('13 個步驟都已實作，依序發生對應事件才能完成', () => {
    expect(TUTORIAL_STEPS.every((s) => s.implemented)).toBe(true);
    const events: TutorialEvent[] = [
      { type: 'reachedX', x: 500 },
      { type: 'jumpedOver', obstacleId: 'stone-step' },
      { type: 'dialogFinished', npcRef: 'christian-tutorial-01' },
      { type: 'investigated', ref: 'clue-bread' },
      { type: 'pickedUp', ref: 'item-bread-basket' },
      { type: 'delivered', ref: 'christian-tutorial-02' },
      { type: 'coopSolved', gateId: 'tutorial-gate' },
      { type: 'objectiveViewed' },
      { type: 'resourceSpent', resource: 'bread' },
      { type: 'choiceMade', eventId: 'faith-event-overtime' },
      { type: 'skillPanelUsed' },
      { type: 'resetRuleConfirmed' },
      { type: 'ekklesiaIntroFinished' },
    ];
    const t = new TutorialTracker();
    // 先把最後一個事件丟進去：不能跳到結尾
    expect(t.feed(events.at(-1)!)).toBe(false);
    for (const e of events) expect(t.feed(e)).toBe(true);
    expect(t.completed).toBe(true);
  });
});

describe('事件與對話內容', () => {
  it('每個選擇事件至少兩個選項，每個選項都有結果', () => {
    for (const event of Object.values(tutorialChoiceEvents)) {
      expect(event.options.length).toBeGreaterThanOrEqual(2);
      for (const o of event.options) expect(o.outcome.length).toBeGreaterThan(0);
      expect(tutorialChristians[event.npcRef]).toBeDefined();
    }
  });

  it('所有台詞都有來源；依據經文的一定附出處；原創 NPC 都有名字或身分', () => {
    const lines = [
      ...Object.values(tutorialChristians).flatMap((n) => Object.values(n.dialogue).flat()),
      ...Object.values(tutorialChoiceEvents).flatMap((e) => [...e.opening, ...e.options.flatMap((o) => o.outcome), ...(e.reflection ? [e.reflection] : [])]),
    ];
    expect(lines.length).toBeGreaterThan(20);
    for (const l of lines) {
      expect(['scripture', 'creative']).toContain(l.source);
      if (l.source === 'scripture') expect(l.reference).toBeTruthy();
    }
    for (const n of Object.values(tutorialChristians)) expect(n.displayName.length).toBeGreaterThan(1);
  });

  it('Ekklesia 介紹包含規格指定的定義', () => {
    const intro = tutorialChristians['christian-tutorial-05']!.dialogue.intro!.map((l) => l.text).join('');
    expect(intro).toContain('Ekklesia 不是單純的建築，而是屬基督的人彼此聚集、造就，並共同承擔使命的群體');
  });
});
