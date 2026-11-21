-- Apply through the existing Lovable Cloud project after checking its current schema.
-- The starter migration remains the source of truth for the original tables.
begin;

create table public.locations (
  id uuid primary key default gen_random_uuid(),
  city text not null check (char_length(btrim(city)) between 1 and 100),
  country text not null check (char_length(btrim(country)) between 1 and 100),
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  unique (city, country)
);

alter table public.locations enable row level security;
grant select on public.locations to authenticated;
grant all on public.locations to service_role;
create policy "locations: authenticated city catalog" on public.locations
  for select to authenticated using (true);

-- City centroids only. Locations are attached to real profiles by their owners.
insert into public.locations (city, country, latitude, longitude) values
  ('Lisbon', 'Portugal', 38.72, -9.14),
  ('Toronto', 'Canada', 43.65, -79.38),
  ('Nairobi', 'Kenya', -1.29, 36.82),
  ('Bangalore', 'India', 12.97, 77.59),
  ('Berlin', 'Germany', 52.52, 13.40),
  ('San Francisco', 'United States', 37.77, -122.42),
  ('New York', 'United States', 40.71, -74.01),
  ('Los Angeles', 'United States', 34.05, -118.24),
  ('London', 'United Kingdom', 51.51, -0.13),
  ('Paris', 'France', 48.86, 2.35),
  ('Addis Ababa', 'Ethiopia', 9.03, 38.74),
  ('Mexico City', 'Mexico', 19.43, -99.13),
  ('São Paulo', 'Brazil', -23.55, -46.63),
  ('Singapore', 'Singapore', 1.35, 103.82),
  ('Tokyo', 'Japan', 35.68, 139.69),
  ('Sydney', 'Australia', -33.87, 151.21);

alter table public.profiles
  add column location_id uuid references public.locations(id) on delete set null,
  add column startup_stage text check (char_length(startup_stage) <= 100),
  add column startup_description text check (char_length(startup_description) <= 2000);

alter table public.memberships
  add column affiliation text check (affiliation in ('current', 'alumni')),
  add column house text check (char_length(house) <= 100);

alter table public.profile_private
  add column contact_email text check (char_length(contact_email) <= 254),
  add column share_email boolean not null default false,
  add column share_whatsapp boolean not null default false;

alter table public.introduction_requests
  add column reason text check (reason in ('Collaborate', 'Mentoring', 'Hiring', 'Investment', 'Learn'));

create table public.employment_history (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete restrict,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  start_date date,
  end_date date,
  check (end_date is null or start_date is null or end_date >= start_date)
);

create table public.opportunities (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  description text not null check (char_length(btrim(description)) between 1 and 500),
  unique (profile_id, description)
);

create index employment_by_profile on public.employment_history (profile_id);
create index intros_by_recipient on public.introduction_requests (recipient_id, created_at desc);
create index intros_by_requester on public.introduction_requests (requester_id, created_at desc);
-- Earlier requests keep their original history and can still be answered.
create unique index intros_one_new_pending_pair
  on public.introduction_requests (requester_id, recipient_id)
  where status = 'pending' and reason is not null;

alter table public.employment_history enable row level security;
alter table public.opportunities enable row level security;
grant select on public.employment_history, public.opportunities to authenticated;
grant all on public.employment_history, public.opportunities to service_role;

create policy "employment: owner or listed member" on public.employment_history
  for select to authenticated using (
    profile_id = public.my_profile_id()
    or (public.is_approved_member(auth.uid()) and public.profile_is_listed(profile_id))
  );
create policy "opportunities: owner or listed member" on public.opportunities
  for select to authenticated using (
    profile_id = public.my_profile_id()
    or (public.is_approved_member(auth.uid()) and public.profile_is_listed(profile_id))
  );

drop policy "memberships: own, admin, or approved members" on public.memberships;
create policy "memberships: owner, admin, or listed member" on public.memberships
  for select to authenticated using (
    profile_id = public.my_profile_id() or public.has_role(auth.uid(), 'admin')
    or (public.is_approved_member(auth.uid()) and public.profile_is_listed(profile_id))
  );

drop policy "private: own or admin" on public.profile_private;
create policy "private: owner reads" on public.profile_private
  for select to authenticated using (profile_id = public.my_profile_id());

create function public.foundry_shared_contacts(p_profile_id uuid)
returns table(email text, whatsapp text)
language sql stable security definer set search_path = ''
as $$
  select
    case when c.share_email then c.contact_email end,
    case when c.share_whatsapp then c.whatsapp_number end
  from public.profile_private c
  where c.profile_id = p_profile_id
    and public.is_approved_member(auth.uid())
    and public.profile_is_listed(p_profile_id)
    and (c.share_email or c.share_whatsapp)
$$;

-- Existing owner grants remain compatible with the starter until the frontend syncs.
-- This RPC replaces its multi-request editor with one atomic, owner-only update.
create function public.foundry_save_profile(p_data jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_profile uuid := public.my_profile_id();
  v_company uuid;
  v_city public.locations%rowtype;
  v_employment record;
  v_employer uuid;
  v_name text;
  v_skill text;
  v_skill_id uuid;
  v_opportunity text;
begin
  if v_profile is null then raise exception 'Profile required'; end if;
  perform 1 from public.profiles where id = v_profile for update;

  if char_length(btrim(coalesce(p_data->>'full_name', ''))) not between 1 and 120 then
    raise exception 'Enter a name between 1 and 120 characters';
  end if;
  if jsonb_array_length(coalesce(p_data->'skills', '[]')) > 30
    or jsonb_array_length(coalesce(p_data->'employment', '[]')) > 20
    or jsonb_array_length(coalesce(p_data->'opportunities', '[]')) > 20 then
    raise exception 'Too many profile entries';
  end if;

  v_name := nullif(btrim(p_data->>'company'), '');
  if v_name is not null then
    insert into public.companies(name) values (v_name) on conflict (name) do nothing;
    select id into strict v_company from public.companies where name = v_name;
  end if;
  if nullif(p_data->>'location_id', '') is not null then
    select * into strict v_city from public.locations where id = (p_data->>'location_id')::uuid;
  end if;

  update public.profiles set
    full_name = btrim(p_data->>'full_name'),
    photo_url = nullif(btrim(p_data->>'photo_url'), ''),
    headline = nullif(btrim(p_data->>'headline'), ''),
    industry = nullif(btrim(p_data->>'industry'), ''),
    bio = nullif(btrim(p_data->>'bio'), ''),
    linkedin_url = nullif(btrim(p_data->>'linkedin_url'), ''),
    company_id = v_company,
    startup_stage = nullif(btrim(p_data->>'startup_stage'), ''),
    startup_description = nullif(btrim(p_data->>'startup_description'), ''),
    location_id = v_city.id,
    city = coalesce(v_city.city, nullif(btrim(p_data->>'city'), '')),
    country = coalesce(v_city.country, nullif(btrim(p_data->>'country'), '')),
    visibility = (p_data->>'visibility')::public.profile_visibility
  where id = v_profile;

  insert into public.profile_private (profile_id, contact_email, whatsapp_number, share_email, share_whatsapp)
    values (
      v_profile,
      nullif(btrim(p_data->>'contact_email'), ''),
      nullif(btrim(p_data->>'whatsapp_number'), ''),
      coalesce((p_data->>'share_email')::boolean, false)
        and nullif(btrim(p_data->>'contact_email'), '') is not null,
      coalesce((p_data->>'share_whatsapp')::boolean, false)
        and nullif(btrim(p_data->>'whatsapp_number'), '') is not null
    )
  on conflict (profile_id) do update set
    contact_email = excluded.contact_email,
    whatsapp_number = excluded.whatsapp_number,
    share_email = excluded.share_email,
    share_whatsapp = excluded.share_whatsapp;

  delete from public.profile_skills where profile_id = v_profile;
  for v_skill in select distinct btrim(value)
    from jsonb_array_elements_text(coalesce(p_data->'skills', '[]'))
    where btrim(value) <> '' order by 1 loop
    insert into public.skills(name) values (v_skill) on conflict (name) do nothing;
    select id into strict v_skill_id from public.skills where name = v_skill;
    insert into public.profile_skills values (v_profile, v_skill_id);
  end loop;

  delete from public.employment_history where profile_id = v_profile;
  -- Resolve all employers in sorted order before rebuilding the member's history.
  insert into public.companies(name)
    select distinct btrim(e.company)
    from jsonb_to_recordset(coalesce(p_data->'employment', '[]')) as e(company text)
    order by 1 on conflict (name) do nothing;
  for v_employment in select * from jsonb_to_recordset(coalesce(p_data->'employment', '[]'))
      as e(company text, title text, start_date date, end_date date) loop
    select id into strict v_employer from public.companies where name = btrim(v_employment.company);
    insert into public.employment_history(profile_id, company_id, title, start_date, end_date)
      values (v_profile, v_employer, btrim(v_employment.title), v_employment.start_date, v_employment.end_date);
  end loop;

  delete from public.opportunities where profile_id = v_profile;
  for v_opportunity in select distinct btrim(value)
    from jsonb_array_elements_text(coalesce(p_data->'opportunities', '[]'))
    where btrim(value) <> '' loop
    insert into public.opportunities(profile_id, description) values (v_profile, v_opportunity);
  end loop;
end $$;

create function public.foundry_set_affiliation(p_profile_id uuid, p_affiliation text, p_house text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'Forbidden'; end if;
  update public.memberships set affiliation = p_affiliation, house = nullif(btrim(p_house), '')
    where profile_id = p_profile_id;
  if not found then raise exception 'Membership not found'; end if;
end $$;

revoke execute on function public.foundry_shared_contacts(uuid),
  public.foundry_save_profile(jsonb), public.foundry_set_affiliation(uuid, text, text)
  from public, anon;
grant execute on function public.foundry_shared_contacts(uuid),
  public.foundry_save_profile(jsonb), public.foundry_set_affiliation(uuid, text, text)
  to authenticated;

-- Evaluate authorization predicates without allowing anonymous enumeration.
revoke execute on function public.has_role(uuid, public.app_role), public.my_profile_id(),
  public.is_approved_member(uuid), public.profile_is_listed(uuid) from public, anon;
grant execute on function public.has_role(uuid, public.app_role), public.my_profile_id(),
  public.is_approved_member(uuid), public.profile_is_listed(uuid) to authenticated;

-- Restrict participant updates at the column level and allow a single decision.
revoke update on public.introduction_requests from authenticated;
grant update (status) on public.introduction_requests to authenticated;
create or replace function public.intro_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.status <> 'pending' or new.status not in ('accepted', 'declined') then
    raise exception 'Only pending requests can be answered';
  end if;
  if row(new.id, new.requester_id, new.recipient_id, new.reason, new.message, new.created_at)
    is distinct from row(old.id, old.requester_id, old.recipient_id, old.reason, old.message, old.created_at) then
    raise exception 'Only status can be changed';
  end if;
  new.updated_at = now();
  return new;
end $$;

drop policy "intros: participants or admin" on public.introduction_requests;
create policy "intros: participants read" on public.introduction_requests
  for select to authenticated using (
    requester_id = public.my_profile_id() or recipient_id = public.my_profile_id()
  );

drop policy "intros: approved members create own" on public.introduction_requests;
create policy "intros: approved members request a listed account" on public.introduction_requests
  for insert to authenticated with check (
    requester_id = public.my_profile_id() and status = 'pending'
    and public.is_approved_member(auth.uid()) and public.profile_is_listed(recipient_id)
    and exists (select 1 from public.profiles p where p.id = recipient_id and not p.is_demo)
  );

drop policy "intros: recipient responds" on public.introduction_requests;
create policy "intros: recipient responds" on public.introduction_requests
  for update to authenticated using (
    recipient_id = public.my_profile_id() and status = 'pending'
    and public.is_approved_member(auth.uid())
  )
  with check (recipient_id = public.my_profile_id() and status in ('accepted', 'declined'));

-- Demo-only backfill; no affiliation or location is assumed for real profiles.
update public.profiles p set location_id = l.id
  from public.locations l where p.is_demo and p.city = l.city and p.country = l.country;
update public.memberships m set affiliation = case
  when m.profile_id in ('00000000-0000-0000-0000-0000000000d4', '00000000-0000-0000-0000-0000000000d5')
  then 'alumni' else 'current' end
  from public.profiles p where p.id = m.profile_id and p.is_demo;

commit;
