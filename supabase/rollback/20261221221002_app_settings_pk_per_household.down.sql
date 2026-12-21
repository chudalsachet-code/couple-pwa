-- Only valid while no two households share a setting key.
alter table public.app_settings drop constraint app_settings_pkey;
alter table public.app_settings add primary key (key);
