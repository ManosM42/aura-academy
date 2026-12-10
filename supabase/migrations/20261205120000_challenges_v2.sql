-- AURA Challenges v2 — safe to run more than once.
--
-- Run AFTER 20261204190000_aura_challenges.sql. It only adds things; it never drops data.
--
-- Access model (unchanged): the browser never touches these tables. Every action goes through the
-- `aura-challenges` Edge Function, which verifies the caller (Elite for members, admin/super_admin
-- for management) and then uses the service role. RLS stays ON with no policies, and
-- anon/authenticated keep no privileges, so a direct REST call is denied.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- 1. Tables (re-stated with IF NOT EXISTS so this file also works on a fresh database)
-- ---------------------------------------------------------------------------
create table if not exists public.aura_challenges (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(btrim(name)) between 2 and 100),
  description text not null check (char_length(btrim(description)) between 2 and 2000),
  ends_at     timestamptz not null,
  is_closed   boolean not null default false,
  created_by  uuid not null references auth.users(id) on delete restrict,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.aura_challenge_submissions (
  id              uuid primary key default gen_random_uuid(),
  challenge_id    uuid not null references public.aura_challenges(id) on delete cascade,
  user_id         uuid not null references auth.users(id) on delete cascade,
  display_name    text not null default 'ΛURΛ Member' check (char_length(display_name) <= 80),
  storage_key     text,
  mime_type       text,
  file_size_bytes bigint,
  status          text not null default 'pending' check (status in ('pending','reviewed')),
  score           smallint check (score is null or score between 1 and 100),
  reviewed_by     uuid references auth.users(id) on delete set null,
  reviewed_at     timestamptz,
  created_at      timestamptz not null default now(),
  constraint aura_challenge_one_submission_per_user unique (challenge_id, user_id),
  constraint aura_challenge_review_consistency check (
    (status = 'pending'  and score is null and reviewed_at is null)
    or
    (status = 'reviewed' and score between 1 and 100 and reviewed_at is not null and storage_key is null)
  )
);

-- New submissions are labelled with the current brand name.
alter table public.aura_challenge_submissions
  alter column display_name set default 'ΛURΛ Member';

-- ---------------------------------------------------------------------------
-- 2. Indexes for the three hot paths
-- ---------------------------------------------------------------------------
create index if not exists aura_challenges_ends_at_idx
  on public.aura_challenges (ends_at desc);
create index if not exists aura_challenges_created_at_idx
  on public.aura_challenges (created_at desc);

-- Leaderboard: reviewed rows ordered by score, ties broken by who was reviewed first.
create index if not exists aura_challenge_submissions_leaderboard_idx
  on public.aura_challenge_submissions (challenge_id, status, score desc, reviewed_at asc);

-- Admin review queue: pending rows, oldest first.
create index if not exists aura_challenge_submissions_queue_idx
  on public.aura_challenge_submissions (challenge_id, created_at asc)
  where status = 'pending';

-- "My submission" lookups.
create index if not exists aura_challenge_submissions_user_idx
  on public.aura_challenge_submissions (user_id, challenge_id);

-- ---------------------------------------------------------------------------
-- 3. Keep updated_at honest, whoever changes the row
-- ---------------------------------------------------------------------------
create or replace function public.aura_challenges_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists aura_challenges_touch_updated_at on public.aura_challenges;
create trigger aura_challenges_touch_updated_at
  before update on public.aura_challenges
  for each row execute function public.aura_challenges_touch_updated_at();

-- ---------------------------------------------------------------------------
-- 4. A review can never be undone or changed by accident
--    (the Edge Function already updates only `where status = 'pending'`; this makes the
--    database enforce the same rule for any other writer).
-- ---------------------------------------------------------------------------
create or replace function public.aura_challenge_submissions_lock_reviewed()
returns trigger
language plpgsql
as $$
begin
  if old.status = 'reviewed' and (
       new.status is distinct from old.status
    or new.score  is distinct from old.score
    or new.reviewed_at is distinct from old.reviewed_at
    or new.challenge_id is distinct from old.challenge_id
    or new.user_id is distinct from old.user_id
  ) then
    raise exception 'A reviewed challenge submission cannot be changed' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists aura_challenge_submissions_lock_reviewed on public.aura_challenge_submissions;
create trigger aura_challenge_submissions_lock_reviewed
  before update on public.aura_challenge_submissions
  for each row execute function public.aura_challenge_submissions_lock_reviewed();

-- ---------------------------------------------------------------------------
-- 5. Standings: one row per reviewed submission with its rank.
--    Equal scores share a rank (1, 1, 3 ...). The Edge Function applies the same rule.
-- ---------------------------------------------------------------------------
create or replace view public.aura_challenge_standings
with (security_invoker = true) as
select
  s.challenge_id,
  s.id            as submission_id,
  s.user_id,
  s.display_name,
  s.score,
  s.reviewed_at,
  rank() over (partition by s.challenge_id order by s.score desc) as rank
from public.aura_challenge_submissions s
where s.status = 'reviewed';

-- ---------------------------------------------------------------------------
-- 6. Privileges and RLS (re-asserted, idempotent)
-- ---------------------------------------------------------------------------
alter table public.aura_challenges            enable row level security;
alter table public.aura_challenge_submissions enable row level security;

revoke all on public.aura_challenges            from anon, authenticated;
revoke all on public.aura_challenge_submissions from anon, authenticated;
revoke all on public.aura_challenge_standings   from anon, authenticated;

grant all on public.aura_challenges            to service_role;
grant all on public.aura_challenge_submissions to service_role;
grant select on public.aura_challenge_standings to service_role;

comment on table public.aura_challenges is
  'ΛURΛ Elite haircut challenges. Access is mediated by the aura-challenges Edge Function.';
comment on table public.aura_challenge_submissions is
  'Private challenge submissions. The original image is deleted from B2 after review; the score remains.';
comment on view public.aura_challenge_standings is
  'Ranked, reviewed submissions per challenge (equal scores share a rank).';

-- ---------------------------------------------------------------------------
-- 7. Elite check used by the page and by the Edge Function.
--    It already exists in your live database (the Elite community uses it), so this block only
--    creates it if it is MISSING — it never replaces yours.
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'is_elite_member'
  ) then
    execute $f$
      create function public.is_elite_member()
      returns boolean
      language sql
      stable
      security definer
      set search_path = public
      as $body$
        select exists (
          select 1 from public.subscriptions s
          where s.user_id = auth.uid()
            and s.plan_id = 'high'
            and s.status in ('active', 'trialing')
        )
      $body$
    $f$;
    execute 'revoke all on function public.is_elite_member() from public';
    execute 'grant execute on function public.is_elite_member() to authenticated, service_role';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Checks you can run by hand
-- ---------------------------------------------------------------------------
--   select count(*) from public.aura_challenges;
--   select challenge_id, status, count(*) from public.aura_challenge_submissions group by 1, 2;
--   select * from public.aura_challenge_standings order by challenge_id, rank limit 20;
--   -- reviewed rows must never keep an image key (should return 0):
--   select count(*) from public.aura_challenge_submissions where status = 'reviewed' and storage_key is not null;
