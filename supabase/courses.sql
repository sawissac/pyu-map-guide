/*
 * Courses: an admin adds them in the dashboard, and says which rooms they are taught in. Run it after buildings.sql. Running it
 * again does no harm.
 *
 * A course can have many rooms. A room has one course at most. Only admins can read them, as the student map does not show
 * courses.
 */

create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code <> '' and code = upper(btrim(code))),
  name text not null check (name <> ''),
  description text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.course_rooms (
  -- The key on its own, so that a room cannot have a second course.
  room_id uuid primary key references public.rooms (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists course_rooms_course_id_idx on public.course_rooms (course_id);

-- Saves a course with all its rooms, or not at all. A room that had another course moves to this one.
create or replace function public.save_course(
  p_id uuid,
  p_code text,
  p_name text,
  p_description text default '',
  p_rooms uuid[] default '{}'
) returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  v_id uuid;
  v_rooms uuid[] := coalesce(p_rooms, '{}');
begin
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

  delete from public.course_rooms where course_id = v_id and room_id <> all (v_rooms);
  insert into public.course_rooms (room_id, course_id)
  select distinct r.id, v_id from unnest(v_rooms) as r (id)
  on conflict (room_id) do update set course_id = excluded.course_id
  where course_rooms.course_id <> excluded.course_id;
  return v_id;
end $$;

do $$
declare
  t text;
begin
  foreach t in array array['courses', 'course_rooms'] loop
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

revoke execute on function public.save_course(uuid, text, text, text, uuid[]) from public, anon, authenticated;
grant execute on function public.save_course(uuid, text, text, text, uuid[]) to authenticated;

-- Tells the API about the new tables and function at once.
notify pgrst, 'reload schema';
