-- rls_auto_enable() is an event-trigger helper; it must not be callable over /rest/v1/rpc.
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
-- RLS policies call is_household_member() as the signed-in role, so keep it for authenticated only.
revoke execute on function public.is_household_member(uuid) from public, anon;
grant execute on function public.is_household_member(uuid) to authenticated;
