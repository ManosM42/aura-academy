-- Allow a consent to be recorded for a plan upgrade. change-plan creates its payment order inside _shared/viva-upgrade.ts, so the
-- consent is keyed by its own request id (source_type 'plan_upgrade') instead of an order id.
-- Prerequisite: 20261129100000_withdrawal_waiver.sql. Safe to run twice.
begin;

do $$
declare c text;
begin
  if to_regclass('public.withdrawal_waiver_consents') is null then
    raise exception 'Apply 20261129100000_withdrawal_waiver.sql first';
  end if;
  -- drop the existing CHECK on source_type (its generated name is not known), then add the wider one
  for c in
    select conname from pg_constraint
     where conrelid = 'public.withdrawal_waiver_consents'::regclass and contype = 'c'
       and pg_get_constraintdef(oid) ilike '%source_type%'
       and pg_get_constraintdef(oid) not ilike '%plan_upgrade%'
  loop
    execute format('alter table public.withdrawal_waiver_consents drop constraint %I', c);
  end loop;
  if not exists (select 1 from pg_constraint where conname = 'withdrawal_waiver_source_type_check') then
    alter table public.withdrawal_waiver_consents add constraint withdrawal_waiver_source_type_check
      check (source_type in ('billing_order', 'online_seminar_booking', 'plan_upgrade'));
  end if;
end $$;

commit;
