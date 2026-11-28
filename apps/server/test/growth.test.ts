import { describe, expect, it } from 'vitest';
import { grantKey } from '@faith/shared';
import { GrowthService, InMemoryProfileRepository } from '../src/services/GrowthService';

describe('GrowthService', () => {
  it('同一局的經驗重複發放只會生效一次', async () => {
    const service = new GrowthService(new InMemoryProfileRepository());
    const grant = {
      idempotencyKey: grantKey('run-1', 'acc-1'),
      accountId: 'acc-1',
      runId: 'run-1',
      xp: 100,
      reason: 'missionSettlement' as const,
    };
    const first = await service.grant(grant);
    const second = await service.grant(grant);
    expect(first.applied).toBe(true);
    expect(second.applied).toBe(false);
    expect(second.profile.totalXp).toBe(100);
  });

  it('不同局可以各自發放，成長會累積', async () => {
    const service = new GrowthService(new InMemoryProfileRepository());
    for (const runId of ['run-1', 'run-2']) {
      await service.grant({
        idempotencyKey: grantKey(runId, 'acc-1'),
        accountId: 'acc-1',
        runId,
        xp: 100,
        reason: 'missionSettlement',
      });
    }
    const profile = await service.getOrCreate('acc-1', 'x');
    expect(profile.totalXp).toBe(200);
    expect(profile.skillPoints).toBe(2);
    expect((await service.spend('acc-1', 'faith')).ok).toBe(true);
  });
});
