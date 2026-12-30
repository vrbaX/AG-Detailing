-- Run once after secure_account_access. Company cooperation starts with an
-- inquiry, so it has no vehicle, service or time and never blocks the calendar.
begin;

create table public.company_inquiries (
  id uuid primary key default gen_random_uuid(),
  company text not null check (length(btrim(company)) between 1 and 100),
  contact_name text not null check (length(btrim(contact_name)) between 1 and 100),
  phone text not null check (phone ~ '^[+]?[0-9]{9,15}$'),
  email text check (length(email) <= 254 and email ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'),
  need text not null check (need in ('pravidelna','jednorazova','leasing','prodej')),
  fleet_size text check (fleet_size in ('1-3','4-9','10+')),
  fleet_type text check (fleet_type in ('osobni','dodavky','oboji')),
  message text check (length(message) <= 1000),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index company_inquiries_created_at_idx on public.company_inquiries(created_at desc);

-- Only a verified administrator reads inquiries. The single writable column
-- marks one as resolved or open again.
alter table public.company_inquiries enable row level security;
revoke all on public.company_inquiries from public, anon, authenticated;
grant select on public.company_inquiries to authenticated;
grant update(resolved_at) on public.company_inquiries to authenticated;
create policy "Admins read company inquiries" on public.company_inquiries
  for select to authenticated using ((select public.current_user_role()) = 'admin');
create policy "Admins resolve company inquiries" on public.company_inquiries
  for update to authenticated using ((select public.current_user_role()) = 'admin')
  with check ((select public.current_user_role()) = 'admin');

-- Visitors can only add an inquiry, with or without an account.
create function ag_guest_private.request_company_inquiry(
  p_company text, p_contact_name text, p_phone text, p_need text,
  p_fleet_size text default null, p_fleet_type text default null,
  p_email text default null, p_message text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_phone text := regexp_replace(p_phone, '[[:space:]()-]', '', 'g');
begin
  if p_company ~ '[[:cntrl:]]' or p_contact_name ~ '[[:cntrl:]]' or length(p_phone) > 30 then
    raise exception 'Invalid inquiry details';
  end if;
  -- Bookings are limited by free time slots. Inquiries need a limit of their own.
  if (select count(*) from public.company_inquiries where created_at > now() - interval '1 hour') >= 60 then
    raise exception 'Too many inquiries';
  end if;
  insert into public.company_inquiries(company, contact_name, phone, email, need, fleet_size, fleet_type, message)
  values (btrim(p_company), btrim(p_contact_name), v_phone, nullif(btrim(p_email), ''), p_need,
          p_fleet_size, p_fleet_type, nullif(btrim(p_message), ''));
exception when check_violation or not_null_violation then
  raise exception 'Invalid inquiry details';
end;
$$;
create function public.request_company_inquiry(
  p_company text, p_contact_name text, p_phone text, p_need text,
  p_fleet_size text default null, p_fleet_type text default null,
  p_email text default null, p_message text default null)
returns void language sql security invoker set search_path = '' as $$
  select ag_guest_private.request_company_inquiry(p_company, p_contact_name, p_phone, p_need,
    p_fleet_size, p_fleet_type, p_email, p_message);
$$;
revoke all on function public.request_company_inquiry(text,text,text,text,text,text,text,text),
  ag_guest_private.request_company_inquiry(text,text,text,text,text,text,text,text) from public;
grant execute on function public.request_company_inquiry(text,text,text,text,text,text,text,text),
  ag_guest_private.request_company_inquiry(text,text,text,text,text,text,text,text) to anon, authenticated;

notify pgrst, 'reload schema';
commit;
