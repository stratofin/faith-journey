-- 《信心之旅》永久資料表（規格 11）
-- 只儲存「個人角色成長」。地圖、位置、物資、任務、世界動盪、Ekklesia 發展狀態
-- 都是當局資料，只存在遊戲伺服器的房間記憶體中，這裡刻意沒有對應的資料表。
--
-- 注意：這份 migration 尚未在實際的 Supabase 專案上執行過（Phase 4 才接上）。

create table if not exists public.profiles (
  account_id uuid primary key references auth.users (id) on delete cascade,
  character_id uuid not null default gen_random_uuid(),
  nickname text not null check (char_length(nickname) between 1 and 12),
  appearance jsonb not null default '{}'::jsonb,
  -- 八項生命技能，各 0–5 級
  skills jsonb not null default
    '{"faith":0,"virtue":0,"knowledge":0,"selfControl":0,"perseverance":0,"godliness":0,"brotherlyAffection":0,"love":0}'::jsonb,
  total_xp integer not null default 0 check (total_xp >= 0),
  skill_points integer not null default 0 check (skill_points >= 0),
  unlocked_abilities text[] not null default '{}',
  milestones text[] not null default '{}',
  -- 已完成的新手教學版本；null 表示尚未完成
  tutorial_completed_version integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 經驗發放紀錄。idempotency_key 唯一，資料庫層保證同一局不會重複發放。
create table if not exists public.growth_grants (
  id bigint generated always as identity primary key,
  idempotency_key text not null unique,
  account_id uuid not null references public.profiles (account_id) on delete cascade,
  run_id uuid not null,
  xp integer not null check (xp between 0 and 300),
  reason text not null check (reason in ('missionSettlement', 'tutorialCompleted')),
  created_at timestamptz not null default now()
);

create index if not exists growth_grants_account_idx on public.growth_grants (account_id);

alter table public.profiles enable row level security;
alter table public.growth_grants enable row level security;

-- 玩家只能「讀」自己的資料（跨裝置登入即可讀到同一份成長）。
create policy "profiles: 讀取自己的資料" on public.profiles
  for select using (auth.uid() = account_id);

create policy "growth_grants: 讀取自己的紀錄" on public.growth_grants
  for select using (auth.uid() = account_id);

-- 沒有任何 insert / update / delete 的 policy：
-- 前端無法直接寫入。經驗、技能點、技能等級只能由遊戲伺服器以 service role 寫入。

-- 暱稱與外觀不影響遊戲平衡，開放玩家透過這個函式自行修改。
create or replace function public.update_my_character(new_nickname text, new_appearance jsonb)
returns void
language sql
security definer
set search_path = public
as $$
  update public.profiles
     set nickname = new_nickname,
         appearance = new_appearance,
         updated_at = now()
   where account_id = auth.uid();
$$;

revoke all on function public.update_my_character(text, jsonb) from public;
grant execute on function public.update_my_character(text, jsonb) to authenticated;
