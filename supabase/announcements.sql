/*
 * Announcements: short messages from the admins to everybody who opens the map. Run it after schema.sql. Running it again
 * does no harm.
 */

create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (title = btrim(title) and length(title) between 1 and 120),
  message text not null default '' check (length(message) <= 2000),
  -- The last day it shows, on campus. Empty for as long as it is there.
  ends_on date,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists touch on public.announcements;
create trigger touch before update on public.announcements for each row execute function public.touch_updated_at();

alter table public.announcements enable row level security;
revoke all on public.announcements from anon, authenticated;

-- Visitors only get those that are on the map now.
drop policy if exists "public read" on public.announcements;
create policy "public read" on public.announcements for select to anon, authenticated
using (is_active and (ends_on is null or ends_on >= (now() at time zone 'Asia/Bangkok')::date));

drop policy if exists "admin all" on public.announcements;
create policy "admin all" on public.announcements for all to authenticated
using ((select public.is_admin())) with check ((select public.is_admin()));

grant select on public.announcements to anon, authenticated;
grant insert (title, message, ends_on, is_active) on public.announcements to authenticated;
grant update (title, message, ends_on, is_active) on public.announcements to authenticated;
grant delete on public.announcements to authenticated;

-- Tells the API about the new table at once.
notify pgrst, 'reload schema';
