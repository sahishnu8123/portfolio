-- =========================================
-- 0003: CONTACT FEATURES
-- =========================================

-- Public email and request-number visibility.
alter table public.profiles
  add column if not exists contact_email text,
  add column if not exists request_enabled boolean not null default false;

alter table public.profiles
  add constraint profiles_contact_email_format
  check (
    contact_email is null
    or (
      char_length(contact_email) between 5 and 254
      and contact_email ~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$'
    )
  );

-- =========================================
-- PRIVATE MOBILE NUMBER STORAGE
-- =========================================

create table public.contact_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  mobile_number text,
  updated_at timestamptz not null default now()
);

alter table public.contact_settings enable row level security;

revoke all on public.contact_settings from anon, authenticated;
grant select, insert, update, delete
  on public.contact_settings to authenticated;

create policy contact_settings_owner
on public.contact_settings
for all
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

-- =========================================
-- VISITOR NUMBER REQUESTS
-- =========================================

create table public.contact_requests (
  id uuid primary key default gen_random_uuid(),

  owner_id uuid not null references auth.users(id) on delete cascade,

  visitor_name text not null
    check (char_length(visitor_name) between 2 and 100),

  visitor_email text not null
    check (
      char_length(visitor_email) between 5 and 254
      and visitor_email ~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$'
    ),

  status text not null default 'pending'
    check (status in ('pending', 'approved', 'declined')),

  created_at timestamptz not null default now()
);

alter table public.contact_requests enable row level security;

revoke all on public.contact_requests from anon, authenticated;

grant insert on public.contact_requests to anon, authenticated;
grant select, update, delete on public.contact_requests to authenticated;

-- Visitors can submit requests only for published profiles
-- that have enabled number requests.
create policy visitor_submit_contact_request
on public.contact_requests
for insert
to anon, authenticated
with check (
  exists (
    select 1
    from public.profiles p
    where p.user_id = owner_id
      and p.is_published = true
      and p.request_enabled = true
  )
);

-- Only the profile owner can view their requests.
create policy owner_view_contact_requests
on public.contact_requests
for select
to authenticated
using (auth.uid() = owner_id);

create policy owner_update_contact_requests
on public.contact_requests
for update
to authenticated
using (auth.uid() = owner_id)
with check (auth.uid() = owner_id);

create policy owner_delete_contact_requests
on public.contact_requests
for delete
to authenticated
using (auth.uid() = owner_id);
