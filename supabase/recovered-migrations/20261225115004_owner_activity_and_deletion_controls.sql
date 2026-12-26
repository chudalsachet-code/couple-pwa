-- Recovered verbatim from supabase_migrations.schema_migrations on 2026-12-26.
-- Archive/provenance copy only. This directory is NOT an active Supabase migrations directory.
-- Do not replay this file against production.

-- Owner-only application activity ledger and destructive admin safeguards.
-- Log metadata only: never copy expense amounts, chat bodies, passwords, tokens or row JSON.
create table if not exists public.app_activity_log (
  id bigint generated always as identity primary key,
  actor_user_id uuid,
  target_user_id uuid,
  household_id uuid,
  entity text not null,
  action text not null check (action in ('created','updated','deleted','account_deleted','household_deleted')),
  record_id text,
  created_at timestamptz not null default now()
);
create index if not exists app_activity_log_created_idx on public.app_activity_log(created_at desc);
create index if not exists app_activity_log_household_created_idx on public.app_activity_log(household_id, created_at desc);
alter table public.app_activity_log enable row level security;
drop policy if exists app_activity_log_owner_read on public.app_activity_log;
create policy app_activity_log_owner_read on public.app_activity_log
  for select to authenticated using (public.is_account_approver());
revoke all on public.app_activity_log from public, anon, authenticated;
grant select on public.app_activity_log to authenticated;
grant all on public.app_activity_log to service_role;

create or replace function public.capture_app_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row jsonb;
  v_household uuid;
  v_target uuid;
  v_id text;
  v_action text;
begin
  if tg_op = 'DELETE' then v_row := to_jsonb(old); else v_row := to_jsonb(new); end if;
  begin v_household := nullif(v_row->>'household_id','')::uuid; exception when others then v_household := null; end;
  if v_household is null and tg_table_name = 'households' then begin v_household := nullif(v_row->>'id','')::uuid; exception when others then v_household := null; end; end if;
  begin v_target := nullif(coalesce(v_row->>'user_id', v_row->>'owner_id', v_row->>'created_by', v_row->>'sender_id', v_row->>'recipient_id'),'')::uuid; exception when others then v_target := null; end;
  v_id := coalesce(v_row->>'id', v_row->>'user_id', v_row->>'uuid');
  v_action := case tg_op when 'INSERT' then 'created' when 'UPDATE' then 'updated' else 'deleted' end;
  insert into public.app_activity_log(actor_user_id, target_user_id, household_id, entity, action, record_id)
  values ((select auth.uid()), v_target, v_household, tg_table_name, v_action, v_id);
  if tg_op = 'DELETE' then return old; else return new; end if;
end;
$$;
revoke all on function public.capture_app_activity() from public, anon, authenticated;

-- Attach only where the table exists. This keeps the migration compatible with optional modules.
do $$
declare t text;
begin
  foreach t in array array[
    'households','household_members','shifts','household_expenses','recurring_expenses',
    'shopping_items','reminders','calendar_events','events','household_chat_messages',
    'household_chat_threads','household_expense_categories','household_notes',
    'household_invites','account_signup_requests','shift_history','app_errors','app_feedback','app_announcements','account_approvers','member_profiles','push_subscriptions','household_chat_push_deliveries','reminder_push_deliveries'
  ] loop
    if to_regclass(format('public.%I', t)) is not null then
      execute format('drop trigger if exists app_activity_capture on public.%I', t);
      execute format('create trigger app_activity_capture after insert or update or delete on public.%I for each row execute function public.capture_app_activity()', t);
    end if;
  end loop;
end $$;

create or replace function public.owner_activity_log(p_limit integer default 250, p_before timestamptz default null)
returns table(id bigint, actor_user_id uuid, target_user_id uuid, household_id uuid, entity text, action text, record_id text, created_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(public.is_account_approver(), false) is not true then raise exception 'App owner access required.' using errcode='42501'; end if;
  return query
    select l.id,l.actor_user_id,l.target_user_id,l.household_id,l.entity,l.action,l.record_id,l.created_at
    from public.app_activity_log l
    where p_before is null or l.created_at < p_before
    order by l.created_at desc
    limit greatest(1, least(coalesce(p_limit,250),500));
end;
$$;
revoke all on function public.owner_activity_log(integer,timestamptz) from public, anon;
grant execute on function public.owner_activity_log(integer,timestamptz) to authenticated;

create or replace function public.owner_delete_household(p_household uuid, p_confirm_name text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_name text;
begin
  if coalesce(public.is_account_approver(), false) is not true then raise exception 'App owner access required.' using errcode='42501'; end if;
  if p_household is null then raise exception 'Choose a household.'; end if;
  select h.name into v_name from public.households h where h.id=p_household for update;
  if not found then raise exception 'Household not found.'; end if;
  if btrim(coalesce(p_confirm_name,'')) <> btrim(v_name) then
    raise exception 'The household name confirmation does not match.';
  end if;
  insert into public.app_activity_log(actor_user_id,household_id,entity,action,record_id)
  values ((select auth.uid()),p_household,'households','household_deleted',p_household::text);
  delete from public.households where id=p_household;
  return jsonb_build_object('deleted',true);
end;
$$;
revoke all on function public.owner_delete_household(uuid,text) from public, anon;
grant execute on function public.owner_delete_household(uuid,text) to authenticated;
