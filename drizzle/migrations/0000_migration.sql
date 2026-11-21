create type public.app_role as enum ('admin','member');
create type public.membership_status as enum ('pending','approved','rejected');
create type public.profile_visibility as enum ('members','hidden');
create type public.intro_status as enum ('pending','accepted','declined');

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) between 1 and 200),
  website text,
  created_at timestamptz not null default now()
);
grant select, insert on public.companies to authenticated;
grant all on public.companies to service_role;
alter table public.companies enable row level security;

create table public.skills (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) between 1 and 100)
);
grant select, insert on public.skills to authenticated;
grant all on public.skills to service_role;
alter table public.skills enable row level security;

create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete cascade,
  is_demo boolean not null default false,
  full_name text not null default '' check (char_length(full_name) <= 120),
  photo_url text check (photo_url is null or char_length(photo_url) <= 500),
  headline text check (headline is null or char_length(headline) <= 200),
  company_id uuid references public.companies(id) on delete set null,
  industry text check (industry is null or char_length(industry) <= 100),
  city text check (city is null or char_length(city) <= 100),
  country text check (country is null or char_length(country) <= 100),
  linkedin_url text check (linkedin_url is null or char_length(linkedin_url) <= 300),
  bio text check (bio is null or char_length(bio) <= 4000),
  visibility public.profile_visibility not null default 'members',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;

-- private contact fields live separately so directory queries never expose them
create table public.profile_private (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  whatsapp_number text check (whatsapp_number is null or char_length(whatsapp_number) <= 30),
  updated_at timestamptz not null default now()
);
grant select, insert, update on public.profile_private to authenticated;
grant all on public.profile_private to service_role;
alter table public.profile_private enable row level security;

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles(id) on delete cascade,
  status public.membership_status not null default 'pending',
  approved_by uuid,
  approved_at timestamptz,
  created_at timestamptz not null default now()
);
grant select on public.memberships to authenticated;
grant all on public.memberships to service_role;
alter table public.memberships enable row level security;

create table public.profile_skills (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  skill_id uuid not null references public.skills(id) on delete cascade,
  primary key (profile_id, skill_id)
);
grant select, insert, delete on public.profile_skills to authenticated;
grant all on public.profile_skills to service_role;
alter table public.profile_skills enable row level security;

create table public.introduction_requests (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  message text not null check (char_length(message) between 1 and 2000),
  status public.intro_status not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (requester_id <> recipient_id)
);
grant select, insert, update on public.introduction_requests to authenticated;
grant all on public.introduction_requests to service_role;
alter table public.introduction_requests enable row level security;

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

-- helpers
create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;

create or replace function public.my_profile_id()
returns uuid language sql stable security definer set search_path = public as $$
  select id from public.profiles where user_id = auth.uid()
$$;

create or replace function public.is_approved_member(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles p join public.memberships m on m.profile_id = p.id
    where p.user_id = _user_id and m.status = 'approved'
  )
$$;

create or replace function public.profile_is_listed(_profile_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles p join public.memberships m on m.profile_id = p.id
    where p.id = _profile_id and m.status = 'approved' and p.visibility = 'members'
  )
$$;

-- policies
create policy "user_roles: read own" on public.user_roles for select to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(), 'admin'));

create policy "profiles: read own, admin, or listed for approved members" on public.profiles for select to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(), 'admin')
         or (public.is_approved_member(auth.uid()) and public.profile_is_listed(id)));
create policy "profiles: insert own" on public.profiles for insert to authenticated
  with check (user_id = auth.uid() and is_demo = false);
create policy "profiles: update own" on public.profiles for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and is_demo = false);

create policy "private: own or admin" on public.profile_private for select to authenticated
  using (profile_id = public.my_profile_id() or public.has_role(auth.uid(), 'admin'));
create policy "private: insert own" on public.profile_private for insert to authenticated
  with check (profile_id = public.my_profile_id());
create policy "private: update own" on public.profile_private for update to authenticated
  using (profile_id = public.my_profile_id()) with check (profile_id = public.my_profile_id());

create policy "memberships: own, admin, or approved members" on public.memberships for select to authenticated
  using (profile_id = public.my_profile_id() or public.has_role(auth.uid(), 'admin')
         or public.is_approved_member(auth.uid()));

create policy "companies: read" on public.companies for select to authenticated using (true);
create policy "companies: create" on public.companies for insert to authenticated with check (true);
create policy "skills: read" on public.skills for select to authenticated using (true);
create policy "skills: create" on public.skills for insert to authenticated with check (true);

create policy "profile_skills: read" on public.profile_skills for select to authenticated
  using (profile_id = public.my_profile_id() or public.has_role(auth.uid(), 'admin')
         or (public.is_approved_member(auth.uid()) and public.profile_is_listed(profile_id)));
create policy "profile_skills: add own" on public.profile_skills for insert to authenticated
  with check (profile_id = public.my_profile_id());
create policy "profile_skills: remove own" on public.profile_skills for delete to authenticated
  using (profile_id = public.my_profile_id());

create policy "intros: participants or admin" on public.introduction_requests for select to authenticated
  using (requester_id = public.my_profile_id() or recipient_id = public.my_profile_id()
         or public.has_role(auth.uid(), 'admin'));
create policy "intros: approved members create own" on public.introduction_requests for insert to authenticated
  with check (requester_id = public.my_profile_id() and status = 'pending'
              and public.is_approved_member(auth.uid()) and public.profile_is_listed(recipient_id));
create policy "intros: recipient responds" on public.introduction_requests for update to authenticated
  using (recipient_id = public.my_profile_id())
  with check (recipient_id = public.my_profile_id());

-- recipient may only change status
create or replace function public.intro_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.requester_id <> old.requester_id or new.recipient_id <> old.recipient_id or new.message <> old.message then
    raise exception 'Only status can be changed';
  end if;
  new.updated_at = now();
  return new;
end $$;
create trigger intro_guard before update on public.introduction_requests
  for each row execute function public.intro_guard();

create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin new.updated_at = now(); return new; end $$;
create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();
create trigger private_touch before update on public.profile_private for each row execute function public.touch_updated_at();

-- auto-create profile + pending membership on signup
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare pid uuid;
begin
  insert into public.profiles (user_id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''))
  returning id into pid;
  insert into public.memberships (profile_id) values (pid);
  insert into public.user_roles (user_id, role) values (new.id, 'member');
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- safe admin approval
create or replace function public.set_membership_status(_profile_id uuid, _status public.membership_status)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then
    raise exception 'Forbidden';
  end if;
  update public.memberships
    set status = _status,
        approved_by = case when _status = 'approved' then auth.uid() else null end,
        approved_at = case when _status = 'approved' then now() else null end
  where profile_id = _profile_id;
end $$;
revoke execute on function public.set_membership_status(uuid, public.membership_status) from public, anon;
grant execute on function public.set_membership_status(uuid, public.membership_status) to authenticated;

-- DEMO DATA (fictional)
insert into public.companies (id, name) values
  ('00000000-0000-0000-0000-0000000000c1','Demo Co: Lumen Grid'),
  ('00000000-0000-0000-0000-0000000000c2','Demo Co: Harbor Bio'),
  ('00000000-0000-0000-0000-0000000000c3','Demo Co: Quill Ledger');
insert into public.skills (name) values ('Fundraising'),('Product'),('Engineering'),('Sales'),('Operations');
insert into public.profiles (id, is_demo, full_name, headline, company_id, industry, city, country, bio) values
  ('00000000-0000-0000-0000-0000000000d1', true, '[Demo] Ada Fictional', 'Founder & CEO (demo profile)', '00000000-0000-0000-0000-0000000000c1', 'Energy', 'Lisbon', 'Portugal', 'Fictional demonstration profile.'),
  ('00000000-0000-0000-0000-0000000000d2', true, '[Demo] Ben Placeholder', 'CTO (demo profile)', '00000000-0000-0000-0000-0000000000c2', 'Biotech', 'Toronto', 'Canada', 'Fictional demonstration profile.'),
  ('00000000-0000-0000-0000-0000000000d3', true, '[Demo] Cleo Sample', 'Co-founder (demo profile)', '00000000-0000-0000-0000-0000000000c3', 'Fintech', 'Nairobi', 'Kenya', 'Fictional demonstration profile.'),
  ('00000000-0000-0000-0000-0000000000d4', true, '[Demo] Dev Example', 'Founder (demo profile)', null, 'Climate', 'Bangalore', 'India', 'Fictional demonstration profile.'),
  ('00000000-0000-0000-0000-0000000000d5', true, '[Demo] Eva Mock', 'Operator (demo profile)', null, 'SaaS', 'Berlin', 'Germany', 'Fictional demonstration profile.');
insert into public.memberships (profile_id, status, approved_at)
  select id, 'approved', now() from public.profiles where is_demo;