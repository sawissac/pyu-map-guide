/*
 * Turning an admin off and on again. Run it after schema.sql. Running it again does no harm.
 *
 * The developer does it in Supabase: Table Editor, admins, and `status` in the row of that admin. Or with SQL:
 *
 *   update public.admins set status = 'disabled' where email = 'admin@example.com';
 *
 * From that moment the database refuses every change they make. The dashboard signs them out within seconds, and does not
 * let them back in until they are active again. No admin can change a status, not even their own.
 */

-- A type of its own, so that the Table Editor offers the two to choose from.
do $$
begin
  create type public.admin_status as enum ('active', 'disabled');
exception when duplicate_object then null;
end $$;

alter table public.admins add column if not exists status public.admin_status not null default 'active';

-- Every rule about admins asks this.
create or replace function public.is_admin() returns boolean
language sql stable security invoker set search_path = ''
as $$ select exists (select 1 from public.admins where user_id = (select auth.uid()) and status = 'active') $$;

-- Tells the API about the new column at once.
notify pgrst, 'reload schema';
