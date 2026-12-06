-- Real delivery status for emails, from Resend webhooks. Prerequisite: 20261128120000_mydata_email.sql. Safe to run more than once.
--
-- "status = sent" on mydata_email_deliveries means ONLY that Resend ACCEPTED the message. These columns record what Resend reported afterwards
-- (delivered / delayed / bounced / complained / failed / suppressed). A status never moves backwards, so a late "delivered" cannot hide a bounce.
-- Webhook deliveries are at-least-once: every event is stored once by its svix-id and a repeat is ignored.

begin;

do $$
begin
  if to_regclass('public.mydata_email_deliveries') is null or to_regprocedure('public.mydata_append_only()') is null then
    raise exception 'Apply 20261128120000_mydata_email.sql first';
  end if;
end $$;

alter table public.mydata_email_deliveries
  add column if not exists delivery_status text,
  add column if not exists delivery_status_at timestamptz;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'mydata_email_delivery_status_check') then
    alter table public.mydata_email_deliveries add constraint mydata_email_delivery_status_check
      check (delivery_status is null or delivery_status in ('delayed', 'delivered', 'complained', 'bounced', 'failed', 'suppressed'));
  end if;
end $$;
create index if not exists mydata_email_provider_id_idx on public.mydata_email_deliveries (provider_message_id) where provider_message_id is not null;

-- Append-only record of every webhook event received (dedupe + audit). Holds no email address and no message content.
create table if not exists public.email_webhook_events (
  svix_id text primary key,
  event_type text not null check (char_length(event_type) between 1 and 80),
  provider_message_id text,
  occurred_at timestamptz,
  matched boolean not null default false,
  received_at timestamptz not null default now()
);
create index if not exists email_webhook_events_msg_idx on public.email_webhook_events (provider_message_id);
drop trigger if exists email_webhook_events_append_only on public.email_webhook_events;
create trigger email_webhook_events_append_only before update or delete on public.email_webhook_events
  for each row execute function public.mydata_append_only();

-- Authoritative ranking (mirrored in supabase/functions/_shared/resend/events.ts):
--   delayed 1 < delivered 2 < complained 3 < bounced / failed / suppressed 4. A status is only replaced by an equal or higher one.
create or replace function public.mydata_record_email_event(p_svix_id text, p_type text, p_email_id text, p_occurred timestamptz)
returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_new text;
  v_cur text;
  v_id uuid;
  v_found boolean;
  v_rank_new integer;
  v_rank_cur integer;
  v_rows integer;
begin
  if p_svix_id is null or btrim(p_svix_id) = '' or p_type is null or btrim(p_type) = '' then
    raise exception 'svix id and event type are required' using errcode = '22023';
  end if;

  v_new := case p_type
    when 'email.delivered' then 'delivered'
    when 'email.delivery_delayed' then 'delayed'
    when 'email.bounced' then 'bounced'
    when 'email.complained' then 'complained'
    when 'email.failed' then 'failed'
    when 'email.suppressed' then 'suppressed'
    else null end;

  select id, delivery_status into v_id, v_cur from public.mydata_email_deliveries
   where provider_message_id = p_email_id and p_email_id is not null for update;
  v_found := found;

  insert into public.email_webhook_events (svix_id, event_type, provider_message_id, occurred_at, matched)
  values (p_svix_id, left(p_type, 80), p_email_id, p_occurred, v_found)
  on conflict (svix_id) do nothing;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then return 'duplicate'; end if;

  if v_new is null then return 'ignored'; end if;
  if not v_found then return 'unmatched'; end if;

  v_rank_new := case v_new when 'delayed' then 1 when 'delivered' then 2 when 'complained' then 3 else 4 end;
  v_rank_cur := case v_cur when 'delayed' then 1 when 'delivered' then 2 when 'complained' then 3 when null then 0 else 4 end;
  if v_cur is not null and v_rank_new < v_rank_cur then return 'stale'; end if;

  update public.mydata_email_deliveries
     set delivery_status = v_new, delivery_status_at = coalesce(p_occurred, now())
   where id = v_id;

  if v_new in ('bounced', 'complained', 'failed', 'suppressed') then
    insert into public.mydata_audit_log (action, details)
    select 'email_delivery_problem', jsonb_build_object('delivery_id', v_id, 'status', v_new, 'invoice_id', d.invoice_id)
      from public.mydata_email_deliveries d where d.id = v_id;
  end if;
  return 'applied';
end $$;

revoke all on function public.mydata_record_email_event(text, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.mydata_record_email_event(text, text, text, timestamptz) to service_role;

alter table public.email_webhook_events enable row level security;
revoke all on public.email_webhook_events from public, anon, authenticated;
grant select, insert, update, delete on public.email_webhook_events to service_role;
grant select on public.email_webhook_events to authenticated;
drop policy if exists email_webhook_events_admin_select on public.email_webhook_events;
create policy email_webhook_events_admin_select on public.email_webhook_events for select to authenticated using (public.fiscal_is_admin());

do $$
begin
  if has_function_privilege('authenticated', 'public.mydata_record_email_event(text,text,text,timestamptz)', 'execute') then
    raise exception 'the event recorder must be service_role only';
  end if;
end $$;

commit;
