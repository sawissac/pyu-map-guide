/*
 * Parties: an admin dresses up a building or a stretch of road for one on the 3D map. Run it after buildings.sql. Running it
 * again does no harm.
 *
 * A party belongs to a place, so it stays there when two buildings are swapped.
 */

create table if not exists public.parties (
  id uuid primary key default gen_random_uuid(),
  -- The names are those in src/data/parties.ts. One that the map does not know is not shown.
  theme text not null check (theme ~ '^[a-z][a-z-]{0,39}$'),
  -- Either a building, which has one party at a time,
  building_id uuid unique references public.buildings (id) on delete cascade,
  -- or a road by its name in src/data/roads.ts, with the spot on it in reference-map pixels.
  road text check (road ~ '^[a-z0-9][a-z0-9-]{0,59}$'),
  x numeric,
  y numeric,
  -- How much of the road it takes, in the same pixels. Empty for all of it.
  length smallint check (length between 40 and 2000),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (building_id is not null and road is null and x is null and y is null and length is null)
    or (building_id is null and road is not null and x is not null and y is not null)
  )
);

drop trigger if exists touch on public.parties;
create trigger touch before update on public.parties for each row execute function public.touch_updated_at();

alter table public.parties enable row level security;
revoke all on public.parties from anon, authenticated;

-- One at a hidden building would tell visitors that there is something there.
drop policy if exists "public read" on public.parties;
create policy "public read" on public.parties for select to anon, authenticated
using (
  is_active
  and (building_id is null or exists (select 1 from public.buildings b where b.id = building_id and b.is_active))
);

drop policy if exists "admin all" on public.parties;
create policy "admin all" on public.parties for all to authenticated
using ((select public.is_admin())) with check ((select public.is_admin()));

grant select on public.parties to anon, authenticated;
grant insert (theme, building_id, road, x, y, length, is_active) on public.parties to authenticated;
-- A party is not moved: it is taken away, and another one made.
grant update (theme, length, is_active) on public.parties to authenticated;
grant delete on public.parties to authenticated;

-- Tells the API about the new table at once.
notify pgrst, 'reload schema';
