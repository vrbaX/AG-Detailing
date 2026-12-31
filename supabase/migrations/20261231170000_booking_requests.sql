-- Run once after company_inquiries. Customers answer a date the workshop
-- changed, propose another one or ask for cancellation. An administrator
-- decides. Existing booking functions keep their names, checks and grants.
begin;

create table public.booking_requests (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  -- new_date: the workshop moved the booking and the customer answers.
  -- change_date, cancel: the customer asks and an administrator answers.
  kind text not null check (kind in ('new_date','change_date','cancel')),
  state text not null default 'open'
    check (state in ('open','accepted','declined','withdrawn','replaced')),
  previous_start_at timestamptz,
  proposed_start_at timestamptz,
  message text check (length(message) <= 600),
  reply text check (length(reply) <= 600),
  created_at timestamptz not null default clock_timestamp(),
  answered_at timestamptz,
  constraint booking_requests_date check ((kind = 'cancel') = (proposed_start_at is null))
);
create unique index booking_requests_one_open_idx on public.booking_requests(booking_id) where state = 'open';
create index booking_requests_booking_idx on public.booking_requests(booking_id, created_at desc);

-- Read-only through the API. A request is visible exactly when its booking is,
-- because the booking's own policies also apply inside this check.
alter table public.booking_requests enable row level security;
revoke all on public.booking_requests from public, anon, authenticated;
grant select on public.booking_requests to authenticated;
create policy "Requests follow their booking" on public.booking_requests
  for select to authenticated
  using (exists (select 1 from public.bookings b where b.id = booking_id));
create policy "Verified request session" on public.booking_requests as restrictive
  for select to authenticated using ((select public.current_user_role()) is not null);

-- Keep requests in step with every way a booking can change.
create function ag_staff_private.sync_booking_requests()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_agreed boolean;
begin
  if new.status is distinct from old.status and new.status = 'cancelled' then
    update public.booking_requests
      set state = case when kind = 'cancel' then 'accepted' else 'replaced' end, answered_at = now()
      where booking_id = new.id and state = 'open';
    return null;
  end if;
  if (new.start_at is distinct from old.start_at
      or (new.status is distinct from old.status and new.status not in ('pending','confirmed','rescheduled')))
    and exists (select 1 from public.booking_requests
      where booking_id = new.id and state = 'open' and kind = 'cancel') then
    raise exception 'Answer the cancellation request first';
  end if;
  if new.status is distinct from old.status and new.status not in ('pending','confirmed','rescheduled') then
    update public.booking_requests set state = 'replaced', answered_at = now()
      where booking_id = new.id and state = 'open';
  elsif new.start_at is distinct from old.start_at and new.customer_id is not null then
    -- A date the customer proposed needs no second confirmation.
    select exists (select 1 from public.booking_requests where booking_id = new.id
      and state = 'open' and kind = 'change_date' and proposed_start_at = new.start_at) into v_agreed;
    update public.booking_requests
      set state = case when v_agreed then 'accepted' else 'replaced' end, answered_at = now()
      where booking_id = new.id and state = 'open';
    if not v_agreed then
      insert into public.booking_requests(booking_id, kind, previous_start_at, proposed_start_at)
        values (new.id, 'new_date', old.start_at, new.start_at);
    end if;
  end if;
  return null;
end;
$$;
create trigger bookings_sync_requests after update of status, start_at on public.bookings
  for each row execute function ag_staff_private.sync_booking_requests();

-- A customer's own booking that has not started yet, locked for this change.
create function ag_staff_private.lock_own_booking(p_booking_id uuid)
returns public.bookings language plpgsql security definer set search_path = '' as $$
declare v_booking public.bookings;
begin
  if ag_staff_private.verified_role() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  select * into v_booking from public.bookings
    where id = p_booking_id and customer_id = auth.uid() for update;
  if not found then raise exception 'Booking not found' using errcode = '42501'; end if;
  if v_booking.status not in ('pending','confirmed','rescheduled') then
    raise exception 'Booking can no longer be changed';
  end if;
  return v_booking;
end;
$$;

create function ag_staff_private.slot_taken(p_booking_id uuid, p_start timestamptz, p_blocked_until timestamptz)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.bookings b where b.id <> p_booking_id
    and b.status in ('pending','confirmed','in_progress')
    and b.start_at < p_blocked_until and b.blocked_until > p_start);
$$;

-- When a customer request ends without a change, ask about the moved date again.
create function ag_staff_private.reopen_date_question(p_booking_id uuid)
returns void language sql security definer set search_path = '' as $$
  update public.booking_requests r set state = 'open', answered_at = null
  from public.bookings b
  where b.id = p_booking_id and r.state = 'replaced' and r.proposed_start_at = b.start_at
    and r.id = (select id from public.booking_requests
      where booking_id = p_booking_id and kind = 'new_date' order by created_at desc limit 1);
$$;

create function ag_staff_private.accept_booking_date(p_booking_id uuid, p_start_at timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare v_booking public.bookings;
begin
  perform pg_advisory_xact_lock(hashtext('vrb-detailing-booking-calendar'));
  v_booking := ag_staff_private.lock_own_booking(p_booking_id);
  -- The customer agrees to the date they saw, never to one that replaced it.
  update public.booking_requests set state = 'accepted', answered_at = now()
    where booking_id = p_booking_id and state = 'open' and kind = 'new_date'
      and proposed_start_at = p_start_at and proposed_start_at = v_booking.start_at;
  if not found then raise exception 'Booking date changed'; end if;
  if v_booking.start_at <= now() then raise exception 'Choose a future start time'; end if;
  -- A rescheduled booking does not hold its slot, so check before confirming it.
  if v_booking.status = 'rescheduled'
    and ag_staff_private.slot_taken(p_booking_id, v_booking.start_at, v_booking.blocked_until) then
    raise exception 'Selected time is not available';
  end if;
  update public.bookings set status = 'confirmed' where id = p_booking_id;
  insert into public.job_updates(booking_id, author_id, status, message, visible_to_customer)
    values (p_booking_id, auth.uid(), 'confirmed', 'Zákazník přijal nový termín přistavení.', true);
end;
$$;

create function ag_staff_private.request_booking_change(
  p_booking_id uuid, p_kind text, p_local_start timestamp default null, p_message text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_booking public.bookings;
  v_start timestamptz := p_local_start at time zone 'Europe/Prague';
  v_id uuid;
begin
  if p_kind is null or p_kind not in ('change_date','cancel') or length(p_message) > 600 then
    raise exception 'Invalid booking request';
  end if;
  perform pg_advisory_xact_lock(hashtext('vrb-detailing-booking-calendar'));
  v_booking := ag_staff_private.lock_own_booking(p_booking_id);
  if exists (select 1 from public.booking_requests
    where booking_id = p_booking_id and state = 'open' and kind <> 'new_date') then
    raise exception 'A booking request is already open';
  end if;
  if (select count(*) from public.booking_requests where booking_id = p_booking_id) >= 30 then
    raise exception 'Too many requests';
  end if;
  if p_kind = 'change_date' then
    if v_start is null or not isfinite(v_start) or v_start <= now() or v_start = v_booking.start_at
      or (v_start at time zone 'Europe/Prague') <> p_local_start then
      raise exception 'Choose a future start time';
    end if;
    if ag_staff_private.slot_taken(p_booking_id, v_start,
      v_start + (v_booking.blocked_until - v_booking.start_at)) then
      raise exception 'Selected time is not available';
    end if;
  else
    v_start := null;
  end if;
  update public.booking_requests set state = 'replaced', answered_at = now()
    where booking_id = p_booking_id and state = 'open';
  insert into public.booking_requests(booking_id, kind, previous_start_at, proposed_start_at, message)
    values (p_booking_id, p_kind, v_booking.start_at, v_start, nullif(btrim(p_message), ''))
    returning id into v_id;
  -- Staff dashboards listen to bookings.
  update public.bookings set updated_at = now() where id = p_booking_id;
  insert into public.job_updates(booking_id, author_id, status, message, visible_to_customer)
    values (p_booking_id, auth.uid(), v_booking.status, case p_kind
      when 'cancel' then 'Zákazník požádal o zrušení rezervace.'
      else 'Zákazník navrhl termín ' || to_char(p_local_start, 'DD.MM.YYYY HH24:MI') || '.' end, true);
  return v_id;
end;
$$;

create function ag_staff_private.withdraw_booking_request(p_request_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_booking public.bookings;
begin
  v_booking := ag_staff_private.lock_own_booking(
    (select booking_id from public.booking_requests where id = p_request_id));
  update public.booking_requests set state = 'withdrawn', answered_at = now()
    where id = p_request_id and state = 'open' and kind <> 'new_date';
  if not found then raise exception 'Booking request already answered'; end if;
  perform ag_staff_private.reopen_date_question(v_booking.id);
  update public.bookings set updated_at = now() where id = v_booking.id;
  insert into public.job_updates(booking_id, author_id, status, message, visible_to_customer)
    values (v_booking.id, auth.uid(), v_booking.status, 'Zákazník vzal svou žádost zpět.', true);
end;
$$;

create function ag_staff_private.update_booking_note(p_booking_id uuid, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if length(p_note) > 1200 then raise exception 'Customer note too long'; end if;
  perform ag_staff_private.lock_own_booking(p_booking_id);
  update public.bookings set customer_note = nullif(btrim(p_note), '') where id = p_booking_id;
end;
$$;

create function ag_staff_private.admin_answer_booking_request(
  p_request_id uuid, p_accept boolean, p_reply text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_request public.booking_requests;
  v_status text;
  v_reply text := nullif(btrim(p_reply), '');
begin
  if ag_staff_private.verified_role() is distinct from 'admin' then
    raise exception 'Only administrators can answer booking requests' using errcode = '42501';
  end if;
  if p_accept is null or length(p_reply) > 600 then raise exception 'Invalid booking request'; end if;
  -- Same lock order as rescheduling: calendar, booking, request.
  perform pg_advisory_xact_lock(hashtext('vrb-detailing-booking-calendar'));
  select status into v_status from public.bookings
    where id = (select booking_id from public.booking_requests where id = p_request_id) for update;
  select * into v_request from public.booking_requests
    where id = p_request_id and state = 'open' and kind <> 'new_date' for update;
  if not found then raise exception 'Booking request already answered'; end if;

  if not p_accept then
    update public.booking_requests set state = 'declined', reply = v_reply, answered_at = now()
      where id = p_request_id;
    perform ag_staff_private.reopen_date_question(v_request.booking_id);
    update public.bookings set updated_at = now() where id = v_request.booking_id;
  else
    update public.booking_requests set reply = v_reply where id = p_request_id;
    if v_request.kind = 'cancel' then
      v_status := 'cancelled';
    else
      -- Reuse the conflict check and duration. The trigger closes the request.
      perform ag_staff_private.admin_reschedule_booking(v_request.booking_id, v_request.proposed_start_at);
      v_status := 'confirmed';
    end if;
    update public.bookings set status = v_status where id = v_request.booking_id;
  end if;
  insert into public.job_updates(booking_id, author_id, status, message, visible_to_customer, created_at)
    values (v_request.booking_id, v_actor, v_status, case
      when p_accept and v_request.kind = 'cancel' then 'Rezervace byla zrušena na žádost zákazníka.'
      when p_accept then 'Termín navržený zákazníkem je potvrzený.'
      when v_request.kind = 'cancel' then 'Žádost o zrušení byla zamítnuta.'
      else 'Navržený termín dílně nevyhovuje.' end || coalesce(' ' || v_reply, ''), true, clock_timestamp());
end;
$$;

-- Employees can hand back a job they have not started.
create function ag_staff_private.release_booking(p_booking_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := auth.uid();
begin
  if ag_staff_private.verified_role() is distinct from 'employee' then
    raise exception 'Only employees can release their jobs' using errcode = '42501';
  end if;
  update public.bookings set assigned_employee_id = null, assigned_at = null, assigned_by = null
    where id = p_booking_id and assigned_employee_id = v_actor and status = 'confirmed';
  if not found then raise exception 'This job is no longer available'; end if;
  insert into public.job_updates(booking_id, author_id, status, message, visible_to_customer)
    values (p_booking_id, v_actor, 'confirmed', 'Zaměstnanec vrátil zakázku do nabídky.', false);
end;
$$;

-- A message for the customer's job history, without changing the status.
create function ag_staff_private.staff_send_message(p_booking_id uuid, p_message text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_role text := ag_staff_private.verified_role();
  v_status text;
begin
  if v_role is null or v_role not in ('admin','employee') then
    raise exception 'Staff access required' using errcode = '42501';
  end if;
  if p_message is null or length(btrim(p_message)) not between 1 and 600 then
    raise exception 'Invalid booking status or message';
  end if;
  update public.bookings set updated_at = now()
    where id = p_booking_id and customer_id is not null
      and (v_role = 'admin' or assigned_employee_id = v_actor)
    returning status into v_status;
  if not found then raise exception 'Booking not found' using errcode = '42501'; end if;
  insert into public.job_updates(booking_id, author_id, status, message, visible_to_customer)
    values (p_booking_id, v_actor, v_status, btrim(p_message), true);
end;
$$;

create function public.accept_booking_date(p_booking_id uuid, p_start_at timestamptz)
returns void language sql security invoker set search_path = '' as $$
  select ag_staff_private.accept_booking_date(p_booking_id, p_start_at);
$$;
create function public.request_booking_change(
  p_booking_id uuid, p_kind text, p_local_start timestamp default null, p_message text default null)
returns uuid language sql security invoker set search_path = '' as $$
  select ag_staff_private.request_booking_change(p_booking_id, p_kind, p_local_start, p_message);
$$;
create function public.withdraw_booking_request(p_request_id uuid)
returns void language sql security invoker set search_path = '' as $$
  select ag_staff_private.withdraw_booking_request(p_request_id);
$$;
create function public.update_booking_note(p_booking_id uuid, p_note text)
returns void language sql security invoker set search_path = '' as $$
  select ag_staff_private.update_booking_note(p_booking_id, p_note);
$$;
create function public.admin_answer_booking_request(p_request_id uuid, p_accept boolean, p_reply text default null)
returns void language sql security invoker set search_path = '' as $$
  select ag_staff_private.admin_answer_booking_request(p_request_id, p_accept, p_reply);
$$;
create function public.release_booking(p_booking_id uuid)
returns void language sql security invoker set search_path = '' as $$
  select ag_staff_private.release_booking(p_booking_id);
$$;
create function public.staff_send_message(p_booking_id uuid, p_message text)
returns void language sql security invoker set search_path = '' as $$
  select ag_staff_private.staff_send_message(p_booking_id, p_message);
$$;

-- The helpers stay callable only from inside the functions above.
revoke all on function ag_staff_private.sync_booking_requests(), ag_staff_private.lock_own_booking(uuid),
  ag_staff_private.slot_taken(uuid,timestamptz,timestamptz), ag_staff_private.reopen_date_question(uuid)
  from public, anon, authenticated;
revoke all on function
  public.accept_booking_date(uuid,timestamptz), ag_staff_private.accept_booking_date(uuid,timestamptz),
  public.request_booking_change(uuid,text,timestamp,text), ag_staff_private.request_booking_change(uuid,text,timestamp,text),
  public.withdraw_booking_request(uuid), ag_staff_private.withdraw_booking_request(uuid),
  public.update_booking_note(uuid,text), ag_staff_private.update_booking_note(uuid,text),
  public.admin_answer_booking_request(uuid,boolean,text), ag_staff_private.admin_answer_booking_request(uuid,boolean,text),
  public.release_booking(uuid), ag_staff_private.release_booking(uuid),
  public.staff_send_message(uuid,text), ag_staff_private.staff_send_message(uuid,text)
  from public, anon;
grant execute on function
  public.accept_booking_date(uuid,timestamptz), ag_staff_private.accept_booking_date(uuid,timestamptz),
  public.request_booking_change(uuid,text,timestamp,text), ag_staff_private.request_booking_change(uuid,text,timestamp,text),
  public.withdraw_booking_request(uuid), ag_staff_private.withdraw_booking_request(uuid),
  public.update_booking_note(uuid,text), ag_staff_private.update_booking_note(uuid,text),
  public.admin_answer_booking_request(uuid,boolean,text), ag_staff_private.admin_answer_booking_request(uuid,boolean,text),
  public.release_booking(uuid), ag_staff_private.release_booking(uuid),
  public.staff_send_message(uuid,text), ag_staff_private.staff_send_message(uuid,text)
  to authenticated;

notify pgrst, 'reload schema';
commit;
