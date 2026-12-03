-- OPTIONAL, run manually once, then delete your edit (it contains a secret once you fill it in).
-- Sends the waiver confirmation emails every minute. Needs pg_cron and pg_net, and the function waiver-sweep deployed.
-- Replace <FISCAL_CRON_SECRET> with the same value you used for fiscal-sweep. Do not commit the edited file.

select cron.schedule(
  'waiver-sweep',
  '* * * * *',
  $$
  select net.http_post(
    url := 'https://kvnpixezrebxuvgbznqr.supabase.co/functions/v1/waiver-sweep',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-fiscal-cron-secret', '<FISCAL_CRON_SECRET>'),
    body := '{}'::jsonb,
    timeout_milliseconds := 55000
  );
  $$
);

-- To stop:  select cron.unschedule('waiver-sweep');
