/*
 * Questions: what visitors ask about the campus, each answered by one place on the map or by a route. Run it after
 * schema.sql. Running it again does no harm.
 *
 * A route here only answers its question: it changes nothing about the special routes that the directions follow. What
 * visitors press is not kept.
 */

create table if not exists public.map_questions (
  id uuid primary key default gen_random_uuid(),
  title text not null check (title = btrim(title) and length(title) between 1 and 120),
  -- A few words more for visitors, if the question needs them.
  description text check (description = btrim(description) and length(description) between 1 and 500),
  from_point_id uuid not null references public.map_points (id) on delete cascade,
  -- Without an end there is no route, and the answer is the place of from_point_id by itself.
  to_point_id uuid references public.map_points (id) on delete cascade,
  -- The junctions it passes, in order. Without any it is the shortest way. The map leaves out a question when one of
  -- them is gone.
  via uuid[] not null default '{}' check (cardinality(via) <= 60 and array_position(via, null) is null),
  -- The lowest comes first.
  position integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (from_point_id <> to_point_id)
);

-- At first every question had a route.
alter table public.map_questions alter column to_point_id drop not null;
alter table public.map_questions drop constraint if exists map_questions_place_has_no_way;
alter table public.map_questions add constraint map_questions_place_has_no_way check (to_point_id is not null or via = '{}');

create index if not exists map_questions_from_point_id_idx on public.map_questions (from_point_id);
create index if not exists map_questions_to_point_id_idx on public.map_questions (to_point_id);

drop trigger if exists touch on public.map_questions;
create trigger touch before update on public.map_questions for each row execute function public.touch_updated_at();

alter table public.map_questions enable row level security;
revoke all on public.map_questions from anon, authenticated;

-- One that leads to a hidden building would tell visitors that there is something there. They cannot read the points of
-- hidden buildings, so those are not counted here.
drop policy if exists "public read" on public.map_questions;
create policy "public read" on public.map_questions for select to anon, authenticated
using (is_active and (select count(*) from public.map_points p where p.id in (from_point_id, to_point_id)) = num_nonnulls(from_point_id, to_point_id));

drop policy if exists "admin all" on public.map_questions;
create policy "admin all" on public.map_questions for all to authenticated
using ((select public.is_admin())) with check ((select public.is_admin()));

grant select on public.map_questions to anon, authenticated;
grant insert (title, description, from_point_id, to_point_id, via, position, is_active) on public.map_questions to authenticated;
grant update (title, description, from_point_id, to_point_id, via, position, is_active) on public.map_questions to authenticated;
grant delete on public.map_questions to authenticated;

-- Puts the questions in the order of the list, all of them at once.
create or replace function public.order_map_questions(p_ids uuid[]) returns void
language plpgsql security invoker set search_path = ''
as $$
begin
  if not (select public.is_admin()) then
    raise exception 'There is no such question, or you may not change it';
  end if;
  update public.map_questions q
  set position = s.n
  from unnest(p_ids) with ordinality as s (id, n)
  where q.id = s.id and q.position <> s.n;
end $$;

revoke execute on function public.order_map_questions(uuid[]) from public, anon, authenticated;
grant execute on function public.order_map_questions(uuid[]) to authenticated;

-- Tells the API about the new table at once.
notify pgrst, 'reload schema';
