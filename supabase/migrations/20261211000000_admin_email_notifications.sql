-- Deliver admin notifications for book orders, in-person seminar bookings,
-- online seminar bookings and subscription billing orders.
-- The Edge Function verifies x-webhook-secret; the secret stays inside Supabase Vault.
begin;

do $$
begin
  if to_regclass('vault.decrypted_secrets') is null then
    raise exception 'Supabase Vault is required for admin email notifications';
  end if;
  if to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') is null then
    raise exception 'pg_net (net.http_post) must be enabled before applying this migration';
  end if;
  if to_regclass('public.book_orders') is null
     or to_regclass('public.seminar_bookings') is null
     or to_regclass('public.online_seminar_bookings') is null
     or to_regclass('public.billing_orders') is null then
    raise exception 'Expected booking and billing tables are missing';
  end if;
  if not exists (
    select 1 from vault.decrypted_secrets
    where name = 'email_webhook_secret' and decrypted_secret is not null
  ) then
    raise exception 'Vault secret email_webhook_secret is missing';
  end if;
end $$;

create or replace function public.notify_admin_email_event()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_secret text;
  v_payload jsonb;
begin
  if (TG_TABLE_NAME = 'billing_orders' and coalesce(to_jsonb(NEW)->>'kind', '') <> 'upgrade') then
    return new;
  end if;

  select decrypted_secret
    into v_secret
    from vault.decrypted_secrets
   where name = 'email_webhook_secret'
   limit 1;

  if v_secret is null or btrim(v_secret) = '' then
    raise warning 'Admin email notification skipped: Vault secret email_webhook_secret is empty';
    return new;
  end if;

  v_payload := jsonb_build_object(
    'table', TG_TABLE_NAME,
    'type', TG_OP,
    'record', to_jsonb(NEW),
    'old_record', case when TG_OP = 'UPDATE' then to_jsonb(OLD) else null end
  );

  perform net.http_post(
    url := 'https://kvnpixezrebxuvgbznqr.supabase.co/functions/v1/notify-admin-email',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-webhook-secret', v_secret
    ),
    body := v_payload
  );

  return new;
end;
$$;

revoke all on function public.notify_admin_email_event() from public, anon, authenticated;

-- The Edge Function classifier ignores pending and unrelated writes.
drop trigger if exists aura_notify_admin_email on public.book_orders;
create trigger aura_notify_admin_email
after insert or update on public.book_orders
for each row execute function public.notify_admin_email_event();

drop trigger if exists aura_notify_admin_email on public.seminar_bookings;
create trigger aura_notify_admin_email
after insert on public.seminar_bookings
for each row execute function public.notify_admin_email_event();

drop trigger if exists aura_notify_admin_email on public.online_seminar_bookings;
create trigger aura_notify_admin_email
after insert or update on public.online_seminar_bookings
for each row execute function public.notify_admin_email_event();

drop trigger if exists aura_notify_admin_email on public.billing_orders;
create trigger aura_notify_admin_email
after insert or update on public.billing_orders
for each row execute function public.notify_admin_email_event();

commit;
