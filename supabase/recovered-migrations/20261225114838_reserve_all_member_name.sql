-- Recovered verbatim from supabase_migrations.schema_migrations on 2026-12-26.
-- Archive/provenance copy only. This directory is NOT an active Supabase migrations directory.
-- Do not replay this file against production.

-- The app now uses 'All' for the whole household, so nobody may be named that.
create or replace function private.rename_me(p_name text) returns void language plpgsql security definer set search_path='' as $$
declare v uuid := private.require_user(); h uuid; old text; n text := btrim(coalesce(p_name,''));
begin
  if char_length(n) < 1 or char_length(n) > 40 or n ~ '[|<>]' then raise exception 'Use a name of 1 to 40 characters, without | < >'; end if;
  if lower(n) in ('all','both','everyone','member') then raise exception 'Please choose a different name'; end if;
  select household_id, btrim(coalesce(display_name,'')) into h, old from public.household_members where user_id=v order by created_at limit 1;
  if h is null then raise exception 'No household found'; end if;
  perform 1 from public.households x where x.id=h for update;
  if exists (select 1 from public.household_members m where m.household_id=h and m.user_id<>v and lower(btrim(coalesce(m.display_name,'')))=lower(n)) then
    raise exception 'Someone in your household already uses that name';
  end if;
  update public.household_members set display_name=n where user_id=v and household_id=h;
  update public.shifts set person=n where household_id=h and owner_id=v;
  if old <> '' and not exists (select 1 from public.household_members m where m.household_id=h and m.user_id<>v and lower(btrim(coalesce(m.display_name,'')))=lower(old)) then
    update public.household_expenses set paid_by=n where household_id=h and paid_by=old;
    update public.reminders set for_person=n where household_id=h and for_person=old;
    update public.app_settings s set value = coalesce((select jsonb_object_agg(
        case when lower(coalesce(e.value->>'person',''))=lower(old) then lower(n) || substr(e.key, strpos(e.key,'|')) else e.key end,
        case when lower(coalesce(e.value->>'person',''))=lower(old) then jsonb_set(e.value,'{person}',to_jsonb(n)) else e.value end) from jsonb_each(s.value) e),'{}'::jsonb), updated_at=now()
      where s.household_id=h and s.key='pay_schedules' and jsonb_typeof(s.value)='object';
    update public.app_settings s set value = coalesce((select jsonb_agg(case when lower(coalesce(e->>'person',''))=lower(old) then jsonb_set(e,'{person}',to_jsonb(n)) else e end) from jsonb_array_elements(s.value) e),'[]'::jsonb), updated_at=now()
      where s.household_id=h and s.key='ai_reminders' and jsonb_typeof(s.value)='array';
  end if;
  update auth.users set raw_user_meta_data = coalesce(raw_user_meta_data,'{}'::jsonb) || jsonb_build_object('name',n,'display_name',n) where id=v;
end $$;
