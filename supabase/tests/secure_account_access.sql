-- Disposable local database only. All synthetic identities and work roll back.
begin;
insert into auth.users(id, email_confirmed_at, raw_user_meta_data)
select id, now(), '{"role":"admin","full_name":"Demo"}'::jsonb
from (values
 ('20000000-0000-4000-8000-000000000001'::uuid),
 ('20000000-0000-4000-8000-000000000002'::uuid),
 ('20000000-0000-4000-8000-000000000003'::uuid),
 ('20000000-0000-4000-8000-000000000004'::uuid)
) u(id);
insert into auth.sessions(id,user_id,created_at)
  select id,id,now() from auth.users where id::text like '20000000-0000-4000-8000-00000000000_';
do $$ begin
  if (select count(*) from public.profiles where role='customer' and id::text like '20000000-0000-4000-8000-00000000000_') <> 4 then
    raise exception 'Incorrect signup roles';
  end if;
end $$;
update public.profiles set role='employee' where id='20000000-0000-4000-8000-000000000003';
update public.profiles set role='admin' where id='20000000-0000-4000-8000-000000000004';
insert into public.service_catalog(id,name,estimated_minutes) values ('20000000-0000-4000-8000-000000000005','Demo service',60);
set local role anon;
do $$ begin
  if has_table_privilege('public.profiles','select') or has_any_column_privilege('public.bookings','select')
    or has_function_privilege('public.current_user_role()', 'execute') then raise exception 'Unexpected public grant'; end if;
  perform public.request_guest_booking('Demo service',localtimestamp+interval '4 days','Demo','000000000');
end $$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"20000000-0000-4000-8000-000000000001","session_id":"20000000-0000-4000-8000-000000000001"}',true);
do $$ declare car uuid; job uuid;
begin
  if has_column_privilege('public.profiles','role','update') or has_column_privilege('public.bookings','staff_note','select')
     or has_column_privilege('public.vehicles','owner_id','update') then raise exception 'Unexpected column grant'; end if;
  insert into public.vehicles(owner_id,make,model) values (auth.uid(),'Demo','Test') returning id into car;
  job := public.request_booking(car,'20000000-0000-4000-8000-000000000005',now()+interval '2 days','Demo');
  if (select count(id) from public.bookings) <> 1 then raise exception 'Owner visibility'; end if;
  begin
    perform public.admin_reschedule_booking(job,now()+interval '10 days');
    raise exception 'Customer reschedule';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims','{"sub":"20000000-0000-4000-8000-000000000002","session_id":"20000000-0000-4000-8000-000000000002"}',true);
do $$ begin
  if exists(select from public.bookings) or exists(select from public.vehicles) or exists(select from public.job_updates)
    or (select count(*) from public.profiles)<>1 then raise exception 'Cross-account visibility'; end if;
end $$;
reset role;
update public.bookings set status='confirmed' where customer_id='20000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"20000000-0000-4000-8000-000000000003","session_id":"20000000-0000-4000-8000-000000000003"}',true);
do $$ declare job uuid;
begin
  select id into strict job from public.bookings;
  perform public.claim_booking(job);
  perform public.staff_update_booking_status(job,'in_progress');
  begin
    perform public.staff_update_booking_status(job,'completed');
    raise exception 'Employee skipped stages';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
update auth.sessions set created_at=now()-interval '13 hours' where user_id='20000000-0000-4000-8000-000000000004';
update auth.users set email_confirmed_at=null where id='20000000-0000-4000-8000-000000000002';
delete from auth.sessions where user_id='20000000-0000-4000-8000-000000000003';
set local role authenticated;
do $$ declare claims jsonb;
begin
  -- Missing, unrelated, unconfirmed, revoked, and too old.
  for claims in select jsonb_build_object('sub','20000000-0000-4000-8000-00000000000'||u,
    'session_id','20000000-0000-4000-8000-00000000000'||s)
    from (values ('1',null),('1','2'),('2','2'),('3','3'),('4','4')) t(u,s)
  loop
    perform set_config('request.jwt.claims',claims::text,true);
    if public.current_user_role() is not null or exists(select from public.profiles)
      or exists(select from public.bookings) or exists(select from public.vehicles)
      or exists(select from public.job_updates) then raise exception 'Session still active'; end if;
    begin
      perform public.staff_update_booking_status(null,'confirmed');
      raise exception 'Unauthorized job change';
    exception when insufficient_privilege then null; end;
    begin
      perform public.admin_reschedule_booking(null, now()+interval '7 days');
      raise exception 'Unauthorized slot change';
    exception when insufficient_privilege then null; end;
    begin
      perform public.request_booking(null,null,now()+interval '5 days');
      raise exception 'Unauthorized request';
    exception when insufficient_privilege then null; end;
    begin
      perform public.admin_set_user_role('20000000-0000-4000-8000-000000000001','employee');
      raise exception 'Unauthorized role change';
    exception when insufficient_privilege then null; end;
  end loop;
end $$;
reset role;
rollback;
