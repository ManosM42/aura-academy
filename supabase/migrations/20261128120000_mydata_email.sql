-- Customer email delivery of myDATA-transmitted documents (Resend).
-- Prerequisite: 20261128110000_mydata_issuance.sql. Safe to run more than once.
--
-- * One delivery row per invoice (UNIQUE invoice_id): a document is queued once, however many times it is processed.
-- * Queued automatically by a trigger the moment an invoice becomes 'transmitted' (any path, including reconciliation).
-- * DEMO documents are NEVER sent to customers. They go only to mydata_config.demo_email_redirect (an admin address),
--   or are skipped when none is set.
-- * Issuance status (mydata_invoices.status) and email status (here) are separate.

begin;

do $$
begin
  if to_regclass('public.mydata_invoices') is null or to_regprocedure('public.mydata_assert_actor(uuid)') is null then
    raise exception 'Apply 20261128100000_mydata_foundation.sql and 20261128110000_mydata_issuance.sql first';
  end if;
end $$;

-- Printed on the customer's document. NO defaults: the business must supply them.
alter table public.mydata_environment_settings
  add column if not exists issuer_legal_name text,
  add column if not exists issuer_address text,
  add column if not exists issuer_postal_code text,
  add column if not exists issuer_city text,
  add column if not exists issuer_tax_office text,
  add column if not exists issuer_activity text;

alter table public.mydata_config
  add column if not exists demo_email_redirect text;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'mydata_demo_email_redirect_format') then
    alter table public.mydata_config add constraint mydata_demo_email_redirect_format
      check (demo_email_redirect is null or demo_email_redirect ~ '^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$');
  end if;
end $$;

create table if not exists public.mydata_email_deliveries (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null unique references public.mydata_invoices (id),
  environment text not null check (environment in ('demo', 'live')),
  to_email text check (to_email is null or to_email ~ '^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$'),
  status text not null default 'pending' check (status in ('pending', 'sending', 'sent', 'failed', 'skipped')),
  attempts integer not null default 0 check (attempts >= 0),
  max_attempts integer not null default 8 check (max_attempts between 1 and 50),
  next_attempt_at timestamptz not null default now(),
  locked_until timestamptz,
  -- Sent to Resend as Idempotency-Key. Regenerated only by an explicit admin resend.
  idempotency_key text not null default gen_random_uuid()::text,
  provider_message_id text,
  last_error text check (last_error is null or char_length(last_error) <= 500),
  sent_at timestamptz,
  send_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'sent' or provider_message_id is not null)
);
create index if not exists mydata_email_due_idx on public.mydata_email_deliveries (status, next_attempt_at);
drop trigger if exists mydata_email_touch on public.mydata_email_deliveries;
create trigger mydata_email_touch before update on public.mydata_email_deliveries
  for each row execute function public.mydata_touch_updated_at();

-- Queue on 'transmitted'.
create or replace function public.mydata_enqueue_email()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_to text;
  v_reason text;
begin
  if new.status = 'transmitted' and old.status is distinct from 'transmitted' then
    if new.environment = 'demo' then
      select demo_email_redirect into v_to from public.mydata_config where singleton;
      if v_to is null then
        v_reason := 'DEMO documents are not emailed to customers; set a demo email redirect to receive them';
      end if;
    else
      v_to := new.customer_email;
      if v_to is null or v_to !~ '^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$' then
        v_to := null;
        v_reason := 'no valid customer email on the payment';
      end if;
    end if;
    insert into public.mydata_email_deliveries (invoice_id, environment, to_email, status, last_error)
    values (new.id, new.environment, v_to, case when v_reason is null then 'pending' else 'skipped' end, v_reason)
    on conflict (invoice_id) do nothing;
  end if;
  return new;
end $$;
drop trigger if exists mydata_invoices_enqueue_email on public.mydata_invoices;
create trigger mydata_invoices_enqueue_email after update of status on public.mydata_invoices
  for each row execute function public.mydata_enqueue_email();

-- Worker RPCs ---------------------------------------------------------------
create or replace function public.mydata_claim_emails(p_limit integer, p_lock_seconds integer)
returns table (o_delivery_id uuid, o_invoice_id uuid, o_environment text, o_to_email text,
               o_idempotency_key text, o_attempts integer, o_max_attempts integer)
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  return query
  with c as (
    select d.id from public.mydata_email_deliveries d
     where d.to_email is not null
       and ((d.status = 'pending' and d.next_attempt_at <= now())
         or (d.status = 'sending' and d.locked_until < now()))   -- recover a crashed worker
     order by d.next_attempt_at
     limit greatest(p_limit, 1)
     for update skip locked)
  update public.mydata_email_deliveries d
     set status = 'sending', attempts = d.attempts + 1,
         locked_until = now() + make_interval(secs => greatest(p_lock_seconds, 30))
    from c where d.id = c.id
  returning d.id, d.invoice_id, d.environment, d.to_email, d.idempotency_key, d.attempts, d.max_attempts;
end $$;

create or replace function public.mydata_complete_email(p_id uuid, p_provider_id text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_provider_id is null or btrim(p_provider_id) = '' then
    raise exception 'provider message id is required' using errcode = '22023';
  end if;
  update public.mydata_email_deliveries
     set status = 'sent', provider_message_id = p_provider_id, sent_at = now(),
         send_count = send_count + 1, locked_until = null, last_error = null
   where id = p_id and status = 'sending';
  if not found then raise exception 'delivery is not sending' using errcode = '23514'; end if;
  insert into public.mydata_audit_log (action, invoice_id, details)
  select 'email_sent', invoice_id, jsonb_build_object('delivery_id', id) from public.mydata_email_deliveries where id = p_id;
end $$;

create or replace function public.mydata_fail_email(p_id uuid, p_message text, p_retry boolean, p_delay_seconds integer)
returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare v_status text;
begin
  update public.mydata_email_deliveries
     set status = case when p_retry and attempts < max_attempts then 'pending' else 'failed' end,
         next_attempt_at = now() + make_interval(secs => greatest(p_delay_seconds, 0)),
         last_error = left(p_message, 500), locked_until = null
   where id = p_id and status = 'sending'
  returning status into v_status;
  if v_status is null then raise exception 'delivery is not sending' using errcode = '23514'; end if;
  insert into public.mydata_audit_log (action, invoice_id, details)
  select 'email_' || v_status, invoice_id, jsonb_build_object('delivery_id', id) from public.mydata_email_deliveries where id = p_id;
  return v_status;
end $$;

-- Admin ---------------------------------------------------------------------
create or replace function public.mydata_request_resend(p_id uuid, p_actor uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_inv uuid;
begin
  perform public.mydata_assert_actor(p_actor);
  update public.mydata_email_deliveries
     set status = 'pending', attempts = 0, next_attempt_at = now(), locked_until = null, last_error = null,
         idempotency_key = gen_random_uuid()::text
   where id = p_id and status in ('sent', 'failed') and to_email is not null
  returning invoice_id into v_inv;
  if v_inv is null then raise exception 'delivery cannot be resent in its current state' using errcode = '23514'; end if;
  insert into public.mydata_audit_log (actor_id, action, invoice_id) values (p_actor, 'email_resend_requested', v_inv);
end $$;

-- Fix a missing/invalid CUSTOMER address on a LIVE delivery (DEMO deliveries only ever use the redirect address).
create or replace function public.mydata_set_delivery_email(p_id uuid, p_email text, p_actor uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_inv uuid;
begin
  perform public.mydata_assert_actor(p_actor);
  if p_email is null or p_email !~ '^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$' then
    raise exception 'invalid email address' using errcode = '22023';
  end if;
  update public.mydata_email_deliveries
     set to_email = p_email, status = 'pending', attempts = 0, next_attempt_at = now(), last_error = null,
         idempotency_key = gen_random_uuid()::text
   where id = p_id and environment = 'live' and status in ('skipped', 'failed')
  returning invoice_id into v_inv;
  if v_inv is null then raise exception 'delivery is not a LIVE skipped/failed delivery' using errcode = '23514'; end if;
  insert into public.mydata_audit_log (actor_id, action, invoice_id) values (p_actor, 'email_address_set', v_inv);
end $$;

create or replace function public.mydata_set_demo_email_redirect(p_email text, p_actor uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.mydata_assert_actor(p_actor);
  update public.mydata_config set demo_email_redirect = nullif(btrim(p_email), ''), updated_by = p_actor where singleton;
  insert into public.mydata_audit_log (actor_id, action, environment) values (p_actor, 'demo_email_redirect_set', 'demo');
end $$;

create or replace function public.mydata_save_issuer_details(
  p_environment text, p_legal_name text, p_address text, p_postal_code text, p_city text,
  p_tax_office text, p_activity text, p_actor uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.mydata_assert_actor(p_actor);
  perform public.mydata_assert_env(p_environment);
  if coalesce(btrim(p_legal_name), '') = '' or coalesce(btrim(p_address), '') = '' or coalesce(btrim(p_postal_code), '') = ''
     or coalesce(btrim(p_city), '') = '' or coalesce(btrim(p_tax_office), '') = '' then
    raise exception 'legal name, address, postal code, city and tax office are required' using errcode = '22023';
  end if;
  update public.mydata_environment_settings
     set issuer_legal_name = btrim(p_legal_name), issuer_address = btrim(p_address),
         issuer_postal_code = btrim(p_postal_code), issuer_city = btrim(p_city),
         issuer_tax_office = btrim(p_tax_office), issuer_activity = nullif(btrim(p_activity), ''), updated_by = p_actor
   where environment = p_environment;
  insert into public.mydata_audit_log (actor_id, action, environment) values (p_actor, 'issuer_details_saved', p_environment);
end $$;

-- Grants / RLS --------------------------------------------------------------
alter table public.mydata_email_deliveries enable row level security;
revoke all on public.mydata_email_deliveries from public, anon, authenticated;
grant select, insert, update, delete on public.mydata_email_deliveries to service_role;
grant select on public.mydata_email_deliveries to authenticated;
drop policy if exists mydata_email_deliveries_admin_select on public.mydata_email_deliveries;
create policy mydata_email_deliveries_admin_select on public.mydata_email_deliveries
  for select to authenticated using (public.fiscal_is_admin());

do $$
declare f text;
begin
  foreach f in array array[
    'mydata_enqueue_email()',
    'mydata_claim_emails(integer,integer)',
    'mydata_complete_email(uuid,text)',
    'mydata_fail_email(uuid,text,boolean,integer)',
    'mydata_request_resend(uuid,uuid)',
    'mydata_set_delivery_email(uuid,text,uuid)',
    'mydata_set_demo_email_redirect(text,uuid)',
    'mydata_save_issuer_details(text,text,text,text,text,text,text,uuid)'
  ] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

commit;
