/*
 * Courses: an admin adds majors and semesters in the dashboard, then the courses of each major, and says which rooms they are
 * taught in. Run it after buildings.sql. Running it again does no harm.
 *
 * A major has many courses, and a course such as English can be in several majors. Each semester has its own courses out of
 * those, with their own rooms: a course can have many rooms, and a room has one course at most in a semester. Only admins can
 * read the tables. Visitors get the courses of the one semester that an admin shows to them, to find their rooms on the map.
 */

-- The first version gave a room its course for good, without a semester.
do $$
begin
  if to_regclass('public.course_rooms') is not null and not exists (
    select 1 from information_schema.columns where table_schema = 'public' and table_name = 'course_rooms' and column_name = 'semester_id'
  ) then
    if exists (select 1 from public.course_rooms) then
      raise exception 'Some rooms have a course without a semester. Take them off their courses first, and give them back after this has run';
    end if;
    drop table public.course_rooms;
  end if;
end $$;
drop function if exists public.save_course(uuid, text, text, text, uuid[]);

create table if not exists public.majors (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code <> '' and code = upper(btrim(code))),
  name text not null check (name <> ''),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.semesters (
  id uuid primary key default gen_random_uuid(),
  -- The academic year, such as 2027. Wide enough for Thai years.
  year smallint not null check (year between 1900 and 2700),
  number smallint not null check (number between 1 and 4),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (year, number)
);

-- The one semester whose courses visitors can look for. There may be none.
alter table public.semesters add column if not exists is_current boolean not null default false;
create unique index if not exists semesters_one_current_idx on public.semesters (is_current) where is_current;

create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code <> '' and code = upper(btrim(code))),
  name text not null check (name <> ''),
  description text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.major_courses (
  major_id uuid not null references public.majors (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (major_id, course_id)
);

-- Which courses are taught in which semester, with or without a room.
create table if not exists public.semester_courses (
  semester_id uuid not null references public.semesters (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (semester_id, course_id)
);

create table if not exists public.course_rooms (
  semester_id uuid not null,
  room_id uuid not null references public.rooms (id) on delete cascade,
  course_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Without the course, so that a room cannot have a second one in a semester.
  primary key (semester_id, room_id),
  -- Only for a course that is taught then.
  foreign key (semester_id, course_id) references public.semester_courses (semester_id, course_id) on delete cascade
);

create index if not exists major_courses_course_id_idx on public.major_courses (course_id);
create index if not exists semester_courses_course_id_idx on public.semester_courses (course_id);
create index if not exists course_rooms_room_id_idx on public.course_rooms (room_id);
create index if not exists course_rooms_course_idx on public.course_rooms (semester_id, course_id);

-- Saves a course with its majors, and whether and where it is taught in one semester, or nothing at all. Other semesters stay as
-- they are, and so do all of them without p_semester. A room that had another course in that semester moves to this one.
create or replace function public.save_course(
  p_id uuid,
  p_code text,
  p_name text,
  p_description text,
  p_majors uuid[],
  p_semester uuid default null,
  p_taught boolean default false,
  p_rooms uuid[] default '{}'
) returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  v_id uuid;
  v_rooms uuid[] := coalesce(p_rooms, '{}');
begin
  if coalesce(cardinality(p_majors), 0) = 0 then
    raise exception 'A course needs a major';
  end if;
  if p_id is null then
    insert into public.courses (code, name, description)
    values (upper(btrim(p_code)), btrim(p_name), btrim(p_description))
    returning id into v_id;
  else
    update public.courses
    set code = upper(btrim(p_code)), name = btrim(p_name), description = btrim(p_description)
    where id = p_id
    returning id into v_id;
    if v_id is null then
      raise exception 'There is no such course, or you may not change it';
    end if;
  end if;

  delete from public.major_courses where course_id = v_id and major_id <> all (p_majors);
  insert into public.major_courses (major_id, course_id)
  select distinct m.id, v_id from unnest(p_majors) as m (id)
  on conflict do nothing;

  if p_semester is null then
    return v_id;
  end if;
  if not coalesce(p_taught, false) then
    -- Its rooms of that semester go with it.
    delete from public.semester_courses where semester_id = p_semester and course_id = v_id;
    return v_id;
  end if;
  insert into public.semester_courses (semester_id, course_id) values (p_semester, v_id) on conflict do nothing;
  delete from public.course_rooms where semester_id = p_semester and course_id = v_id and room_id <> all (v_rooms);
  insert into public.course_rooms (semester_id, room_id, course_id)
  select distinct p_semester, r.id, v_id from unnest(v_rooms) as r (id)
  on conflict (semester_id, room_id) do update set course_id = excluded.course_id
  where course_rooms.course_id <> excluded.course_id;
  return v_id;
end $$;

do $$
declare
  t text;
begin
  foreach t in array array['majors', 'semesters', 'courses', 'major_courses', 'semester_courses', 'course_rooms'] loop
    execute format('drop trigger if exists touch on public.%I', t);
    execute format('create trigger touch before update on public.%I for each row execute function public.touch_updated_at()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('drop policy if exists "admin all" on public.%I', t);
    execute format(
      'create policy "admin all" on public.%I for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()))', t
    );
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

revoke execute on function public.save_course(uuid, text, text, text, uuid[], uuid, boolean, uuid[]) from public, anon, authenticated;
grant execute on function public.save_course(uuid, text, text, text, uuid[], uuid, boolean, uuid[]) to authenticated;

-- Shows the courses of one semester to visitors in place of those of another, or of none at all without p_id.
create or replace function public.show_semester(p_id uuid) returns void
language plpgsql security invoker set search_path = ''
as $$
begin
  update public.semesters set is_current = false where is_current and id is distinct from p_id;
  if p_id is not null then
    update public.semesters set is_current = true where id = p_id;
    if not found then
      raise exception 'There is no such semester, or you may not change it';
    end if;
  end if;
end $$;

revoke execute on function public.show_semester(uuid) from public, anon, authenticated;
grant execute on function public.show_semester(uuid) to authenticated;

-- What visitors may know: the code and name of each course taught in that semester, and its rooms, but for those in hidden
-- buildings. It reads past the row level security of the tables, so it is out of the API's reach, in the schema of buildings.sql.
create or replace function private.current_courses() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('year', s.year, 'number', s.number, 'courses', coalesce((
    select jsonb_agg(jsonb_build_object('code', c.code, 'name', c.name, 'rooms', coalesce((
      select jsonb_agg(cr.room_id order by cr.room_id)
      from public.course_rooms cr
      join public.rooms r on r.id = cr.room_id
      join public.buildings b on b.id = r.building_id
      where cr.semester_id = s.id and cr.course_id = c.id and b.is_active
    ), '[]')) order by c.code)
    from public.semester_courses sc
    join public.courses c on c.id = sc.course_id
    where sc.semester_id = s.id
  ), '[]'))
  from public.semesters s
  where s.is_current
$$;

-- What the map calls. Null while no semester is shown.
create or replace function public.current_courses() returns jsonb
language sql stable security invoker set search_path = ''
as $$ select private.current_courses() $$;

revoke execute on function private.current_courses(), public.current_courses() from public, anon, authenticated;
grant execute on function private.current_courses(), public.current_courses() to anon, authenticated;

-- Tells the API about the new tables and functions at once.
notify pgrst, 'reload schema';
