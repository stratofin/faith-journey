// 永久成長的唯一寫入口（規格 15：永久角色成長必須由伺服器驗證、防止重複發放經驗）。
// 前端永遠不能直接改自己的經驗或技能。

import {
  applyGrant,
  createProfile,
  spendSkillPoint,
  type GrowthGrant,
  type LifeSkillId,
  type PermanentProfile,
  type SpendResult,
} from '@faith/shared';

/** 資料存取介面。開發時用記憶體版，Phase 4 換成 Supabase/PostgreSQL 版。 */
export interface ProfileRepository {
  load(accountId: string): Promise<PermanentProfile | null>;
  save(profile: PermanentProfile): Promise<void>;
  /** 記錄一筆發放。若這把冪等鍵已存在，回傳 false 且不得寫入。 */
  recordGrant(grant: GrowthGrant): Promise<boolean>;
}

/** 開發用：資料只存在伺服器記憶體，重啟就消失。 */
export class InMemoryProfileRepository implements ProfileRepository {
  private profiles = new Map<string, PermanentProfile>();
  private grants = new Set<string>();

  async load(accountId: string) {
    return this.profiles.get(accountId) ?? null;
  }

  async save(profile: PermanentProfile) {
    this.profiles.set(profile.accountId, profile);
  }

  async recordGrant(grant: GrowthGrant) {
    if (this.grants.has(grant.idempotencyKey)) return false;
    this.grants.add(grant.idempotencyKey);
    return true;
  }
}

export interface GrantResult {
  applied: boolean;
  profile: PermanentProfile;
}

export class GrowthService {
  constructor(private readonly repo: ProfileRepository) {}

  async getOrCreate(accountId: string, nickname: string): Promise<PermanentProfile> {
    const existing = await this.repo.load(accountId);
    if (existing) return existing;
    const created = createProfile(accountId, nickname);
    await this.repo.save(created);
    return created;
  }

  /** 發放經驗。同一把冪等鍵重複呼叫只會生效一次。 */
  async grant(grant: GrowthGrant, nickname = '旅人'): Promise<GrantResult> {
    const profile = await this.getOrCreate(grant.accountId, nickname);
    const isNew = await this.repo.recordGrant(grant);
    if (!isNew) return { applied: false, profile };
    const next = applyGrant(profile, grant);
    await this.repo.save(next);
    return { applied: true, profile: next };
  }

  async spend(accountId: string, skill: LifeSkillId): Promise<SpendResult> {
    const profile = await this.repo.load(accountId);
    if (!profile) return { ok: false, reason: 'noPoints' };
    const result = spendSkillPoint(profile, skill);
    if (result.ok) await this.repo.save(result.profile);
    return result;
  }
}
