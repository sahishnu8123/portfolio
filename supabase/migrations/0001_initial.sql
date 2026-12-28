create table public.profiles (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  full_name text not null check (char_length(full_name) between 2 and 80),
  title text not null check (char_length(title) between 2 and 100),
  education text not null check (char_length(education) between 2 and 200),
  about text not null check (char_length(about) between 20 and 600),
  photo_path text check (photo_path = user_id::text || '/portrait.jpg'),
  is_published boolean not null default false
);
create table public.social_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null check (kind in ('github','linkedin','other')),
  url text not null check (url ~ '^https://' and char_length(url) <= 500),
  position int not null default 0,
  is_published boolean not null default true
);
create table public.platform_connections (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  platform text not null check (platform in ('github','tryhackme','hackthebox','portswigger','ctftime')),
  username text not null check (char_length(username) between 1 and 40),
  method text not null default 'manual' check (method in ('manual','public_api')),
  last_synced_at timestamptz,
  is_published boolean not null default false,
  primary key (user_id, platform)
);
create table public.progress_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  platform text,
  metric text not null,
  value numeric not null check (value >= 0),
  recorded_on date not null default current_date,
  is_published boolean not null default false
);
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  summary text not null default '',
  position int not null default 0,
  is_published boolean not null default false
);
create table public.skills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  level int not null check (level between 0 and 100),
  is_published boolean not null default false
);

-- Owners manage their own rows. Others read only published rows of published profiles.
do $$
declare t text;
begin
  foreach t in array array['profiles','social_links','platform_connections','progress_records','projects','skills'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('create policy owner_all on public.%I for all to authenticated
      using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    if t = 'profiles' then
      create policy public_read on public.profiles for select to anon, authenticated using (is_published);
    else
      execute format('create policy public_read on public.%I for select to anon, authenticated using (
        is_published and exists (select 1 from public.profiles p where p.user_id = %I.user_id and p.is_published))', t, t);
    end if;
  end loop;
end $$;

-- Saves profile and links in one transaction. Runs with the caller's permissions.
create function public.save_profile(p_name text, p_title text, p_education text, p_about text, p_photo text, p_links jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  insert into public.profiles (user_id, full_name, title, education, about, photo_path)
  values (auth.uid(), p_name, p_title, p_education, p_about, p_photo)
  on conflict (user_id) do update set full_name = excluded.full_name, title = excluded.title,
    education = excluded.education, about = excluded.about, photo_path = excluded.photo_path;
  delete from public.social_links where user_id = auth.uid();
  insert into public.social_links (kind, url, position)
  select item->>'kind', item->>'url', n from jsonb_array_elements(p_links) with ordinality as x(item, n);
end $$;
revoke execute on function public.save_profile from public, anon;
grant execute on function public.save_profile to authenticated;

-- Server-only token storage. Holds ciphertext; never add this schema to the Data API.
create schema private;
revoke all on schema private from public, anon, authenticated;
create table private.integration_tokens (
  user_id uuid not null references auth.users on delete cascade,
  platform text not null,
  ciphertext bytea not null,
  iv bytea not null,
  expires_at timestamptz,
  primary key (user_id, platform)
);
alter table private.integration_tokens enable row level security;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('portraits', 'portraits', false, 2097152, array['image/jpeg']);
create policy portrait_owner on storage.objects for all to authenticated
  using (bucket_id = 'portraits' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'portraits' and name = (select auth.uid())::text || '/portrait.jpg');
create policy portrait_public_read on storage.objects for select to anon, authenticated
  using (bucket_id = 'portraits' and exists (select 1 from public.profiles p
    where p.is_published and p.photo_path = storage.objects.name));
