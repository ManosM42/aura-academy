-- Direct AADE myDATA issuance: atomic state transitions for mydata_invoices.
-- Prerequisite: 20261128100000_mydata_foundation.sql.
-- Safe to run more than once.
--
-- Every transition of an invoice is ONE function call = ONE transaction, so there is no moment where
-- AADE accepted a document but the database does not say so, or the reverse:
--   mydata_begin_invoice   idempotent create + number allocation (a lost race releases the number again)
--   mydata_claim_invoice   pending -> submitting, stores the final fiscal fields and the exact XML
--   mydata_finish_invoice  stores the attempt and the resulting status together
--   mydata_reconcile_found unknown -> transmitted, only when AADE itself lists the document
-- Nothing here ever sends anything to AADE.

begin;

do $$
begin
  if to_regclass('public.mydata_invoices') is null then
    raise exception 'Apply 20261128100000_mydata_foundation.sql first';
  end if;
end $$;

-- Per-environment start of automatic issuance. NULL means "issue nothing". This prevents a surprise
-- back-fill of old payments when an environment is switched on: the admin chooses the starting moment
-- (an accounting decision) explicitly.
alter table public.mydata_environment_settings add column if not exists issue_since timestamptz;

-- ---------------------------------------------------------------------------
-- Guard: the identity of an invoice never changes; its amounts, type and date may be
-- (re)computed only while it is still 'pending' (nothing has been sent yet).
-- ---------------------------------------------------------------------------
create or replace function public.mydata_invoice_guard()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'mydata_invoices rows cannot be deleted' using errcode = '42501';
  end if;

  if new.environment is distinct from old.environment
     or new.source_type is distinct from old.source_type
     or new.source_id is distinct from old.source_id
     or new.issuer_vat_number is distinct from old.issuer_vat_number
     or new.series is distinct from old.series
     or new.aa is distinct from old.aa then
    raise exception 'the identity of an invoice is immutable' using errcode = '23514';
  end if;

  if old.status <> 'pending' and (
        new.issue_date is distinct from old.issue_date
     or new.invoice_type is distinct from old.invoice_type
     or new.net_cents is distinct from old.net_cents
     or new.vat_cents is distinct from old.vat_cents
     or new.gross_cents is distinct from old.gross_cents) then
    raise exception 'fiscal fields are locked once submission has started' using errcode = '23514';
  end if;

  if old.mark is not null and new.mark is distinct from old.mark then
    raise exception 'an assigned MARK cannot change' using errcode = '23514';
  end if;
  if old.uid is not null and new.uid is distinct from old.uid then
    raise exception 'an assigned UID cannot change' using errcode = '23514';
  end if;

  if new.status is distinct from old.status then
    if not (
      (old.status = 'pending'      and new.status in ('submitting'))
      or (old.status = 'submitting' and new.status in ('transmitted', 'rejected', 'unknown', 'pending'))
      or (old.status = 'unknown'    and new.status in ('transmitted', 'pending', 'rejected'))
      or (old.status = 'rejected'   and new.status in ('pending'))
      or (old.status = 'transmitted' and new.status in ('cancelled'))
    ) then
      raise exception 'invalid invoice status transition % -> %', old.status, new.status using errcode = '23514';
    end if;
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Admin: issuance start moment per environment
-- ---------------------------------------------------------------------------
create or replace function public.mydata_set_issue_since(p_environment text, p_since timestamptz, p_actor uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.mydata_assert_actor(p_actor);
  perform public.mydata_assert_env(p_environment);
  if p_since is null then raise exception 'issue_since is required' using errcode = '22023'; end if;
  update public.mydata_environment_settings set issue_since = p_since, updated_by = p_actor
   where environment = p_environment;
  insert into public.mydata_audit_log (actor_id, action, environment, details)
  values (p_actor, 'issue_since_set', p_environment, jsonb_build_object('issue_since', p_since));
end $$;

-- LIVE also needs an explicit issuance start moment.
create or replace function public.mydata_enable_live(p_actor uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_problems text[] := '{}';
  v_cfg public.mydata_config;
  v_set public.mydata_environment_settings;
  v_meta public.mydata_credentials_meta;
  v_missing int;
begin
  perform public.mydata_assert_actor(p_actor);
  select * into v_cfg from public.mydata_config where singleton;
  select * into v_set from public.mydata_environment_settings where environment = 'live';
  select * into v_meta from public.mydata_credentials_meta where environment = 'live';

  if v_cfg.issuance_channel <> 'mydata' then v_problems := array_append(v_problems, 'issuance channel is not mydata'); end if;
  if v_meta.configured is not true then v_problems := array_append(v_problems, 'LIVE credentials are not configured'); end if;
  if v_meta.last_test_ok is not true then v_problems := array_append(v_problems, 'LIVE connection test has not succeeded'); end if;
  if v_set.issuer_vat_number is null or v_set.series is null then
    v_problems := array_append(v_problems, 'LIVE issuer VAT number / series not set');
  end if;
  if v_set.issue_since is null then
    v_problems := array_append(v_problems, 'LIVE issue_since (first payment to be fiscalised) is not set');
  end if;
  select 5 - count(*) into v_missing from public.mydata_product_rules
   where environment = 'live' and is_confirmed;
  if v_missing > 0 then
    v_problems := array_append(v_problems, v_missing::text || ' LIVE product rule(s) not confirmed by the accountant');
  end if;

  if array_length(v_problems, 1) is not null then
    raise exception 'LIVE cannot be enabled: %', array_to_string(v_problems, '; ') using errcode = '23514';
  end if;

  update public.mydata_config
     set live_enabled = true, live_enabled_by = p_actor, live_enabled_at = now(), updated_by = p_actor
   where singleton;
  insert into public.mydata_audit_log (actor_id, action, environment) values (p_actor, 'live_enabled', 'live');
end $$;

-- ---------------------------------------------------------------------------
-- Transitions
-- ---------------------------------------------------------------------------
create or replace function public.mydata_begin_invoice(
  p_environment text, p_scenario text, p_source_type text, p_source_id uuid,
  p_vat text, p_series text, p_issue_date date, p_invoice_type text,
  p_net bigint, p_vat_cents bigint, p_gross bigint, p_email text, p_transaction text)
returns public.mydata_invoices
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_row public.mydata_invoices;
  v_aa bigint;
begin
  perform public.mydata_assert_env(p_environment);

  select * into v_row from public.mydata_invoices
   where environment = p_environment and source_type = p_source_type and source_id = p_source_id;
  if found then return v_row; end if;

  begin
    -- Allocation and insert share this sub-transaction: if a concurrent request wins the unique
    -- constraint, the allocated number is rolled back with it, so no number is lost.
    v_aa := public.mydata_allocate_aa(p_environment, p_vat, p_series);
    insert into public.mydata_invoices
      (environment, scenario, source_type, source_id, issuer_vat_number, series, aa, issue_date,
       invoice_type, net_cents, vat_cents, gross_cents, customer_email, payment_transaction_id)
    values
      (p_environment, p_scenario, p_source_type, p_source_id, p_vat, p_series, v_aa, p_issue_date,
       p_invoice_type, p_net, p_vat_cents, p_gross, p_email, p_transaction)
    returning * into v_row;
    insert into public.mydata_audit_log (action, environment, invoice_id, details)
    values ('invoice_created', p_environment, v_row.id,
            jsonb_build_object('source_type', p_source_type, 'series', p_series, 'aa', v_aa));
    return v_row;
  exception when unique_violation then
    select * into strict v_row from public.mydata_invoices
     where environment = p_environment and source_type = p_source_type and source_id = p_source_id;
    return v_row;
  end;
end $$;

create or replace function public.mydata_claim_invoice(
  p_id uuid, p_issue_date date, p_invoice_type text,
  p_net bigint, p_vat_cents bigint, p_gross bigint, p_xml text, p_sha text)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare v_n integer;
begin
  update public.mydata_invoices
     set status = 'submitting', issue_date = p_issue_date, invoice_type = p_invoice_type,
         net_cents = p_net, vat_cents = p_vat_cents, gross_cents = p_gross,
         request_xml = p_xml, request_sha256 = p_sha, error_summary = null
   where id = p_id and status = 'pending';
  get diagnostics v_n = row_count;
  return v_n = 1;
end $$;

create or replace function public.mydata_note_invalid(p_id uuid, p_summary text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.mydata_invoices set error_summary = left(p_summary, 500)
   where id = p_id and status = 'pending';
  insert into public.mydata_audit_log (action, invoice_id, details)
  values ('invoice_invalid', p_id, jsonb_build_object('summary', left(p_summary, 500)));
end $$;

-- Stores the attempt and the resulting status in one transaction.
create or replace function public.mydata_finish_invoice(
  p_id uuid, p_outcome text, p_http_status integer, p_status_code text,
  p_uid text, p_mark bigint, p_auth text, p_qr text, p_raw text,
  p_error_kind text, p_error_message text, p_started timestamptz, p_finished timestamptz)
returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_inv public.mydata_invoices;
  v_new text;
  v_no integer;
begin
  select * into v_inv from public.mydata_invoices where id = p_id for update;
  if not found then raise exception 'invoice not found' using errcode = 'P0002'; end if;
  if v_inv.status <> 'submitting' then
    raise exception 'invoice is %, not submitting', v_inv.status using errcode = '23514';
  end if;

  v_new := case p_outcome
    when 'transmitted' then 'transmitted'
    when 'rejected' then 'rejected'
    when 'technical' then 'unknown'
    when 'unknown' then 'unknown'
    when 'unverified' then 'unknown'
    when 'auth_failed' then 'pending'   -- AADE refused the credentials: nothing was processed
    when 'not_sent' then 'pending'      -- nothing left this system (or throttled): safe to retry
    else null end;
  if v_new is null then raise exception 'unknown outcome %', p_outcome using errcode = '22023'; end if;
  if p_outcome = 'transmitted' and (p_uid is null or p_mark is null) then
    raise exception 'a transmitted outcome needs both UID and MARK' using errcode = '22023';
  end if;

  select coalesce(max(attempt_no), 0) + 1 into v_no from public.mydata_attempts where invoice_id = p_id;
  insert into public.mydata_attempts
    (invoice_id, attempt_no, kind, environment, request_sha256, http_status, status_code, outcome,
     error_kind, error_message, response_excerpt, started_at, finished_at)
  values
    (p_id, v_no, 'send', v_inv.environment, v_inv.request_sha256, p_http_status, p_status_code, p_outcome,
     p_error_kind, left(p_error_message, 2000), left(p_raw, 20000), p_started, p_finished);

  update public.mydata_invoices set
    status = v_new,
    uid = case when p_outcome = 'transmitted' then p_uid else uid end,
    mark = case when p_outcome = 'transmitted' then p_mark else mark end,
    authentication_code = case when p_outcome = 'transmitted' then p_auth else authentication_code end,
    qr_url = case when p_outcome = 'transmitted' then p_qr else qr_url end,
    transmitted_at = case when p_outcome = 'transmitted' then now() else transmitted_at end,
    last_status_code = p_status_code,
    last_http_status = p_http_status,
    last_response = left(p_raw, 20000),
    error_summary = case when p_outcome = 'transmitted' then null
                         else left(coalesce(p_error_message, p_status_code, p_outcome), 500) end
  where id = p_id;

  insert into public.mydata_audit_log (action, environment, invoice_id, details)
  values ('attempt_' || p_outcome, v_inv.environment, p_id,
          jsonb_build_object('attempt_no', v_no, 'http_status', p_http_status, 'status_code', p_status_code));
  return v_new;
end $$;

-- A 'submitting' row that never got an answer recorded (crash, timeout of the worker) becomes 'unknown'.
create or replace function public.mydata_mark_stale_submitting(p_minutes integer)
returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare v_n integer;
begin
  with u as (
    update public.mydata_invoices
       set status = 'unknown', error_summary = 'submission interrupted: outcome unknown, reconcile with AADE'
     where status = 'submitting' and updated_at < now() - make_interval(mins => greatest(p_minutes, 1))
    returning id, environment)
  insert into public.mydata_audit_log (action, environment, invoice_id)
  select 'marked_unknown_stale', environment, id from u;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- Only when AADE itself lists the document (matched by issuer VAT, series and number).
create or replace function public.mydata_reconcile_found(p_id uuid, p_uid text, p_mark bigint)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_inv public.mydata_invoices;
  v_no integer;
begin
  if p_uid is null or p_mark is null then raise exception 'uid and mark are required' using errcode = '22023'; end if;
  select * into v_inv from public.mydata_invoices where id = p_id for update;
  if not found or v_inv.status <> 'unknown' then return false; end if;

  select coalesce(max(attempt_no), 0) + 1 into v_no from public.mydata_attempts where invoice_id = p_id;
  insert into public.mydata_attempts
    (invoice_id, attempt_no, kind, environment, request_sha256, http_status, status_code, outcome,
     started_at, finished_at)
  values (p_id, v_no, 'reconcile', v_inv.environment, v_inv.request_sha256, 200, 'Found', 'transmitted', now(), now());

  update public.mydata_invoices
     set status = 'transmitted', uid = p_uid, mark = p_mark, transmitted_at = now(), error_summary = null
   where id = p_id;
  insert into public.mydata_audit_log (action, environment, invoice_id, details)
  values ('reconciled_transmitted', v_inv.environment, p_id, jsonb_build_object('mark', p_mark));
  return true;
end $$;

-- Admin decisions. Neither sends anything.
create or replace function public.mydata_reset_rejected(p_id uuid, p_actor uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_env text;
begin
  perform public.mydata_assert_actor(p_actor);
  update public.mydata_invoices set status = 'pending', error_summary = null
   where id = p_id and status = 'rejected' returning environment into v_env;
  if v_env is null then raise exception 'invoice is not rejected' using errcode = '23514'; end if;
  insert into public.mydata_audit_log (actor_id, action, environment, invoice_id)
  values (p_actor, 'rejected_reset_to_pending', v_env, p_id);
end $$;

-- unknown -> pending means "I checked AADE myself and the document is NOT there". Because resubmitting
-- the same series/number replaces an earlier document, this is an explicit, audited human decision.
create or replace function public.mydata_requeue_unknown(p_id uuid, p_actor uuid, p_checked boolean)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_env text;
begin
  perform public.mydata_assert_actor(p_actor);
  if p_checked is not true then
    raise exception 'confirm that you checked AADE and the document is not there' using errcode = '22023';
  end if;
  update public.mydata_invoices set status = 'pending', error_summary = null
   where id = p_id and status = 'unknown' returning environment into v_env;
  if v_env is null then raise exception 'invoice is not unknown' using errcode = '23514'; end if;
  insert into public.mydata_audit_log (actor_id, action, environment, invoice_id)
  values (p_actor, 'unknown_requeued_after_manual_check', v_env, p_id);
end $$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
do $$
declare f text;
begin
  foreach f in array array[
    'mydata_set_issue_since(text,timestamptz,uuid)',
    'mydata_enable_live(uuid)',
    'mydata_begin_invoice(text,text,text,uuid,text,text,date,text,bigint,bigint,bigint,text,text)',
    'mydata_claim_invoice(uuid,date,text,bigint,bigint,bigint,text,text)',
    'mydata_note_invalid(uuid,text)',
    'mydata_finish_invoice(uuid,text,integer,text,text,bigint,text,text,text,text,text,timestamptz,timestamptz)',
    'mydata_mark_stale_submitting(integer)',
    'mydata_reconcile_found(uuid,text,bigint)',
    'mydata_reset_rejected(uuid,uuid)',
    'mydata_requeue_unknown(uuid,uuid,boolean)'
  ] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

do $$
begin
  if has_function_privilege('authenticated', 'public.mydata_finish_invoice(uuid,text,integer,text,text,bigint,text,text,text,text,text,timestamptz,timestamptz)', 'execute') then
    raise exception 'issuance RPCs must be service_role only';
  end if;
end $$;

commit;
