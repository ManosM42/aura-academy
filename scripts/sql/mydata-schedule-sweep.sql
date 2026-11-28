-- OPTIONAL, run manually once. Schedules the myDATA sweep every minute: it issues documents for newly paid
-- payments, retries pending ones, reconciles unknown ones and sends queued emails.
--
-- Prerequisites (Dashboard > Database > Extensions): pg_cron and pg_net enabled, and function mydata-issue deployed.
-- Store the service-role key in Vault ONCE (Dashboard > Vault, or the statement below) under the name
-- mydata_sweep_service_key. Do NOT paste the key into this file or into a chat.
--   select vault.create_secret('<paste service role key here, in the SQL editor only>', 'mydata_sweep_service_key');
-- If your project uses the new non-JWT secret keys (sb_secret_...), deploy mydata-issue with --no-verify-jwt:
-- the function checks the service key itself.

select cron.schedule(
  'mydata-sweep',
  '* * * * *',
  $$
  select net.http_post(
    url := 'https://kvnpixezrebxuvgbznqr.supabase.co/functions/v1/mydata-issue',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'mydata_sweep_service_key')
    ),
    body := '{"sweep": true, "limit": 10}'::jsonb,
    timeout_milliseconds := 55000
  );
  $$
);

-- To stop it:  select cron.unschedule('mydata-sweep');
