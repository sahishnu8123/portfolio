alter table public.platform_connections
  add column external_id text check (external_id ~ '^[0-9]{1,10}$'),
  add column snapshot jsonb;
alter table public.sync_history
  add column records int not null default 0,
  add column trigger text not null default 'manual' check (trigger in ('manual','scheduled'));
alter table public.progress_records
  add constraint progress_one_per_day unique (user_id, platform, metric, recorded_on);

-- Only the server may write sync results.
revoke insert, update on public.platform_connections from authenticated;
grant insert (user_id, platform, username, profile_url, team_name, external_id, is_published),
  update (platform, username, profile_url, team_name, external_id, is_published)
  on public.platform_connections to authenticated;
revoke insert, update, delete on public.sync_history from authenticated;
-- Visitors cannot read error messages.
revoke select on public.platform_connections from anon;
grant select (user_id, platform, username, method, last_synced_at, is_published, profile_url, team_name, external_id, snapshot)
  on public.platform_connections to anon;

-- A different account must not keep the old account's data.
create function public.reset_sync() returns trigger language plpgsql set search_path = '' as $$
begin
  if (old.platform, old.username, old.external_id) is distinct from (new.platform, new.username, new.external_id) then
    new.snapshot := null; new.last_synced_at := null; new.last_attempted_at := null;
    new.error_message := null; new.method := 'manual';
  end if;
  return new;
end $$;
create trigger reset_sync before update on public.platform_connections
  for each row execute function public.reset_sync();
