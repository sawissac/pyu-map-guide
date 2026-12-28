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

## Where things are

| Path | What it holds |
| --- | --- |
| `src/data/` | The map itself, in reference-map pixels (north up). The reference map is 2000 x 1509. The model carries on east to x = 2980 and north to y = -320, set in `src/lib/space.ts`. `buildings.ts` and `roads.ts` are traced from the street map, and from OpenStreetMap beyond its edges. Campus buildings are then drawn over with right angles only (`square` in `src/lib/outlines.ts`), except the six-sided arena and the chapel with its four arms. `campus.ts` holds what the university's own maps add: building names and codes, roof colours, ponds, running track, courts, car parks, the flagpole. |
| `src/lib/` | Geometry builders, the clay material, lens maths, the film pipeline, camera shots, route finding (`routes.ts`), roofs (`roofGeometry.ts`), the chapel (`chapel.ts`), theme. |
| `src/scene/` | React Three Fiber components that make up the set. |
| `src/components/` | HTML interface: labels over buildings, building sidebar, directions, round buttons, loading screen. Colours are tokens in `src/index.css`, with a dark set beside the light one. Icons are [Tabler Icons](https://tabler.io/icons) (MIT). |
| `.claude/skills/threejs-*` | three.js skills from [cloudai-x/threejs-skills](https://github.com/cloudai-x/threejs-skills) (MIT). |

## Editing the map

- **Move or reshape a building:** edit `points` in `src/data/buildings.ts`. Buildings with a tile roof have their small jogs filled in (`src/lib/straighten.ts`), so that each gets one plain roof. Eaves shrink where buildings stand close, and walls that touch move back a little, so that no roof runs into another (`src/lib/eaves.ts`).
- **Correct a height:** the reference map is flat, so every `height` (map pixels) and `roof` is an estimate. Change them in the same file.
- **Rename a building, or change its code or roof colour:** edit `CAMPUS_BUILDINGS` in `src/data/campus.ts`. The sidebar and the model both follow it.
- **Move or reshape a pond or car park:** edit `PONDS` or `CAR_PARKS` in the same file. The campus maps are illustrations, so these shapes are fitted by eye.
- **Change what can be pressed on the model:** every entry in `LANDMARKS` with a footprint is pressable, through `src/scene/BuildingPressAreas.tsx`.
- **Add a place that is not a campus building:** add it to `PLACES` in `src/data/campus.ts`. The sidebar, the map and the directions all pick it up.
- **Change where people can walk:** directions follow the lines in `src/data/roads.ts`, except the highways. While someone chooses a start or destination, pressing a path picks the nearest point along it (`junctionNear`). Point names (A1, B4 and so on) are given out by `src/lib/routes.ts`, so they can shift when a road is added.
- **Move with the keyboard:** the arrow keys or W, A, S and D slide the map. `src/lib/moveKeys.ts` lists the keys, and `KEY_SPEED` in `src/scene/CameraRig.tsx` sets how fast.
- **Change the opening zoom:** `OPENING_SPAN` in `src/scene/CameraRig.tsx`, 88 now. It is where the zoom-out ends when the page opens, in the same measure as the zoom beside the frame counter.
- **Change the frame rate:** `MAX_FPS` in `src/lib/frameRate.ts`, 30 now. In development, a counter under the title shows the frames drawn each second. Beside it is the zoom: the height of the picture in world units, smaller when closer, the same measure as `GONE_AT` below. The built site leaves both out. On a device that cannot keep up, `src/scene/SpeedGuard.tsx` lowers the picture's resolution step by step. Tablets and phones (`HANDHELD`) warm up, so they get fewer pixels, smaller shadow maps, and fewer frames while nobody touches the map. `MAX_DPR` beside it sets the sharpest picture. A window that is not in use stops drawing after a few seconds (`src/scene/AnimationClock.tsx`).
- **Change the trees, bushes and props:** `src/lib/planting.ts` says what goes where. Bushes and props stay within `PROP_REACH` of a campus building, except the street lamps. The models are in `src/lib/treeModels.ts`, `src/lib/bushModels.ts` and `src/lib/propModels.ts`. Leaves only show on them up close: `LEAVES_UP_TO` in `src/lib/leafTexture.ts`, 40 now, in the same measure as the zoom.
- **Change the chapel:** it has a model of its own, `src/lib/chapel.ts`, made after photographs. `CHAPEL` in `src/data/campus.ts` sets where it stands, how big it is and where its entrance points.
- **Move the Thai flag:** `FLAGPOLE` in `src/data/campus.ts`. The pole and flag are in `src/lib/flagpole.ts`, and `WIND` in `src/scene/Flagpole.tsx` is where the flag blows.
- **Change doors and fences:** `src/lib/entrances.ts` puts each door in the wall that faces the nearest road, except the chapel's, and gives big or long buildings two (`BIG` and `LONG_WALL`). `FENCED` in `src/lib/fences.ts` lists the roads with a fence.
- **Change the sticker below the map:** `STICKER_LINES` in `src/lib/loveSticker.ts`.
- **Change the papers above the map:** `HUNT_LINES` and `TIP_LINES` in `src/lib/deskPaper.ts`, and `SHEETS` in `src/scene/Desk.tsx` for where they lie.
- **Change the books above the map:** `BOOK_LINES` in `src/lib/deskBook.ts` is the top one's title, with the size and colour of both below it. `BOOKS` in `src/scene/Desk.tsx` is where they lie.
- **Change a view:** lens, brightness and angle for each view are in `src/lib/shots.ts`. The close-up stops its lens down for deep buildings, by `WALL_BLUR` in `src/lib/lens.ts`. With no house picked, the whole map is tilt-shifted at any zoom: `TILT_BLUR` in `src/lib/cinemaPipeline.ts` sets how strongly, and a view with `tilt: 0` stays sharp. Raise `BLUR_ASPECT` in `src/lib/lens.ts` for a stronger blur on wide screens. While a house is picked, only that house is sharp, however far you zoom out, until it leaves the picture: `ZONE_BLUR` in `src/lib/cinemaPipeline.ts` sets how soft everything around it is.

Trees, bushes, benches, street lamps, the fountain, the statue, cars and clouds are set dressing and are not on the maps. Nor are the doors, or the fences beside the avenue and around the ball courts. Plants and props keep clear of every mapped feature. Zoomed out, all trees, grass and flowers are left out: `GONE_AT` in `src/scene/Trees.tsx` and `src/scene/Meadow.tsx` sets from where, and the same constant in `src/scene/Garden.tsx` and `src/scene/Fences.tsx` does so for bushes, props and fences. Buildings, plants and parked cars outside the picture are not drawn (`src/lib/culling.ts`).

## OpenStreetMap

Everything east of x = 2000 and north of y = 0, the running track, the fuel station and the 7-Eleven come from OpenStreetMap data, © OpenStreetMap contributors, available under the [Open Database License](https://www.openstreetmap.org/copyright). Keep the credit on the map (`.app__credit` in `src/App.tsx`) for as long as the data is used.

OpenStreetMap has almost no heights here, and gives sports areas as outlines only. These are guesses and worth correcting:

- every building height;
- the roof colour of PV (`src/data/campus.ts`);
- how many courts each area holds and where their gates are (`COURTS` in the same file), and the floodlights and fences (`src/lib/sportField.ts`);
- the footpaths to the courts (`walk-courts`, `walk-basketball` and `walk-volleyball` in `src/data/roads.ts`);
- the course of the Mae Khao east of x = 2000 (`src/data/roads.ts`).

The pétanque ground beside the courts is on OpenStreetMap, but left out here.
