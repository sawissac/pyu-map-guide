import { IconEye, IconFlipHorizontal, IconPlus, IconTrash, IconTrashX, IconUsersPlus, IconZoomInArea } from '@tabler/icons-react'
import { useEffect, useRef, useState, type MouseEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { isStep, momentOf, MOVES } from '../lib/chibiLooks'
import {
  artOf,
  changeChibi,
  chibiStage,
  chooseChibi,
  closeUpOn,
  FIRST_SOLID,
  MOST_CHIBIS,
  pickChibi,
  POSES,
  removeAllChibis,
  removeChibi,
  useCast,
  WHO,
  withMove,
  type ChibiLike,
  type Solid,
} from '../lib/chibis'
import { ChibiGhost } from './ChibiGhost'
import { ChibiPortrait } from './ChibiPortrait'
import { ChibiVariants } from './ChibiVariants'
import { PhotoSlider } from './PhotoSlider'
import './ChibiPicker.css'

/** How many come at once as a group. */
const GROUP = 10
/** How far a press goes before it drags a pose off, in CSS pixels. */
const DRAGS = 6

const KINDS = [
  { id: 'solid' as const, label: '3D' },
  { id: 'drawing' as const, label: 'Drawing' },
]
const MOTIONS = [
  { id: 'moving' as const, label: 'Moving' },
  { id: 'held' as const, label: 'Held still' },
]

const VIEWS = [
  { id: 'pose' as const, label: 'Pose' },
  { id: 'style' as const, label: 'Style' },
]

type SwitchProps<T extends string> = {
  /** Name of the group. */
  label: string
  options: { id: T; label: string }[]
  activeId: T
  onPick: (id: T) => void
  /** Prefix for each button's test id. */
  testId: string
}

/** Two sides of one thing, of which one is on. */
function Switch<T extends string>({ label, options, activeId, onPick, testId }: SwitchProps<T>) {
  return (
    <div className="chibi-picker__switch" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          className={option.id === activeId ? 'chibi-picker__side chibi-picker__side--selected' : 'chibi-picker__side'}
          aria-pressed={option.id === activeId}
          data-testid={`${testId}-${option.id}-button`}
          onClick={() => onPick(option.id)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

/** Something to put on the map: what it is called, what comes of picking it, and whether that is what there is now. */
type Tile = { id: string; label: string; testId: string; like: ChibiLike; current: boolean }

/** Puts chibi characters on the map, and sets who the chosen one is, what it looks like and does, and its size. */
export function ChibiPicker() {
  const { chibis, chosenId, closeUp, picked } = useCast()
  const chosen = chibis.find(({ id }) => id === chosenId)
  /** What comes next. */
  const [next, setNext] = useState<ChibiLike>({ who: 'boy', solid: FIRST_SOLID, pose: 'wave', flipped: false, size: 1 })
  /** What is set for one in 3D: what it does, or what it looks like. */
  const [view, setView] = useState<'pose' | 'style'>('pose')
  /** What one in 3D was like, while drawings are picked. */
  const [lastSolid, setLastSolid] = useState(FIRST_SOLID)
  const now = chosen ?? picked ?? next
  const { who, solid } = now
  const styled = solid !== null && view === 'style'
  const full = chibis.length >= MOST_CHIBIS
  /** The one being dragged from here to the map, and where the drag began. */
  const [dragged, setDragged] = useState<{ like: ChibiLike; from: { x: number; y: number } } | null>(null)
  /** Ends the press on a pose, wherever it has got to. */
  const letGo = useRef<(() => void) | null>(null)
  /** Whether the last press on a pose dragged it, which is no click. */
  const wasDragged = useRef(false)
  /** Whether the camera is up close to it. Not once it has been moved, so that the camera can be sent after it. */
  const near = chosen !== undefined && closeUp?.id === chosen.id && closeUp.at === chosen.at

  // The camera may be elsewhere by the next time, and a pose would go to one out of sight.
  useEffect(
    () => () => {
      chooseChibi(null)
      letGo.current?.()
    },
    [],
  )

  useEffect(() => {
    const hear = (event: KeyboardEvent) => {
      if (event.key !== 'Delete' && event.key !== 'Backspace') return
      if (chosenId !== null) removeChibi(chosenId)
    }
    window.addEventListener('keydown', hear)
    return () => window.removeEventListener('keydown', hear)
  }, [chosenId])

  /** Changes the chosen one or the picked one, and those that come after it. */
  const turnInto = (change: Partial<Pick<ChibiLike, 'who' | 'solid' | 'pose'>>) => {
    setNext({ ...next, who, solid, pose: now.pose, ...change })
    if (chosen) changeChibi(chosen.id, change)
    else if (picked) pickChibi({ ...picked, ...change })
  }
  const reshape = (change: Partial<Solid>) => solid && turnInto({ solid: { ...solid, ...change } })

  const turnKind = (kind: 'solid' | 'drawing') => {
    if (kind === (solid ? 'solid' : 'drawing')) return
    if (solid) setLastSolid(solid)
    // It goes on looking into the camera.
    turnInto({ solid: solid ? null : { ...lastSolid, front: chibiStage.facing?.() ?? 0, turn: 0 } })
  }

  const fresh = { who, pose: now.pose, flipped: false, size: chosen?.size ?? 1 }
  const tiles: Tile[] = solid
    ? MOVES.map(({ id, label }) => ({ id, label, testId: `chibi-picker-move-${id.toLowerCase()}-button`, like: { ...fresh, solid: { ...withMove(solid, id), turn: 0 } }, current: id === solid.move }))
    : POSES.map(({ id, label }) => ({ id, label, testId: `chibi-picker-pose-${id}-button`, like: { ...fresh, solid: null, pose: id }, current: id === now.pose }))
  const settled = chosen !== undefined || picked !== null

  const pick = (event: MouseEvent, { like, current }: Tile) => {
    if (wasDragged.current && event.detail !== 0) return
    if (chosen) return turnInto(solid && like.solid ? { solid: { ...like.solid, turn: solid.turn } } : { pose: like.pose })
    if (full) return
    // From the keyboard there is no spot to point at.
    if (event.detail === 0) chibiStage.put?.(like, null)
    else pickChibi(picked && current ? null : like)
  }

  /** A press on a pose, which drags a new one to the map if it travels. */
  const press = (event: ReactPointerEvent, { like }: Tile) => {
    if (!event.isPrimary || event.button !== 0) return
    letGo.current?.()
    wasDragged.current = false
    if (full) return
    const { pointerId, clientX, clientY } = event
    const travel = (now: PointerEvent) => {
      if (now.pointerId !== pointerId || wasDragged.current || Math.hypot(now.clientX - clientX, now.clientY - clientY) < DRAGS) return
      wasDragged.current = true
      if (picked) pickChibi(null)
      setDragged({ like, from: { x: now.clientX, y: now.clientY } })
    }
    const lift = (now: PointerEvent) => {
      if (now.pointerId !== pointerId) return
      letGo.current?.()
      if (now.type === 'pointerup' && wasDragged.current && chibiStage.canStand?.(now.clientX, now.clientY)) chibiStage.put?.(like, { x: now.clientX, y: now.clientY })
    }
    window.addEventListener('pointermove', travel)
    window.addEventListener('pointerup', lift)
    window.addEventListener('pointercancel', lift)
    letGo.current = () => {
      letGo.current = null
      setDragged(null)
      window.removeEventListener('pointermove', travel)
      window.removeEventListener('pointerup', lift)
      window.removeEventListener('pointercancel', lift)
    }
  }

  const hint = full
    ? `That is all ${MOST_CHIBIS} there is room for.`
    : picked
      ? 'Now tap the map where it should stand.'
      : chosen
        ? 'Drag it, or tap the map where it should stand.'
        : styled
          ? 'Choose what it looks like. Under Pose it goes onto the map.'
          : 'Drag a pose onto the map. Or pick one, then tap where it should stand.'

  return (
    <div className="chibi-picker" role="group" aria-label="Chibi character">
      <p className={chosen || styled ? 'chibi-picker__note chibi-picker__note--known' : 'chibi-picker__note'} data-testid="chibi-picker-hint-message">
        {hint}
      </p>
      <div className="chibi-picker__switches">
        <Switch label="Kind" options={KINDS} activeId={solid ? 'solid' : 'drawing'} onPick={turnKind} testId="chibi-picker-kind" />
        <Switch label="Character" options={WHO} activeId={who} onPick={(id) => turnInto({ who: id })} testId="chibi-picker-who" />
        {solid && <Switch label="Settings" options={VIEWS} activeId={view} onPick={setView} testId="chibi-picker-view" />}
      </div>
      {styled ? (
        <ChibiVariants look={{ who, ...solid }} onLook={reshape} />
      ) : (
        <div className="chibi-picker__poses" data-testid="chibi-picker-pose-list">
          {tiles.map((tile) => (
            <button
              key={tile.id}
              type="button"
              className={settled && tile.current ? 'chibi-picker__pose chibi-picker__pose--selected' : 'chibi-picker__pose'}
              aria-pressed={settled && tile.current}
              data-testid={tile.testId}
              onPointerDown={(event) => press(event, tile)}
              onClick={(event) => pick(event, tile)}
            >
              {tile.like.solid ? (
                <ChibiPortrait className="chibi-picker__picture" portrait={{ who, ...tile.like.solid, crop: 'whole' }} />
              ) : (
                <img className="chibi-picker__picture" src={artOf(who, tile.like.pose)} alt="" draggable={false} />
              )}
              {tile.label}
            </button>
          ))}
        </div>
      )}
      {chosen && (
        <>
          {!styled && (
            <>
              <PhotoSlider
                label="Size"
                // By doublings, as the zoom is.
                value={Math.log2(chosen.size)}
                min={-1}
                max={4}
                from={0}
                text={`${chosen.size.toFixed(1)}×`}
                data-testid="chibi-picker-size-input"
                onValue={(value) => changeChibi(chosen.id, { size: 2 ** value })}
              />
              {solid && (
                <>
                  <PhotoSlider
                    label="Turn"
                    value={solid.turn}
                    min={-180}
                    max={180}
                    from={0}
                    step={5}
                    text={`${solid.turn}°`}
                    data-testid="chibi-picker-turn-input"
                    onValue={(turn) => reshape({ turn })}
                  />
                  <Switch
                    label="Motion"
                    options={MOTIONS}
                    activeId={solid.moment === null ? 'moving' : 'held'}
                    // It stops right where it is.
                    onPick={(id) => reshape({ moment: id === 'moving' ? null : (solid.moment ?? chibiStage.momentOf?.(chosen.id) ?? momentOf(solid.move)) })}
                    testId="chibi-picker-motion"
                  />
                  {solid.moment !== null && (
                    <PhotoSlider
                      label={isStep(solid.move) ? 'Step' : 'Moment'}
                      value={solid.moment}
                      min={0}
                      max={1}
                      text={`${Math.round(solid.moment * 100)}`}
                      data-testid="chibi-picker-moment-input"
                      onValue={(moment) => reshape({ moment })}
                    />
                  )}
                </>
              )}
            </>
          )}
          <div className="chibi-picker__actions">
            <button type="button" className="chibi-picker__button" data-testid="chibi-picker-add-button" disabled={full} onClick={() => pickChibi({ who, solid, pose: chosen.pose, flipped: chosen.flipped, size: chosen.size })}>
              <IconPlus className="chibi-picker__icon" stroke={1.75} aria-hidden="true" />
              Add
            </button>
            <button
              type="button"
              className="chibi-picker__button"
              data-testid="chibi-picker-add-group-button"
              disabled={full}
              onClick={() => chibiStage.addGroup?.(GROUP)}
            >
              <IconUsersPlus className="chibi-picker__icon" stroke={1.75} aria-hidden="true" />
              Add {GROUP}
            </button>
            <button
              type="button"
              className={near ? 'chibi-picker__button chibi-picker__button--on' : 'chibi-picker__button'}
              aria-pressed={near}
              data-testid="chibi-picker-close-up-button"
              onClick={() => closeUpOn(near ? null : chosen.id)}
            >
              <IconZoomInArea className="chibi-picker__icon" stroke={1.75} aria-hidden="true" />
              Close-up
            </button>
            {solid ? (
              <button type="button" className="chibi-picker__button" data-testid="chibi-picker-face-camera-button" onClick={() => reshape({ front: chibiStage.facing?.() ?? solid.front, turn: 0 })}>
                <IconEye className="chibi-picker__icon" stroke={1.75} aria-hidden="true" />
                Look here
              </button>
            ) : (
              <button
                type="button"
                className="chibi-picker__button"
                aria-pressed={chosen.flipped}
                data-testid="chibi-picker-flip-button"
                onClick={() => changeChibi(chosen.id, { flipped: !chosen.flipped })}
              >
                <IconFlipHorizontal className="chibi-picker__icon" stroke={1.75} aria-hidden="true" />
                Flip
              </button>
            )}
            <button type="button" className="chibi-picker__button" data-testid="chibi-picker-remove-button" onClick={() => removeChibi(chosen.id)}>
              <IconTrash className="chibi-picker__icon" stroke={1.75} aria-hidden="true" />
              Remove
            </button>
            <button type="button" className="chibi-picker__button" data-testid="chibi-picker-remove-all-button" onClick={removeAllChibis}>
              <IconTrashX className="chibi-picker__icon" stroke={1.75} aria-hidden="true" />
              Remove all
            </button>
          </div>
        </>
      )}
      {dragged ? <ChibiGhost key="dragged" like={dragged.like} from={dragged.from} /> : picked && <ChibiGhost key="picked" like={picked} from={null} />}
    </div>
  )
}
