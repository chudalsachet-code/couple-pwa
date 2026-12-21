-- app_settings was keyed by "key" alone, so a second household saving e.g. pay_rates would collide with the first.
-- Key per household instead. Existing rows already all have a household_id.
alter table public.app_settings drop constraint app_settings_pkey;
alter table public.app_settings add primary key (household_id, key);
