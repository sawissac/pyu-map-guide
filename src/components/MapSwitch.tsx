import { IconCube, IconFeather, IconMap } from '@tabler/icons-react'
import './MapSwitch.css'

/** The campus as a model, as a flat map on its desk, or as that map and nothing else. */
export type MapType = '3d' | '2d' | 'lite'

const MAP_TYPES = [
  { id: '3d', name: '3D', label: '3D map', icon: IconCube },
  { id: '2d', name: '2D', label: '2D map', icon: IconMap },
  { id: 'lite', name: 'Lite', label: 'Lite map, flat and without anything in 3D', icon: IconFeather },
] as const

type MapSwitchProps = {
  mapType: MapType
  onMapType: (type: MapType) => void
}

/** Floating pill to change between the maps. All names stay in view, so it is clear what the others are. */
export function MapSwitch({ mapType, onMapType }: MapSwitchProps) {
  return (
    <div className={mapType === '3d' ? 'map-switch' : `map-switch map-switch--${mapType === '2d' ? 'flat' : 'lite'}`} role="group" aria-label="Map type">
      {MAP_TYPES.map(({ id, name, label, icon: Icon }) => (
        <button
          key={id}
          type="button"
          className={id === mapType ? 'map-switch__option map-switch__option--selected' : 'map-switch__option'}
          aria-label={label}
          aria-pressed={id === mapType}
          data-testid={`map-switch-${id}-button`}
          onClick={() => onMapType(id)}
        >
          <Icon className="map-switch__icon" stroke={1.75} aria-hidden="true" />
          {name}
        </button>
      ))}
    </div>
  )
}
