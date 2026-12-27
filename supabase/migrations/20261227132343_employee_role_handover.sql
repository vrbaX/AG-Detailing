-- Explicit admin handover before removing employee access. Keep the ordinary
-- role-change RPC guarded; never cancel or mark reservations complete here.
begin;

create schema if not exists ag_staff_private;
revoke all on schema ag_staff_private from public, anon, authenticated;
grant usage on schema ag_staff_private to authenticated;

create or replace function ag_staff_private.demote_employee(p_user_id uuid, p_expected_booking_ids uuid[])
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_role text;
  v_actual uuid[];
  v_expected uuid[];
  v_count integer;
begin
  if v_actor is null or public.current_user_role() is distinct from 'admin' then
    raise exception 'Only administrators can manage user roles' using errcode = '42501';
  end if;
  if p_user_id is null or p_user_id = v_actor then
    raise exception 'Administrators cannot change their own role';
  end if;
  -- Claim and assignment take a share lock on this same row before touching
  -- bookings, so they cannot assign new work to an employee being demoted.
  select role into v_role from public.profiles where id = p_user_id for update;
  if v_role is distinct from 'employee' then
    raise exception 'Selected user is not an active employee';
  end if;
  select coalesce(array_agg(id order by id), '{}'::uuid[]) into v_actual
  from (
    select id from public.bookings
    where assigned_employee_id = p_user_id and status not in ('completed','cancelled')
    order by id for update
  ) locked;
  select coalesce(array_agg(id order by id), '{}'::uuid[]) into v_expected
  from unnest(p_expected_booking_ids) as id;
  if p_expected_booking_ids is null or v_actual is distinct from v_expected then
    raise exception 'Employee assignments changed; review and confirm again' using errcode = '40001';
  end if;
  with released as (
    update public.bookings set assigned_employee_id = null, assigned_at = null, assigned_by = null
    where id = any(v_actual)
    returning id, status
  )
  insert into public.job_updates(booking_id, author_id, status, message, visible_to_customer)
  select id, v_actor, status,
    'Administrátor převzal správu zakázky po změně role zaměstnance. Stav zakázky zůstává zachován.',
    false
  from released;
  get diagnostics v_count = row_count;
  update public.profiles set role = 'customer' where id = p_user_id;
  return v_count;
end;
$$;
revoke all on function ag_staff_private.demote_employee(uuid,uuid[]) from public, anon, authenticated;
grant execute on function ag_staff_private.demote_employee(uuid,uuid[]) to authenticated;

create or replace function public.admin_demote_employee(p_user_id uuid, p_expected_booking_ids uuid[])
returns integer language sql security invoker set search_path = '' as $$
  select ag_staff_private.demote_employee(p_user_id, p_expected_booking_ids);
$$;
revoke all on function public.admin_demote_employee(uuid,uuid[]) from public, anon, authenticated;
grant execute on function public.admin_demote_employee(uuid,uuid[]) to authenticated;

-- Preserve the existing normal path while making checks fail closed even for
-- a signed-in identity with no profile.
create or replace function public.admin_set_user_role(p_user_id uuid,p_role text)
returns void language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_current_role text;
begin
 if v_actor is null or public.current_user_role() is distinct from 'admin' then raise exception 'Only administrators can manage user roles' using errcode='42501'; end if;
 if p_role is null or p_role not in ('customer','employee') then raise exception 'Administrators can only assign customer or employee roles'; end if;
 if p_user_id=v_actor then raise exception 'Administrators cannot change their own role'; end if;
 select role into v_current_role from public.profiles where id=p_user_id for update;
 if not found then raise exception 'User profile not found'; end if;
 if v_current_role='admin' then raise exception 'Administrator roles cannot be changed here'; end if;
 if v_current_role='employee' and p_role='customer' and exists(select 1 from public.bookings where assigned_employee_id=p_user_id and status not in ('completed','cancelled')) then raise exception 'Reassign or complete this employee active jobs before removing employee access'; end if;
 update public.profiles set role=p_role where id=p_user_id;
end; $$;

create or replace function public.claim_booking(p_booking_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_role text;
begin
 select role into v_role from public.profiles where id=v_actor for share;
 if v_actor is null or v_role is distinct from 'employee' then raise exception 'Only employees can claim available jobs' using errcode='42501'; end if;
 update public.bookings set assigned_employee_id=v_actor,assigned_at=now(),assigned_by=v_actor where id=p_booking_id and status='confirmed' and assigned_employee_id is null;
 if not found then raise exception 'This job is no longer available'; end if;
 insert into public.job_updates(booking_id,author_id,status,message,visible_to_customer) values(p_booking_id,v_actor,'confirmed','Zakázku převzal člen týmu.',true);
end; $$;

-- Existing latest assignment function, with the employee-role check locked.
create or replace function public.admin_assign_booking(p_booking_id uuid,p_employee_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_status text; v_old_employee uuid; v_next_status text; v_employee_role text;
begin
 if v_actor is null or public.current_user_role() is distinct from 'admin' then raise exception 'Only administrators can assign jobs' using errcode='42501'; end if;
 if p_employee_id is not null then
  select role into v_employee_role from public.profiles where id=p_employee_id for share;
  if v_employee_role is distinct from 'employee' then raise exception 'Selected user is not an active employee'; end if;
 end if;
 select status,assigned_employee_id into v_status,v_old_employee from public.bookings where id=p_booking_id for update;
 if not found then raise exception 'Booking not found'; end if;
 if v_status in ('completed','cancelled') then raise exception 'Completed or cancelled jobs cannot be reassigned'; end if;
 if p_employee_id is null and v_status not in ('pending','confirmed') then raise exception 'Active work must be reassigned directly to another employee'; end if;
 v_next_status:=case when p_employee_id is not null and v_status='pending' then 'confirmed' else v_status end;
 update public.bookings
 set assigned_employee_id=p_employee_id,
     assigned_at=case when p_employee_id is null then null else now() end,
     assigned_by=case when p_employee_id is null then null else v_actor end,
     status=v_next_status
 where id=p_booking_id;
 insert into public.job_updates(booking_id,author_id,status,message,visible_to_customer)
 values(p_booking_id,v_actor,v_next_status,
   case when p_employee_id is null then 'Zakázka byla uvolněna do nabídky zaměstnancům.'
        when v_old_employee is null and v_status='pending' then 'Administrátor potvrdil termín a přiřadil zakázku členovi týmu.'
        when v_old_employee is null then 'Zakázka byla přiřazena členovi týmu.'
        else 'Administrátor změnil přiřazení zakázky.' end,true);
end; $$;
commit;
