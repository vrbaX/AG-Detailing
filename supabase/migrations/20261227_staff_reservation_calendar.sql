-- Workshop diary: share appointment times, never the underlying customer/guest rows.
begin;

-- Keep the elevated reader outside the Data API's exposed public schema.
create schema if not exists ag_calendar_private;
revoke all on schema ag_calendar_private from public, anon, authenticated;
grant usage on schema ag_calendar_private to authenticated;

create or replace function ag_calendar_private.reservation_slots(p_from date, p_until date)
returns table (start_at timestamptz, estimated_end_at timestamptz, status text, service_name text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or coalesce(public.current_user_role(), '') not in ('employee', 'admin') then
    raise exception using errcode = '42501', message = 'Staff access required';
  end if;
  if p_from is null or p_until is null or not isfinite(p_from) or not isfinite(p_until)
     or p_until <= p_from or p_until - p_from > 42 then
    raise exception using errcode = '22023', message = 'Choose a calendar range of 1 to 42 days';
  end if;

  return query
    select b.start_at, b.estimated_end_at, b.status, s.name
    from public.bookings as b
    join public.service_catalog as s on s.id = b.service_id
    where b.start_at < (p_until::timestamp at time zone 'Europe/Prague')
      and b.estimated_end_at > (p_from::timestamp at time zone 'Europe/Prague')
    order by b.start_at, b.estimated_end_at, b.id;
end;
$$;

-- An invoker endpoint delegates to the single, role-checked read projection.
create or replace function public.staff_reservation_calendar(p_from date, p_until date)
returns table (start_at timestamptz, estimated_end_at timestamptz, status text, service_name text)
language sql stable security invoker set search_path = '' as $$
  select s.start_at, s.estimated_end_at, s.status, s.service_name
  from ag_calendar_private.reservation_slots(p_from, p_until) as s;
$$;

revoke all on function ag_calendar_private.reservation_slots(date,date) from public, anon, authenticated;
revoke all on function public.staff_reservation_calendar(date,date) from public, anon, authenticated;
grant execute on function ag_calendar_private.reservation_slots(date,date) to authenticated;
grant execute on function public.staff_reservation_calendar(date,date) to authenticated;

notify pgrst, 'reload schema';
commit;
