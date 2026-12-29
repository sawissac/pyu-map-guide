/*
 * Saving, swapping and combining buildings, for the dashboard. Run it after schema.sql. Running it again does no harm.
 *
 * A building's row belongs to its place: its slug is the shape on the 3D model, and its point is where routes lead. So
 * what a swap moves is everything that is said about the building, and the row, shape, point and routes stay.
 */

-- Saves a building with its codes and position together, or not at all. A new one without a position is on no map until it
-- gets one, or is swapped with a building that has one.
-- p_codes, main one first: [{"id": "...", "code": "PC"}, {"code": "PE"}]. One without an id is new; one left out is removed.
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
  p_y numeric default null
) returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  v_id uuid;
begin
  if p_id is null then
    insert into public.buildings (name, detail, local_name, about, use, floors, is_active)
    values (p_name, p_detail, p_local_name, p_about, p_use, p_floors, p_is_active)
    returning id into v_id;
  else
    update public.buildings
    set name = p_name, detail = p_detail, local_name = p_local_name, about = p_about, use = p_use, floors = p_floors, is_active = p_is_active
    where id = p_id
    returning id into v_id;
    if v_id is null then
      raise exception 'There is no such building, or you may not change it';
    end if;
  end if;

  delete from public.building_codes
  where building_id = v_id
    and id not in (select (c ->> 'id')::uuid from jsonb_array_elements(p_codes) as c where c ->> 'id' is not null);
  update public.building_codes b
  set code = upper(btrim(c.item ->> 'code')), position = c.n
  from jsonb_array_elements(p_codes) with ordinality as c (item, n)
  where b.id = (c.item ->> 'id')::uuid and b.building_id = v_id;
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
  set name = o.name, detail = o.detail, local_name = o.local_name, about = o.about, use = o.use, floors = o.floors, is_active = o.is_active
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

-- Moves the codes, rooms and sessions of one building into another. The emptied one is hidden, not deleted.
create or replace function public.combine_buildings(p_into uuid, p_from uuid) returns void
language plpgsql security invoker set search_path = ''
as $$
declare
  v_room text;
begin
  if p_into is null or p_from is null or p_into = p_from then
    raise exception 'Choose two different buildings';
  end if;
  if not (select public.is_admin()) or (select count(*) from public.buildings where id in (p_into, p_from)) <> 2 then
    raise exception 'There is no such building, or you may not change it';
  end if;
  select a.number into v_room
  from public.rooms a join public.rooms b on b.number = a.number and b.code_id is null and b.building_id = p_from
  where a.building_id = p_into and a.code_id is null
  limit 1;
  if v_room is not null then
    raise exception 'Both buildings have a room % without a code. Rename one of them first.', v_room;
  end if;

  update public.buildings b
  set floors = greatest(b.floors, o.floors), about = coalesce(b.about, o.about)
  from public.buildings o
  where b.id = p_into and o.id = p_from;
  update public.buildings set is_active = false where id = p_from;

  -- The codes of the one that stays come first.
  update public.building_codes
  set building_id = p_into,
    position = position + (select coalesce(max(c.position), 0) from public.building_codes c where c.building_id = p_into)
  where building_id = p_from;
  update public.rooms set building_id = p_into where building_id = p_from;
  update public.activity_sessions set building_id = p_into where building_id = p_from;
end $$;

revoke execute on function
  public.save_building(uuid, text, jsonb, text, text, text, text, smallint, boolean, numeric, numeric),
  public.swap_buildings(uuid, uuid),
  public.combine_buildings(uuid, uuid)
from public, anon, authenticated;
grant execute on function
  public.save_building(uuid, text, jsonb, text, text, text, text, smallint, boolean, numeric, numeric),
  public.swap_buildings(uuid, uuid),
  public.combine_buildings(uuid, uuid)
to authenticated;
