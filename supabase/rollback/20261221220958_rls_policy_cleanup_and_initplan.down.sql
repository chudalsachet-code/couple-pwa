create policy "household members can view household" on public.households for select to authenticated
  using (public.is_household_member(id));
create policy "users can view their own membership" on public.household_members for select to authenticated
  using (user_id = auth.uid());
alter policy "household creators and members can view household" on public.households
  using ((created_by = auth.uid()) or exists (select 1 from public.household_members hm where hm.household_id = households.id and hm.user_id = auth.uid()));
alter policy account_request_read_own_or_admin on public.account_signup_requests
  using ((user_id = auth.uid()) or public.is_account_approver());
alter policy "Users manage own push subscriptions" on public.push_subscriptions
  using ((user_id = auth.uid()) and public.is_household_member(household_id))
  with check ((user_id = auth.uid()) and public.is_household_member(household_id));
