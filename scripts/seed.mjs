// Writes supabase/seed.sql from the data in src/data, for a database that is still empty. Run with: npm run seed
import { writeFile } from 'node:fs/promises'
import { runnerImport } from 'vite'

const load = async (path) => (await runnerImport(path)).module
const { LANDMARKS } = await load('./src/data/campus.ts')
const { BUILDING_DETAILS } = await load('./src/data/buildingDetails.ts')
const { ACTIVITIES } = await load('./src/data/activities.ts')
const { JUNCTIONS } = await load('./src/lib/routes.ts')

const text = (value) => (value === undefined || value === null ? 'null' : `'${String(value).replaceAll("'", "''")}'`)
const number = (value) => (value === undefined || value === null ? 'null' : String(value))
const time = (hour) => (hour === undefined ? 'null' : text(`${String(Math.floor(hour)).padStart(2, '0')}:${String(Math.round((hour % 1) * 60)).padStart(2, '0')}`))
const rows = (list) => list.map((row) => `  (${row.join(', ')})`).join(',\n')

const buildings = LANDMARKS.map((l) => {
  const { about, floors } = BUILDING_DETAILS[l.id] ?? {}
  return [text(l.id), text(l.name), text(l.detail), text(l.localName), text(about), text(l.use), number(floors)]
})
const codes = LANDMARKS.flatMap((l) => (l.codes ?? []).map((code, i) => [text(l.id), text(code), i + 1]))
const rooms = LANDMARKS.flatMap((l) => {
  const { rooms: floors = [], uses = {} } = BUILDING_DETAILS[l.id] ?? {}
  return floors.flatMap((names, floor) =>
    names.map((name) => {
      const code = l.codes?.find((c) => name.startsWith(c))
      return [text(l.id), text(code), floor + 1, text(name.slice(code?.length ?? 0)), text(uses[name])]
    }),
  )
})
const activities = [...new Map(ACTIVITIES.map((a) => [a.name, a])).values()].map((a) => [text(a.name), text(a.detail)])
const sessions = ACTIVITIES.filter((a) => a.date).map((a) => [text(a.name), text(a.landmarkId), text(a.room), text(a.date), time(a.hours?.from), time(a.hours?.to)])
const junctions = JUNCTIONS.map(({ id, at }) => [text('junction'), text(id), at[0].toFixed(2), at[1].toFixed(2)])

const sql = `-- Written by scripts/seed.mjs from src/data. Run it once, after schema.sql.

do $$ begin
  if exists (select 1 from public.buildings) then
    raise exception 'The database already has buildings, so nothing was added';
  end if;
end $$;

insert into public.buildings (slug, name, detail, local_name, about, use, floors) values
${rows(buildings)};

insert into public.building_codes (building_id, code, position)
select b.id, v.code, v.position
from (values
${rows(codes)}
) as v (slug, code, position) join public.buildings b using (slug);

insert into public.rooms (building_id, code_id, floor, number, purpose)
select b.id, c.id, v.floor, v.number, v.purpose
from (values
${rows(rooms)}
) as v (slug, code, floor, number, purpose)
join public.buildings b using (slug)
left join public.building_codes c on c.code = v.code;

insert into public.map_points (kind, label, x, y) values
${rows(junctions)};

insert into public.activities (name, description) values
${rows(activities)};

insert into public.activity_sessions (activity_id, building_id, room_id, on_date, start_time, end_time)
select a.id, b.id, r.id, v.on_date::date, v.start_time::time, v.end_time::time
from (values
${rows(sessions)}
) as v (activity, slug, room, on_date, start_time, end_time)
join public.activities a on a.name = v.activity
join public.buildings b using (slug)
left join (public.rooms r join public.building_codes c on c.id = r.code_id) on r.building_id = b.id and c.code || r.number = v.room;
`
await writeFile('supabase/seed.sql', sql)
console.log(`supabase/seed.sql: ${buildings.length} buildings, ${codes.length} codes, ${rooms.length} rooms, ${junctions.length} junctions, ${activities.length} activities, ${sessions.length} sessions`)
