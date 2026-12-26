-- BEST-EFFORT ROLLBACK for 20261225223504_owner_delete_household_with_records.sql
-- Written 2026-12-26; NOT tested against production.
-- Restores the previous owner_delete_household from
-- 20261225115004_owner_activity_and_deletion_controls.sql, which deletes
-- only the household row — so deleting a household that still has expenses,
-- shifts etc. will fail on foreign keys again. That failure is the old
-- behaviour being restored. Households already deleted stay deleted.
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
