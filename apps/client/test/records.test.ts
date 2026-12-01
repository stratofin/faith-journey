import { beforeEach, describe, expect, it } from 'vitest';
import type { ArenaSettlement } from '@faith/shared';
import { clearRecords, finished, readRecords, saveRecord } from '../src/records/records';

const store = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
};

const settle = (runId: string, outcome: ArenaSettlement['outcome'] = null): ArenaSettlement => ({
  runId,
  stageId: 'loaves',
  stats: { dispelled: 40, rescued: 0, falls: 1, revives: 2, seconds: 183.4, fed: 12 },
  outcome,
  playerCount: 1,
  difficulty: 'hard',
  ekklesia: {},
  ekklesiaStage: 'seed',
  xpGranted: 10,
  totalXp: null,
  skillPoints: null,
  level: 4,
  players: [{ id: 'me', name: '小明', role: 'villager', run: { dashes: 0, hideSeconds: 0, breadEaten: 0, breadShared: 0, revives: 2, rescued: 0, fed: 12, dispelled: 40, bibles: 0, bursts: 1, distance: 3000, downs: 1 } }],
});

describe('成績紀錄', () => {
  beforeEach(() => clearRecords());

  it('結算時存下自己這一趟', () => {
    const r = saveRecord(settle('a'), 'me', false);
    expect(r.nickname).toBe('小明');
    expect(r.role).toBe('villager');
    expect(r.seconds).toBe(183);
    expect(r.outcome).toBe('done');
    expect(finished(r)).toBe(true);
    expect(readRecords()).toHaveLength(1);
  });

  it('同一趟不重複記，不同趟都留著', () => {
    saveRecord(settle('a'), 'me', false);
    saveRecord(settle('a'), 'me', false);
    saveRecord(settle('b', 'failed'), 'me', false);
    const list = readRecords();
    expect(list.map((r) => r.id)).toEqual(['a', 'b']);
    expect(finished(list[1]!)).toBe(false);
  });

  it('壞掉的資料不會讓畫面出錯', () => {
    store.set('faith-journey.records.v1', '{oops');
    expect(readRecords()).toEqual([]);
  });
});
