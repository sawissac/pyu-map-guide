# Admin dashboard plan

Status: built. The tables and starting data are in the Supabase project since 29 December 2026, and the student map and `/dashboard` both use them. The first admin is on the list. Still to do: turn off sign-ups, and deploy.

## Goal

Admins sign in to a dashboard and manage three things: buildings, routes and activities. The student map reads them from Supabase instead of from files in the code.

The 3D map keeps its look. Shapes, roof colours and camera angles stay in the code. The database holds plain data only.

## Decisions

| Topic | Decision | Why |
| --- | --- | --- |
| Where the dashboard lives | This repo, as its own page at `/dashboard` (`dashboard.html`, a second Vite entry) | The route editor needs the same map points and path finding as the student map. A second page keeps admin code out of what students download. |
| Backend | Supabase: database, sign-in and API | No server of our own. The site stays static files on Cloudflare. |
| Reading on the student map | Plain `fetch` to the Supabase API | Four small reads do not need the whole client library. |
| Reading and writing in the dashboard | `@supabase/supabase-js`, version pinned | It handles sign-in and sessions. |
| If Supabase cannot be reached | The map shows the last data that browser read, or else the data built into the code | Students always get a working map. |

## Tables

```mermaid
erDiagram
  buildings ||--o{ building_codes : "goes by"
  buildings ||--o{ rooms : "holds"
  building_codes |o--o{ rooms : "is in the name of"
  buildings ||--o{ activity_sessions : hosts
  buildings |o--o| map_points : "is at"
  activities ||--o{ activity_sessions : runs
  rooms |o--o{ activity_sessions : "takes place in"
  majors ||--o{ major_courses : "has"
  courses ||--o{ major_courses : "is in"
  semesters ||--o{ semester_courses : "has"
  courses ||--o{ semester_courses : "is taught in"
  semester_courses ||--o{ course_rooms : "takes place in"
  rooms ||--o{ course_rooms : "is given in"
  map_points ||--o{ custom_routes : "from, to"
  map_points ||--o{ custom_route_stops : passes
  custom_routes ||--o{ custom_route_stops : "in order"
  auth_users ||--o| admins : "may edit"
```

| Table | Holds |
| --- | --- |
| `buildings` | `name`, `detail`, Thai name, about text, use, floors, on/off. `icon` is set when an icon is to show in place of the codes, from the set in `src/lib/landmarkIcons.ts`. `slug` ties a row to its 3D model and cannot be edited. `under_construction` puts scaffolding and a crane around it on the 3D map. It belongs to the place, so a swap leaves it there. |
| `building_codes` | The codes a building goes by, main one first. A building can have none, one or several. No two buildings share a code. One that was taken off its building stays without a building, until it is given to one again or deleted. |
| `rooms` | The building the room is in, the code in its name, floor, number and purpose. The number is `101`, not `PC101`; the app puts the code in front, so a changed code changes every room name with it. |
| `activities` | Name, description, on/off. Not tied to a building. |
| `activity_sessions` | One time an activity runs: building, room, date, start and end. An activity can have many, all in one building. The dashboard sees to that. |
| `courses` | Code, name and description. No two share a code. Only admins can read the table. Visitors get the code, name and rooms of those of the shown semester, from `current_courses()`. |
| `majors` | Code and name, such as IT, Information Technology. |
| `major_courses` | Which courses a major has. A course can be in several. |
| `semesters` | Academic year and number, such as 2027 and 1. `is_current` is on for the one whose courses students can look for, if any. |
| `semester_courses` | Which courses are taught in a semester, with or without a room. |
| `course_rooms` | The course of a room in a semester, one at most. A course can have many rooms. |
| `announcements` | Title, message, last day if there is one, on/off. Tied to nothing else. Visitors only get those that are on and not over. |
| `map_points` | The 60 junctions (A1, B10 and so on) with their position, and one point for each building. |
| `custom_routes` | A route set by an admin: from, to, both ways or not, on/off. |
| `custom_route_stops` | The junctions that route passes, in order. |
| `admins` | Who may edit. `status` is `active` or `disabled`, and is changed only in Supabase itself. |
| `private.hearts` | One row for each heart a visitor gave a building, by a random id their browser made up. Closed to everybody; the total is in `buildings.hearts`. |

### More than one code in a building

One building, with its one 3D model, can hold rooms under different codes. There are two ways this happens, and both work:

| Case | Example | How it is stored |
| --- | --- | --- |
| The building has two codes of its own | The Pentecost Building goes by PC and PE, with rooms PC101 and PE101 | Two rows in `building_codes` for that building |
| A room carries another building's code | SR201 is a room inside the PC building | The room's building is PC, its code is SR |

So a room says two things separately: where it is, and which code is in its name. Directions and activities always use where it is.

PC and PE are the only pair in the app today, as `codes: ['PC', 'PE']` in `src/data/campus.ts`. The room numbers here are examples.

**How it looks.** One marker with a circle for each code, side by side and slightly overlapping, main code first: (PC)(PE). Past three codes the last circle says `+2` and so on. The sidebars show the same group, and the details sidebar names every code. This is `src/components/CodeGroup.tsx`. The order comes from `position` in `building_codes`.

## Who can do what

| | Student, not signed in | Signed in, not in `admins` | Admin |
| --- | --- | --- | --- |
| Read rows that are on | Yes | Yes | Yes |
| Read rows that are off | No | No | Yes |
| Create, edit, delete | No | No | Yes |
| Change the `admins` list | No | No | No, only in Supabase itself |

The database enforces this (row level security), not just the dashboard's screens.

### Adding an admin

1. In Supabase, turn off public sign-ups. Do this once.
2. Under Authentication, add the user with their email and a password.
3. In the SQL editor, run this with their email:

   ```sql
   insert into public.admins (user_id, email)
   select id, email from auth.users where email = 'admin@example.com';
   ```

## Dashboard screens

**Sign in.** Email and password. An admin whose `status` in Supabase is `disabled` cannot sign in, and one who is signed in is signed out within about 10 seconds. The database refuses their changes at once. Someone who signs in but is not an admin sees "Not an admin" and a sign-out button. Behind the sign-in is a screenshot of the student map, one for the light theme and one for the dark, in `src/dashboard/pictures`. Signing out asks first, and says so when changes would be lost. The tabs, the map and the panel are there while the campus still loads, and can be used. Only what is not known yet is a skeleton: grey rows of the same size as the real ones, and light that crosses the buildings on the map. The real rows fade in on the same spot, and a quick answer shows no grey at all.

**Deleting.** What is deleted leaves the screen at once, and can be undone for 7 seconds with the button or Ctrl+Z. Only then is it deleted in the database, or earlier when something else is saved, the page goes out of sight or the admin signs out. If the database refuses, it comes back and says why. It is asked first only when more goes with it, and always for a building. All of this is in `src/dashboard/lib/heldDelete.ts` and `useRemoval.ts`.

**Lists.** Each keeps its search and how far down it was, so that going back from an item leads to the same place.

**On a phone.** The tabs are along the bottom and the map fills the width. The panel is a sheet over it, at three heights: its title, half the screen, or nearly all of it. It is dragged or pressed at its grip. It makes way while a spot or the ends of a route are to be pressed on the map, and rises for typing. A phone on its side gets the desktop layout, made smaller.

**Buildings.**
- List with search. Create, edit, delete, turn on or off.
- Codes are a list inside the building: add, rename, remove, and choose the main one.
- All codes are listed from A to Z in the sidebar, each with its building and how many rooms it names. It opens from the list of buildings and beside the codes in a form, which stays as it is meanwhile. Codes without a building come first, and only those can be deleted.
- Rooms are edited inside their building, by floor. Each room has a code to choose. It starts on the building's main code, and any other building's code can be picked.
- Rooms of any building can be imported from a CSV file with the columns buildingCode, floor, room and descriptions. A room is known by its code and number: one that is there already gets the floor and description of the file, others are added, and rooms that are not in the file stay. What will change is shown before it is saved.
- A new building needs no position. Without one it is on no map until the admin presses a spot, or swaps it with a building that has one.
- The rooms of one floor, or of the whole building, can be cleared in one go and come back with one Undo. Clearing the whole building always asks first. The number of floors stays.
- A room's floor is chosen from the floors the building has.
- Delete asks first, and says how many rooms, sessions and custom routes go with it. It can be undone for a few seconds.
- A code that rooms elsewhere still use cannot be removed, and neither can its building. The dashboard lists those rooms, so they can be given another code first.

**Routes.**
- List of custom routes, each with from, to and a switch for on/off. Buildings and activities have the same switch in their lists.
- Editor: choose from and to, then press the junctions to pass, in order, on a flat map. The line and its length show at once, beside the default route for comparison.
- Between two chosen junctions the line follows the roads, so an admin only picks enough junctions to force the way.

**Activities.**
- An activity is created first, with a name and a description, and assigned to a building after that. No building is needed to create one.
- List of all activities, those without a building first. Create, edit, delete, turn on or off.
- An activity has one building, chosen from a list or pressed on the map. Choosing another moves it there with all its times. Rooms are left behind, as they belong to the old building.
- Sessions are edited inside their activity: a room of its building, date, start and end.
- Pressing a building in the Activity tab shows what goes on there, and can assign an activity that exists already.
- An activity without sessions is marked "Not on the map yet".
- "Repeat every week until" makes one session for each week, so a club is entered once a term.
- If the room is already taken at that time, the dashboard warns and names the other activity. It can still be saved.
- An end time before the start time is shown as "ends the next day".

**Courses.**
- There is no map in this tab. A table of all courses takes its place: code, name, majors, rooms and whether each is taught in the chosen semester. It is sorted by any column, narrowed down to a major, and searched by code, name or room. On a phone the courses are cards in the sheet, in three steps: a semester, a major, its courses.
- Pressing a row opens its form in the panel beside the table. Otherwise the panel is for semesters and majors.
- Whether a course is taught is switched right in its row, and asked first if it would lose its rooms.
- The newest semester is chosen at first.
- A new course starts in the major it was added from. It can be shared with other majors, and a major can take in a course of another. A course always has one major at least.
- A course has the same code, name and description in every semester. Whether it is taught, and in which rooms, is set for the chosen semester. A new semester starts without courses: those to be taught are switched on in the table.
- Rooms come from a list of all rooms, or of one building.
- A room has one course at most in a semester. Choosing one that has another course says so, and moves it when the course is saved.
- A major cannot be deleted while it is the only one of a course. Deleting a semester takes its rooms off the courses, which stay. Deleting a room takes it off its courses. Deleting a course leaves its rooms.
- Students find the courses of one semester at a time. An admin switches it on, and it takes the place of the one before. The first semester that is added is on from the start.
- The tables come from `supabase/courses.sql`. Until it has been run the tab is empty, and saving says what to run.

**News.**
- A table of all announcements takes the place of the map, newest first. Beside it is the form of the one that was pressed, or an empty one. On a phone the form takes the place of the table.
- A switch in each row puts it on the map or takes it off. With a last day it leaves the map by itself after that day, and is marked as over in the table.
- The table comes from `supabase/announcements.sql`. Until it has been run the tab is empty, and saving says what to run.

## How a route is chosen

When a student picks A1 to B10:

1. An active custom route from A1 to B10: show it.
2. Otherwise an active custom route from B10 to A1 that works both ways: show it reversed.
3. Otherwise the default shortest path, as today (625 m for this pair).

## Changes to the student map

All of these are in the app, most of them in `src/lib/campusData.ts`. "Today" below means before that.

- **Names and codes.** `LANDMARKS` in `src/data/campus.ts` stays for the 3D model. Database rows are laid over it by `slug`. Used by the markers, sidebars, building details, directions and the names on the 2D map (`src/lib/paperMap.ts`).
- **Buildings with several codes.** Already in the app: the markers, sidebars, details, search and directions all read a `codes` list, and typing `101` finds every room 101 in the building. The list only has to come from the database.
- **Rooms with another building's code.** Not in the app yet. A room shows its own code, whichever building it is in, and the details of the SR building say that SR201 is in the PC building.
- **Search.** Typing a room such as PC101, or a Thai name, finds nothing in the Buildings and Directions sidebars today. Both have to search rooms and Thai names. Picking a room opens its building on the right floor, or walks to that building.
- **Lists.** The sidebars and the names on the 2D map are made once, when the page loads. They have to be made again when the data arrives.
- **Places nearby.** A new building goes in the main list, unless its use is a gate, stop, ATM, store or sport.
- **Activities.** `ActivityPanel.tsx` and `App.tsx` expect one building per activity. The building comes from the sessions of the activity, which are all in one.
- **Past activities.** Everything is listed today, whatever its date. Sessions that are over have to be left out, and the rest sorted by date.
- **Reading.** The API gives at most 1,000 rows at a time by default. Only sessions from today on are asked for, and rooms are read in pages.
- **Last good copy.** The browser keeps the last data it read. If Supabase cannot be reached, that copy is used, and the data in the code only when there is none.
- **Times.** `formatHours` in `src/lib/campusClock.ts` only writes whole hours. It must also write 9:30.
- **Routes.** `src/lib/routes.ts` gets a function that joins the shortest paths between the chosen junctions into one route.
- **Points.** Junction names come from the code and can shift when a road is added. Saved points are matched to the map by position, not by name. A route whose point no longer exists is skipped, and the dashboard flags it.
- **New buildings.** They show as a pin, and directions reach them from the nearest path.

## Scenarios

"Today" was tried in the app. "SQL" was tried with `supabase/schema.sql` on a local Postgres. "App" was tried in the browser, with the same SQL on a local stand-in for Supabase.

### Students

| When a student | What happens | Status |
| --- | --- | --- |
| Searches PC or PE | Both find the Pentecost Building | Today |
| Searches GK101 under Buildings, where no rooms of GK are listed | Finds the building with the code GK, and flies there | App |
| Searches PC101, or a Thai name, under Buildings or Directions | Finds the building. Picking a room under Buildings opens its floor | App |
| Searches CS101, or the name of a course, under Buildings | Finds the course with its rooms of the shown semester. Pressing a room flies there and opens its floor | SQL, app |
| Opens the map with an announcement not seen before | It comes up over the map until it is opened or dismissed. News in the menu lists all of them | SQL, app |
| Searches 101 inside the building's details | Finds every room 101 there | Today |
| Looks for SR201, which is in the PC building | Is sent to the PC building | SQL, app |
| Goes from A1 to B10 with no custom route | Shortest path, 625 m | Today |
| Goes from A1 to B10 with a custom route | The admin's route. It also works from B10 to A1 if it is set both ways | SQL, app |
| Picks a building that was added in the dashboard | A pin, and directions to it | SQL, app |
| Opens Activity | Every activity, whatever its date, under each building it is in. Dates are not shown | SQL, app |
| Opens the map while Supabase is down | The last data that browser read, or else the data in the code | App |
| Opens the map from another time zone | Times are campus times | Built, not tried |

### Admins

| When an admin | What happens | Status |
| --- | --- | --- |
| Renames a code | Every room with it is renamed, in any building | SQL |
| Types a code in small letters | Saved in capitals | SQL |
| Uses a code that is taken | Refused, and nothing is saved | SQL |
| Chooses an icon for a building with a code | The icon takes the code's place on both maps and in the lists. The code stays in the text beside it and can still be searched | SQL, app |
| Goes back to the code, or never chose | The code shows, or the icon of its use when it has none | App |
| Opens the Custom tab | Only buildings without a shape in the code: added ones, and any that lost its shape in a swap | App |
| Adds a second code to a building | Only one that exists. One that another building has moves, after a question | App |
| Takes a code off a building | It stays without a building. Students do not see it. Any building can be given it | SQL, app |
| Deletes a code | Only one without a building, and only if no room has it in its name. It can be undone for a few seconds | SQL, app |
| Swaps two buildings, such as a new one with GK | Names, codes, rooms and activities trade places. Shapes and special routes stay. Swapping again puts them back | SQL, app |
| Moves a code to another building | The code moves. Both buildings stay, with their rooms and activities, and rooms named with the code keep their names | App |
| Removes a code that rooms use | Refused until those rooms get another code | SQL |
| Adds a building without a position | Saved, but on no map until it gets a spot or is swapped | SQL, app |
| Hides a building | Its rooms, sessions and pin are gone for students, and come back when it is shown again | SQL |
| Hides a building that is under construction | The 3D map still shows the work, without a name or marker | SQL, app |
| Deletes a building | Its codes, rooms, sessions and custom routes go. Activities stay | SQL |
| Moves a room to another building | Its sessions move with it | SQL |
| Imports rooms from a CSV file | All of its rooms are saved, or none. Lines with an unknown code, or without a floor or room, are listed and left out. A building gets more floors if a room is higher than it was known to be | SQL, app |
| Deletes a room | Its sessions stay, without a room | SQL |
| Runs the same activity in another building too | A second activity. Each has one building | App |
| Enters a weekly club for a term | One entry, one session a week | SQL, app |
| Enters an event from 22:00 to 01:00 | Ends the next day | SQL |
| Enters an all-day event, or one without a room | Works | SQL |
| Books a room that is taken | A warning, but it can be saved | App |
| Sets a route between two buildings | Works, and the way back can have its own | SQL |
| Turns a custom route off | The default comes back | SQL, app |
| Is taken off the admin list while signed in | Can no longer change anything, at once | SQL |
| Signs in without being an admin | Can change nothing | SQL |

## Build steps

| Step | Work | Done when |
| --- | --- | --- |
| 1 | Create the Supabase project, run `supabase/schema.sql` and `supabase/buildings.sql`, add the first admin | The admin can edit, a signed-in non-admin and a visitor cannot |
| 2 | Write a script that turns today's data into seed rows | 31 buildings, 15 codes, 28 rooms, 91 map points, 2 activities and 2 sessions are in the database |
| 3 | Student map reads from Supabase, with the last good copy and the built-in data as fallback. Room and Thai name search | A code changed in Supabase shows after a reload, PC101 finds its building, and the map still works when Supabase cannot be reached |
| 4 | `/dashboard` page: sign-in and the empty three-tab layout | Only an admin gets past sign-in, the student download has no admin code in it, and search engines are told to leave the page out |
| 5 | Buildings tab, with codes and rooms | Create, edit, delete and on/off all show on the student map, and one building shows rooms under two codes |
| 6 | Activities tab, with sessions | An activity is added first, then assigned to one building, and shows there |
| 7 | Routes tab, and custom routes on the student map | A1 to B10 follows the admin's route, and turning it off brings the default back |
| 8 | Check on phone and desktop, update `README.md` and `data-test-id-list.md`, deploy | `npm run build` and `npm run lint` pass, and the live site works |

## Needed before step 1

- A Supabase project, and its URL and publishable key (`sb_publishable_...`). Both are safe in the browser and go in `.env`.
- The secret key (`sb_secret_...`) must never go in `.env`: that file is in git, and `VITE_` values end up in the page.
- The first admin's email.

## Assumed unless you say otherwise

- An activity stays on the student map after its date, until it is hidden or deleted in the dashboard.
- A building with several codes still has one name, one description and one pin. The codes do not have names of their own.
- Deleting a building also deletes its rooms, its sessions and any custom route that starts or ends there. The activities stay. To only hide it, turn it off.
- Every admin can do everything.
- The rooms of the Pentecost Building in the code are made-up samples. They are copied over as they are, to be corrected in the dashboard.

## Limits

- A building added in the dashboard gets a small building of a standard shape, with its door to the nearest road or path and up to four floors. Where the spot is tight it stands a little aside, or is smaller. There is none where it finds no room, or inside another building, which then stands for it. A shape of its own still needs code.
- Deleting or hiding a building takes away its label and details. Its 3D shape stays on the map.
- Lettering on the walls of the 3D models, such as "GITTIKOON GK" and "VIVORN VV", is drawn in code. Changing a code in the dashboard does not change it.
- A custom route is used only for the exact pair it was made for. One from A1 to B10 does nothing for a student going from the PC building to the SR building, even if they pass A1 and B10. That pair needs its own.
- A path cannot be closed for everybody. Each pair that uses it needs a custom route.
- Swapping only the codes of two buildings, and nothing else, takes three saves, through a spare code, because no two may be the same at any moment.
- Hearts are counted once for each browser, without a sign-in. Somebody who clears their browser, or sets out to cheat, can give more.
- A place that a student saved, and its hearts, stay with the shape on the map, not with the building that was swapped away from it.
- When two admins edit the same thing, the last save wins. There is no history and no undo.
- Students see changes when they next open the page or come back to its tab.
- No password reset by email in this version. The owner deletes the user in Supabase, adds them again with a new password, and runs the SQL for adding an admin again.
- Supabase pauses projects on its free plan after about a week with little use, for example in a long break. It emails the owner about a week before, and a paused project can be resumed for a year. Paid plans are not paused.

## SQL

The tables, access rules and functions are in `supabase/schema.sql`, and today's data in `supabase/seed.sql`. Saving and swapping buildings are in `supabase/buildings.sql`, the hearts in `supabase/hearts.sql`, and turning admins off in `supabase/admins.sql`, to be run after the schema in that order. New Supabase tables are closed to the API by default, so the grants at the end of the schema are needed.
