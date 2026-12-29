/*
 * The campus map's tables, and who may read and change them. docs/plan.md says why they are as they are.
 *
 * Run it once in the SQL editor of a new Supabase project, then buildings.sql and seed.sql. To let somebody into the dashboard, add them
 * under Authentication, then run this with their email:
 *
 *   insert into public.admins (user_id, email)
 *   select id, email from auth.users where email = 'admin@example.com';
 */

-- Tables -------------------------------------------------------------------

create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.buildings (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique default 'new-' || left(gen_random_uuid()::text, 8),
  name text not null check (name <> ''),
  detail text not null default '',
  local_name text,
  about text,
  use text not null default 'hall' check (use in (
    'arena', 'students', 'faith', 'graduate', 'chapel', 'library', 'computing', 'shop',
    'office', 'hall', 'president', 'science', 'society', 'humanities', 'business', 'law',
    'media', 'classrooms', 'store', 'sport', 'gate', 'stop', 'atm'
  )),
  floors smallint check (floors > 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.building_codes (
  id uuid primary key default gen_random_uuid(),
  building_id uuid not null references public.buildings (id) on delete cascade,
  code text not null unique check (code <> '' and code = upper(btrim(code))),
  -- The lowest is the building's main code.
  position smallint not null default 1 check (position > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  -- Where the room is.
  building_id uuid not null references public.buildings (id) on delete cascade,
  -- The code in its name, which may be another building's. A code in use cannot be deleted.
  code_id uuid references public.building_codes (id),
  floor smallint not null check (floor > 0),
  number text not null check (number <> ''),
  purpose text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- There is only one PC101.
  unique (code_id, number),
  -- Lets a session name a room together with its building.
  unique (id, building_id)
);

create table public.activities (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name <> ''),
  description text not null default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.activity_sessions (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null references public.activities (id) on delete cascade,
  building_id uuid not null references public.buildings (id) on delete cascade,
  room_id uuid,
  on_date date not null,
  -- Chiang Mai time.
  start_time time,
  end_time time,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- The room has to be in the session's building. A room that moves takes its sessions along.
  foreign key (room_id, building_id) references public.rooms (id, building_id)
    on update cascade on delete set null (room_id),
  -- An end before the start is on the next day: 22:00 to 01:00.
  check (end_time is null or (start_time is not null and end_time <> start_time))
);

create table public.map_points (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('junction', 'building')),
  label text unique,
  building_id uuid unique references public.buildings (id) on delete cascade,
  -- Reference-map pixels, as in src/data. Empty for a building whose door the code knows.
  x numeric,
  y numeric,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((x is null) = (y is null)),
  check (
    (kind = 'junction' and label is not null and x is not null and building_id is null)
    or (kind = 'building' and label is null and building_id is not null)
  )
);

create table public.custom_routes (
  id uuid primary key default gen_random_uuid(),
  from_point_id uuid not null references public.map_points (id) on delete cascade,
  to_point_id uuid not null references public.map_points (id) on delete cascade,
  both_ways boolean not null default true,
  note text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (from_point_id, to_point_id),
  check (from_point_id <> to_point_id)
);

create table public.custom_route_stops (
  route_id uuid not null references public.custom_routes (id) on delete cascade,
  position smallint not null check (position > 0),
  point_id uuid not null references public.map_points (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (route_id, position)
);

create index on public.building_codes (building_id);
create index on public.rooms (building_id);
create unique index on public.rooms (building_id, number) where code_id is null;
create index on public.activity_sessions (activity_id);
create index on public.activity_sessions (building_id);
create index on public.activity_sessions (room_id, building_id);
create index on public.custom_routes (to_point_id);
create index on public.custom_route_stops (point_id);

-- Functions ----------------------------------------------------------------

create function public.is_admin() returns boolean
language sql stable security invoker set search_path = ''
as $$ select exists (select 1 from public.admins where user_id = (select auth.uid())) $$;

create function public.touch_updated_at() returns trigger
language plpgsql set search_path = ''
as $$ begin new.updated_at := now(); return new; end $$;

-- Every building gets its point on the map.
create function public.add_building_point() returns trigger
language plpgsql set search_path = ''
as $$
begin
  insert into public.map_points (kind, building_id) values ('building', new.id);
  return new;
end $$;

-- Saves a route and its stops together, or not at all.
create function public.save_custom_route(
  p_id uuid,
  p_from uuid,
  p_to uuid,
  p_stops uuid[],
  p_both_ways boolean default true,
  p_note text default null,
  p_is_active boolean default true
) returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  v_id uuid;
begin
  if exists (
    select 1 from unnest(p_stops) as s (point)
    where not exists (select 1 from public.map_points m where m.id = s.point and m.kind = 'junction')
  ) then
    raise exception 'A route can only pass junctions';
  end if;
  if p_id is null then
    insert into public.custom_routes (from_point_id, to_point_id, both_ways, note, is_active)
    values (p_from, p_to, p_both_ways, p_note, p_is_active)
    returning id into v_id;
  else
    update public.custom_routes
    set from_point_id = p_from, to_point_id = p_to, both_ways = p_both_ways, note = p_note, is_active = p_is_active
    where id = p_id
    returning id into v_id;
    if v_id is null then
      raise exception 'There is no such route, or you may not change it';
    end if;
    delete from public.custom_route_stops where route_id = v_id;
  end if;
  insert into public.custom_route_stops (route_id, position, point_id)
  select v_id, s.n, s.point from unnest(p_stops) with ordinality as s (point, n);
  return v_id;
end $$;

-- Saves an activity with all its sessions, or not at all.
-- p_sessions: [{"id": "...", "building_id": "...", "room_id": null, "on_date": "2027-01-08", "start_time": "09:00", "end_time": null}].
-- One without an id is new; one left out is removed.
create function public.save_activity(
  p_id uuid,
  p_name text,
  p_sessions jsonb default '[]',
  p_description text default '',
  p_is_active boolean default true
) returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  v_id uuid;
begin
  if p_id is null then
    insert into public.activities (name, description, is_active)
    values (p_name, p_description, p_is_active)
    returning id into v_id;
  else
    update public.activities
    set name = p_name, description = p_description, is_active = p_is_active
    where id = p_id
    returning id into v_id;
    if v_id is null then
      raise exception 'There is no such activity, or you may not change it';
    end if;
  end if;

  delete from public.activity_sessions
  where activity_id = v_id
    and id not in (select (s ->> 'id')::uuid from jsonb_array_elements(p_sessions) as s where s ->> 'id' is not null);
  update public.activity_sessions a
  set building_id = (s ->> 'building_id')::uuid,
    room_id = (s ->> 'room_id')::uuid,
    on_date = (s ->> 'on_date')::date,
    start_time = (s ->> 'start_time')::time,
    end_time = (s ->> 'end_time')::time
  from jsonb_array_elements(p_sessions) as s
  where a.id = (s ->> 'id')::uuid and a.activity_id = v_id;
  insert into public.activity_sessions (activity_id, building_id, room_id, on_date, start_time, end_time)
  select v_id, (s ->> 'building_id')::uuid, (s ->> 'room_id')::uuid, (s ->> 'on_date')::date, (s ->> 'start_time')::time, (s ->> 'end_time')::time
  from jsonb_array_elements(p_sessions) as s
  where s ->> 'id' is null;
  return v_id;
end $$;

create trigger add_point after insert on public.buildings
for each row execute function public.add_building_point();

do $$
declare
  t text;
begin
  foreach t in array array[
    'admins', 'buildings', 'building_codes', 'rooms', 'activities', 'activity_sessions', 'map_points', 'custom_routes', 'custom_route_stops'
  ] loop
    execute format('create trigger touch before update on public.%I for each row execute function public.touch_updated_at()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- Who sees what ------------------------------------------------------------

create policy "own row" on public.admins for select to authenticated
using (user_id = (select auth.uid()));

create policy "public read" on public.buildings for select to anon, authenticated
using (is_active);

-- A room in an open building keeps its code even while the code's own building is hidden.
create policy "public read" on public.building_codes for select to anon, authenticated
using (
  exists (select 1 from public.buildings b where b.id = building_id and b.is_active)
  or exists (select 1 from public.rooms r where r.code_id = building_codes.id)
);

create policy "public read" on public.rooms for select to anon, authenticated
using (exists (select 1 from public.buildings b where b.id = building_id and b.is_active));

create policy "public read" on public.activities for select to anon, authenticated
using (is_active);

create policy "public read" on public.activity_sessions for select to anon, authenticated
using (
  exists (select 1 from public.activities a where a.id = activity_id and a.is_active)
  and exists (select 1 from public.buildings b where b.id = building_id and b.is_active)
);

create policy "public read" on public.map_points for select to anon, authenticated
using (
  kind = 'junction'
  or exists (select 1 from public.buildings b where b.id = building_id and b.is_active)
);

create policy "public read" on public.custom_routes for select to anon, authenticated
using (is_active);

create policy "public read" on public.custom_route_stops for select to anon, authenticated
using (exists (select 1 from public.custom_routes r where r.id = route_id and r.is_active));

do $$
declare
  t text;
begin
  foreach t in array array[
    'buildings', 'building_codes', 'rooms', 'activities', 'activity_sessions', 'map_points', 'custom_routes', 'custom_route_stops'
  ] loop
    execute format(
      'create policy "admin all" on public.%I for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()))', t
    );
    execute format('grant select on public.%I to anon, authenticated', t);
  end loop;
end $$;

-- What the API may touch ---------------------------------------------------

grant select on public.admins to authenticated;

grant insert, update, delete on
  public.building_codes, public.rooms, public.activities, public.activity_sessions, public.custom_routes, public.custom_route_stops
to authenticated;

-- slug is left out, so that it cannot be set or changed.
grant insert (name, detail, local_name, about, use, floors, is_active) on public.buildings to authenticated;
grant update (name, detail, local_name, about, use, floors, is_active) on public.buildings to authenticated;
grant delete on public.buildings to authenticated;

-- Junctions come from the seed script. Admins only move a building's point.
grant insert (kind, building_id) on public.map_points to authenticated;
grant update (x, y) on public.map_points to authenticated;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.save_activity(uuid, text, jsonb, text, boolean) to authenticated;
grant execute on function public.save_custom_route(uuid, uuid, uuid, uuid[], boolean, text, boolean) to authenticated;
