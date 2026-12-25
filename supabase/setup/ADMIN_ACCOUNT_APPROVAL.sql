-- Historical bootstrap only. The timestamped migrations supersede this script.
-- Refuse to rerun after function hardening or secure household invitations: this older
-- script would restore a legacy SECURITY DEFINER approver RPC and replace the invite-aware
-- auth signup trigger.
DO $guard$
BEGIN
  IF to_regprocedure('private.is_account_approver()') IS NOT NULL
     OR to_regclass('public.household_invites') IS NOT NULL THEN
    RAISE EXCEPTION 'This bootstrap script is superseded. Use the timestamped migrations; do not rerun it.';
  END IF;
END;
$guard$;

-- Admin approval for new independent household accounts.
-- Existing accounts are unaffected. Admins present when this migration runs are the global approvers.

alter table public.households add column if not exists created_by uuid references auth.users(id) on delete set null;

create table if not exists public.account_signup_requests (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  display_name text not null default 'Member',
  household_name text not null default 'My household',
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create index if not exists account_signup_requests_status_created_at_idx on public.account_signup_requests(status,created_at);

-- Snapshot the admins who already exist when this migration is installed.
-- Newly approved household owners are NOT automatically global account approvers.
create table if not exists public.account_approvers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  added_at timestamptz not null default now()
);
insert into public.account_approvers(user_id)
select distinct hm.user_id from public.household_members hm where lower(hm.role)='admin'
on conflict(user_id) do nothing;
revoke all on public.account_approvers from public,anon,authenticated;

create or replace function public.is_account_approver() returns boolean
language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.account_approvers aa where aa.user_id=auth.uid()); $$;
revoke all on function public.is_account_approver() from public,anon;
grant execute on function public.is_account_approver() to authenticated;
alter table public.account_signup_requests enable row level security;

-- Remove the earlier self-service household creation route so pending signups
-- cannot bypass approval by calling the Supabase REST API directly.
drop policy if exists "users create their own household" on public.households;
drop policy if exists "household creators can add themselves as admin" on public.household_members;
revoke insert on public.households from authenticated;
revoke insert on public.household_members from authenticated;

grant select on public.account_signup_requests to authenticated;
grant update(status,reviewed_at) on public.account_signup_requests to authenticated;

drop policy if exists account_request_read_own_or_admin on public.account_signup_requests;
create policy account_request_read_own_or_admin on public.account_signup_requests for select to authenticated
using (user_id=auth.uid() or public.is_account_approver());
drop policy if exists account_request_admin_review on public.account_signup_requests;
create policy account_request_admin_review on public.account_signup_requests for update to authenticated
using (public.is_account_approver())
with check (public.is_account_approver());

create or replace function public.create_account_signup_request() returns trigger
language plpgsql security definer set search_path=public,auth as $$
begin
  insert into public.account_signup_requests(user_id,email,display_name,household_name)
  values(new.id,coalesce(new.email,''),coalesce(new.raw_user_meta_data->>'name','Member'),coalesce(new.raw_user_meta_data->>'household_name','My household'))
  on conflict(user_id) do nothing;
  return new;
end; $$;
drop trigger if exists on_auth_user_created_signup_request on auth.users;
create trigger on_auth_user_created_signup_request after insert on auth.users
for each row execute function public.create_account_signup_request();

create or replace function public.provision_approved_household() returns trigger
language plpgsql security definer set search_path=public,auth as $$
declare new_household_id uuid;
begin
  if old.status='pending' and new.status='approved' then
    insert into public.households(name,created_by) values(new.household_name,new.user_id) returning id into new_household_id;
    insert into public.household_members(household_id,user_id,role,created_at) values(new_household_id,new.user_id,'admin',now());
    new.reviewed_at=now();
  elsif old.status='pending' and new.status='rejected' then
    new.reviewed_at=now();
  end if;
  return new;
end; $$;
drop trigger if exists provision_approved_household_after_review on public.account_signup_requests;
create trigger provision_approved_household_after_review before update of status on public.account_signup_requests
for each row execute function public.provision_approved_household();

revoke all on function public.create_account_signup_request() from public,anon,authenticated;
revoke all on function public.provision_approved_household() from public,anon,authenticated;
