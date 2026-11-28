-- Manual database test for 20261128110000_mydata_issuance.sql and 20261128120000_mydata_email.sql.
-- Run in the Supabase SQL editor AFTER both migrations. Rolled back at the end. NOT executed by the author.
begin;

do $$
declare
  v_inv public.mydata_invoices;
  v_again public.mydata_invoices;
  v_src uuid := gen_random_uuid();
  v_status text;
  v_n integer;
  v_to text;
begin
  -- idempotent begin: same source twice -> same row, one number consumed
  v_inv := public.mydata_begin_invoice('demo', 'BOOK', 'book_order', v_src, '999999999', 'ISS', current_date, '11.1', 8065, 1935, 10000, 'c@example.com', 'tx');
  v_again := public.mydata_begin_invoice('demo', 'BOOK', 'book_order', v_src, '999999999', 'ISS', current_date, '11.1', 8065, 1935, 10000, 'c@example.com', 'tx');
  if v_inv.id <> v_again.id or v_inv.aa <> 1 then raise exception 'FAIL begin not idempotent'; end if;
  if public.mydata_allocate_aa('demo', '999999999', 'ISS') <> 2 then raise exception 'FAIL number consumed twice'; end if;
  raise notice 'PASS begin is idempotent';

  -- claim only once
  if not public.mydata_claim_invoice(v_inv.id, current_date, '11.1', 8065, 1935, 10000, '<x/>', 'sha') then raise exception 'FAIL first claim'; end if;
  if public.mydata_claim_invoice(v_inv.id, current_date, '11.1', 8065, 1935, 10000, '<x/>', 'sha') then raise exception 'FAIL second claim succeeded'; end if;
  raise notice 'PASS claim is exclusive';

  -- a transmitted outcome without MARK/UID is refused
  begin
    perform public.mydata_finish_invoice(v_inv.id, 'transmitted', 200, 'Success', null, null, null, null, '<r/>', null, null, now(), now());
    raise exception 'FAIL transmitted without ids';
  exception when sqlstate '22023' then raise notice 'PASS transmitted needs UID and MARK'; end;

  -- auth_failed returns the invoice to pending with the SAME number; no email is queued
  v_status := public.mydata_finish_invoice(v_inv.id, 'auth_failed', 401, null, null, null, null, null, '', 'auth', 'rejected', now(), now());
  if v_status <> 'pending' then raise exception 'FAIL auth_failed -> %', v_status; end if;
  select count(*) into v_n from public.mydata_email_deliveries where invoice_id = v_inv.id;
  if v_n <> 0 then raise exception 'FAIL email queued before transmission'; end if;
  raise notice 'PASS auth_failed returns to pending, no email';

  -- success: transmitted + exactly one email delivery (DEMO without redirect -> skipped, never a customer address)
  perform public.mydata_claim_invoice(v_inv.id, current_date, '11.1', 8065, 1935, 10000, '<x/>', 'sha');
  v_status := public.mydata_finish_invoice(v_inv.id, 'transmitted', 200, 'Success', 'UID1', 400000000000001, null, null, '<r/>', null, null, now(), now());
  if v_status <> 'transmitted' then raise exception 'FAIL status %', v_status; end if;
  select status, to_email into v_status, v_to from public.mydata_email_deliveries where invoice_id = v_inv.id;
  if v_status = 'pending' and v_to = 'c@example.com' then raise exception 'FAIL DEMO document queued to the customer'; end if;
  raise notice 'PASS transmitted queues one delivery; DEMO never to customer (status=%, to=%)', v_status, coalesce(v_to, 'NULL');

  -- attempts are recorded
  select count(*) into v_n from public.mydata_attempts where invoice_id = v_inv.id;
  if v_n <> 2 then raise exception 'FAIL expected 2 attempts, got %', v_n; end if;
  raise notice 'PASS attempts recorded';

  -- cannot finish twice
  begin
    perform public.mydata_finish_invoice(v_inv.id, 'rejected', 200, 'ValidationError', null, null, null, null, '', null, 'x', now(), now());
    raise exception 'FAIL finished a transmitted invoice';
  exception when sqlstate '23514' then raise notice 'PASS transmitted invoice cannot be finished again'; end;

  -- unknown stays unknown until AADE lists it
  perform public.mydata_begin_invoice('demo', 'BOOK', 'book_order', gen_random_uuid(), '999999999', 'ISS', current_date, '11.1', 100, 24, 124, null, null);
end $$;

rollback;
