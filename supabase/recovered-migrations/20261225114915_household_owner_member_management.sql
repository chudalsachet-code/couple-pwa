-- Recovered verbatim from supabase_migrations.schema_migrations on 2026-12-26.
-- Archive/provenance copy only. This directory is NOT an active Supabase migrations directory.
-- Do not replay this file against production.

-- Household owner controls are deliberately separate from app-wide account_approvers.
-- A household admin can transfer household ownership or remove a member from that household,
-- but can never delete the member's auth.users account or affect their other household data.

create table if not exists public.household_audit_log (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  actor_user_id uuid,
  target_user_id uuid,
  action text not null check (action in ('member_removed','admin_transferred')),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists household_audit_log_household_created_idx
  on public.household_audit_log (household_id, created_at desc);
alter table public.household_audit_log enable row level security;
drop policy if exists household_audit_log_read_member on public.household_audit_log;
create policy household_audit_log_read_member on public.household_audit_log
  for select to authenticated using (public.is_household_member(household_id));
revoke all on public.household_audit_log from public, anon, authenticated;
grant select on public.household_audit_log to authenticated;

create or replace function public.is_current_household_admin()
returns boolean language sql stable security invoker set search_path=''
as $$
  select exists (
    select 1 from public.household_members hm
    where hm.user_id = (select auth.uid()) and hm.role = 'admin'
  );
$$;
revoke all on function public.is_current_household_admin() from public, anon;
grant execute on function public.is_current_household_admin() to authenticated;

create or replace function public.household_remove_member(p_target_user uuid, p_confirm_name text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare
  v_actor uuid := auth.uid();
  v_household uuid;
  v_target_name text;
  v_target_role text;
  v_admin_count integer;
begin
  if v_actor is null then raise exception 'Sign in required.' using errcode='42501'; end if;
  select hm.household_id into v_household from public.household_members hm
    where hm.user_id=v_actor and hm.role='admin' limit 1;
  if v_household is null then raise exception 'Only this household admin can manage its members.' using errcode='42501'; end if;
  perform 1 from public.households h where h.id=v_household for update;
  -- Re-check after acquiring the household lock so a concurrent ownership transfer cannot
  -- leave a now-demoted actor with stale authorization.
  if not exists (select 1 from public.household_members hm
    where hm.household_id=v_household and hm.user_id=v_actor and hm.role='admin') then
    raise exception 'Household admin privileges changed. Refresh and try again.' using errcode='42501';
  end if;
  if p_target_user is null or p_target_user=v_actor then raise exception 'You cannot remove yourself. Transfer ownership first.'; end if;
  select hm.display_name,hm.role into v_target_name,v_target_role
    from public.household_members hm
    where hm.household_id=v_household and hm.user_id=p_target_user for update;
  if not found then raise exception 'That person is not a member of your household.'; end if;
  if lower(btrim(coalesce(p_confirm_name,''))) <> lower(btrim(coalesce(v_target_name,''))) then
    raise exception 'The confirmation name does not match the selected member.';
  end if;
  if v_target_role='admin' then
    select count(*) into v_admin_count from public.household_members
      where household_id=v_household and role='admin';
    if v_admin_count <= 1 then raise exception 'Transfer household ownership before removing the last admin.'; end if;
  end if;
  insert into public.household_audit_log(household_id,actor_user_id,target_user_id,action,details)
    values(v_household,v_actor,p_target_user,'member_removed',jsonb_build_object('display_name',v_target_name));
  delete from public.household_members where household_id=v_household and user_id=p_target_user;
  return jsonb_build_object('removed',true,'household_id',v_household);
end;
$$;

create or replace function public.household_transfer_admin(p_target_user uuid, p_confirm_name text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare
  v_actor uuid := auth.uid();
  v_household uuid;
  v_target_name text;
begin
  if v_actor is null then raise exception 'Sign in required.' using errcode='42501'; end if;
  select hm.household_id into v_household from public.household_members hm
    where hm.user_id=v_actor and hm.role='admin' limit 1;
  if v_household is null then raise exception 'Only this household admin can transfer ownership.' using errcode='42501'; end if;
  perform 1 from public.households h where h.id=v_household for update;
  if p_target_user is null or p_target_user=v_actor then raise exception 'Choose another household member.'; end if;
  select hm.display_name into v_target_name from public.household_members hm
    where hm.household_id=v_household and hm.user_id=p_target_user for update;
  if not found then raise exception 'The new admin must already belong to this household.'; end if;
  if lower(btrim(coalesce(p_confirm_name,''))) <> lower(btrim(coalesce(v_target_name,''))) then
    raise exception 'The confirmation name does not match the selected member.';
  end if;
  update public.household_members set role='member' where household_id=v_household and user_id=v_actor and role='admin';
  update public.household_members set role='admin' where household_id=v_household and user_id=p_target_user;
  insert into public.household_audit_log(household_id,actor_user_id,target_user_id,action,details)
    values(v_household,v_actor,p_target_user,'admin_transferred',jsonb_build_object('display_name',v_target_name));
  return jsonb_build_object('transferred',true,'household_id',v_household);
end;
$$;

revoke all on function public.household_remove_member(uuid,text) from public, anon;
revoke all on function public.household_transfer_admin(uuid,text) from public, anon;
grant execute on function public.household_remove_member(uuid,text) to authenticated;
grant execute on function public.household_transfer_admin(uuid,text) to authenticated;
