# PAYAP University

A 3D model map of the campus lying on a study desk, with directions between buildings. Built with Vite, React, three.js and React Three Fiber.

```bash
npm install
npm run dev
```

`npm run build` typechecks and builds to `dist/`. `npm run lint` runs oxlint.

## Publishing on Cloudflare

The site is static files on Cloudflare Workers. `wrangler.jsonc` holds the name and folder, `public/_headers` the caching rules.

1. Sign in once with `npx wrangler login`.
2. Run `npm run deploy`. It builds, uploads and prints the live address.
3. Put that address, or your own domain, in `VITE_SITE_URL` in `.env` and deploy again. Most apps that show link previews need the full address of the picture.

To publish on every push instead, connect the repository in the Cloudflare dashboard with build command `npm run build` and deploy command `npx wrangler deploy`.

## Exploring

Explore, under More in the menu, sets out on the map as a boy or a girl: W, A, S, D or the arrows to move, Shift to go faster, Space to jump, drag to look around. Tablets and phones get a joystick on the left and the buttons on the right. Help, under More, shows the controls. They first face the viewer and go to any side of the picture, S brings them towards the viewer, and a drag takes the camera around them, so they can be seen from the front. A building that comes between opens up around them. They walk, run and jump, sit down when nothing happens for a while, and in the grass lie down after that. At a bench or by the water a Sit button shows up, and at a pond, a lake or a stream one to fish with (E and F on a keyboard). The same button, a step or a jump ends it.

They are moved by `src/scene/Character.tsx` and `src/lib/footPhysics.ts`, and drawn by `src/scene/Walker.tsx`. What they do with their bodies as they are moved is in `src/lib/walker.ts`, and where they can sit and fish in `src/lib/perch.ts`.

The model stands on a desk in a room at home (`src/lib/room.ts`), lit through its two windows (`src/lib/roomLight.ts`). The windows look out on open country (`src/lib/natureSky.ts`). The walls are sky blue, as they are the sky behind the campus for whoever explores it on foot.

On phones and tablets, the top menu makes way while the map is being moved, and comes back once the map is still (`src/lib/mapMotion.ts`). On a phone, the switch between the maps goes with it. Top menu, under More, hides it for good or shows it again.

After a minute without a touch, or as soon as someone goes to another tab or app, the map stands still behind an idle screen, which saves battery. The boy and the girl of photo mode sleep on its card (`src/chibi/asleep.webp`). With the window still in sight beside the other one, it takes three seconds. It carries on by itself when they are back: a move of the mouse, a touch or a key is enough, and presses nothing on the map. Music goes on playing. The times are in `src/lib/idle.ts`.

On the loading screen the two look over the campus map as it unfolds (`src/chibi/peek-boy.webp` and `peek-girl.webp`, placed by `StageLoading.css`). They were made in Canva Dream Lab with GPT Image 2.6 Sunburst, from that picture of them asleep.

Full screen, under More, hides the browser around the map. Escape or the same switch brings it back. Browsers on an iPhone do not allow it, so the switch is left out there.

## Weather

The card beside the music shows the temperature at the campus now, blue below 18 °C, teal below 23, amber below 33 and red from there, and the set follows the sky there: more clouds come down on their strings, rain falls on the model and wets the roads, mist rises, and a cold morning turns pale with a little frost. On a sunny day the map looks as it always does. The 2D map stays clear.

The weather comes from [Open-Meteo](https://open-meteo.com) every quarter of an hour (`src/lib/weather.ts`). It needs no key, but asks for a credit, which is under Credits, and is free for non-commercial use only. Without an answer the last weather stands for two hours. After that the map is sunny and the card is gone. Weather, under More, shows winter, summer or the rainy season instead, while the card still tells the real weather. `atmosphereOf` turns the weather into amounts from 0 to 1, `src/scene/Weather.tsx` eases them into the uniforms, and lights, clouds, rain (`src/scene/Rain.tsx`) and film grade follow those.

Each weather has a film look of its own, in `weathered` in `src/lib/film.ts`: soft and bright under clouds, washed and lush in rain with turquoise in the shade, violet shade in a storm, pearl with a little peach in fog, and crisp in the cold. A sunny day has none. All of them are meant to be a pleasure to walk in, so none takes much light or colour away. The colours that every weather shares are in `printed` in the same file, and the lights are in `src/scene/LightRig.tsx`.

While developing, `/?weather=rain` shows a sample instead. The others are `sunny`, `partly`, `cloudy`, `drizzle`, `storm`, `fog` and `cold`.

## Links to a view

The address of the map says what it shows, such as `/?place=sr&map=lite`. The map opens as its address asks and keeps it up to date after, so it can be copied at any time. Admins build such links in the **Links** tab of the dashboard, which also draws a QR code to print. Nothing of a link is saved in the database.

| Part | Values |
| --- | --- |
| `map` | `2d` or `lite`. Left out for 3D. |
| `panel` | `buildings`, `details`, `directions`, `questions`, `activity` or `news` |
| `place` | What the camera goes to: a building, such as `sr`, or a point, such as `A14` |
| `room` | A room to show in the details of the place, such as `PC101` |
| `from`, `to` | The ends of a walk, with `panel=directions`. One can be left for the visitor to choose. |
| `question` | The id of a question whose answer shows |
| `theme` | `light` or `dark`, for this visit only |
| `season` | `live`, `winter`, `summer` or `rainy`, for this visit only |
| `codes` | `false` hides the codes on the buildings |

What makes no sense is passed over, and a place or question that is gone is told to the visitor. Points such as `A14` are named by where they are among the paths, so their names can change when the paths do. The names of buildings stay.

The parts are in `src/lib/viewLink.ts`, and [nuqs](https://nuqs.dev) keeps them in the address. The dashboard keeps its open tab there too, as `/dashboard?tab=routes`. The links that are built start with `VITE_SITE_URL`, or with the address of this computer while developing.

## Credits

Credits, under More, lists what others made, where it is used and under which license. The list is in `src/data/credits.ts`: add a line there with anything new.

## Photo mode

Take a photo, under More in the menu, looks at the scene through a camera. Drag to turn the view, and drag with the right button, with Shift or with two fingers to slide it. The wheel or a pinch closes in on whatever is under the pointer, down to a flower. Tap to focus, and press the shutter or Space. What is in the frame is what is in the picture. Afterwards the map is where it was before.

- **Frame:** seven shapes, zoom, tilt, size of the file and a grid of thirds.
- **Focus:** no blur, the blur of a lens, a miniature or a sharp spot, and how strong it is. The focus follows the middle of the frame until a spot is tapped.
- **Look:** nine filters, and day or night.
- **Adjust:** exposure, contrast, saturation, warmth, glow, dark corners and grain.
- **Chibi:** a boy and a girl to put on the map, in 3D or as a drawing. In 3D they stand, walk, run, dance, cheer, sit or lie, either moving or held still at any moment, and can be turned around. *Style* sets hair, face and colours, and glasses or a bow, or leaves all of it to chance. The drawings come in twelve poses each. Drag a pose onto the map, or pick one and tap where it should stand. Esc puts a picked one away, and *Add* picks another like the chosen one. They are as tall as people are beside the doors and cars, and the camera goes up to a new one that is far away. On the 2D map, where nothing has a height, they are as large as suits the picture. *Close-up* goes back, or up to another one. Drag a chibi, or tap where it should stand, and change its pose and size. *Add 10* puts a group of both around it, each with a look and a pose of their own, up to 150 chibis in all. They are only seen in photo mode, and stay where they are until the page is closed.
- **Sticker:** twenty drawn stickers, and words of your own, to lay flat on the picture. Drag one, turn and size it by its corner, with two fingers or with the wheel. The arrow keys move the chosen one, and Delete takes it off.

There is a timer beside the shutter. The picture can get a white border or a card with a caption, and is then downloaded, shared or copied.

What can be set is in `src/lib/photo.ts`. `src/scene/PhotoCamera.tsx` moves the camera, which `CameraRig` lends it for as long as photo mode is open. `src/scene/PhotoLens.tsx` handles the focus, the zoom of the lens and the tilt, and `CinemaPipeline.take` draws the picture again at full size, off the screen. Borders and captions are in `src/lib/picture.ts`.

The chibis stand in the scene (`src/scene/Chibis.tsx`), the drawings as cutouts and the others as models (`src/scene/ChibiSolids.tsx`), so buildings hide them, and the blur and filters work on them. The drawings take on the light they stand in, from the sun, the shade of a tree or a street lamp at night. The ones in 3D are only a little darker in the shade and at night. All cast a shadow of their own. `CHIBI_HEIGHT` in `src/lib/chibis.ts` is how tall they are. Which ones there are is in `src/lib/chibis.ts`. The small pictures of the ones in 3D are drawn on the spot by `src/lib/portraitPainter.ts`. The drawings, in `src/chibi/`, were made with ChatGPT: `docs/chibi-prompts.md` has the prompts, and says how to add more.

The stickers are drawn in `src/lib/stickerArt.ts`, which gives each its white edge. `src/lib/stickers.ts` keeps where they are, in shares of the frame, and puts them on the picture once the scene has drawn it.

## The boy and the girl in 3D

The same two models are at the parties, in Explore and in photo mode. `src/chibi/boy.bin` and `girl.bin` hold them: three hairstyles, four faces, nine moves and three levels of detail each. A fourth level, for those only a few pixels high, is worked out from the third as they load. `src/lib/chibiLooks.ts` lists what they can look like and do, `WARDROBE` in `src/lib/chibiModel.ts` has the colours (ties and bows are always in the blue of the app, `UNIFORM`, as they are in the drawings and on the welcome page), and `src/lib/chibiTroupe.ts` draws any number of them, with one draw call for each hairstyle and level of detail, and one more for the ink line around those that are near.

They look the same on the map as on the page that shows them by themselves. `src/lib/chibiMaterial.ts` lights them with the soft lamps of that page, which go around with the camera, and not with the sun of the map. `src/lib/film.ts` has the colours that the map is graded with, and also works out which light comes through them as a given colour. So the grade changes the map and leaves the boy and the girl as they are.

They are made by scripts in Blender. `blender/chibi.py` shapes them, and `blender/chibi_rig.py` gives them bones, moves and lighter levels of detail, and writes the two files. After a change to either, run for each of them:

```bash
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P blender/chibi_rig.py -- boy
```

`blender/prototype/index.html` shows them by themselves, with every move and hairstyle. It has to be opened through a local server.

## The 2D map

The 3D, 2D and Lite buttons switch between the model, a 2D map on its desk, and a light map that is nothing but the flat picture, with directions open or without. On a phone they are at the top right. The 2D map is the same desk seen from straight above, north up, with a flat drawing of the campus (`src/lib/paperMap.ts`) on the board over the model. `src/scene/Flattening.tsx` blends one into the other while the camera travels: it writes `view.flatness`, from 0 to 1, which the model (`Scenery.tsx`), the drawing (`PaperMap.tsx`), the labels and the film grade follow. Back in 3D, the camera returns to the view it left, unless another building was picked meanwhile or directions are open. The drawing is in the manner of a phone's street map, with flat building shapes, and its colours for both themes are in `paperMap.ts`. It slides and zooms, but does not turn.

Lite is the same map without the desk and the room: a plain sheet in the colour of the land goes on around it (`view.blankness`, and the sheet in `PaperMap.tsx`), and nothing in 3D is drawn. Once it shows, all that the other two maps keep on the graphics card is freed (`src/scene/LiteMemory.tsx`, `src/lib/freeMemory.ts`), which leaves about a fifth on a computer and a tenth on a phone. It comes back from the originals when 3D or 2D is picked again. Buildings can be pressed on it as on the others. That makes it the one for a slow phone, tablet or computer. Like the map of the dashboard, both flat maps stay right under the hand, zoom where the pointer is, and on a computer are drawn as often as the screen shows a picture for as long as they move (`AnimationClock.tsx`). The model keeps to 30 a second there. Exploring still takes place on the model.

It stays sharp at any zoom: once the camera is still, `PaperMap.tsx` draws the part in the picture again at the screen's own resolution, up to `FLAT_PIXELS` in `src/lib/frameRate.ts`. It does so in squares (`src/lib/mapSquares.ts`), a few for each frame and the middle first, and stops when the map moves. A slide only needs the squares that come into the picture, and those far outside it are let go of. The whole drawing lies under them, so there is never a gap. A tablet or phone keeps only a rough one of that (`WIDTH` in `paperMap.ts`), which saves most of the memory. The ground under the drawing is not worked out at all, and a tablet or phone draws the desk around it with fewer pixels than the map (`drawBare` in `src/lib/cinemaPipeline.ts`). The buildings' names are HTML (`src/components/MapName.tsx`), so they keep their size however far the map is. `placeNames` in `src/lib/markerLayout.ts` finds each a place by its tag, and leaves out one that has no room until the map is closer. Only in photo mode are they part of the drawing, so that they come out in the picture. While nothing moves, the flat map rests: it is drawn once a second, and the frame counter says so.

## The welcome page

`/welcome` introduces the map to somebody who has not opened it (`welcome.html`, with its style, script and pictures in `src/welcome/`). It is plain HTML and CSS with a small script, and loads neither React nor the model. [Lenis](https://github.com/darkroomengineering/lenis) (MIT) lets the page glide after a mouse wheel. The blue line goes from the picture at the top to the one at the end, through the stops of a real route: Main Gate to Graduate and International Studies. `welcome.ts` lays it through every `data-pin`, so a stop can be added in the HTML alone. With reduced motion the line is all there at once, and the films wait for a press on play.

The three pictures of the boy and the girl were made in Canva Dream Lab with GPT Image 2.6 Sunburst. `hero.webp` is for wide windows and `hero-tall.webp` for phones. In both, the line leaves at the middle of the lower edge, and the wall is one flat colour, `--wall` in `welcome.css`. A new picture needs the same. The line on the page has the width, rim and glow of the painted one, measured from the pictures: `--line` and `--line-end` in `welcome.css`, the colours in the gradients in `welcome.html`, and `start` and `end` in `welcome.ts`. The films are recordings of the map itself.

## Motion

Times and curves are tokens in `src/index.css`, beside the colours. Use them in place of numbers:

- `--quick` for colours and fades, `--steady` for moves and changes of size, `--grand` for entrances.
- `--settle` for things that arrive, `--spring` for things that are pressed or pop up.
- `--stagger` for the wait between things that come in together, `--breath` for the pulse of what is picked on the map.

With reduced motion the times are 0, so anything timed by them is there at once. A looping animation still has to be turned off by itself. `src/lib/motion.ts` does what CSS cannot: it changes the size of a box from one state to the next, and lets a dialog leave before it closes.

## Where things are

| Path | What it holds |
| --- | --- |
| `src/data/` | The map itself, in reference-map pixels (north up). The reference map is 2000 x 1509. The model carries on east to x = 2980 and north to y = -320, set in `src/lib/space.ts`. `buildings.ts` and `roads.ts` are traced from the street map, and from OpenStreetMap beyond its edges. Campus buildings are then drawn over with right angles only (`square` in `src/lib/outlines.ts`), except the eight-sided arena (`ARENA_OUTLINE` in `campus.ts`) and the chapel with its four arms (`fourArms`). `campus.ts` holds what the university's own maps add: building names and codes, roof colours, ponds, running track, courts, car parks, the flagpole. |
| `src/lib/` | Geometry builders, the clay material, lens maths, the film pipeline, camera shots, route finding (`routes.ts`), roofs (`roofGeometry.ts`), the buildings with a model of their own (`photoModels.ts`), theme. |
| `src/scene/` | React Three Fiber components that make up the set. |
| `src/components/` | HTML interface: labels over buildings, building sidebar, directions, the menu, loading screen. Colours are tokens in `src/index.css`, with a dark set beside the light one. The page opens in the light one, whatever the device is set to, until Dark mode is turned on under More (`DEFAULT` in `src/lib/theme.ts`, and the script at the top of both HTML pages). The accent is `--accent`, `#097aba` by day and a lighter tint by night, and the typeface is Zen Maru Gothic (`--lettering` for titles, `--writing` for the rest), with Anuphan for Thai. The loading screen is an anime map with colours of its own, in `StageLoading.css`. Icons are [Tabler Icons](https://tabler.io/icons) (MIT). |
| `.claude/skills/threejs-*` | three.js skills from [cloudai-x/threejs-skills](https://github.com/cloudai-x/threejs-skills) (MIT). |

## Dashboard

Admins change buildings, special routes, questions, activities, courses, announcements and parties at `/dashboard`. The student map reads them from the database (`src/lib/campusData.ts`) without a sign-in, when it is opened and when somebody comes back to its tab. If the database cannot be reached it shows the last copy that browser read, or else the data in `src/data`. The 3D shapes come from the code. A building added in the dashboard gets a small one with its door to the nearest road (`src/lib/addedPlots.ts` places it, `src/lib/addedHouse.ts` builds it). `docs/plan.md` has the whole plan.

The **Courses** tab has a table in place of the map, to sort, search and turn courses on for a semester. Choose a semester of an academic year, then a major, then add its courses with their code, name and description and choose the rooms they are taught in. A course such as English can be in several majors. Each semester has its own rooms: a course can have many, and a room has one course in a semester. Students find a course by its code or name in the building search of the map, which leads to its rooms. They only get the courses of one semester: the one with **Students can search it** switched on.

The **News** tab has a table of announcements, each with a title, a message and, if it should leave by itself, a last day. The newest that a visitor has not seen comes up over the map, and **News** in the menu of the map lists them all.

The **Routes** tab has the questions of the map, such as “Where is the library?”, and the special routes. Each question is answered by one place, which is a building or a point, or by a route of its own, drawn on the map like a special route. It can have a description. Its route can also start from a special route that is there already, which it takes a copy of. Such a route only answers its question, and leaves the normal directions as they are. The arrows in the list put the questions in order. Visitors find them under **Directions**, on a side of their own beside planning a walk (`src/components/RouteQuestions.tsx`). Pressing one shows its description and draws its route, or flies to its place, from where **Directions to here** plans a walk. Nothing is kept of what visitors press. Without questions the switch between the two sides is not there.

Both kinds of route are drawn the same way (`src/dashboard/components/RouteDrawing.tsx`, `src/dashboard/lib/drawing.ts`). The start and the end are pressed on the map or chosen by name, and can be swapped. Pressing a road or a path then leads the route along it, and pressing a round point leads it past that. Each new point goes where on the way it adds the least, so they can be pressed in any order, and the arrows in the list still change it. In the lists, pointing at a question or a special route shows its walk on the map.

In the **Party** tab, press any road, footpath or building, and choose a party for it: birthday, concert, Yi Peng, Christmas, food fair or graduation. The picture in the panel shows it in 3D before it is saved. A road can have a short stretch, a longer one or all of it, and cars turn round before it. Whoever is out exploring can go in at both ends and through the middle: the barriers leave the road open, and the stage, the cake or the like stands beside it. To add a kind of party, start at `src/data/parties.ts`, which lists them. `src/lib/partyKit.ts` builds the pieces, and `src/lib/partyPlan.ts` sets them out around a building or along a road, the same way every time. All parties on the map share these pieces, so each kind of piece is one draw call.

Boys and girls come to each party, with hair, faces and colours by chance: they walk around, dance, cheer, buy something at the stalls or rest in the grass. `MOODS` in `src/lib/partyPeople.ts` says how many do what at which party. They step aside for whoever comes through in Explore (`src/lib/makeWay.ts`).

To set it up on a Supabase project:

1. Put the project's address and publishable key in `.env`, as `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Never the secret key.
2. In the SQL editor of an empty project, run `supabase/schema.sql`, `supabase/buildings.sql` and `supabase/seed.sql`, in that order. Then run `supabase/hearts.sql`, `supabase/admins.sql`, `supabase/parties.sql`, `supabase/courses.sql`, `supabase/announcements.sql` and `supabase/questions.sql`. These six and `buildings.sql` can be run again, and have to be when they change. `npm run seed` writes `seed.sql` anew from `src/data`. With the Supabase CLI signed in, `supabase db query --remote=<project ref> -f <file>` does the same.
3. Under Authentication, add the admin as a user with a password, and turn off sign-ups for new users.
4. Put them on the list, in the SQL editor: `insert into public.admins (user_id, email) select id, email from auth.users where email = 'admin@example.com';` To turn one off later, set `status` to `disabled` in the `admins` table in Supabase's Table Editor. They are signed out within seconds, and cannot sign in until it is `active` again.

## Editing the map

- **Move or reshape a building:** edit `points` in `src/data/buildings.ts`. Buildings with a tile roof have their small jogs filled in (`src/lib/straighten.ts`), so that each gets one plain roof. Eaves shrink where buildings stand close, and walls that touch move back a little, so that no roof runs into another (`src/lib/eaves.ts`).
- **Correct a height:** the reference map is flat, so every `height` (map pixels) and `roof` is an estimate. Change them in the same file.
- **Rename a building, or change its code or roof colour:** edit `CAMPUS_BUILDINGS` in `src/data/campus.ts`. The sidebar and the model both follow it.
- **Give a building a second code:** add it to `codes` there, main one first. The map and the sidebars show the codes as circles that overlap, like a group of avatars, with `+2` and so on in the last one past three (`src/components/CodeGroup.tsx`). Searching for any of them finds the building. Lettering on the walls of the models does not follow.
- **Move or reshape a pond or car park:** edit `PONDS` or `CAR_PARKS` in the same file. The campus maps are illustrations, so these shapes are fitted by eye.
- **Change what can be pressed on the model:** every entry in `LANDMARKS` with a footprint is pressable, through `src/scene/BuildingPressAreas.tsx`.
- **Add a place that is not a campus building:** add it to `PLACES` in `src/data/campus.ts`. The sidebar, the map and the directions all pick it up.
- **Change where people can walk:** directions follow the lines in `src/data/roads.ts`, except the highways. While someone chooses a start or destination, pressing a path picks the nearest point along it (`junctionNear`). Point names (A1, B4 and so on) are given out by `src/lib/routes.ts`, so they can shift when a road is added.
- **Move with the keyboard:** the arrow keys or W, A, S and D slide the map. `src/lib/moveKeys.ts` lists the keys, and `KEY_SPEED` in `src/scene/CameraRig.tsx` sets how fast.
- **Change the opening zoom:** `OPENING_SPAN` in `src/scene/CameraRig.tsx`, 88 now. It is where the zoom-out ends when the page opens, in the same measure as the zoom beside the frame counter.
- **Change when the building lights go out:** the windows and court floodlights are dark from 7 p.m. to 6 a.m. Chiang Mai time, in both themes (`src/lib/buildingLights.ts`). Street lamps stay on.
- **Change the frame rate:** in `src/lib/frameRate.ts`, `MAX_FPS` is for computers, 30 now, and `SWIFT_FPS` for tablets and phones, 60 now. In development, a counter under the title shows the frames drawn each second. Beside it is the zoom: the height of the picture in world units, smaller when closer, the same measure as `GONE_AT` below. The built site leaves both out. On a device that cannot keep up, `src/scene/SpeedGuard.tsx` lowers the picture's resolution step by step. Tablets and phones (`HANDHELD`) warm up, so they get fewer pixels, smaller shadow maps, half the smoothing of edges, and fewer frames while nobody touches the map. The noise that gives the clay its grain and dents is worked out once as the page loads (`src/lib/bakedNoise.ts`), and not for every pixel of every frame. While the camera moves, they draw the model at `MOVING_PART` of its width and height (`src/lib/cinemaPipeline.ts`), and get sharp again over a few frames once it stops. Where `src/lib/pace.ts` finds that one cannot hold `SWIFT_FPS`, it gets `MAX_FPS` instead until the page is loaded again. That is judged on its own for moving the map close up, from afar and in 2D, for a map that stands still, for exploring and for photo mode. `MAX_DPR` beside it sets the sharpest picture. A window that is not in use stops drawing after a few seconds (`src/scene/AnimationClock.tsx`).
- **See the polygons:** in development, Polygons under More shows the edges of every triangle over a darkened model, with the number of triangles and draw calls beside the frame counter, shadows not counted. It takes about twice the work, so the frame counter reads lower than usual meanwhile. `src/lib/polygons.ts` draws it, and the colours are `FACES_FRAGMENT` and `EDGES_FRAGMENT` in `src/lib/cinemaPipeline.ts`. On the 2D map it shows the shapes of the drawing instead: outlines in blue, the middles of roads, paths and streams in orange, and a dot on each point as it is in `src/data`, with the number of shapes and points (`drawPolygons` in `src/lib/paperMap.ts`). The running track has no points, so it is left out. Photo mode and the built site leave all of it out.
- **Change what is left out from afar:** small things get lighter as the map gets smaller, in the same measure as the zoom. Cars have a simple model above `CAR_NEAR_UP_TO` in `src/lib/carModels.ts` and are a few blocks above `CAR_FAR_UP_TO`. Birds are simple and cast no shadow above `CLOSE_UP_TO` in `Birds.tsx`, and are gone above `SEEN_UP_TO`. People at parties cast no shadow above `SHADOW_UP_TO` in `PartyPeople.tsx`. Parts of buildings go once they are thinner than `TOO_THIN` pixels, at the widths in `TRIMS` (`src/lib/trim.ts`), and lettering on buildings goes once its lines are lower than `SMALLEST` pixels (`BuildingSigns.tsx`). Photo mode keeps more of all this, as its pictures are finer than the screen. The desk and the room are only drawn while they show (`src/scene/Surroundings.tsx`), and the shadows of the two lights are drawn by turns (`LightRig.tsx`). While the camera moves on a phone or tablet, they are drawn no more often than every `SHADOW_REST` milliseconds, or zooming out would stutter as more of the campus comes into view.
- **Change the trees, bushes and props:** `src/lib/planting.ts` says what goes where. Bushes and props stay within `PROP_REACH` of a campus building, except the street lamps. The models are in `src/lib/treeModels.ts`, `src/lib/bushModels.ts` and `src/lib/propModels.ts`. Leaves only show on them up close: `LEAVES_UP_TO` in `src/lib/leafTexture.ts`, 40 now, in the same measure as the zoom.
- **Birds:** `src/lib/birds.ts` sets the three kinds, where their flocks circle and where they stand.
- **Gates, songthaew stops and cash machines:** `src/lib/amenities.ts`. Where the stops stand is a guess.
- **Building details:** pick a building and press Details over it: description, floors, the rooms of each floor, with what each is for and a search by room number or name. Add to it in `src/data/buildingDetails.ts`. The Pentecost Building's rooms there are a made-up sample.
- **Add an activity:** add it to `ACTIVITIES` in `src/data/activities.ts`, It is listed in the Activity sidebar under its building, with its room and hours. Pressing it there flies to its building and leaves its marker alone on the map, with an Activity chip on top, while the sidebar is open.
- **Search:** the Buildings sidebar finds places by name, code or description.
- **Road models:** in 3D each road has a tarred top, kerbs and painted lines (`src/lib/roadModels.ts`). Small lanes, parking aisles and footpaths in `src/data/lanes.ts` show in 3D only: the 2D map and the directions leave them out.
- **Road curves:** `src/lib/smoothRoads.ts` rounds the bends of the traced roads and lanes, and moves the ends of roads that stop on another one along with its curve. `MAX_OFF` is how far a curve may leave its corner.
- **Road corners:** `src/lib/junctions.ts` works out one outline for all the roads together, which the kerbs follow in 3D. `CORNER` sets how wide the corners between roads are.
- **Bridges:** `src/lib/bridges.ts` puts a bridge wherever a road or footpath in `roads.ts` crosses water: stone under roads, wood under footpaths.
- **Water:** `src/lib/waterGlsl.ts` paints it: colours, the net of light, the banks and the fish. The ground is flat, and the shader makes the water look sunk; `WATER_DROP` sets how deep. What stands in it needs the `sunk` clay material from the lawn's height down, as the piles in `src/scene/Bridges.tsx` have.
- **Change the chapel:** it has a model of its own, `src/lib/chapel.ts`, made after photographs. `CHAPEL` in `src/data/campus.ts` sets where it stands, how big it is and where its entrance points.
- **Move the Thai flag:** `FLAGPOLE` in `src/data/campus.ts`. The pole and flag are in `src/lib/flagpole.ts`, and `WIND` in `src/scene/Flagpole.tsx` is where the flag blows.
- **Change a building that is modelled after photographs:** besides the chapel these are Saithantham Arena (`src/lib/arena.ts`), the EC Building (`ec.ts`), Panyajarn (`panyajarn.ts`), Nehemiah (`nehemiah.ts`), Pantasanya, Benjaban and Trinity (`halls.ts`), the Faculty of Law (`law.ts`), the library (`library.ts`), Graduate and International Studies (`graduate.ts`), the Office of the President (`president.ts`), Student Development (`students.ts`), Pragasoke (`pragasoke.ts`), Gittikoon (`gittikoon.ts`), Chaloem Prakiat and Chumpon (`balconyBlocks.ts`), Pete Cafe (`peteCafe.ts`), the canteen (`canteen.ts`) and V Residence (`vResidence.ts`). Their walls and doors are `PLOTS` in `src/data/campus.ts`. `facade.ts` holds the parts they share, and `whiteWalls.ts` the walls that the library and Graduate have in common. Only the sides in the photographs are certain. The other sides and the shapes of the roofs are guesses. `clear` in a plot keeps plants off the paving before it. Each file lists its lettering, which `src/scene/BuildingSigns.tsx` writes.
- **Model another building:** give it a plot in `PLOTS`, a file of its own, and a line in `src/lib/photoModels.ts`.
- **Change doors and fences:** `src/lib/entrances.ts` puts each door in the wall that faces the nearest road, except for the chapel and the buildings in `PLOTS`, and gives big or long buildings two (`BIG` and `LONG_WALL`). `FENCED` in `src/lib/fences.ts` lists the roads with a fence.
- **Change the notebook below the map:** `STICKER_LINES` in `src/lib/loveSticker.ts`.
- **Change the papers above the map:** `HUNT_LINES` and `TIP_LINES` in `src/lib/deskPaper.ts`, and `SHEETS` in `src/scene/Desk.tsx` for where they lie.
- **Change the books above the map:** `BOOK_LINES` in `src/lib/deskBook.ts` is the top one's title, with the size and colour of both below it. `BOOKS` in `src/scene/Desk.tsx` is where they lie.
- **Change a view:** lens, brightness and angle for each view are in `src/lib/shots.ts`. The close-up stops its lens down for deep buildings, by `WALL_BLUR` in `src/lib/lens.ts`. It stops down further as you zoom in on the building, so its walls stay sharp. `azimuth` on a building in `src/data/campus.ts` turns its close-up to its front. With no house picked, the whole map is tilt-shifted at any zoom: `TILT_BLUR` in `src/lib/cinemaPipeline.ts` sets how strongly, and a view with `tilt: 0` stays sharp. Raise `BLUR_ASPECT` in `src/lib/lens.ts` for a stronger blur on wide screens. While a house is picked, only that house is sharp, however far you zoom out, until it leaves the picture: `ZONE_BLUR` in `src/lib/cinemaPipeline.ts` sets how soft everything around it is.

Trees, bushes, benches, street lamps, the fountain, the statue, cars and clouds are set dressing and are not on the maps. Nor are the doors, or the fences beside the avenue and around the ball courts. Plants and props keep clear of every mapped feature. Zoomed out, all trees, grass and flowers are left out: `GONE_AT` in `src/scene/Trees.tsx` and `src/scene/Meadow.tsx` sets from where, and the same constant in `src/scene/Garden.tsx` and `src/scene/Fences.tsx` does so for bushes, props and fences. Buildings, plants and parked cars outside the picture are not drawn (`src/lib/culling.ts`).

## Photographs

Student Development, the arena, the EC Building, Panyajarn, Nehemiah, Pantasanya, Benjaban and Trinity were modelled after pictures on Google Maps, which were looked at for reference only. None of them is in this repository or in the map.

These buildings are modelled after photographs by Ryomaandres on Wikimedia Commons, under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The photographs themselves are not in this repository.

| Building | Photographs |
| --- | --- |
| Faculty of Law | [47](https://commons.wikimedia.org/wiki/File:Payap_University_47.jpg) |
| Library | [55](https://commons.wikimedia.org/wiki/File:Payap_University_55.jpg) |
| Graduate and International Studies | [56](https://commons.wikimedia.org/wiki/File:Payap_University_56.jpg) |
| Office of the President | [58](https://commons.wikimedia.org/wiki/File:Payap_University_58.jpg), [61](https://commons.wikimedia.org/wiki/File:Payap_University_61.jpg), [62](https://commons.wikimedia.org/wiki/File:Payap_University_62.jpg) |

## Cell towers

`src/data/towers.ts` holds the nearest masts found around the campus. None is mapped on the campus itself, so each stands at the edge of the model on the side it is on, tagged with how far away it really is from the chapel. Pressing a mast or its tag flies the camera to it, and pressing it again goes back. Two come from OpenStreetMap and one from a place listed on Google Maps; check Google's terms before relying on that one.

## Music

The music player beside the title plays five tracks by HoliznaCC0, from the album [Public Domain Lofi](https://freemusicarchive.org/music/holiznacc0/public-domain-lofi/) on Free Music Archive: Calm Currents, Ocean Breeze, Tokyo Sunset, Bubbles and Birds. They are under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/), so no credit is needed.

The files in `src/music` were brought to the same loudness and made smaller, to about 2 MB each. To change the music, put an MP3 there and list it in `src/data/music.ts`. Nothing is downloaded until somebody presses play. Each track is then downloaded whole (`src/lib/music.ts`), as the host sends no parts of files and Safari plays nothing without them.

## OpenStreetMap

Everything east of x = 2000 and north of y = 0, the running track, the fuel station and the 7-Eleven come from OpenStreetMap data, © OpenStreetMap contributors, available under the [Open Database License](https://www.openstreetmap.org/copyright). Keep the credit for as long as the data is used. It is in Credits, under More, and in the corner of every photo.

OpenStreetMap has almost no heights here, and gives sports areas as outlines only. These are guesses and worth correcting:

- every building height;
- the roof colour of PV (`src/data/campus.ts`);
- how many courts each area holds and where their gates are (`COURTS` in the same file), and the floodlights and fences (`src/lib/sportField.ts`);
- the ring road around the arena, drawn as an even oval (`ring` of `ARENA_OUTLINE` in `src/data/campus.ts` sets its size), and its two links on the east side (`src/data/lanes.ts`);
- the footpaths to the courts (`walk-courts`, `walk-basketball` and `walk-volleyball` in `src/data/roads.ts`);
- the course of the Mae Khao east of x = 2000 (`src/data/roads.ts`).

The pétanque ground beside the courts is on OpenStreetMap, but left out here.
