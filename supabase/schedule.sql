-- Run once in the SQL Editor after deploying. Replace both placeholders first.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select vault.create_secret('https://YOUR-REF.supabase.co/functions/v1/sync', 'sync_url');
select vault.create_secret('YOUR-SYNC-SECRET', 'sync_secret');

select cron.schedule(name, expression, format($job$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'sync_url'),
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-sync-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'sync_secret')),
    body := '{"platform":"%s"}'::jsonb,
    timeout_milliseconds := 60000)
$job$, platform))
from (values ('sync-github', '0 */6 * * *', 'github'), ('sync-ctftime', '30 */12 * * *', 'ctftime')) as j(name, expression, platform);
