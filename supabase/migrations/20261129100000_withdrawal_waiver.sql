-- Evidence of the customer's consent to immediate performance and acknowledgement of losing the right of withdrawal
-- (digital content). Safe to run more than once. Prerequisite: 20261128090000 (fiscal_is_admin).
--
-- This table is EVIDENCE. Without a row here, a "no refund after access" rule is not defensible (see refund-policy.ts).
--  * one row per purchase (unique source_type + source_id)
--  * the consent is never edited; only the confirmation timestamp may be set once, and only by the service role
--  * written ONLY by server-side checkout code (service role); the customer can read their own row
--  * stores a hash of the wording shown, so the exact text can be proven later

begin;

do $$
begin
  if to_regprocedure('public.fiscal_is_admin()') is null then
    raise exception 'Apply 20261128090000_fiscal_authz_corrective.sql first';
  end if;
end $$;

create table if not exists public.withdrawal_waiver_consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id),
  source_type text not null check (source_type in ('billing_order', 'online_seminar_booking')),
  source_id uuid not null,
  -- the wording shown, versioned, and its SHA-256 so the exact text can be proven later
  text_version text not null check (char_length(text_version) between 1 and 60),
  text_sha256 text not null check (text_sha256 ~ '^[0-9a-f]{64}$'),
  covers_consent_and_acknowledgement boolean not null check (covers_consent_and_acknowledgement),
  accepted_at timestamptz not null default now(),
  confirmation_sent_at timestamptz,
  created_at timestamptz not null default now(),
  unique (source_type, source_id)
);
create index if not exists withdrawal_waiver_user_idx on public.withdrawal_waiver_consents (user_id);

create or replace function public.withdrawal_waiver_guard()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'consent records cannot be deleted' using errcode = '42501';
  end if;
  if new.user_id is distinct from old.user_id or new.source_type is distinct from old.source_type
     or new.source_id is distinct from old.source_id or new.text_version is distinct from old.text_version
     or new.text_sha256 is distinct from old.text_sha256 or new.accepted_at is distinct from old.accepted_at
     or new.covers_consent_and_acknowledgement is distinct from old.covers_consent_and_acknowledgement then
    raise exception 'a consent record is immutable' using errcode = '23514';
  end if;
  if old.confirmation_sent_at is not null and new.confirmation_sent_at is distinct from old.confirmation_sent_at then
    raise exception 'the confirmation time is set once' using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger if exists withdrawal_waiver_guard on public.withdrawal_waiver_consents;
create trigger withdrawal_waiver_guard before update or delete on public.withdrawal_waiver_consents
  for each row execute function public.withdrawal_waiver_guard();

alter table public.withdrawal_waiver_consents enable row level security;
revoke all on public.withdrawal_waiver_consents from public, anon, authenticated;
grant select, insert, update, delete on public.withdrawal_waiver_consents to service_role;
grant select on public.withdrawal_waiver_consents to authenticated;
drop policy if exists withdrawal_waiver_own_select on public.withdrawal_waiver_consents;
create policy withdrawal_waiver_own_select on public.withdrawal_waiver_consents
  for select to authenticated using (user_id = auth.uid() or public.fiscal_is_admin());

do $$
begin
  if has_table_privilege('authenticated', 'public.withdrawal_waiver_consents', 'insert')
     or has_table_privilege('authenticated', 'public.withdrawal_waiver_consents', 'update')
     or has_table_privilege('anon', 'public.withdrawal_waiver_consents', 'select') then
    raise exception 'consents must be written by the server only';
  end if;
end $$;

commit;
