create table public.achievements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  platform text not null check (platform in ('github','tryhackme','hackthebox','portswigger','ctftime','other')),
  name text not null check (char_length(name) between 1 and 150),
  category text not null check (category in ('Room','Machine','Web security lab','CTF challenge','CTF competition','Certification','Milestone')),
  completed_on date not null,
  difficulty text, topic text, description text check (char_length(description) <= 1000),
  source text not null default 'manual' check (source in ('manual','public_profile')),
  evidence_url text check (evidence_url ~ '^https://'),
  is_published boolean not null default false,
  check (source = 'manual' or evidence_url is not null)
);
alter table public.platform_connections
  add column profile_url text check (profile_url ~ '^https://'),
  add column team_name text,
  add column last_attempted_at timestamptz,
  add column error_message text;
create table public.sync_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  platform text not null, succeeded boolean not null, message text,
  attempted_at timestamptz not null default now()
);
alter table public.achievements enable row level security;
alter table public.sync_history enable row level security;
revoke all on public.achievements, public.sync_history from anon, authenticated;
grant select on public.achievements to anon;
grant select, insert, update, delete on public.achievements, public.sync_history to authenticated;
grant all on public.achievements, public.sync_history to service_role;
create policy owner_all on public.achievements for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy owner_all on public.sync_history for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy public_read on public.achievements for select to anon, authenticated using (
  is_published and exists (select 1 from public.profiles p where p.user_id = achievements.user_id and p.is_published));

alter table public.profiles add column resume_path text check (resume_path = user_id::text || '/resume.pdf');
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('resumes', 'resumes', false, 5242880, array['application/pdf']);
create policy resume_owner on storage.objects for all to authenticated
  using (bucket_id = 'resumes' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'resumes' and name = (select auth.uid())::text || '/resume.pdf');
create policy resume_public_read on storage.objects for select to anon, authenticated
  using (bucket_id = 'resumes' and exists (select 1 from public.profiles p
    where p.is_published and p.resume_path = storage.objects.name));
