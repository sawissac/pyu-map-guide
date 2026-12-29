/*
 * Hearts: anybody can give a building one on the map, without signing in, and everybody sees how many it has. Run it after
 * buildings.sql. Running it again does no harm.
 *
 * A browser makes up a random id for itself, and can give each building one heart and take it back. Nobody can read those
 * ids, or change a count by hand. Somebody who clears their browser counts as new, which only a sign-in could prevent.
 */

-- Not among the columns that admins may write. It stays with the place when two buildings are swapped, as saved places do.
alter table public.buildings add column if not exists hearts integer not null default 0 check (hearts >= 0);

-- Not open to the API, unlike public.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to anon, authenticated;

create table if not exists private.hearts (
  building_id uuid not null references public.buildings (id) on delete cascade,
  visitor uuid not null,
  created_at timestamptz not null default now(),
  primary key (building_id, visitor)
);
alter table private.hearts enable row level security;
revoke all on private.hearts from public, anon, authenticated;

-- Runs with its owner's rights, as visitors have none on the two tables it writes. All it can do is give or take one heart.
create or replace function private.set_heart(p_slug text, p_visitor uuid, p_on boolean) returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
  v_hearts integer;
  v_changed integer;
begin
  if p_visitor is null or p_on is null then
    raise exception 'It must be said who presses the heart, and whether it is on';
  end if;
  -- Held until the end, so that two presses at once are both counted.
  select id, hearts into v_id, v_hearts from public.buildings where slug = p_slug and is_active for update;
  if v_id is null then
    return null;
  end if;

  if p_on then
    insert into private.hearts (building_id, visitor) values (v_id, p_visitor) on conflict do nothing;
  else
    delete from private.hearts where building_id = v_id and visitor = p_visitor;
  end if;
  get diagnostics v_changed = row_count;
  if v_changed = 0 then
    return v_hearts;
  end if;
  update public.buildings set hearts = hearts + case when p_on then 1 else -1 end where id = v_id returning hearts into v_hearts;
  return v_hearts;
end $$;

-- What the map calls. Says how many hearts the building has now, or null when there is no such building.
create or replace function public.set_heart(p_slug text, p_visitor uuid, p_on boolean) returns integer
language sql security invoker set search_path = ''
as $$ select private.set_heart(p_slug, p_visitor, p_on) $$;

revoke execute on function private.set_heart(text, uuid, boolean), public.set_heart(text, uuid, boolean) from public, anon, authenticated;
grant execute on function private.set_heart(text, uuid, boolean), public.set_heart(text, uuid, boolean) to anon, authenticated;

-- Tells the API about the new column and function at once.
notify pgrst, 'reload schema';
