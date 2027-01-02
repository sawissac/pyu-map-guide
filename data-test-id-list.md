# data-testid registry

One line per id: `<testid>` — Component / element.

## CampusStage
- `campus-stage-canvas` — CampusStage / 3D canvas root

## App
- `shot-picker-campus-button` — App / shows the whole campus again

## PhotoMode
- `photo-mode-content` — PhotoMode / root
- `photo-mode-frame-content` — PhotoMode / what will be in the picture
- `photo-mode-countdown-message` — PhotoMode / seconds left on the timer
- `photo-mode-close-button` — PhotoMode / leaves photo mode
- `photo-mode-<frame|focus|look|adjust|chibi|sticker>-tab-trigger` — PhotoMode / opens a group of settings
- `photo-mode-ratio-<full|1-1|4-5|2-3|9-16|3-2|16-9>-button` — PhotoMode / shape of the picture
- `photo-mode-size-<small|medium|large>-button` — PhotoMode / size of the file
- `photo-mode-grid-<on|off>-button` — PhotoMode / grid of thirds
- `photo-mode-blur-<off|lens|miniature|spot>-button` — PhotoMode / kind of blur
- `photo-mode-look-<id>-button` — PhotoMode / filter
- `photo-mode-light-<day|night>-button` — PhotoMode / day or night
- `photo-mode-<zoom|tilt|blur|spot|exposure|contrast|saturation|warmth|glow|vignette|grain>-input` — PhotoMode / sliders
- `photo-mode-autofocus-button` — PhotoMode / focuses on the middle again
- `photo-mode-timer-button`, `photo-mode-shutter-button`, `photo-mode-reset-button` — PhotoMode

## ChibiPicker
- `chibi-picker-hint-message` — ChibiPicker / what to do next
- `chibi-picker-who-<boy|girl>-button` — ChibiPicker / who comes next, or who the chosen one is
- `chibi-picker-kind-<solid|drawing>-button` — ChibiPicker / in 3D or as a drawing
- `chibi-picker-view-<pose|style>-button` — ChibiPicker / what one in 3D does, or what it looks like
- `chibi-picker-pose-list` — ChibiPicker / the poses
- `chibi-picker-move-<idle|walk|run|dance|cheer|sit|lie|tummy>-button` — ChibiPicker / the same as a pose, for one in 3D
- `chibi-picker-pose-<id>-button` — ChibiPicker / picks a pose for the next tap on the map, or changes the chosen one's; dragged onto the map it adds a chibi
- `chibi-picker-size-input` — ChibiPicker / size of the chosen one
- `chibi-picker-turn-input` — ChibiPicker / which way the chosen one in 3D faces
- `chibi-picker-motion-<moving|held>-button` — ChibiPicker / whether the chosen one in 3D moves
- `chibi-picker-moment-input` — ChibiPicker / where in its move it is held still
- `chibi-picker-face-camera-button` — ChibiPicker / turns the chosen one in 3D to the camera
- `chibi-picker-close-up-button` — ChibiPicker / takes the camera up to the chosen one, and back
- `chibi-picker-add-button`, `chibi-picker-flip-button`, `chibi-picker-remove-button` — ChibiPicker
- `chibi-picker-add-group-button` — ChibiPicker / adds ten around the chosen one
- `chibi-picker-remove-all-button` — ChibiPicker / takes every chibi off the map

## ChibiVariants
- `chibi-variants-hair-<0|1|2>-button` — ChibiVariants / hairstyle
- `chibi-variants-face-<smile|laugh|sleepy|surprised>-button` — ChibiVariants / face
- `chibi-variants-colors-<n>-button` — ChibiVariants / set of colours
- `chibi-variants-extra-button` — ChibiVariants / glasses or a bow
- `chibi-variants-shuffle-button` — ChibiVariants / a look by chance

## PhotoReview
- `photo-review-dialog` — PhotoReview / the picture just taken
- `photo-review-image` — PhotoReview
- `photo-review-border-<none|border|card>-button` — PhotoReview / what goes round the picture
- `photo-review-caption-input` — PhotoReview / caption on the card
- `photo-review-download-button`, `photo-review-share-button`, `photo-review-copy-button`, `photo-review-close-button` — PhotoReview
- `photo-review-error-message` — PhotoReview / copying was refused

## BuildingPanel
- `title-card-content` — TitleCard / the map's heading
- `building-panel-open-button` — App / button that opens and closes the sidebar
- `building-panel-content` — BuildingPanel / sidebar root
- `building-panel-close-button` — BuildingPanel / close button
- `building-panel-fold-button` — BuildingPanel / phone button that folds the list down to the picked building
- `building-panel-search-input` — BuildingPanel / search field
- `building-panel-erase-button` — BuildingPanel / clears the search
- `building-panel-empty-message` — BuildingPanel / shown when nothing matches
- `building-panel-list` — BuildingPanel / list container
- `building-panel-item-<building id>` — BuildingPanel / building button
- `building-panel-details-button-<building id>` — BuildingPanel / opens the details of the picked building
- `building-panel-save-button-<building id>` — BuildingPanel / heart that saves a place
- `building-panel-works-message-<id>` — BuildingPanel / says that it is under construction
- `building-panel-course-list` — BuildingPanel / the courses that match the search
- `building-panel-course-item-<code>` — BuildingPanel / one course
- `building-panel-course-room-button-<code>-<room>` — BuildingPanel / flies to a room of the course
- `building-panel-heart-count-<building id>` — BuildingPanel / how many visitors gave it a heart

## RoutePanel
- `route-panel-open-button` — App / button that opens and closes directions
- `route-panel-content` — RoutePanel / sidebar root
- `route-panel-close-button` — RoutePanel / close button, which also clears the route
- `route-panel-fold-button` — RoutePanel / folds the list or the steps away (phones only)
- `route-panel-from-button` — RoutePanel / start field
- `route-panel-to-button` — RoutePanel / destination field
- `route-panel-swap-button` — RoutePanel / swaps start and destination
- `route-panel-error-message` — RoutePanel / why a pick was refused
- `route-panel-search-input` — RoutePanel / search field
- `route-panel-erase-button` — RoutePanel / clears the search
- `route-panel-place-list` — RoutePanel / list of places and junctions
- `route-panel-place-item-<place or junction id>` — RoutePanel / place button
- `route-panel-empty-message` — RoutePanel / nothing found
- `route-panel-result-content` — RoutePanel / time, distance and steps
- `route-panel-step-list` — RoutePanel / list of steps
- `route-panel-clear-button` — RoutePanel / clears the route
- `route-panel-walk-side-button` — RoutePanel / shows the directions
- `route-panel-questions-side-button` — RoutePanel / shows the questions in their place
- `route-panel-place-content`, `route-panel-walk-to-button` — RoutePanel / the place that answers a question, and directions to it
- `route-panel-lost-message` — RoutePanel / said when no path leads to the answer any more

## RouteQuestions
- `route-questions-list` — RouteQuestions / list of questions
- `route-questions-item-<id>` — RouteQuestions / one question
- `route-questions-answer-content` — RouteQuestions / the question whose answer is on the map
- `route-questions-back-button` — RouteQuestions / back to all questions
- `route-questions-description-content` — RouteQuestions / the description of that question

## MainMenu and MoreMenu
The buttons that open a sidebar are listed with it.
- `main-menu-content` — MainMenu / the menu
- `main-menu-fresh-count` — MainMenu / how many announcements are new
- `main-menu-more-button` — MainMenu / opens the rest of the menu
- `main-menu-more-content` — MainMenu / the rest of the menu
- `app-character-button` — MoreMenu / puts the character on the map. MainMenu / leaves again
- `shot-picker-above-button` — MoreMenu / looks at the model from above
- `app-photo-button` — MoreMenu / opens photo mode
- `more-menu-weather-<live|winter|summer|rainy>-button` — MoreMenu / the weather the map shows
- `more-menu-credits-button` — MoreMenu / opens the credits
- `more-menu-full-screen-button` — MoreMenu / full screen switch
- `map-labels-codes-button` — MoreMenu / building codes on or off
- `more-menu-top-menu-button` — MoreMenu / top menu shown or hidden, on phones and tablets
- `app-theme-button` — MoreMenu / dark mode on or off
- `more-menu-polygons-button` — MoreMenu / shows the polygons of the model or the 2D map, or hides them (development only)
- `drag-picker-<rotate|move>-button` — MoreMenu / what dragging does
- `app-help-button` — MoreMenu / how to use the map, or how to move

## MusicPlayer
- `music-player-open-button` — MusicPlayer / opens and closes the player
- `music-player-content` — MusicPlayer / the player
- `music-player-title-content` — MusicPlayer / name of the picked track
- `music-player-position-input` — MusicPlayer / how far into the track
- `music-player-previous-button` — MusicPlayer / the track before, or this one from the start
- `music-player-play-button` — MusicPlayer / play or pause
- `music-player-next-button` — MusicPlayer / the next track
- `music-player-volume-input` — MusicPlayer / volume. Not there on iPhones and iPads
- `music-player-error-message` — MusicPlayer / the track did not load

## MapSwitch
- `map-switch-<3d|2d|lite>-button` — MapSwitch / shows the campus as the model, as the 2D map on its desk or as the flat map by itself

## App, 2D map
- `flat-map-zoom-in-button` — App / brings the flat map nearer
- `flat-map-zoom-out-button` — App / takes the flat map farther off

## BuildingMarker
- `building-marker-item-<building id>` — BuildingMarker / codes or icon over a building

## MapName
- `map-name-item-<building id>` — MapName / name of a building on the 2D map

## FpsCounter
- `fps-counter-message` — FpsCounter / frames a second, or that the map is resting (development only)
- `fps-counter-zoom-message` — FpsCounter / how far the map is zoomed (development only)
- `fps-counter-triangles-message` — FpsCounter / triangles in the picture, while the polygons show (development only)
- `fps-counter-draws-message` — FpsCounter / draw calls for them, while the polygons show (development only)
- `fps-counter-shapes-message` — FpsCounter / shapes the 2D map is made of, while the polygons show (development only)
- `fps-counter-points-message` — FpsCounter / points those have, while the polygons show (development only)

## IdleScreen
- `idle-screen-content` — IdleScreen / the whole screen, open while the page sleeps
- `idle-screen-message` — IdleScreen / how to carry on

## PointMarker
- `point-marker-item-<junction id>` — PointMarker / point to start from or go to

## StopMarker
- `stop-marker-item-<junction id>` — StopMarker / name of a junction on the route

## Toast
- `toast-message` — Toast / message that something was done

## PillGroup and ToolButton
Ids come from the caller.

## StageFallback
- `stage-boundary-error-message` — StageBoundary / WebGL failure message

## StageLoading
- `stage-loading-content` — StageLoading / the loading screen
- `stage-loading-message` — StageLoading / what is being waited for

## RoamControls
- `roam-controls-content` — RoamControls / root
- `roam-controls-stick-input` — RoamControls / joystick
- `roam-controls-jump-button` — RoamControls / jump
- `roam-controls-boost-button` — RoamControls / hold to go faster
- `roam-controls-sit-button` — RoamControls / sit down or stand up, at a bench or the water
- `roam-controls-fish-button` — RoamControls / start or stop fishing, at the water
- `roam-controls-rider-ball-button` — RoamControls / explore as the ball
- `roam-controls-rider-bird-button` — RoamControls / explore as the bird
- `roam-controls-rider-<boy|girl>-button` — RoamControls / explore as the boy or the girl
- `roam-help-dialog` — RoamHelp / how to move
- `roam-help-rider-ball-button` — RoamHelp / explore as the ball
- `roam-help-rider-bird-button` — RoamHelp / explore as the bird
- `roam-help-rider-<boy|girl>-button` — RoamHelp / explore as the boy or the girl
- `roam-help-start-button` — RoamHelp / start exploring

## ActivityPanel
- `activity-panel-content` — ActivityPanel / the sidebar
- `activity-panel-close-button` — ActivityPanel / closes the sidebar
- `activity-panel-search-input` — ActivityPanel / searches the activities
- `activity-panel-empty-message` — ActivityPanel / nothing matches the search
- `activity-panel-list` — ActivityPanel / the list
- `activity-panel-item-<id>` — ActivityPanel / one activity, flies to its building

## AnnouncementBanner and AnnouncementPanel
- `announcement-banner-content` — AnnouncementBanner / the newest one over the map
- `announcement-banner-open-button` — AnnouncementBanner / opens all of them
- `announcement-banner-close-button` — AnnouncementBanner / puts it away
- `announcement-panel-open-button` — App / opens the Announcements sidebar
- `announcement-panel-content` — AnnouncementPanel / the sidebar
- `announcement-panel-close-button` — AnnouncementPanel / closes the sidebar
- `announcement-panel-empty-message` — AnnouncementPanel / there are none
- `announcement-panel-list` — AnnouncementPanel / the list
- `announcement-panel-item-<id>` — AnnouncementPanel / one announcement

## Activity buttons elsewhere
- `activity-panel-open-button` — App / opens the Activity sidebar
- `building-marker-activity-button-<id>` — BuildingMarker / the Activity chip over a building

## BuildingDetails
- `building-details-content` — BuildingDetails / the sidebar about one building
- `building-details-back-button` — BuildingDetails / back to the list of buildings
- `building-details-close-button` — BuildingDetails / closes the sidebar
- `building-details-elsewhere-message` — BuildingDetails / rooms with its code that are in another building
- `building-details-works-message` — BuildingDetails / says that it is under construction
- `floor-plan-room-list` — FloorPlan / the rooms, floor under floor
- `floor-plan-room-item-<name>` — FloorPlan / one room
- `floor-plan-room-input` — FloorPlan / the room number to find
- `floor-plan-erase-button` — FloorPlan / clears the search
- `floor-plan-result-message` — FloorPlan / what the search came to
- `building-marker-details-button-<id>` — BuildingMarker / opens the pop-up

## TowerMarker
- `tower-marker-item-<id>` — TowerMarker / the tag over one mast, a button that flies to it

## Dashboard (dashboard)
- `dashboard-grip-button` — Dashboard / phones only, makes the panel taller or folds it
- `dashboard-loading-message` — Skeleton / says in a panel that the campus is loading
- `dashboard-map-link` — Dashboard / opens the map in a new tab
- `dashboard-message-button` — Dashboard
- `dashboard-message-content` — Dashboard
- `dashboard-sign-out-button` — Dashboard
- `dashboard-tab-button-<id>` — Dashboard
- `custom-panel-content`, `custom-panel-add-button` — useBuildings / the Custom tab
- `building-editor-sign-content`, `building-editor-sign-code-button`, `building-editor-sign-icon-button`, `building-editor-sign-list`, `building-editor-sign-item-<icon>`, `building-editor-sign-search-input`, `building-editor-sign-empty-message` — SignPicker in BuildingEditor
- `dashboard-theme-button` — Dashboard
- `dashboard-unsaved-content` — Dashboard
- `dashboard-unsaved-discard-button` — Dashboard
- `dashboard-unsaved-keep-button` — Dashboard

## ActivityEditor (dashboard)
- `activity-editor-active-input` — ActivityEditor
- `activity-editor-clash-message-<key>` — ActivityEditor
- `activity-editor-date-input-<key>` — ActivityEditor
- `activity-editor-description-input` — ActivityEditor
- `activity-editor-end-input-<key>` — ActivityEditor
- `activity-editor-name-input` — ActivityEditor
- `activity-editor-remove-…` — the shared part inside adds its own ending
- `activity-editor-repeat-button-<key>` — ActivityEditor
- `activity-editor-room-<key>-…` — the shared part inside adds its own ending
- `activity-editor-start-input-<key>` — ActivityEditor
- `activity-editor-state-message` — ActivityEditor
- `activity-editor-submit-button` — ActivityEditor
- `activity-editor-assign-…` — the shared part inside adds its own ending
- `activity-editor-time-add-button` — ActivityEditor
- `activity-editor-time-item-<key>` — ActivityEditor
- `activity-editor-time-remove-button-<key>` — ActivityEditor
- `activity-editor-…` — the shared part inside adds its own ending

## BuildingEditor (dashboard)
- `building-editor-about-input` — BuildingEditor
- `building-editor-active-input` — BuildingEditor
- `building-editor-construction-input` — BuildingEditor / marks it as under construction
- `building-editor-activity-button` — BuildingEditor
- `building-editor-all-codes-button` — BuildingEditor / opens the list of all codes
- `building-editor-code-add-button` — BuildingEditor
- `building-editor-code-input` — BuildingEditor
- `building-editor-code-item-<code>` — BuildingEditor
- `building-editor-code-list` — BuildingEditor
- `building-editor-code-main-button-<code>` — BuildingEditor
- `building-editor-code-remove-button-<code>` — BuildingEditor
- `building-editor-detail-input` — BuildingEditor
- `building-editor-floors-content` — BuildingEditor
- `building-editor-floors-less-button` — BuildingEditor
- `building-editor-floors-more-button` — BuildingEditor
- `building-editor-local-name-input` — BuildingEditor
- `building-editor-move-button` — BuildingEditor
- `building-editor-name-input` — BuildingEditor
- `building-editor-code-message` — BuildingEditor / says which codes can be added, or why one cannot
- `building-editor-other-code-…` — BuildingEditor / picks an existing code; the shared part inside adds its own ending
- `building-editor-other-…` — BuildingEditor / picks the building to swap with; the shared part inside adds its own ending
- `building-editor-swap-button` — BuildingEditor
- `building-editor-code-move-…`, `building-editor-swap-…` — PairSheet / `content`, `error-message`, `cancel-button`, `confirm-button`
- `building-editor-remove-…` — the shared part inside adds its own ending
- `building-editor-submit-button` — BuildingEditor
- `building-editor-use-…` — the shared part inside adds its own ending
- `building-editor-…` — the shared part inside adds its own ending

## BuildingList (dashboard)
- `building-list-empty-message` — BuildingList
- `building-list-item-<slug>` — BuildingList
- `building-list-list` — BuildingList
- `building-list-search-input` — BuildingList
- `building-list-shown-switch-<slug>` — BuildingList / shows the building to students, or hides it

## CodesPanel (dashboard)
- `codes-panel-content` — CodesPanel / all codes in the sidebar
- `codes-panel-back-button` — CodesPanel
- `codes-panel-search-input` — CodesPanel
- `codes-panel-empty-message` — CodesPanel / no code matches
- `codes-panel-list` — CodesPanel
- `codes-panel-free-list` — CodesPanel / codes without a building
- `codes-panel-free-item-<code>` — CodesPanel / one of them
- `codes-panel-remove-<code>-…` — CodesPanel / its bin, the RemoveButton inside adds its own ending
- `codes-panel-item-<code>` — CodesPanel / one code, opens its building

## CourseEditor (dashboard)
- `course-editor-building-…` — CourseEditor / picks the building whose rooms are offered; the shared part inside adds its own ending
- `course-editor-code-input` — CourseEditor
- `course-editor-description-input` — CourseEditor
- `course-editor-name-input` — CourseEditor
- `course-editor-remove-…` — the shared part inside adds its own ending
- `course-editor-major-item-<id>` — CourseEditor / one of its majors
- `course-editor-major-list` — CourseEditor / its majors
- `course-editor-major-remove-button-<id>` — CourseEditor / takes it out of the major
- `course-editor-major-…` — CourseEditor / picks a major to add; the shared part inside adds its own ending
- `course-editor-room-empty-message` — CourseEditor / no room left to choose
- `course-editor-room-item-<id>` — CourseEditor / one of its rooms
- `course-editor-room-list` — CourseEditor / its rooms
- `course-editor-room-remove-button-<id>` — CourseEditor / takes the room off the course
- `course-editor-room-…` — CourseEditor / picks a room to add; the shared part inside adds its own ending
- `course-editor-state-message` — CourseEditor
- `course-editor-semester-empty-message` — CourseEditor / there is no semester yet
- `course-editor-submit-button` — CourseEditor
- `course-editor-taught-input` — CourseEditor / whether it is taught in the semester
- `course-editor-…` — the shared part inside adds its own ending

## CampusMap (dashboard)
- `campus-map-building-item-<slug>` — CampusMap
- `campus-map-content` — CampusMap
- `campus-map-home-button` — CampusMap
- `campus-map-junction-item-<label>` — CampusMap
- `campus-map-party-item-<id>` — CampusMap / the sign of a party on a road. `draft` while it is new
- `campus-map-pin-content` — CampusMap
- `campus-map-zoom-in-button` — CampusMap
- `campus-map-zoom-out-button` — CampusMap

## KeepButton (dashboard)
- `keep-button-button` — KeepButton

## Panel (dashboard)
- `<testId>-back-button` — Panel
- `<testId>-content` — Panel

## Picker (dashboard)
- `<testId>-content` — Picker
- `<testId>-item-<id>` — Picker
- `<testId>-search-input`, `<testId>-empty-message` — Picker
- `<testId>-trigger` — Picker

## RemoveButton (dashboard)
- `<testId>-button` — RemoveButton
- `<testId>-cancel-button` — RemoveButton
- `<testId>-confirm-button` — RemoveButton
- `<testId>-content` — RemoveButton

## UndoToast (dashboard)
- `undo-toast-content` — UndoToast / says what was deleted
- `undo-toast-undo-button` — UndoToast

## RoomImport (dashboard)
- `room-import-content` — RoomImport
- `room-import-back-button` — RoomImport
- `room-import-file-input` — RoomImport / the CSV file
- `room-import-example-button` — RoomImport / downloads an example
- `room-import-error-message` — RoomImport
- `room-import-summary-message` — RoomImport / how many are new, changed and the same
- `room-import-fault-list` — RoomImport / lines that cannot be used
- `room-import-added-list` — RoomImport
- `room-import-updated-list` — RoomImport
- `room-import-floor-list` — RoomImport / buildings that get more floors
- `room-import-status-message` — RoomImport
- `room-import-submit-button` — RoomImport

## RoomList (dashboard)
- `room-list-add-button` — RoomList
- `room-list-cancel-button` — RoomList
- `room-list-clear-all-…` — RoomList / clears every room of the building; the shared part inside adds its own ending
- `room-list-clear-floor-…` — RoomList / clears the rooms of the floor in view; the shared part inside adds its own ending
- `room-list-code-…` — the shared part inside adds its own ending
- `room-list-edit-button-<id>` — RoomList
- `room-list-empty-message` — RoomList
- `room-list-error-message` — RoomList
- `room-list-floor-button-<n>` — RoomList
- `room-list-floor-…` — the shared part inside adds its own ending
- `room-list-form-content` — RoomList
- `room-list-list` — RoomList
- `room-list-number-input` — RoomList
- `room-list-purpose-input` — RoomList
- `room-list-remove-<id>-…` — the shared part inside adds its own ending
- `room-list-row-<id>` — RoomList
- `room-list-submit-button` — RoomList

## SignIn (dashboard)
- `sign-in-change-button` — SignIn
- `sign-in-content` — SignIn
- `sign-in-closed-message` — SignIn / says that the account was turned off
- `sign-in-email-input` — SignIn
- `sign-in-map-link` — SignIn
- `sign-in-password-input` — SignIn
- `sign-in-password-input-show-button` — Field / shows or hides the password
- `sign-in-submit-button` — SignIn
- `sign-out-dialog-content`, `sign-out-dialog-cancel-button`, `sign-out-dialog-confirm-button`, `sign-out-dialog-error-message` — SignOutDialog

## useActivity (dashboard)
- `activity-building-assign-…` — the shared part inside adds its own ending
- `activity-building-empty-message` — useActivity
- `activity-building-list` — useActivity
- `activity-building-…` — the shared part inside adds its own ending
- `activity-panel-add-button` — useActivity
- `activity-panel-item-<id>` — useActivity
- `activity-panel-shown-switch-<id>` — useActivity / shows the activity to students, or hides it
- `activity-panel-list` — useActivity
- `activity-panel-…` — the shared part inside adds its own ending

## useAnnouncements, AnnouncementTable, AnnouncementEditor (dashboard)
- `announcements-content`, `announcements-add-button` — useAnnouncements / the table in place of the map, and a new one
- `announcements-panel-content`, `announcements-panel-add-button` — useAnnouncements / the same on a phone
- `announcement-table-list`, `announcement-table-empty-message` — AnnouncementTable
- `announcement-table-row-<id>`, `announcement-table-open-button-<id>` — AnnouncementTable / one announcement, opens its form
- `announcement-table-shown-switch-<id>` — AnnouncementTable / puts it on the map or takes it off
- `announcement-editor-title-input`, `announcement-editor-message-input`, `announcement-editor-end-input`, `announcement-editor-shown-input` — AnnouncementEditor
- `announcement-editor-state-message`, `announcement-editor-submit-button` — AnnouncementEditor
- `announcement-editor-…` — the shared parts inside add their own endings

## SemesterShown (dashboard)
- `semester-shown-switch`, `semester-shown-message` — SemesterShown / whether students can search the courses of a semester

## CourseTable (dashboard)
- `course-table-ask-cancel-button-<id>`, `course-table-ask-confirm-button-<id>`, `course-table-ask-content-<id>` — CourseTable / asks before a course loses its rooms
- `course-table-content` — CourseTable
- `course-table-empty-message`, `course-table-first-button` — CourseTable / no courses at all, and the way on
- `course-table-list` — CourseTable / the table
- `course-table-major-button-<id>` — CourseTable / only the courses of that major. `all` for every one
- `course-table-new-button` — CourseTable / new course
- `course-table-none-message`, `course-table-none-button` — CourseTable / nothing matches, and the way on
- `course-table-open-button-<id>` — CourseTable / opens the form of a course
- `course-table-row-<id>` — CourseTable / one course
- `course-table-search-input` — CourseTable
- `course-table-semester-…` — CourseTable / the shared part inside adds its own ending
- `course-table-sort-button-<column>` — CourseTable / `code`, `name`, `majors`, `rooms` or `taught`
- `course-table-summary-message` — CourseTable / how many courses, and how many are taught
- `course-table-taught-switch-<id>` — CourseTable / whether it is taught in the semester

## useCourses (dashboard)
The cards and the search are for a phone. Elsewhere the table has them.
- `courses-major-add-button` — useCourses / new course
- `courses-major-change-button` — useCourses / opens the form of the major
- `courses-major-empty-message` — useCourses / the major has no courses
- `courses-major-list` — useCourses / the courses of the major
- `courses-major-remove-…`, `courses-major-share-…`, `courses-major-…` — the shared part inside adds its own ending
- `courses-panel-add-button` — useCourses / new major
- `courses-panel-empty-message` — useCourses / no majors yet
- `courses-panel-item-<id>` — useCourses / one course
- `courses-panel-list` — useCourses / the courses found
- `courses-panel-loose-list` — useCourses / courses without a major
- `courses-panel-major-item-<id>` — useCourses / one major
- `courses-panel-major-list` — useCourses
- `courses-panel-none-message` — useCourses / no course matches the search
- `courses-panel-search-input` — useCourses
- `courses-panel-…` — the shared part inside adds its own ending
- `courses-semester-add-button` — useCourses
- `courses-semester-empty-message` — useCourses / no semesters yet
- `courses-semester-remove-…`, `courses-semester-…` — the shared part inside adds its own ending

## MajorForm, SemesterForm (dashboard)
- `major-form-code-input` — MajorForm
- `major-form-name-input` — MajorForm
- `semester-form-year-input` — SemesterForm
- `semester-form-number-…` — SemesterForm / the shared part inside adds its own ending
- `major-form-…`, `semester-form-…` — SmallForm / `content`, `error-message`, `submit-button`

## useBuildings (dashboard)
- `buildings-panel-add-button` — useBuildings
- `buildings-panel-codes-button` — useBuildings / opens the list of all codes
- `buildings-panel-import-button` — useBuildings / opens the import of rooms
- `buildings-panel-…` — the shared part inside adds its own ending

## Credits
- `credits-dialog` — Credits / the dialog
- `credits-list` — Credits / all sources
- `credits-<id>-link` — Credits / one source
- `credits-<id>-license-link` — Credits / the license of one source
- `credits-close-button` — Credits / closes it

## WeatherCard
- `weather-card-content` — WeatherCard / the card
- `weather-card-temperature-message` — WeatherCard / the temperature

## useRoutes (dashboard)
- `route-editor-<start or end>-clear-button` — RouteDrawing
- `route-editor-<start or end>-…` — Picker inside adds its own endings
- `route-editor-active-input` — useRoutes
- `route-editor-both-ways-input` — useRoutes
- `route-editor-length-content` — useRoutes
- `route-editor-note-input` — useRoutes
- `route-editor-remove-…` — the shared part inside adds its own ending
- `route-editor-stop-earlier-button-<label>` — RouteDrawing
- `route-editor-stop-item-<label>` — RouteDrawing
- `route-editor-stop-later-button-<label>` — RouteDrawing
- `route-editor-stop-list` — RouteDrawing
- `route-editor-stop-remove-button-<label>` — RouteDrawing
- `route-editor-submit-button` — useRoutes
- `route-editor-swap-button` — RouteDrawing / swaps the start and the end
- `route-editor-…` — the shared part inside adds its own ending
- `routes-panel-add-button` — useRoutes
- `routes-panel-empty-message` — useRoutes
- `routes-panel-item-<id>` — useRoutes
- `routes-panel-shown-switch-<id>` — useRoutes / shows the route to students, or hides it
- `routes-panel-list` — useRoutes
- `routes-panel-…` — the shared part inside adds its own ending

## useQuestions (dashboard)
- `question-editor-active-input` — useQuestions / shows the question to visitors
- `question-editor-choose-button` — useQuestions / phones only, makes the panel way for the map
- `question-editor-description-input` — useQuestions
- `question-editor-length-content` — useQuestions / how long the route is
- `question-editor-place-…` — useQuestions / the place that answers, the Picker inside adds its own endings
- `question-editor-<place|route>-kind-button` — useQuestions / answered by one place or by a route
- `question-editor-remove-…` — the shared part inside adds its own ending
- `question-editor-special-…` — useQuestions / takes over a special route, the Picker inside adds its own endings
- `question-editor-state-message` — useQuestions
- `question-editor-submit-button` — useQuestions
- `question-editor-title-input` — useQuestions
- `question-editor-…` — RouteDrawing and Panel inside add their own endings
- `questions-panel-add-button` — useQuestions
- `questions-panel-earlier-button-<id>` — useQuestions / moves a question up
- `questions-panel-empty-message` — useQuestions
- `questions-panel-item-<id>` — useQuestions
- `questions-panel-later-button-<id>` — useQuestions / moves a question down
- `questions-panel-list` — useQuestions
- `questions-panel-shown-switch-<id>` — useQuestions / shows the question to visitors, or hides it

## useLinks (dashboard)
- `links-panel` — useLinks / base of Panel
- `links-panel-<campus|place|route|question>-kind-button` — useLinks / what the link opens
- `links-panel-beside` — useLinks / base of Picker, the panel beside the whole campus
- `links-panel-place`, `links-panel-from`, `links-panel-to`, `links-panel-question` — useLinks / base of Picker
- `links-panel-map`, `links-panel-theme`, `links-panel-season`, `links-panel-codes` — useLinks / base of Picker, how it looks
- `links-panel-details-input` — useLinks / opens the details of the building
- `links-panel-choose-button` — useLinks / phones only, makes the panel way for the map
- `links-panel-no-questions-message` — useLinks
- `links-panel-missing-message` — useLinks / what the link still needs
- `links-panel-address-content` — useLinks / the link itself
- `links-panel-copy-button` — useLinks
- `links-panel-open-link` — useLinks / opens the link in a new tab
- `links-panel-code-content` — useLinks / QrCode
- `links-panel-download-button` — useLinks / saves the QR code

## useParties (dashboard)
- `party-editor-active-input` — useParties / shows the party to students
- `party-editor-length-button-<id>` — useParties / how much of the road it takes
- `party-editor-remove-…` — the shared part inside adds its own ending
- `party-editor-state-message` — useParties
- `party-editor-submit-button` — useParties
- `party-editor-theme-button-<id>` — useParties / one kind of party
- `party-editor-…` — the shared part inside adds its own ending
- `party-panel-item-<id>` — useParties
- `party-panel-list` — useParties
- `party-panel-shown-switch-<id>` — useParties / shows the party to students, or hides it
- `party-panel-…` — the shared part inside adds its own ending

## PartyPreview (dashboard)
- `party-preview-content` — PartyPreview / the place in 3D
- `party-stage-canvas` — PartyStage / its canvas

## StickerBoard
- `sticker-board-content` — StickerBoard / the stickers on the frame
- `sticker-board-item-<id>` — StickerBoard / one sticker
- `sticker-board-handle` — StickerBoard / sizes and turns the chosen one

## StickerPicker
- `sticker-picker-hint-message` — StickerPicker / what to do next
- `sticker-picker-art-list` — StickerPicker / the drawn stickers
- `sticker-picker-art-<id>-button` — StickerPicker / puts one on the frame
- `sticker-picker-words-input`, `sticker-picker-words-button` — StickerPicker / a sticker with words of one's own
- `sticker-picker-size-input`, `sticker-picker-turn-input` — StickerPicker / size and turn of the chosen one
- `sticker-picker-front-button`, `sticker-picker-remove-button`, `sticker-picker-remove-all-button` — StickerPicker
