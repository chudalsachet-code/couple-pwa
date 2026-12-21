-- Evaluate auth.uid() once per statement instead of once per row (Supabase advisor auth_rls_initplan).
alter policy "Users manage own push subscriptions" on public.push_subscriptions
  using (user_id = (select auth.uid()) and public.is_household_member(household_id))
  with check (user_id = (select auth.uid()) and public.is_household_member(household_id));

alter policy account_request_read_own_or_admin on public.account_signup_requests
  using (user_id = (select auth.uid()) or public.is_account_approver());

-- households: two overlapping SELECT policies. Keep one that covers both cases.
alter policy "household creators and members can view household" on public.households
  using (created_by = (select auth.uid()) or public.is_household_member(id));
drop policy if exists "household members can view household" on public.households;

-- household_members: "own membership" is a strict subset of "members can view household membership".
drop policy if exists "users can view their own membership" on public.household_members;
