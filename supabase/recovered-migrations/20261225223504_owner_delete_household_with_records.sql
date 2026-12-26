-- Recovered verbatim from supabase_migrations.schema_migrations on 2026-12-26.
-- Archive/provenance copy only. This directory is NOT an active Supabase migrations directory.
-- Do not replay this file against production.

-- Lets the app owner delete a household that already holds expenses, shifts,
-- shopping items, history or settings. Foreign keys and RLS are unchanged.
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
  -- These references have no ON DELETE CASCADE, so clear them first. Every other
  -- household table cascades. The row lock above blocks new inserts meanwhile.
  -- Repayments go before loans so the recovery trigger sees a consistent loan.
  delete from public.household_loan_repayments where household_id=p_household;
  delete from public.household_loans where household_id=p_household;
  delete from public.household_expenses where household_id=p_household;
  delete from public.shift_history where household_id=p_household;
  delete from public.shifts where household_id=p_household;
  delete from public.shopping_items where household_id=p_household;
  delete from public.app_settings where household_id=p_household;
  delete from public.households where id=p_household;
  return jsonb_build_object('deleted',true);
end;
$$;
revoke all on function public.owner_delete_household(uuid,text) from public, anon;
grant execute on function public.owner_delete_household(uuid,text) to authenticated;
