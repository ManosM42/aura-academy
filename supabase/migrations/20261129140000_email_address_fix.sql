-- Lets an administrator correct the address of a LIVE email whose delivery BOUNCED or was SUPPRESSED, then resend it.
-- Before this, set_delivery_email only worked for 'skipped' or 'failed' deliveries, so a bounced one (status 'sent') could only be resent to the
-- same wrong address. Prerequisites: 20261128120000_mydata_email.sql and 20261129130000_email_delivery_events.sql. Safe to run twice.
begin;

do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'mydata_email_deliveries' and column_name = 'delivery_status') then
    raise exception 'Apply 20261129130000_email_delivery_events.sql first';
  end if;
end $$;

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
         idempotency_key = gen_random_uuid()::text, delivery_status = null, delivery_status_at = null
   where id = p_id and environment = 'live'
     and (status in ('skipped', 'failed') or (status = 'sent' and delivery_status in ('bounced', 'suppressed')))
  returning invoice_id into v_inv;
  if v_inv is null then
    raise exception 'delivery is not a LIVE skipped, failed, bounced or suppressed delivery' using errcode = '23514';
  end if;
  insert into public.mydata_audit_log (actor_id, action, invoice_id) values (p_actor, 'email_address_set', v_inv);
end $$;

revoke all on function public.mydata_set_delivery_email(uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.mydata_set_delivery_email(uuid, text, uuid) to service_role;

commit;
