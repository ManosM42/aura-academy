-- Plan discounts (admin: "Πλάνα & χρήστες" -> Προσφορά).
--
-- How it works
--   * plans.price_cents stays "the price that is charged" (the checkout and the payment
--     functions already read it), so during an offer it holds the OFFER price.
--   * plans.original_price_cents holds the regular price while an offer runs (NULL = no offer).
--   * plans.discount_ends_at is when the offer ends (NULL = runs until the admin changes it).
--   * expire_plan_discounts() puts the regular price back once the end date has passed.

ALTER TABLE public.plans
  ADD COLUMN IF NOT EXISTS original_price_cents integer,
  ADD COLUMN IF NOT EXISTS discount_ends_at timestamptz;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'plans_discount_consistent' AND conrelid = 'public.plans'::regclass
  ) THEN
    ALTER TABLE public.plans
      ADD CONSTRAINT plans_discount_consistent CHECK (
        (original_price_cents IS NULL AND discount_ends_at IS NULL)
        OR (original_price_cents IS NOT NULL AND original_price_cents > price_cents)
      );
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.expire_plan_discounts()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  n integer;
BEGIN
  UPDATE public.plans
     SET price_cents = original_price_cents,
         original_price_cents = NULL,
         discount_ends_at = NULL
   WHERE original_price_cents IS NOT NULL
     AND discount_ends_at IS NOT NULL
     AND discount_ends_at <= now();
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END;
$$;

REVOKE ALL ON FUNCTION public.expire_plan_discounts() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.expire_plan_discounts() TO anon, authenticated, service_role;

-- Revert expired offers every minute (the site also calls this function whenever plans are loaded).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'expire-plan-discounts';
    PERFORM cron.schedule('expire-plan-discounts', '* * * * *', 'select public.expire_plan_discounts()');
  END IF;
END $$;
