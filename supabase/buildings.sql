/*
 * Saving and swapping buildings, for the dashboard. Run it after schema.sql. Running it again does no harm.
 *
 * A building's row belongs to its place: its slug is the shape on the 3D model, and its point is where routes lead. So
 * what a swap moves is everything that is said about the building, and the row, shape, point and routes stay.
 */

-- The icon its marker shows. Without one the marker shows the codes, or the icon of its use when there are none. The names
-- are those in src/lib/landmarkIcons.ts, and one that the map does not know counts as none.
alter table public.buildings add column if not exists icon text check (icon ~ '^[a-z][a-z0-9-]{0,39}$');
grant insert (icon), update (icon) on public.buildings to authenticated;

-- Whether work is going on there. The 3D map then puts scaffolding and a crane around the building. It is about the
-- place, so a swap leaves it where it is.
alter table public.buildings add column if not exists under_construction boolean not null default false;
grant insert (under_construction), update (under_construction) on public.buildings to authenticated;

-- A code that is taken off a building stays, without a building, until it is given to one again or deleted.
alter table public.building_codes alter column building_id drop not null;

-- The ones from before there were icons, and before there was construction. Left in place, a call without them would fit both.
drop function if exists public.save_building(uuid, text, jsonb, text, text, text, text, smallint, boolean, numeric, numeric);
drop function if exists public.save_building(uuid, text, jsonb, text, text, text, text, smallint, boolean, numeric, numeric, text);

-- Saves a building with its codes and position together, or not at all. A new one without a position is on no map until it
-- gets one, or is swapped with a building that has one.
-- p_codes, main one first: [{"id": "...", "code": "PC"}, {"code": "PE"}]. One without an id is new, and one that has no building
-- yet is given by its id. One left out is taken off, and has no building then.
-- p_under_construction left out leaves it as it is.
create or replace function public.save_building(
  p_id uuid,
  p_name text,
  p_codes jsonb default '[]',
  p_detail text default '',
  p_local_name text default null,
  p_about text default null,
  p_use text default 'hall',
  p_floors smallint default null,
  p_is_active boolean default true,
  p_x numeric default null,
  p_y numeric default null,
  p_icon text default null,
  p_under_construction boolean default null
) returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  v_id uuid;
begin
  if p_id is null then
    insert into public.buildings (name, detail, local_name, about, use, floors, is_active, icon, under_construction)
    values (p_name, p_detail, p_local_name, p_about, p_use, p_floors, p_is_active, p_icon, coalesce(p_under_construction, false))
    returning id into v_id;
  else
    update public.buildings
    set name = p_name, detail = p_detail, local_name = p_local_name, about = p_about, use = p_use, floors = p_floors, is_active = p_is_active, icon = p_icon,
      under_construction = coalesce(p_under_construction, under_construction)
    where id = p_id
    returning id into v_id;
    if v_id is null then
      raise exception 'There is no such building, or you may not change it';
    end if;
  end if;

  if exists (
    select 1 from public.building_codes b join public.rooms r on r.code_id = b.id
    where b.building_id = v_id
      and b.id not in (select (c ->> 'id')::uuid from jsonb_array_elements(p_codes) as c where c ->> 'id' is not null)
  ) then
    raise exception 'Rooms still use a code that was taken off. Give them another one first.';
  end if;
  update public.building_codes
  set building_id = null, position = 1
  where building_id = v_id
    and id not in (select (c ->> 'id')::uuid from jsonb_array_elements(p_codes) as c where c ->> 'id' is not null);
  update public.building_codes b
  set code = upper(btrim(c.item ->> 'code')), position = c.n, building_id = v_id
  from jsonb_array_elements(p_codes) with ordinality as c (item, n)
  where b.id = (c.item ->> 'id')::uuid and (b.building_id = v_id or b.building_id is null);
  insert into public.building_codes (building_id, code, position)
  select v_id, upper(btrim(c.item ->> 'code')), c.n
  from jsonb_array_elements(p_codes) with ordinality as c (item, n)
  where c.item ->> 'id' is null;

  if p_x is not null then
    update public.map_points set x = p_x, y = p_y where building_id = v_id;
  end if;
  return v_id;
end $$;

-- Two buildings trade places. Swapping them again puts them back.
create or replace function public.swap_buildings(p_one uuid, p_other uuid) returns void
language plpgsql security invoker set search_path = ''
as $$
begin
  if p_one is null or p_other is null or p_one = p_other then
    raise exception 'Choose two different buildings';
  end if;
  if not (select public.is_admin()) or (select count(*) from public.buildings where id in (p_one, p_other)) <> 2 then
    raise exception 'There is no such building, or you may not change it';
  end if;

  update public.buildings b
  set name = o.name, detail = o.detail, local_name = o.local_name, about = o.about, use = o.use, floors = o.floors, is_active = o.is_active, icon = o.icon
  from public.buildings o
  where (b.id = p_one and o.id = p_other) or (b.id = p_other and o.id = p_one);

  update public.building_codes
  set building_id = case building_id when p_one then p_other else p_one end
  where building_id in (p_one, p_other);

  -- Both can have a room 1 without a code, and the two may not meet in one building on the way. A room takes its sessions along.
  update public.rooms set number = chr(1) || number where building_id = p_one and code_id is null;
  update public.rooms
  set building_id = case building_id when p_one then p_other else p_one end
  where building_id in (p_one, p_other);
  update public.rooms set number = substr(number, 2) where building_id = p_other and code_id is null and left(number, 1) = chr(1);

  update public.activity_sessions
  set building_id = case building_id when p_one then p_other else p_one end
  where building_id in (p_one, p_other) and room_id is null;
end $$;

-- Combining two buildings was possible for a while.
drop function if exists public.combine_buildings(uuid, uuid);

revoke execute on function
  public.save_building(uuid, text, jsonb, text, text, text, text, smallint, boolean, numeric, numeric, text, boolean),
  public.swap_buildings(uuid, uuid)
from public, anon, authenticated;
grant execute on function
  public.save_building(uuid, text, jsonb, text, text, text, text, smallint, boolean, numeric, numeric, text, boolean),
  public.swap_buildings(uuid, uuid)
to authenticated;

-- Work goes on at a building that is hidden as well, and the 3D map then shows it with no name on it. Visitors cannot read
-- such a building, so this tells them where the work is, and nothing that says whose it is.
-- It runs with its owner's rights, from a schema that is not open to the API.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to anon, authenticated;

create or replace function private.hidden_sites() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'slug', b.slug, 'use', b.use, 'floors', b.floors, 'created_at', b.created_at, 'x', p.x, 'y', p.y
  ) order by b.slug), '[]')
  from public.buildings b
  left join public.map_points p on p.building_id = b.id
  where b.under_construction and not b.is_active
$$;

-- What the map calls.
create or replace function public.hidden_sites() returns jsonb
language sql stable security invoker set search_path = ''
as $$ select private.hidden_sites() $$;

revoke execute on function private.hidden_sites(), public.hidden_sites() from public, anon, authenticated;
grant execute on function private.hidden_sites(), public.hidden_sites() to anon, authenticated;

-- Tells the API about the new columns, parameters and functions at once.
notify pgrst, 'reload schema';
