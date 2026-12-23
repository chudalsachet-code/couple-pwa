-- Secure, one-use household invitations for an already isolated household.
-- Invite codes are only returned once; only SHA-256 hashes are stored.

create table if not exists public.household_invites (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  code_hash text not null unique,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '7 days'),
  max_uses integer not null default 1 check (max_uses between 1 and 5),
  use_count integer not null default 0 check (use_count >= 0),
  revoked_at timestamptz
);
create index if not exists household_invites_household_id_idx on public.household_invites(household_id);
create index if not exists household_invites_created_by_idx on public.household_invites(created_by);
alter table public.household_invites enable row level security;
revoke all on table public.household_invites from public, anon, authenticated;

create or replace function private.create_household_invite()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_household_id uuid;
  v_role text;
  v_code text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;
  select hm.household_id, lower(coalesce(hm.role,'')) into v_household_id, v_role
  from public.household_members hm where hm.user_id=v_user_id order by hm.created_at limit 1;
  if v_household_id is null or v_role <> 'admin' then raise exception 'Only a household admin can create an invite'; end if;
  insert into public.household_invites(household_id,code_hash,created_by)
  values(v_household_id,encode(extensions.digest(v_code,'sha256'),'hex'),v_user_id);
  return v_code;
end;
$$;
revoke all on function private.create_household_invite() from public, anon;
grant execute on function private.create_household_invite() to authenticated;

create or replace function public.create_household_invite()
returns text
language sql
security invoker
set search_path = ''
as $$ select private.create_household_invite(); $$;
revoke all on function public.create_household_invite() from public, anon;
grant execute on function public.create_household_invite() to authenticated;

-- Replace the signup trigger: ordinary registrations remain pending for admin approval;
-- a valid invite code joins the invited household directly after email verification.
create or replace function private.create_account_signup_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text := trim(coalesce(new.raw_user_meta_data->>'household_invite_code',''));
  v_display_name text := left(trim(coalesce(new.raw_user_meta_data->>'name','Member')),40);
  v_invite public.household_invites%rowtype;
begin
  if v_code <> '' then
    select * into v_invite
    from public.household_invites hi
    where hi.code_hash=encode(extensions.digest(v_code,'sha256'),'hex')
      and hi.revoked_at is null and hi.expires_at > now() and hi.use_count < hi.max_uses
    for update;
    if not found then raise exception 'This household invite is invalid, expired, or already used'; end if;
    insert into public.household_members(household_id,user_id,role,display_name,created_at)
    values(v_invite.household_id,new.id,'member',coalesce(nullif(v_display_name,''),'Member'),now());
    update public.household_invites set use_count=use_count+1 where id=v_invite.id;
    -- Do not retain the bearer invite secret in editable Auth user metadata.
    update auth.users set raw_user_meta_data=coalesce(raw_user_meta_data,'{}'::jsonb)-'household_invite_code' where id=new.id;
    return new;
  end if;
  insert into public.account_signup_requests(user_id,email,display_name,household_name)
  values(new.id,coalesce(new.email,''),coalesce(nullif(v_display_name,''),'Member'),coalesce(new.raw_user_meta_data->>'household_name','My household'))
  on conflict(user_id) do nothing;
  return new;
end;
$$;
revoke all on function private.create_account_signup_request() from public, anon, authenticated;
drop trigger if exists on_auth_user_created_signup_request on auth.users;
create trigger on_auth_user_created_signup_request after insert on auth.users
for each row execute function private.create_account_signup_request();
