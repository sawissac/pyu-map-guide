import { useMemo, useState } from 'react'
import type { MapPoint } from '../data/types'
import { plotsFor } from '../lib/addedPlots'
import { BuildingEditor } from './components/BuildingEditor'
import { BuildingList } from './components/BuildingList'
import { Count } from './components/Count'
import { AddButton, Panel } from './components/Panel'
import { isCustom } from './lib/campus'
import { some } from './lib/some'
import type { Tools, TabView } from './lib/tools'
import { useShowing } from './lib/useShowing'

const NEW = 'new'

/**
 * The Buildings tab: press a building to change it, or add one with the form alone. A spot on the map can come later.
 * With `custom` it is the Custom tab, which lists only the ones without a shape in the code.
 */
export function useBuildings(tools: Tools, custom = false): TabView {
  const { campus, guard, show } = tools
  /** The one that is open, or `new`. */
  const [openId, setOpenId] = useState<string | null>(null)
  /** Whether a press on the map puts the open building there. */
  const [placing, setPlacing] = useState(false)
  const [spot, setSpot] = useState<MapPoint | null>(null)
  /** Goes up when another building is opened, so that its form starts anew. Saving a new one keeps the form. */
  const [turn, setTurn] = useState(0)
  const showing = useShowing('buildings', tools)
  const building = campus.buildings.find((b) => b.id === openId) ?? null
  const listed = custom ? campus.buildings.filter(isCustom) : campus.buildings
  const pinned = useMemo(() => {
    if (!spot) return null
    const others = campus.buildings.flatMap((b) => (b.plot && b.id !== openId && b.at ? [{ id: b.slug, at: b.at, use: b.use, floors: b.floors, since: b.created_at }] : []))
    // One that is not saved yet is the newest of all.
    const id = building?.slug ?? 'new'
    return plotsFor([...others, { id, at: spot, use: building?.use ?? 'hall', floors: building?.floors, since: building ? building.created_at : '~' }]).get(id) ?? null
  }, [building, campus, openId, spot])
  const waiting = listed.filter((b) => !b.at).length

  const discard = () => {
    setOpenId(null)
    setPlacing(false)
    setSpot(null)
  }
  const add = () => {
    setOpenId(NEW)
    setTurn((n) => n + 1)
  }
  const select = (id: string) => {
    const goal = campus.buildings.find((b) => b.id === id)
    setPlacing(false)
    setSpot(null)
    setOpenId(id)
    setTurn((n) => n + 1)
    if (goal?.at) show([goal.at])
  }

  return {
    map: {
      selectedIds: building ? [building.id] : [],
      onPressBuilding: (b) => b.id !== openId && !showing.isBusy(b) && guard(() => select(b.id)),
      onPlace: placing
        ? (at) => {
            setSpot(at)
            setPlacing(false)
          }
        : undefined,
      pin: spot,
      pinned,
    },
    discard,
    select,
    needsMap: placing,
    panel:
      openId !== null && (building || openId === NEW) ? (
        <BuildingEditor
          key={turn}
          tools={tools}
          building={building}
          spot={spot}
          // A shape on the map cannot be moved from here, so its name should not be either.
          onMove={building && building.shapes.length > 0 ? undefined : () => setPlacing((was) => !was)}
          placing={placing}
          onBack={() => guard(discard)}
          onOpen={select}
          onSaved={(id) => {
            setSpot(null)
            setPlacing(false)
            setOpenId(id)
          }}
        />
      ) : (
        <Panel
          title={custom ? 'Custom buildings' : 'Buildings'}
          note={
            custom && waiting > 0 ? (
              <>
                <Count value={listed.length} /> in all, <Count value={waiting} /> not on the map yet.
              </>
            ) : (
              <>
                <Count value={listed.length} /> in all. Press one to change it.
              </>
            )
          }
          testId={custom ? 'custom-panel' : 'buildings-panel'}
        >
          <AddButton label="Add a building" onPress={add} testId={custom ? 'custom-panel-add-button' : 'buildings-panel-add-button'} />
          {custom && (
            <p className="panel__hint">The buildings you add, and any that lost its shape in a swap. Give one a spot, and it gets a small building on the maps.</p>
          )}
          {listed.length > 0 && (
            <BuildingList
              buildings={listed}
              onPick={(b) => select(b.id)}
              showing={showing}
              noteOf={(b) => [b.under_construction && 'Under construction', !b.at && 'Not on the map yet', b.floors && some(b.floors, 'floor'), b.rooms.length > 0 && some(b.rooms.length, 'room')].filter(Boolean).join(' · ') || b.detail}
            />
          )}
        </Panel>
      ),
  }
}
