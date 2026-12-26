-- Guests submit a request through a write-only RPC. Existing account bookings
-- retain both foreign keys. Guest contact details follow the booking's staff RLS.
begin;

alter table public.bookings
  add column if not exists guest_name text,
  add column if not exists guest_phone text,
  add column if not exists guest_email text,
  add column if not exists guest_vehicle text,
  alter column customer_id drop not null,
  alter column vehicle_id drop not null;

alter table public.bookings drop constraint if exists bookings_contact_source;
alter table public.bookings add constraint bookings_contact_source check (
  (customer_id is not null and vehicle_id is not null
    and guest_name is null and guest_phone is null and guest_email is null and guest_vehicle is null)
  or
  (customer_id is null and vehicle_id is null and guest_name is not null and guest_phone is not null)
);

revoke all on public.bookings, public.job_updates from anon;

create or replace function public.request_guest_booking(
  p_service text,
  p_local_start timestamp without time zone,
  p_name text,
  p_phone text,
  p_email text default null,
  p_vehicle text default null,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_start timestamptz := p_local_start at time zone 'Europe/Prague';
  v_end timestamptz;
  v_blocked_until timestamptz;
  v_service public.service_catalog%rowtype;
  v_phone text := regexp_replace(p_phone, '[[:space:]()-]', '', 'g');
  v_booking_id uuid;
begin
  if p_name is null or length(btrim(p_name)) not between 1 and 100 or p_name ~ '[[:cntrl:]]'
     or v_phone is null or v_phone !~ '^[+]?[0-9]{9,15}$' or length(p_phone) > 30
     or length(p_vehicle) > 100 or length(p_note) > 1200
     or length(p_email) > 254 or p_email !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' then
    raise exception 'Invalid guest details';
  end if;
  if v_start is null or not isfinite(v_start) or v_start <= now()
     or (v_start at time zone 'Europe/Prague') <> p_local_start then
    raise exception 'Choose a future start time';
  end if;

  select * into v_service from public.service_catalog
  where active and name = p_service order by sort_order, id limit 1;
  if not found then raise exception 'Service is unavailable'; end if;

  v_end := v_start + make_interval(mins => v_service.estimated_minutes);
  v_blocked_until := v_end + make_interval(mins => v_service.buffer_minutes);

  -- Serialize with request_booking and admin_reschedule_booking.
  perform pg_advisory_xact_lock(hashtext('vrb-detailing-booking-calendar'));
  if exists (
    select 1 from public.bookings
    where status in ('pending','confirmed','in_progress')
      and start_at < v_blocked_until and blocked_until > v_start
  ) then raise exception 'This time is no longer available'; end if;

  insert into public.bookings (
    guest_name, guest_phone, guest_email, guest_vehicle,
    service_id, start_at, estimated_end_at, blocked_until, customer_note
  ) values (
    btrim(p_name), v_phone, nullif(btrim(p_email), ''), nullif(btrim(p_vehicle), ''),
    v_service.id, v_start, v_end, v_blocked_until, nullif(btrim(p_note), '')
  ) returning id into v_booking_id;

  insert into public.job_updates (booking_id, status, message)
  values (v_booking_id, 'pending', 'Žádost o termín bez účtu byla přijata.');
  return v_booking_id;
end;
$$;

revoke all on function public.request_guest_booking(text,timestamp,text,text,text,text,text) from public;
grant execute on function public.request_guest_booking(text,timestamp,text,text,text,text,text) to anon, authenticated;

commit;
