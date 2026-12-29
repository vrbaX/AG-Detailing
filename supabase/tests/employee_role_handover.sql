-- Disposable local database only. Synthetic fixtures roll back.
begin;
insert into auth.users(id) values
 ('10000000-0000-4000-8000-000000000001'),
 ('10000000-0000-4000-8000-000000000002'),
 ('10000000-0000-4000-8000-000000000003'),
 ('10000000-0000-4000-8000-000000000004');
update public.profiles set role='admin' where id='10000000-0000-4000-8000-000000000001';
update public.profiles set role='employee' where id in ('10000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000003');
insert into public.service_catalog(id,name,estimated_minutes) values ('10000000-0000-4000-8000-000000000005','Handover test',60);
insert into public.bookings(id, service_id, guest_name, guest_phone, status, assigned_employee_id, assigned_at, assigned_by, start_at, estimated_end_at, blocked_until)
select id::uuid,'10000000-0000-4000-8000-000000000005','Test','000000000',status,
 '10000000-0000-4000-8000-000000000002',now(),'10000000-0000-4000-8000-000000000001',
 '2027-01-03 10:00Z','2027-01-03 11:00Z','2027-01-03 12:00Z'
from (values
 ('10000000-0000-4000-8000-000000000011','confirmed'),
 ('10000000-0000-4000-8000-000000000012','in_progress'),
 ('10000000-0000-4000-8000-000000000013','quality_check'),
 ('10000000-0000-4000-8000-000000000014','ready_for_pickup'),
 ('10000000-0000-4000-8000-000000000015','rescheduled'),
 ('10000000-0000-4000-8000-000000000016','pending'),
 ('10000000-0000-4000-8000-000000000017','completed'),
 ('10000000-0000-4000-8000-000000000018','cancelled')
) v(id,status);
insert into public.job_updates(booking_id,author_id,status,message,visible_to_customer)
values ('10000000-0000-4000-8000-000000000012','10000000-0000-4000-8000-000000000002','in_progress','Existing history',true);
-- Simulate confirmed, live Supabase sessions, only for this test's users.
update auth.users set email_confirmed_at=now() where id::text like '10000000-0000-4000-8000-00000000000_';
insert into auth.sessions(id,user_id,created_at)
  select id,id,now() from auth.users where id::text like '10000000-0000-4000-8000-00000000000_';
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub','10000000-0000-4000-8000-000000000004','session_id','10000000-0000-4000-8000-000000000004')::text,true);
do $$ begin
  begin
    perform public.admin_demote_employee('10000000-0000-4000-8000-000000000002','{}');
    raise exception 'Customer bypassed permissions';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims', json_build_object('sub','10000000-0000-4000-8000-000000000099','session_id','10000000-0000-4000-8000-000000000099')::text,true);
do $$ begin
  begin
    perform public.admin_set_user_role('10000000-0000-4000-8000-000000000002','customer');
    raise exception 'Unprovisioned account bypassed permissions';
  exception when insufficient_privilege then null; end;
  begin
    perform public.admin_demote_employee('10000000-0000-4000-8000-000000000002','{}');
    raise exception 'Unprovisioned account bypassed permissions';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims', json_build_object('sub','10000000-0000-4000-8000-000000000002','session_id','10000000-0000-4000-8000-000000000002')::text,true);
do $$ begin
  begin
    perform public.admin_demote_employee('10000000-0000-4000-8000-000000000003','{}');
    raise exception 'Employee bypassed permissions';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims', json_build_object('sub','10000000-0000-4000-8000-000000000001','session_id','10000000-0000-4000-8000-000000000001')::text,true);
do $$
declare ids uuid[]; released int;
begin
  begin
    perform public.admin_set_user_role('10000000-0000-4000-8000-000000000002','customer');
    raise exception 'Legacy path allowed implicit handover';
  exception when raise_exception then
    if sqlerrm not like 'Reassign or complete%' then raise; end if;
  end;
  begin
    perform public.admin_demote_employee('10000000-0000-4000-8000-000000000002','{}');
    raise exception 'Accepted stale confirmation';
  exception when serialization_failure then null; end;
  if (select role from public.profiles where id='10000000-0000-4000-8000-000000000002') <> 'employee' then raise exception 'Stale confirmation changed role'; end if;
  select array_agg(id) into ids from public.bookings where service_id='10000000-0000-4000-8000-000000000005' and status not in ('completed','cancelled');
  released := public.admin_demote_employee('10000000-0000-4000-8000-000000000002',ids);
  if released <> 6 then raise exception 'Wrong released count'; end if;
  if (select role from public.profiles where id='10000000-0000-4000-8000-000000000002') <> 'customer' then raise exception 'Demotion failed'; end if;
  if (select count(*) from public.bookings where id=any(ids) and assigned_employee_id is null and assigned_at is null and assigned_by is null and start_at='2027-01-03 10:00Z') <> 6 then raise exception 'Jobs lost or still assigned'; end if;
  if (select array_agg(status order by status) from public.bookings where id=any(ids)) is distinct from array['confirmed','in_progress','pending','quality_check','ready_for_pickup','rescheduled'] then raise exception 'Statuses changed'; end if;
  if (select count(*) from public.bookings where service_id='10000000-0000-4000-8000-000000000005' and status in ('completed','cancelled') and assigned_employee_id='10000000-0000-4000-8000-000000000002') <> 2 then raise exception 'Historical assignments lost'; end if;
  if (select count(*) from public.job_updates where booking_id=any(ids) and not visible_to_customer) <> 6 then raise exception 'Internal handover audit missing'; end if;
  if (select count(*) from public.job_updates where booking_id=any(ids) and message='Existing history') <> 1 then raise exception 'Prior job history lost'; end if;
  begin
    perform public.admin_assign_booking('10000000-0000-4000-8000-000000000011','10000000-0000-4000-8000-000000000002');
    raise exception 'Assigned to demoted employee';
  exception when raise_exception then if sqlerrm not like 'Selected user is not%' then raise; end if; end;
  perform public.admin_assign_booking('10000000-0000-4000-8000-000000000012','10000000-0000-4000-8000-000000000003');
  if (select status from public.bookings where id='10000000-0000-4000-8000-000000000012') <> 'in_progress' then raise exception 'New handoff lost progress'; end if;
end $$;
select set_config('request.jwt.claims', json_build_object('sub','10000000-0000-4000-8000-000000000002','session_id','10000000-0000-4000-8000-000000000002')::text,true);
do $$ begin
  if (select count(*) from public.bookings where service_id='10000000-0000-4000-8000-000000000005') <> 0 then raise exception 'Demoted user retained staff visibility'; end if;
  begin
    perform public.claim_booking('10000000-0000-4000-8000-000000000011');
    raise exception 'Demoted customer claimed work';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims', json_build_object('sub','10000000-0000-4000-8000-000000000003','session_id','10000000-0000-4000-8000-000000000003')::text,true);
select public.claim_booking('10000000-0000-4000-8000-000000000011');
set local role anon;
do $$ begin
  if has_function_privilege(current_user,'public.admin_demote_employee(uuid,uuid[])','execute') then raise exception 'Anonymous EXECUTE'; end if;
end $$;
reset role;
rollback;
