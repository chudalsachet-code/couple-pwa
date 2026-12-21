-- Restores the previous behaviour (every entry type parsed and compared; blank times raise an error).
create or replace function public.prevent_shift_overlap()
returns trigger
language plpgsql
set search_path to ''
as $function$
declare
    v_start timestamp;
    v_end timestamp;
    v_conflict_person text;
begin
    if new.owner_id is null then raise exception 'A shift owner is required.'; end if;
    if new.household_id is null then raise exception 'A household is required.'; end if;
    v_start := new.shift_date::date + public.parse_shift_time(new.start_time);
    v_end   := new.shift_date::date + public.parse_shift_time(new.end_time);
    if v_end < v_start then v_end := v_end + interval '1 day'; end if;
    if v_end = v_start then raise exception 'Start and end times cannot be identical.'; end if;
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.owner_id::text, 0));
    select s.person into v_conflict_person
    from public.shifts s
    cross join lateral (
        select s.shift_date::date + public.parse_shift_time(s.start_time) as other_start,
               s.shift_date::date + public.parse_shift_time(s.end_time) as raw_other_end
    ) t
    where s.owner_id = new.owner_id and s.id is distinct from new.id
      and t.other_start < v_end
      and (case when t.raw_other_end < t.other_start then t.raw_other_end + interval '1 day' else t.raw_other_end end) > v_start
    limit 1;
    if found then
        raise exception 'Overlap detected: this shift conflicts with another shift belonging to %.', v_conflict_person;
    end if;
    return new;
end;
$function$;
