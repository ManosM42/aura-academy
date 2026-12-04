-- AURA Elite Challenges
-- All data access is mediated by the aura-challenges Edge Function (service role).
create extension if not exists pgcrypto;

create table if not exists public.aura_challenges (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 100),
  description text not null check (char_length(btrim(description)) between 2 and 2000),
  ends_at timestamptz not null,
  is_closed boolean not null default false,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists aura_challenges_ends_at_idx on public.aura_challenges(ends_at desc);

create table if not exists public.aura_challenge_submissions (
  id uuid primary key default gen_random_uuid(),
  challenge_id uuid not null references public.aura_challenges(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null default 'AURA Member' check (char_length(display_name) <= 80),
  storage_key text,
  mime_type text,
  file_size_bytes bigint,
  status text not null default 'pending' check (status in ('pending','reviewed')),
  score smallint check (score is null or score between 1 and 100),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint aura_challenge_one_submission_per_user unique(challenge_id, user_id),
  constraint aura_challenge_review_consistency check (
    (status = 'pending' and score is null and reviewed_at is null)
    or
    (status = 'reviewed' and score between 1 and 100 and reviewed_at is not null and storage_key is null)
  )
);

create index if not exists aura_challenge_submissions_leaderboard_idx
  on public.aura_challenge_submissions(challenge_id, status, score desc, reviewed_at asc);

alter table public.aura_challenges enable row level security;
alter table public.aura_challenge_submissions enable row level security;

-- No direct browser access. Edge Function authenticates and authorizes every action.
revoke all on public.aura_challenges from anon, authenticated;
revoke all on public.aura_challenge_submissions from anon, authenticated;
grant all on public.aura_challenges to service_role;
grant all on public.aura_challenge_submissions to service_role;

comment on table public.aura_challenges is
  'AURA Elite haircut challenges. Access is mediated by the aura-challenges Edge Function.';
comment on table public.aura_challenge_submissions is
  'Private challenge submissions. Original B2 images are deleted after review; score remains.';
