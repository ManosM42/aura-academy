-- Book orders: the customer can ask for an INVOICE (with VAT number) instead of a retail receipt.
-- Safe to run more than once. Prerequisite: public.book_orders exists (it does).
--
-- * wants_invoice = false (default): behaviour unchanged, a receipt is issued.
-- * wants_invoice = true: company name, a valid 9-digit AFM, address, city and postal code are REQUIRED (CHECK constraint).
--   The AFM checksum is validated by create-book-checkout before the row exists.
-- * Once the order is no longer 'pending' (paid, shipped...) the invoice details are LOCKED, because a fiscal document may
--   already have been issued from them. A correction after issuance is a credit note / new document, never an edit.

begin;

alter table public.book_orders
  add column if not exists wants_invoice boolean not null default false,
  add column if not exists invoice_company_name text,
  add column if not exists invoice_vat_number text,
  add column if not exists invoice_tax_office text,
  add column if not exists invoice_activity text,
  add column if not exists invoice_address text,
  add column if not exists invoice_city text,
  add column if not exists invoice_postal_code text,
  add column if not exists invoice_country text not null default 'GR';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'book_orders_invoice_complete') then
    alter table public.book_orders add constraint book_orders_invoice_complete check (
      not wants_invoice or (
        coalesce(btrim(invoice_company_name), '') <> ''
        and invoice_vat_number ~ '^[0-9]{9}$'
        and coalesce(btrim(invoice_address), '') <> ''
        and coalesce(btrim(invoice_city), '') <> ''
        and coalesce(btrim(invoice_postal_code), '') <> ''
        and invoice_country ~ '^[A-Z]{2}$'
      )
    );
  end if;
end $$;

create or replace function public.book_orders_invoice_lock()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if old.status is distinct from 'pending' and (
        new.wants_invoice is distinct from old.wants_invoice
     or new.invoice_company_name is distinct from old.invoice_company_name
     or new.invoice_vat_number is distinct from old.invoice_vat_number
     or new.invoice_tax_office is distinct from old.invoice_tax_office
     or new.invoice_activity is distinct from old.invoice_activity
     or new.invoice_address is distinct from old.invoice_address
     or new.invoice_city is distinct from old.invoice_city
     or new.invoice_postal_code is distinct from old.invoice_postal_code
     or new.invoice_country is distinct from old.invoice_country) then
    raise exception 'invoice details are locked once the order is no longer pending' using errcode = '23514';
  end if;
  return new;
end $$;

drop trigger if exists book_orders_invoice_lock on public.book_orders;
create trigger book_orders_invoice_lock before update on public.book_orders
  for each row execute function public.book_orders_invoice_lock();

commit;
