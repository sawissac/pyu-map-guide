import { IconCube, IconMap } from '@tabler/icons-react'
import './MapSwitch.css'

/** The campus as a model, or as a flat map from above. */
export type MapType = '3d' | '2d'

const MAP_TYPES = [
  { id: '3d', name: '3D', label: '3D map', icon: IconCube },
  { id: '2d', name: '2D', label: '2D map', icon: IconMap },
] as const

type MapSwitchProps = {
  mapType: MapType
  onMapType: (type: MapType) => void
}

/** Floating pill to change between the model and the flat map. Both names stay in view, so it is clear what the other one is. */
export function MapSwitch({ mapType, onMapType }: MapSwitchProps) {
  return (
    <div className={mapType === '2d' ? 'map-switch map-switch--flat' : 'map-switch'} role="group" aria-label="Map type">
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
