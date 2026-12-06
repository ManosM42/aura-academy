-- DEMO TRACE: for ONE test purchase, shows which step of the chain happened and which did not.
-- Run it in the Supabase SQL editor after each DEMO payment. It changes nothing in your tables (it only creates a temporary
-- helper function that disappears when the session ends). NOT executed by the author (no database access): if it errors on a column,
-- tell me the message and I will adapt it.
--
-- 1) EDIT the two values in the first CTE (`p`): the kind of purchase and its id (the id of the row in billing_orders / book_orders /
--    online_seminar_bookings).
-- 2) Run. Read the VERDICT column from top to bottom: the FIRST row that is not PASS is where the chain stopped.
--
-- Personal data (email, phone, name, address) is removed from the output, and long values (raw requests/responses) are left out.

create or replace function pg_temp.short(j jsonb) returns jsonb language sql immutable as $$
  select coalesce(jsonb_object_agg(e.key, e.value) filter (where length(e.value::text) < 200), '{}'::jsonb)
  from jsonb_each(j) e
$$;

with p as (
  select 'book_order'::text as source_type,                              -- EDIT: 'book_order' | 'billing_order' | 'online_seminar_booking'
         '00000000-0000-0000-0000-000000000000'::uuid as source_id       -- EDIT: the id of the test purchase
),
pay as (
  select pg_temp.short(
    coalesce(
      (select to_jsonb(b) from public.book_orders b, p where p.source_type = 'book_order' and b.id = p.source_id),
      (select to_jsonb(o) from public.billing_orders o, p where p.source_type = 'billing_order' and o.id = p.source_id),
      (select to_jsonb(s) from public.online_seminar_bookings s, p where p.source_type = 'online_seminar_booking' and s.id = p.source_id)
    ) - array['email','phone','full_name','name','address','address_line1','address_line2','city','postal_code','customer','notes',
              'invoice_company_name','invoice_vat_number','invoice_address','invoice_city','invoice_postal_code']
  ) as j
),
vf as (
  select coalesce(jsonb_agg(pg_temp.short(to_jsonb(d))), '[]'::jsonb) as j,
         coalesce(bool_or(d.status::text = 'signed'), false) as signed
  from public.fiscal_documents d, p
  where d.receipt_reference = p.source_type || ':' || p.source_id::text
),
mi as (
  select coalesce(jsonb_agg(pg_temp.short(to_jsonb(i) - 'request_xml' - 'last_response' - 'customer_email')), '[]'::jsonb) as j,
         coalesce(bool_or(i.status = 'transmitted'), false) as ok
  from public.mydata_invoices i, p
  where i.source_type = p.source_type and i.source_id = p.source_id
),
me as (
  select coalesce(jsonb_agg(pg_temp.short(to_jsonb(e) - 'to_email')), '[]'::jsonb) as j,
         coalesce(bool_or(e.status = 'sent'), false) as sent
  from public.mydata_email_deliveries e
  join public.mydata_invoices i on i.id = e.invoice_id
  join p on i.source_type = p.source_type and i.source_id = p.source_id
),
wc as (
  select coalesce(jsonb_agg(jsonb_build_object(
           'source_type', c.source_type, 'text_version', c.text_version,
           'accepted_at', c.accepted_at, 'confirmation_sent_at', c.confirmation_sent_at)), '[]'::jsonb) as j
  from public.withdrawal_waiver_consents c, p
  where c.source_type = p.source_type and c.source_id = p.source_id
),
td as (
  select coalesce(jsonb_agg(jsonb_build_object(
           'status', t.status, 'segment', t.segment, 'document_type_key', t.document_type_key,
           'review_reasons', t.review_reasons, 'config_version', t.config_version)), '[]'::jsonb) as j
  from public.fiscal_tax_decisions t, p
  where t.source_type = p.source_type and t.source_id = p.source_id
)
select 1 as step, 'Payment row: status must be paid' as what,
       case when (select j from pay) = '{}'::jsonb then 'MISSING: no row with this id in that table'
            when (select j from pay) ->> 'status' = 'paid' then 'PASS'
            else 'NOT PAID: status is ' || coalesce((select j from pay) ->> 'status', '?') end as verdict,
       (select j from pay) as detail
union all
select 2, 'Viva Fiscal document: status signed',
       case when jsonb_array_length((select j from vf)) = 0 then 'MISSING (expected if you use direct myDATA instead)'
            when (select signed from vf) then 'PASS'
            else 'NOT SIGNED YET: see status in the detail (pending = Viva not reached, rejected = fix settings, unknown = do not resend)' end,
       (select j from vf)
union all
select 3, 'Direct myDATA invoice: status transmitted',
       case when jsonb_array_length((select j from mi)) = 0 then 'MISSING (expected if you use Viva Fiscal instead)'
            when (select ok from mi) then 'PASS'
            else 'NOT TRANSMITTED: see status in the detail' end,
       (select j from mi)
union all
select 4, 'myDATA email delivery: status sent',
       case when jsonb_array_length((select j from me)) = 0 then 'MISSING (expected for Viva Fiscal: check the Admin email panel)'
            when (select sent from me) then 'PASS'
            else 'NOT SENT: see status and last_error in the detail' end,
       (select j from me)
union all
select 5, 'Withdrawal consent recorded (digital content only)',
       case when jsonb_array_length((select j from wc)) = 0 then 'NONE (normal for books; for a subscription it needs the consent frontend)'
            when (select (j -> 0 ->> 'confirmation_sent_at') from wc) is null then 'RECORDED, confirmation email NOT sent yet'
            else 'PASS' end,
       (select j from wc)
union all
select 6, 'VAT engine decision (only once the engine is connected to issuance)',
       case when jsonb_array_length((select j from td)) = 0 then 'NONE (the engine is not connected to issuance yet)'
            when (select j -> 0 ->> 'status' from td) = 'REVIEW_REQUIRED' then 'REVIEW_REQUIRED: a person must decide'
            else 'PASS' end,
       (select j from td)
order by step;
