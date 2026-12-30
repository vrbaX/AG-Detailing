-- Disposable local database only. All synthetic identities and inquiries roll back.
begin;
insert into auth.users(id, email_confirmed_at)
select id, now() from (values
 ('30000000-0000-4000-8000-000000000001'::uuid),
 ('30000000-0000-4000-8000-000000000002'::uuid),
 ('30000000-0000-4000-8000-000000000003'::uuid)
) u(id);
insert into auth.sessions(id,user_id,created_at)
  select id,id,now() from auth.users where id::text like '30000000-0000-4000-8000-00000000000_';
update public.profiles set role='employee' where id='30000000-0000-4000-8000-000000000002';
update public.profiles set role='admin' where id='30000000-0000-4000-8000-000000000003';

set local role anon;
do $$ declare bad text[]; begin
  if has_any_column_privilege('public.company_inquiries','select,insert,update')
    or has_table_privilege('public.company_inquiries','delete') then raise exception 'Unexpected public grant'; end if;
  perform public.request_company_inquiry(' Demo s.r.o. ','Demo','+420 000 000 000','pravidelna','4-9','oboji','','  Test ');
  perform public.request_company_inquiry('Demo','Demo','000000000','leasing');
  foreach bad slice 1 in array array[
    [' ','Demo','000000000','leasing',null,null,null], ['Demo',null,'000000000','leasing',null,null,null],
    ['Demo','Demo','123','leasing',null,null,null], ['Demo','Demo',null,'leasing',null,null,null],
    ['Demo','Demo','000000000','x',null,null,null], ['Demo','Demo','000000000',null,null,null,null],
    ['Demo','Demo','000000000','leasing','5',null,null], ['Demo','Demo','000000000','leasing',null,'x',null],
    ['Demo','Demo','000000000','leasing',null,null,'x'], [E'De\nmo','Demo','000000000','leasing',null,null,null]
  ] loop
    begin
      perform public.request_company_inquiry(bad[1],bad[2],bad[3],bad[4],bad[5],bad[6],bad[7]);
      raise exception 'Accepted %', bad;
    exception when raise_exception then
      if sqlerrm <> 'Invalid inquiry details' then raise; end if;
    end;
  end loop;
end $$;

set local role authenticated;
do $$ declare person text; begin
  foreach person in array array['30000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000002'] loop
    perform set_config('request.jwt.claims',json_build_object('sub',person,'session_id',person)::text,true);
    if exists (select 1 from public.company_inquiries) then raise exception 'Inquiry visible to a non-admin'; end if;
    update public.company_inquiries set resolved_at=now();
    if found then raise exception 'Inquiry resolved by a non-admin'; end if;
  end loop;
  -- A valid token without a live session must not count as an administrator.
  perform set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000003"}',true);
  if exists (select 1 from public.company_inquiries) then raise exception 'Inquiry visible without a session'; end if;

  perform set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000003","session_id":"30000000-0000-4000-8000-000000000003"}',true);
  if (select count(*) from public.company_inquiries) <> 2 then raise exception 'Admin visibility'; end if;
  if not exists (select 1 from public.company_inquiries where company='Demo s.r.o.' and phone='+420000000000'
    and email is null and message='Test') then raise exception 'Inquiry not cleaned'; end if;
  update public.company_inquiries set resolved_at=now() where need='leasing';
  if not found then raise exception 'Admin cannot resolve'; end if;
  begin
    update public.company_inquiries set company='x';
    raise exception 'Admin rewrote an inquiry';
  exception when insufficient_privilege then null; end;
  begin
    delete from public.company_inquiries;
    raise exception 'Admin deleted an inquiry';
  exception when insufficient_privilege then null; end;
end $$;

set local role anon;
do $$ begin
  for i in 1..58 loop perform public.request_company_inquiry('Demo','Demo','000000000','prodej'); end loop;
  begin
    perform public.request_company_inquiry('Demo','Demo','000000000','prodej');
    raise exception 'No hourly limit';
  exception when raise_exception then
    if sqlerrm <> 'Too many inquiries' then raise; end if;
  end;
end $$;
rollback;
