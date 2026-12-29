# data-testid registry

One line per id: `<testid>` — Component / element.

## CampusStage
- `campus-stage-canvas` — CampusStage / 3D canvas root

## App
- `app-map-credit-link` — App / OpenStreetMap credit link
- `app-theme-button` — App / light or dark mode
- `app-help-button` — App / how to use the map, or how to move
- `app-screenshot-button` — App / take a picture of the view
- `screenshot-preview-dialog` — ScreenshotPreview / the picture just taken
- `screenshot-preview-image` — ScreenshotPreview / the card with the picture
- `screenshot-preview-memo-input` — ScreenshotPreview / memo written under the picture
- `screenshot-preview-share-button` — ScreenshotPreview / open the share sheet
- `screenshot-preview-download-button` — ScreenshotPreview / save the file
- `screenshot-preview-close-button` — ScreenshotPreview / close

## BuildingPanel
- `title-card-content` — TitleCard / the map's heading
- `building-panel-open-button` — App / button that opens and closes the sidebar
- `building-panel-content` — BuildingPanel / sidebar root
- `building-panel-close-button` — BuildingPanel / close button
- `building-panel-fold-button` — BuildingPanel / phone button that folds the list down to the picked building
- `building-panel-search-input` — BuildingPanel / search field
- `building-panel-erase-button` — BuildingPanel / clears the search
- `building-panel-empty-message` — BuildingPanel / shown when nothing matches
- `building-panel-codes-switch` — BuildingPanel / checkbox for codes on the map
- `building-panel-list` — BuildingPanel / list container
- `building-panel-item-<building id>` — BuildingPanel / building button
- `building-panel-save-button-<building id>` — BuildingPanel / heart that saves a place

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
- `route-panel-map-<3d|2d>-button` — RoutePanel / shows the walk on the model or on the 2D map

## App, 2D map
- `flat-map-zoom-in-button` — App / brings the flat map nearer
- `flat-map-zoom-out-button` — App / takes the flat map farther off

## BuildingMarker
- `building-marker-item-<building id>` — BuildingMarker / code or icon over a building

## FpsCounter
- `fps-counter-message` — FpsCounter / frames a second, or that the map is resting (development only)
- `fps-counter-zoom-message` — FpsCounter / how far the map is zoomed (development only)

## PointMarker
- `point-marker-item-<junction id>` — PointMarker / point to start from or go to

## StopMarker
- `stop-marker-item-<junction id>` — StopMarker / name of a junction on the route

## Toast
- `toast-message` — Toast / message that something was done

## PillGroup and ToolButton
Ids come from the caller.
- `shot-picker-<shot id>-button` — App / camera view button
- `drag-picker-<rotate|move>-button` — App / what dragging does
- `map-labels-codes-button` — App / building codes on or off

## StageFallback
- `stage-boundary-error-message` — StageBoundary / WebGL failure message

## StageLoading
- `stage-loading-message` — StageLoading / loading message

## RoamControls
- `roam-controls-content` — RoamControls / root
- `roam-controls-stick-input` — RoamControls / joystick
- `roam-controls-jump-button` — RoamControls / jump
- `roam-controls-boost-button` — RoamControls / hold to go faster
- `roam-controls-rider-ball-button` — RoamControls / explore as the ball
- `roam-controls-rider-bird-button` — RoamControls / explore as the bird
- `roam-help-dialog` — RoamHelp / how to move
- `roam-help-rider-ball-button` — RoamHelp / explore as the ball
- `roam-help-rider-bird-button` — RoamHelp / explore as the bird
- `roam-help-start-button` — RoamHelp / start exploring

## App (character)
- `app-character-button` — App / explore button, puts the ball or bird on the map

## ActivityPanel
- `activity-panel-content` — ActivityPanel / the sidebar
- `activity-panel-close-button` — ActivityPanel / closes the sidebar
- `activity-panel-search-input` — ActivityPanel / searches the activities
- `activity-panel-empty-message` — ActivityPanel / nothing matches the search
- `activity-panel-list` — ActivityPanel / the list
- `activity-panel-item-<id>` — ActivityPanel / one activity, flies to its building

## Activity buttons elsewhere
- `activity-panel-open-button` — App / opens the Activity sidebar
- `building-marker-activity-button-<id>` — BuildingMarker / the Activity chip over a building

## BuildingDetails
- `building-details-content` — BuildingDetails / the pop-up
- `building-details-close-button` — BuildingDetails / closes it
- `building-details-floor-button-<n>` — BuildingDetails / shows floor n
- `floor-plan-room-list` — FloorPlan / the rooms of the floor
- `floor-plan-room-item-<name>` — FloorPlan / one room
- `floor-plan-room-input` — FloorPlan / the room number to find
- `floor-plan-find-button` — FloorPlan / finds that room
- `floor-plan-result-message` — FloorPlan / what the search came to
- `building-marker-details-button-<id>` — BuildingMarker / opens the pop-up

## TowerMarker
- `tower-marker-item-<id>` — TowerMarker / the tag over one mast
