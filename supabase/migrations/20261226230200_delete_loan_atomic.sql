-- Delete a loan and its repayments in one transaction.
--
-- Before this migration the frontend deleted repayments first, then the
-- loan, as two separate requests. If the loan delete then failed (for
-- example the caller was not the loan's creator, so RLS removed zero rows),
-- the repayments were already gone and the loan was left behind with its
-- repayment history destroyed.
--
-- This RPC mirrors the existing RLS rules exactly: only the member who
-- recorded the loan (created_by) and who is still in the household can
-- delete it. The loan row is locked before anything is removed, and both
-- deletes commit or roll back together. The suspended-account write
-- triggers on both tables still fire for the deletes.
--
-- Returns true when the loan was deleted, false when no deletable loan
-- matched (missing, another household, or not the creator) so the frontend
-- can show its existing "only the person who recorded this loan" message.
-- The frontend falls back to the old two-step path only when this function
-- does not exist yet, so it is safe to ship before applying this migration.
--
-- Additive and idempotent.

create or replace function public.delete_loan_atomic(
  p_loan_id uuid,
  p_household_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_loan uuid;
begin
  if v_uid is null then
    raise exception 'Please sign in again.' using errcode = '42501';
  end if;
  if p_loan_id is null or p_household_id is null then
    return false;
  end if;

  select l.id into v_loan
    from public.household_loans l
    where l.id = p_loan_id
      and l.household_id = p_household_id
      and l.created_by = v_uid
      and public.is_household_member(p_household_id)
    for update;
  if not found then
    return false;
  end if;

  delete from public.household_loan_repayments
    where loan_id = p_loan_id and household_id = p_household_id;
  delete from public.household_loans
    where id = p_loan_id and household_id = p_household_id;
  return true;
end;
$$;

revoke all on function public.delete_loan_atomic(uuid, uuid) from public, anon;
grant execute on function public.delete_loan_atomic(uuid, uuid) to authenticated;
