-- Local disposable Supabase database only, after the guest and calendar migrations.
-- Run with psql -v ON_ERROR_STOP=1 -f supabase/tests/staff_reservation_calendar.sql.
-- All fixtures are synthetic and rolled back. No extensions or real accounts needed.
begin;

insert into auth.users (id) values
 ('00000000-0000-4000-8000-000000000001'), -- customer
 ('00000000-0000-4000-8000-000000000002'), -- viewing employee
 ('00000000-0000-4000-8000-000000000003'), -- other employee
 ('00000000-0000-4000-8000-000000000004'); -- admin
update public.profiles set role = 'employee' where id in
 ('00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000003');
update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-000000000004';

insert into public.service_catalog (id, name, estimated_minutes)
values ('00000000-0000-4000-8000-000000000005', 'Calendar test service', 120);
insert into public.vehicles (id, owner_id, make, model)
values ('00000000-0000-4000-8000-000000000006', '00000000-0000-4000-8000-000000000001', 'Demo', 'Demo');

-- Include all states, guest + account bookings, assignments to self/others,
-- carry-in from the previous day, both touching endpoints and the Prague DST jump.
insert into public.bookings (service_id, guest_name, guest_phone, status, assigned_employee_id, start_at, estimated_end_at, blocked_until)
select '00000000-0000-4000-8000-000000000005', 'Demo', '000000000', s, employee::uuid, t1::timestamptz, t2::timestamptz, t2::timestamptz
from (values
 ('pending',          null,                                   '2027-03-27 21:00Z', '2027-03-27 23:30Z'),
 ('confirmed',        null,                                   '2027-03-27 23:00Z', '2027-03-28 00:00Z'),
 ('in_progress',      '00000000-0000-4000-8000-000000000003', '2027-03-28 01:00Z', '2027-03-28 02:00Z'),
 ('quality_check',    '00000000-0000-4000-8000-000000000002', '2027-03-28 03:00Z', '2027-03-28 04:00Z'),
 ('ready_for_pickup', null,                                   '2027-03-28 05:00Z', '2027-03-28 06:00Z'),
 ('completed',        null,                                   '2027-03-28 07:00Z', '2027-03-28 08:00Z'),
 ('cancelled',        null,                                   '2027-03-28 09:00Z', '2027-03-28 10:00Z'),
 ('pending',          null,                                   '2027-03-27 21:00Z', '2027-03-27 23:00Z'),
 ('pending',          null,                                   '2027-03-28 22:00Z', '2027-03-29 01:00Z')
) as rows(s, employee, t1, t2);
insert into public.bookings (service_id, customer_id, vehicle_id, status, start_at, estimated_end_at, blocked_until)
values ('00000000-0000-4000-8000-000000000005', '00000000-0000-4000-8000-000000000001',
        '00000000-0000-4000-8000-000000000006', 'rescheduled', '2027-03-28 21:00Z', '2027-03-28 23:00Z', '2027-03-29 00:00Z');

-- Simulate confirmed, live Supabase sessions, only for this test's users.
update auth.users set email_confirmed_at=now() where id::text like '00000000-0000-4000-8000-00000000000_';
insert into auth.sessions(id,user_id,created_at)
  select id,id,now() from auth.users where id::text like '00000000-0000-4000-8000-00000000000_';
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub','00000000-0000-4000-8000-000000000002','session_id','00000000-0000-4000-8000-000000000002')::text,true);
do $$
declare cols text[]; states text[];
begin
  if (select count(*) from public.bookings where service_id='00000000-0000-4000-8000-000000000005') <> 2 then
    raise exception 'Employee detail RLS must still allow only their own and unassigned confirmed jobs';
  end if;
  select array_agg(status order by status) into states from public.staff_reservation_calendar('2027-03-28','2027-03-29')
  where service_name = 'Calendar test service';
  if states is distinct from array['cancelled','completed','confirmed','in_progress','pending','quality_check','ready_for_pickup','rescheduled'] then
    raise exception 'Unexpected shared calendar or incorrect Prague day boundaries: %', states;
  end if;
  select array_agg(k order by k) into cols from jsonb_object_keys(
    (select to_jsonb(s) from public.staff_reservation_calendar('2027-03-28','2027-03-29') s limit 1)
  ) k;
  if cols is distinct from array['estimated_end_at','service_name','start_at','status'] then
    raise exception 'Unexpected calendar projection: %', cols;
  end if;
  begin
    perform * from public.staff_reservation_calendar('2027-03-01','2027-04-13');
    raise exception 'Calendar accepted a range longer than 42 days';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform * from public.staff_reservation_calendar(null,'2027-03-29');
    raise exception 'Calendar accepted a null bound';
  exception when invalid_parameter_value then null;
  end;
end;
$$;

select set_config('request.jwt.claims', json_build_object('sub','00000000-0000-4000-8000-000000000004','session_id','00000000-0000-4000-8000-000000000004')::text,true);
do $$ begin
  if (select count(*) from public.staff_reservation_calendar('2027-03-28','2027-03-29') where service_name='Calendar test service') <> 8 then
    raise exception 'Admin calendar missing appointments';
  end if;
end $$;

select set_config('request.jwt.claims', json_build_object('sub','00000000-0000-4000-8000-000000000001','session_id','00000000-0000-4000-8000-000000000001')::text,true);
do $$ begin
  if (select count(*) from public.bookings where service_id='00000000-0000-4000-8000-000000000005') <> 1 then
    raise exception 'Customer should retain ordinary access only to their own booking';
  end if;
  begin
    perform * from public.staff_reservation_calendar('2027-03-28','2027-03-29');
    raise exception 'Customer accessed the shared calendar';
  exception when insufficient_privilege then null;
  end;
end $$;

-- A signed-in identity without a corresponding profile must also fail closed.
select set_config('request.jwt.claims', json_build_object('sub','00000000-0000-4000-8000-000000000099','session_id','00000000-0000-4000-8000-000000000099')::text,true);
do $$ begin
  perform * from public.staff_reservation_calendar('2027-03-28','2027-03-29');
  raise exception 'Unprovisioned account accessed the shared calendar';
exception when insufficient_privilege then null;
end $$;

set local role anon;
do $$ begin
  if has_function_privilege(current_user, 'public.staff_reservation_calendar(date,date)', 'execute') then
    raise exception 'Anonymous users have EXECUTE privilege';
  end if;
end $$;
reset role;
rollback;
