-- ============================================
-- 0005: SECURE CONTACT REQUEST SUBMISSION
-- ============================================

-- Remove the old direct insertion policy.
drop policy if exists visitor_submit_contact_request
on public.contact_requests;

-- Remove direct insertion permissions.
revoke insert
on public.contact_requests
from anon, authenticated;

-- Ensure the owner retains the required permissions.
grant select, update, delete
on public.contact_requests
to authenticated;

-- ============================================
-- SECURE SUBMISSION FUNCTION
-- ============================================

create or replace function public.submit_contact_request(
  p_owner_id uuid,
  p_visitor_name text,
  p_visitor_email text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_name text;
  clean_email text;
begin

  -- Normalize visitor input.
  clean_name := btrim(p_visitor_name);
  clean_email := lower(btrim(p_visitor_email));

  -- Validate name.
  if clean_name is null
     or char_length(clean_name) < 2
     or char_length(clean_name) > 100 then

    raise exception 'Enter a valid name.';
  end if;

  -- Validate email.
  if clean_email is null
     or char_length(clean_email) < 5
     or char_length(clean_email) > 254
     or clean_email !~*
       '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$' then

    raise exception 'Enter a valid email address.';
  end if;

  -- Check owner profile and request availability.
  if not exists (
    select 1
    from public.profiles p
    where p.user_id = p_owner_id
      and p.is_published = true
      and p.request_enabled = true
  ) then

    raise exception 'Number requests are currently unavailable.';
  end if;

  -- Prevent repeated submissions from the same email
  -- to the same owner within 15 minutes.
  if exists (
    select 1
    from public.contact_requests r
    where r.owner_id = p_owner_id
      and lower(r.visitor_email) = clean_email
      and r.created_at > now() - interval '15 minutes'
  ) then

    raise exception 'You have already submitted a recent request.';
  end if;

  -- Save request.
  insert into public.contact_requests (
    owner_id,
    visitor_name,
    visitor_email,
    status
  )
  values (
    p_owner_id,
    clean_name,
    clean_email,
    'pending'
  );

end;
$$;

-- ============================================
-- FUNCTION PERMISSIONS
-- ============================================

revoke all
on function public.submit_contact_request(uuid, text, text)
from public;

revoke all
on function public.submit_contact_request(uuid, text, text)
from anon, authenticated;

grant execute
on function public.submit_contact_request(uuid, text, text)
to anon, authenticated;

-- ============================================
-- ENSURE CONTACT SETTINGS ARE PRIVATE
-- ============================================

alter table public.contact_settings
enable row level security;

revoke all
on public.contact_settings
from anon, authenticated;

grant select, insert, update, delete
on public.contact_settings
to authenticated;

-- Recreate owner-only policy safely.
drop policy if exists contact_settings_owner
on public.contact_settings;

create policy contact_settings_owner
on public.contact_settings
for all
to authenticated
using (
  (select auth.uid()) = user_id
)
with check (
  (select auth.uid()) = user_id
);

-- ============================================
-- END OF MIGRATION
-- ============================================
