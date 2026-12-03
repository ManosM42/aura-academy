-- Server-side RPCs for the withdrawal-waiver evidence. Prerequisite: 20261129100000_withdrawal_waiver.sql. Safe to run twice.
begin;

do $$
begin
  if to_regclass('public.withdrawal_waiver_consents') is null then
    raise exception 'Apply 20261129100000_withdrawal_waiver.sql first';
  end if;
end $$;

-- Idempotent: the same purchase asked twice returns the same row. A DIFFERENT user/wording for the same purchase is refused.
create or replace function public.waiver_record_consent(
  p_user_id uuid, p_source_type text, p_source_id uuid, p_text_version text, p_text_sha256 text)
returns public.withdrawal_waiver_consents
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_row public.withdrawal_waiver_consents;
begin
  insert into public.withdrawal_waiver_consents (user_id, source_type, source_id, text_version, text_sha256, covers_consent_and_acknowledgement)
  values (p_user_id, p_source_type, p_source_id, p_text_version, p_text_sha256, true)
  on conflict (source_type, source_id) do nothing;

  select * into strict v_row from public.withdrawal_waiver_consents
   where source_type = p_source_type and source_id = p_source_id;

  if v_row.user_id <> p_user_id or v_row.text_version <> p_text_version or v_row.text_sha256 <> p_text_sha256 then
    raise exception 'a different consent already exists for this purchase' using errcode = '23505';
  end if;
  return v_row;
end $$;

-- Sets the confirmation time once, only after the email was accepted by the mail provider.
create or replace function public.waiver_mark_confirmation_sent(p_source_type text, p_source_id uuid)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.withdrawal_waiver_consents set confirmation_sent_at = now()
   where source_type = p_source_type and source_id = p_source_id and confirmation_sent_at is null;
  return found;
end $$;

revoke all on function public.waiver_record_consent(uuid, text, uuid, text, text) from public, anon, authenticated;
revoke all on function public.waiver_mark_confirmation_sent(text, uuid) from public, anon, authenticated;
grant execute on function public.waiver_record_consent(uuid, text, uuid, text, text) to service_role;
grant execute on function public.waiver_mark_confirmation_sent(text, uuid) to service_role;

do $$
begin
  if has_function_privilege('authenticated', 'public.waiver_record_consent(uuid,text,uuid,text,text)', 'execute') then
    raise exception 'waiver RPCs must be service_role only';
  end if;
end $$;

commit;
