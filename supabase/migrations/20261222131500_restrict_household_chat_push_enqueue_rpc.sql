-- The enqueue routine is trigger-only. Do not expose its SECURITY DEFINER
-- entry point through the Data API to signed-in clients.
revoke all on function public.enqueue_household_chat_push_deliveries() from public, anon, authenticated;
grant execute on function public.enqueue_household_chat_push_deliveries() to service_role;
