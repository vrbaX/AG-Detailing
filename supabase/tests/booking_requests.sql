-- Disposable local database only. All synthetic identities and work roll back.
begin;
insert into auth.users(id, email_confirmed_at)
select ('30000000-0000-4000-8000-00000000000' || n)::uuid, now() from generate_series(1,5) n;
insert into auth.sessions(id, user_id, created_at)
  select id, id, now() from auth.users where id::text like '30000000-%';
update public.profiles set role='employee' where id in ('30000000-0000-4000-8000-000000000003','30000000-0000-4000-8000-000000000005');
update public.profiles set role='admin' where id='30000000-0000-4000-8000-000000000004';
insert into public.service_catalog(id,name,estimated_minutes,buffer_minutes)
  values ('30000000-0000-4000-8000-000000000009','Request test',60,0);
insert into public.vehicles(id,owner_id,make,model)
  values ('30000000-0000-4000-8000-000000000008','30000000-0000-4000-8000-000000000001','Demo','Test');

-- 1 customer, 2 other customer, 3 employee, 4 admin, 5 other employee
create function pg_temp.act(n int) returns void language sql as $$
  select set_config('request.jwt.claims', format('{"sub":"30000000-0000-4000-8000-00000000000%s","session_id":"30000000-0000-4000-8000-00000000000%s"}',n,n), true);
$$;
create function pg_temp.fails(command text, expected text) returns void language plpgsql as $$
begin
  begin execute command;
  exception when others then
    if sqlerrm not like '%' || expected || '%' then raise exception 'Expected "%", got "%"', expected, sqlerrm; end if;
    return;
  end;
  raise exception 'Not refused: %', command;
end;
$$;
create function pg_temp.is(actual text, expected text, label text) returns void language plpgsql as $$
begin if actual is distinct from expected then raise exception '%: expected %, got %', label, expected, actual; end if; end;
$$;
-- The newest request as "kind state".
create function pg_temp.latest(job uuid) returns text language sql as $$
  select kind || ' ' || state from public.booking_requests where booking_id=job order by (state='open') desc, created_at desc limit 1;
$$;
create temp table t(job uuid, other uuid, day timestamp);
insert into t(day) values (date_trunc('day', now() at time zone 'Europe/Prague') + interval '40 days 9 hours');
grant all on t to authenticated;

set local role anon;
do $$ begin
  if has_table_privilege('public.booking_requests','select')
    or has_function_privilege('public.request_booking_change(uuid,text,timestamp,text)','execute')
    or has_function_privilege('public.admin_answer_booking_request(uuid,boolean,text)','execute') then
    raise exception 'Unexpected public grant'; end if;
end $$;

set local role authenticated;
do $$ declare j uuid; o uuid; d timestamp; r uuid;
begin
  if has_table_privilege('public.booking_requests','insert,update,delete')
    or has_function_privilege('ag_staff_private.lock_own_booking(uuid)','execute')
    or has_function_privilege('ag_staff_private.reopen_date_question(uuid)','execute') then
    raise exception 'Unexpected write grant'; end if;
  select day into d from t;
  perform pg_temp.act(1);
  j := public.request_booking('30000000-0000-4000-8000-000000000008','30000000-0000-4000-8000-000000000009', d at time zone 'Europe/Prague');
  o := public.request_booking('30000000-0000-4000-8000-000000000008','30000000-0000-4000-8000-000000000009', (d + interval '5 days') at time zone 'Europe/Prague');
  update t set job=j, other=o;

  -- The workshop moves the date, the customer accepts exactly that date.
  perform pg_temp.act(4);
  perform public.admin_reschedule_booking(j, (d + interval '1 day') at time zone 'Europe/Prague');
  perform pg_temp.is(pg_temp.latest(j), 'new_date open', 'Moved date');
  perform pg_temp.act(2);
  if exists(select from public.booking_requests) then raise exception 'Cross-account visibility'; end if;
  perform pg_temp.fails(format('select public.accept_booking_date(%L,%L)', j, (d + interval '1 day') at time zone 'Europe/Prague'), 'Booking not found');
  perform pg_temp.fails(format('select public.request_booking_change(%L,''cancel'')', j), 'Booking not found');
  perform pg_temp.fails(format('select public.update_booking_note(%L,''x'')', j), 'Booking not found');
  perform pg_temp.act(1);
  perform pg_temp.fails(format('select public.accept_booking_date(%L,%L)', j, d at time zone 'Europe/Prague'), 'Booking date changed');
  perform public.accept_booking_date(j, (d + interval '1 day') at time zone 'Europe/Prague');
  perform pg_temp.is(pg_temp.latest(j), 'new_date accepted', 'Accepted date');
  perform pg_temp.is((select status from public.bookings where id=j), 'confirmed', 'Accepted status');

  -- A proposed date: refused when taken or past, one at a time, own withdrawal.
  perform pg_temp.fails(format('select public.request_booking_change(%L,''change_date'',%L)', j, d + interval '5 days'), 'not available');
  perform pg_temp.fails(format('select public.request_booking_change(%L,''change_date'',%L)', j, d - interval '90 days'), 'future start');
  perform pg_temp.fails(format('select public.request_booking_change(%L,''change_date'')', j), 'future start');
  perform pg_temp.fails(format('select public.request_booking_change(%L,''new_date'',%L)', j, d), 'Invalid booking request');
  r := public.request_booking_change(j, 'change_date', d + interval '2 days', ' Later ');
  perform pg_temp.fails(format('select public.request_booking_change(%L,''cancel'')', j), 'already open');
  perform pg_temp.fails(format('select public.admin_answer_booking_request(%L,true)', r), 'Only administrators');
  perform pg_temp.act(2);
  perform pg_temp.fails(format('select public.withdraw_booking_request(%L)', r), 'Booking not found');
  perform pg_temp.act(4);
  perform public.admin_answer_booking_request(r, true);
  perform pg_temp.is(pg_temp.latest(j), 'change_date accepted', 'Agreed date');
  perform pg_temp.is((select start_at::text from public.bookings where id=j),
    ((d + interval '2 days') at time zone 'Europe/Prague')::text, 'Agreed start');
  perform pg_temp.fails(format('select public.admin_answer_booking_request(%L,false)', r), 'already answered');

  -- Another date from the workshop is asked again after a declined request.
  perform public.admin_reschedule_booking(j, (d + interval '3 days') at time zone 'Europe/Prague');
  perform pg_temp.act(1);
  r := public.request_booking_change(j, 'cancel', null, 'Reason');
  perform pg_temp.is(pg_temp.latest(j), 'cancel open', 'Cancellation');
  perform pg_temp.act(4);
  perform pg_temp.fails(format('select public.admin_reschedule_booking(%L,%L)', j, (d + interval '4 days') at time zone 'Europe/Prague'), 'cancellation request first');
  perform pg_temp.fails(format('select public.staff_update_booking_status(%L,''in_progress'')', j), 'cancellation request first');
  perform public.admin_answer_booking_request(r, false, 'Call us');
  perform pg_temp.is((select state || ' ' || reply from public.booking_requests where id=r), 'declined Call us', 'Declined');
  perform pg_temp.is(pg_temp.latest(j), 'new_date open', 'Asked again');
  perform pg_temp.act(1);
  r := public.request_booking_change(j, 'cancel');
  perform public.withdraw_booking_request(r);
  perform pg_temp.is(pg_temp.latest(j), 'new_date open', 'Asked again after withdrawal');
  perform public.update_booking_note(j, '  New note ');
  perform pg_temp.is((select customer_note from public.bookings where id=j), 'New note', 'Note');

  -- Employees see requests on their work, but cannot decide them.
  perform pg_temp.act(3);
  perform pg_temp.is((select count(*)::text from public.bookings where id=j), '1', 'Open job');
  perform public.claim_booking(j);
  perform public.staff_send_message(j, 'Hello');
  perform pg_temp.act(5);
  if exists(select from public.booking_requests where booking_id=j) then raise exception 'Colleague request visibility'; end if;
  perform pg_temp.fails(format('select public.release_booking(%L)', j), 'no longer available');
  perform pg_temp.fails(format('select public.staff_send_message(%L,''x'')', j), 'Booking not found');
  perform pg_temp.act(3);
  if not exists(select from public.booking_requests where booking_id=j) then raise exception 'Employee request visibility'; end if;
  perform public.release_booking(j);
  perform pg_temp.is((select assigned_employee_id::text from public.bookings where id=j), null, 'Released');
  perform public.claim_booking(j);
  perform pg_temp.act(1);
  r := public.request_booking_change(j, 'cancel');
  perform pg_temp.is((select count(*)::text from public.job_updates where booking_id=j and message='Zaměstnanec vrátil zakázku do nabídky.'), '0', 'Internal history');
  perform pg_temp.fails(format('select public.staff_send_message(%L,''x'')', j), 'Staff access required');
  perform pg_temp.act(3);
  perform pg_temp.fails(format('select public.admin_answer_booking_request(%L,true)', r), 'Only administrators');
  perform pg_temp.fails(format('select public.staff_update_booking_status(%L,''in_progress'')', j), 'cancellation request first');
  perform pg_temp.act(4);
  perform public.admin_answer_booking_request(r, true);
  perform pg_temp.is((select status from public.bookings where id=j), 'cancelled', 'Cancelled');
  perform pg_temp.is(pg_temp.latest(j), 'cancel accepted', 'Cancellation accepted');

  -- Nothing can be requested once work has started.
  perform public.staff_update_booking_status(o, 'in_progress');
  perform pg_temp.act(1);
  perform pg_temp.fails(format('select public.request_booking_change(%L,''cancel'')', o), 'no longer be changed');
  perform pg_temp.fails(format('select public.update_booking_note(%L,''x'')', o), 'no longer be changed');

  -- A rescheduled booking holds no slot, so accepting checks it again.
  j := public.request_booking('30000000-0000-4000-8000-000000000008','30000000-0000-4000-8000-000000000009', (d + interval '10 days') at time zone 'Europe/Prague');
  perform pg_temp.act(4);
  perform public.admin_reschedule_booking(j, (d + interval '11 days') at time zone 'Europe/Prague');
  perform public.staff_update_booking_status(j, 'rescheduled');
  perform pg_temp.act(1);
  perform public.request_booking('30000000-0000-4000-8000-000000000008','30000000-0000-4000-8000-000000000009', (d + interval '11 days') at time zone 'Europe/Prague');
  perform pg_temp.fails(format('select public.accept_booking_date(%L,%L)', j, (d + interval '11 days') at time zone 'Europe/Prague'), 'not available');
end $$;

-- Guests have no account to answer from.
reset role;
insert into public.bookings(guest_name,guest_phone,service_id,start_at,estimated_end_at,blocked_until)
  select 'Demo','000000000','30000000-0000-4000-8000-000000000009', s, s+interval '1 hour', s+interval '1 hour'
  from (select now()+interval '80 days' as s) x;
update public.bookings set start_at=start_at+interval '10 minutes' where guest_name='Demo' and service_id='30000000-0000-4000-8000-000000000009';
do $$ begin
  if exists(select from public.booking_requests r join public.bookings b on b.id=r.booking_id where b.customer_id is null) then
    raise exception 'Guest question'; end if;
end $$;
-- An ended session loses access at once.
delete from auth.sessions where user_id='30000000-0000-4000-8000-000000000001';
set local role authenticated;
do $$ begin
  perform pg_temp.act(1);
  if exists(select from public.booking_requests) then raise exception 'Session still active'; end if;
  perform pg_temp.fails(format('select public.request_booking_change(%L,''cancel'')', (select other from t)), 'Authentication required');
end $$;
rollback;
