-- Run once after guest bookings, staff calendar and employee handover.
-- The two private schemas must stay outside the Data API's exposed schemas.
begin;

alter function public.set_updated_at() set search_path = '';
revoke execute on function public.set_updated_at(), public.handle_new_user(),
  public.sync_profile_email() from public, anon, authenticated;
do $$ begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end $$;

-- Trust only Supabase's verified email and the server-owned role. Never copy a
-- requested role from sign-up metadata or backfill existing personal data.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(id, full_name, email, role)
  values (new.id, nullif(left(btrim(new.raw_user_meta_data ->> 'full_name'),100),''),
          new.email, 'customer')
  on conflict (id) do nothing;
  return new;
end;
$$;

-- An otherwise valid JWT can outlive logout, revocation or a ban. A session
-- refresh must not extend the 12-hour limit. Look up both user and session.
create or replace function ag_staff_private.verified_role()
returns text language sql stable security definer set search_path = '' as $$
  select p.role from auth.sessions s
  join auth.users u on u.id = s.user_id
  join public.profiles p on p.id = u.id
  where s.id = nullif(auth.jwt() ->> 'session_id', '')::uuid
    and s.user_id = auth.uid()
    and s.created_at > now() - interval '12 hours'
    and (s.not_after is null or s.not_after > now())
    and u.email_confirmed_at is not null and u.deleted_at is null
    and (u.banned_until is null or u.banned_until <= now())
    and u.is_anonymous is not true;
$$;
revoke all on function ag_staff_private.verified_role() from public, anon;
grant execute on function ag_staff_private.verified_role() to authenticated;

create or replace function public.current_user_role()
returns text language sql stable security invoker set search_path = '' as $$
  select ag_staff_private.verified_role();
$$;
revoke all on function public.current_user_role() from public, anon;
grant execute on function public.current_user_role() to authenticated;

-- Make the bootstrap and hosted grants agree. RLS policies are permissive
-- (OR) by default, so remove the older, broader job history rule.
drop policy if exists "Customers read visible job updates" on public.job_updates;
drop policy if exists "Active services are public" on public.service_catalog;
create policy "Active services are public" on public.service_catalog
  for select to anon, authenticated using (active);
revoke all on public.profiles, public.vehicles, public.bookings, public.job_updates,
  public.service_catalog from public, anon, authenticated;
grant select on public.service_catalog to anon, authenticated;
grant insert, update, delete on public.service_catalog to authenticated;
grant select on public.profiles, public.vehicles, public.job_updates to authenticated;
grant update(full_name, phone) on public.profiles to authenticated;
grant insert(owner_id, make, model, year, registration, color) on public.vehicles to authenticated;
grant update(make, model, year, registration, color) on public.vehicles to authenticated;
-- Internal staff notes must not be readable via an otherwise customer-visible row.
grant select(id, customer_id, vehicle_id, service_id, start_at, estimated_end_at,
  blocked_until, status, assigned_employee_id, assigned_at, assigned_by,
  customer_note, created_at, updated_at, guest_name, guest_phone, guest_email,
  guest_vehicle) on public.bookings to authenticated;

create policy "Verified profile session" on public.profiles as restrictive
  for all to authenticated using ((select public.current_user_role()) is not null)
  with check ((select public.current_user_role()) is not null);
create policy "Verified garage session" on public.vehicles as restrictive
  for all to authenticated using ((select public.current_user_role()) is not null)
  with check ((select public.current_user_role()) is not null);
create policy "Verified booking session" on public.bookings as restrictive
  for select to authenticated using ((select public.current_user_role()) is not null);
create policy "Verified history session" on public.job_updates as restrictive
  for select to authenticated using ((select public.current_user_role()) is not null);

-- Keep elevated implementations out of the public API. Preserve the names,
-- parameters and results used by PostgREST and the existing handover locks.
alter function public.admin_set_user_role(uuid,text) set schema ag_staff_private;
alter function public.admin_assign_booking(uuid,uuid) set schema ag_staff_private;
alter function public.admin_reschedule_booking(uuid,timestamptz) set schema ag_staff_private;
alter function public.claim_booking(uuid) set schema ag_staff_private;
alter function public.staff_update_booking_status(uuid,text,text) set schema ag_staff_private;
alter function public.request_booking(uuid,uuid,timestamptz,text) set schema ag_staff_private;

create or replace function ag_staff_private.claim_booking(p_booking_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := auth.uid();
begin
  perform 1 from public.profiles where id=v_actor and role='employee' for share;
  if not found or ag_staff_private.verified_role() is distinct from 'employee' then
    raise exception 'Only employees can claim available jobs' using errcode='42501';
  end if;
  update public.bookings set assigned_employee_id=v_actor, assigned_at=now(), assigned_by=v_actor
    where id=p_booking_id and status='confirmed' and assigned_employee_id is null;
  if not found then raise exception 'This job is no longer available'; end if;
  insert into public.job_updates(booking_id,author_id,status,message,visible_to_customer)
    values(p_booking_id,v_actor,'confirmed','Zakázku převzal člen týmu.',true);
end;
$$;

create or replace function ag_staff_private.staff_update_booking_status(
  p_booking_id uuid, p_status text, p_message text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_role text := ag_staff_private.verified_role();
  v_current text;
  v_assignee uuid;
begin
  if v_role is null or v_role not in ('admin','employee') then
    raise exception 'Staff access required' using errcode='42501';
  end if;
  if p_status is null or p_status not in ('pending','confirmed','in_progress','quality_check',
    'ready_for_pickup','completed','cancelled','rescheduled') or length(p_message)>1200 then
    raise exception 'Invalid booking status or message';
  end if;
  select status,assigned_employee_id into v_current,v_assignee
    from public.bookings where id=p_booking_id for update;
  if not found then raise exception 'Booking not found'; end if;
  if v_role='employee' and (v_assignee is distinct from v_actor or not (
    (v_current='confirmed' and p_status='in_progress')
    or (v_current='in_progress' and p_status='quality_check')
    or (v_current='quality_check' and p_status='ready_for_pickup')
    or (v_current='ready_for_pickup' and p_status='completed')
    or (v_current='rescheduled' and p_status in ('in_progress','quality_check','ready_for_pickup','completed'))
  )) then
    raise exception 'Only permitted progress on assigned jobs is allowed' using errcode='42501';
  end if;
  update public.bookings set status=p_status where id=p_booking_id;
  insert into public.job_updates(booking_id,author_id,status,message,visible_to_customer)
    values(p_booking_id,v_actor,p_status,coalesce(nullif(trim(p_message),''),'Stav zakázky: '||p_status),true);
end;
$$;

create or replace function ag_staff_private.request_booking(
  p_vehicle_id uuid,
  p_service_id uuid,
  p_start_at timestamptz,
  p_customer_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_customer_id uuid := auth.uid();
  v_duration integer;
  v_buffer integer;
  v_end timestamptz;
  v_blocked_until timestamptz;
  v_booking_id uuid;
begin
  if ag_staff_private.verified_role() is null then
    raise exception 'Authentication required' using errcode='42501';
  end if;
  if length(p_customer_note)>1200 then raise exception 'Customer note too long'; end if;
  if p_start_at is null or not isfinite(p_start_at) or p_start_at <= now() then raise exception 'Choose a future start time'; end if;

  if not exists (
    select 1 from public.vehicles
    where id = p_vehicle_id and owner_id = v_customer_id
  ) then raise exception 'Vehicle not found'; end if;

  select estimated_minutes, buffer_minutes into v_duration, v_buffer
  from public.service_catalog where id = p_service_id and active = true;
  if not found then raise exception 'Service is unavailable'; end if;

  v_end := p_start_at + make_interval(mins => v_duration);
  v_blocked_until := v_end + make_interval(mins => v_buffer);

  perform pg_advisory_xact_lock(hashtext('vrb-detailing-booking-calendar'));

  if exists (
    select 1 from public.bookings b
    where b.status in ('pending','confirmed','in_progress')
      and b.start_at < v_blocked_until
      and b.blocked_until > p_start_at
  ) then
    raise exception 'This time is no longer available';
  end if;

  insert into public.bookings (
    customer_id, vehicle_id, service_id, start_at, estimated_end_at, blocked_until, customer_note
  ) values (
    v_customer_id, p_vehicle_id, p_service_id, p_start_at, v_end, v_blocked_until, p_customer_note
  ) returning id into v_booking_id;

  insert into public.job_updates (booking_id, author_id, status, message)
  values (v_booking_id, v_customer_id, 'pending', 'Žádost o termín byla přijata.');

  return v_booking_id;
end;
$$;

create or replace function ag_staff_private.admin_reschedule_booking(p_booking_id uuid,p_new_start_at timestamptz)
returns void language plpgsql security definer set search_path='' as $$
declare
 v_actor uuid:=auth.uid();
 v_status text;
 v_duration integer;
 v_buffer integer;
 v_end timestamptz;
 v_blocked_until timestamptz;
begin
 if v_actor is null or ag_staff_private.verified_role() is distinct from 'admin' then raise exception 'Only administrators can reschedule bookings' using errcode='42501'; end if;
 if p_new_start_at is null or not isfinite(p_new_start_at) or p_new_start_at<=now() then raise exception 'Choose a future start time'; end if;

 perform pg_advisory_xact_lock(hashtext('vrb-detailing-booking-calendar'));

 select b.status,s.estimated_minutes,s.buffer_minutes
 into v_status,v_duration,v_buffer
 from public.bookings b join public.service_catalog s on s.id=b.service_id
 where b.id=p_booking_id for update of b;
 if not found then raise exception 'Booking not found'; end if;
 if v_status in ('in_progress','quality_check','ready_for_pickup','completed','cancelled') then
  raise exception 'Cannot reschedule a job after work has started';
 end if;

 v_end:=p_new_start_at+make_interval(mins=>v_duration);
 v_blocked_until:=v_end+make_interval(mins=>v_buffer);

 if exists(
  select 1 from public.bookings b
  where b.id<>p_booking_id
    and b.status in ('pending','confirmed','in_progress')
    and b.start_at<v_blocked_until
    and b.blocked_until>p_new_start_at
 ) then raise exception 'Selected time is not available'; end if;

 update public.bookings
 set start_at=p_new_start_at,estimated_end_at=v_end,blocked_until=v_blocked_until
 where id=p_booking_id;

 insert into public.job_updates(booking_id,author_id,status,message,visible_to_customer)
 values(p_booking_id,v_actor,v_status,
   'Administrátor změnil termín přistavení na '||
   to_char(p_new_start_at at time zone 'Europe/Prague','DD.MM.YYYY HH24:MI')||
   '. Stav a průběh zakázky zůstávají zachovány.',true);
end; $$;

create function public.admin_assign_booking(p_booking_id uuid,p_employee_id uuid)
returns void language sql security invoker set search_path='' as $$
  select ag_staff_private.admin_assign_booking(p_booking_id,p_employee_id);
$$;
create function public.admin_set_user_role(p_user_id uuid,p_role text)
returns void language sql security invoker set search_path='' as $$
  select ag_staff_private.admin_set_user_role(p_user_id,p_role);
$$;
create function public.admin_reschedule_booking(p_booking_id uuid,p_new_start_at timestamptz)
returns void language sql security invoker set search_path='' as $$
  select ag_staff_private.admin_reschedule_booking(p_booking_id,p_new_start_at);
$$;
create function public.claim_booking(p_booking_id uuid)
returns void language sql security invoker set search_path='' as $$
  select ag_staff_private.claim_booking(p_booking_id);
$$;
create function public.staff_update_booking_status(p_booking_id uuid,p_status text,p_message text default null)
returns void language sql security invoker set search_path='' as $$
  select ag_staff_private.staff_update_booking_status(p_booking_id,p_status,p_message);
$$;
create function public.request_booking(p_vehicle_id uuid,p_service_id uuid,p_start_at timestamptz,p_customer_note text default null)
returns uuid language sql security invoker set search_path='' as $$
  select ag_staff_private.request_booking(p_vehicle_id,p_service_id,p_start_at,p_customer_note);
$$;
revoke all on function public.admin_assign_booking(uuid,uuid),public.admin_set_user_role(uuid,text),
  public.admin_reschedule_booking(uuid,timestamptz),public.claim_booking(uuid),
  public.staff_update_booking_status(uuid,text,text),public.request_booking(uuid,uuid,timestamptz,text)
  from public, anon;
grant execute on function public.admin_assign_booking(uuid,uuid),public.admin_set_user_role(uuid,text),
  public.admin_reschedule_booking(uuid,timestamptz),public.claim_booking(uuid),
  public.staff_update_booking_status(uuid,text,text),public.request_booking(uuid,uuid,timestamptz,text)
  to authenticated;
revoke all on all functions in schema ag_staff_private from public, anon;
grant execute on function ag_staff_private.admin_assign_booking(uuid,uuid),ag_staff_private.admin_set_user_role(uuid,text),
  ag_staff_private.admin_reschedule_booking(uuid,timestamptz),ag_staff_private.claim_booking(uuid),
  ag_staff_private.staff_update_booking_status(uuid,text,text),ag_staff_private.request_booking(uuid,uuid,timestamptz,text)
  to authenticated;

-- Guest requests remain write-only. No access to staff routines or tables.
create schema ag_guest_private;
revoke all on schema ag_guest_private from public, anon, authenticated;
grant usage on schema ag_guest_private to anon, authenticated;
alter function public.request_guest_booking(text,timestamp,text,text,text,text,text) set schema ag_guest_private;
create function public.request_guest_booking(p_service text,p_local_start timestamp,p_name text,p_phone text,
  p_email text default null,p_vehicle text default null,p_note text default null)
returns uuid language sql security invoker set search_path='' as $$
  select ag_guest_private.request_guest_booking(p_service,p_local_start,p_name,p_phone,p_email,p_vehicle,p_note);
$$;
revoke all on function public.request_guest_booking(text,timestamp,text,text,text,text,text),
  ag_guest_private.request_guest_booking(text,timestamp,text,text,text,text,text) from public;
grant execute on function public.request_guest_booking(text,timestamp,text,text,text,text,text),
  ag_guest_private.request_guest_booking(text,timestamp,text,text,text,text,text) to anon, authenticated;

notify pgrst, 'reload schema';
commit;
