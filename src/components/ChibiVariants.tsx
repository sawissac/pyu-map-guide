import { IconArrowsShuffle } from '@tabler/icons-react'
import { CHIBI_FACE, EXTRAS, FACES, HAIRSTYLES, randomVariant, type ChibiLook } from '../lib/chibiLooks'
import { ChibiPortrait } from './ChibiPortrait'
import { PhotoChips } from './PhotoChips'
import './ChibiVariants.css'

/** Sets of colours to pick from. Chance has all of them. */
const COLOURS = 12

type ChibiVariantsProps = {
  look: ChibiLook
  onLook: (change: Partial<ChibiLook>) => void
}

/** What sets one in 3D apart: hair, face, colours, and glasses or a bow. */
export function ChibiVariants({ look, onLook }: ChibiVariantsProps) {
  const bust = (change: Partial<ChibiLook>) => (
    <ChibiPortrait className="chibi-variants__picture" portrait={{ ...look, ...change, move: 'Idle', crop: 'bust' }} />
  )
  // One that came by chance may wear another set, which then takes the last place.
  const sets = Array.from({ length: COLOURS }, (_, i) => (i === COLOURS - 1 && look.colors >= COLOURS ? look.colors : i))

  return (
    <div className="chibi-variants">
      <div className="chibi-variants__row">
        <button
          type="button"
          className={look.extra ? 'chibi-variants__button chibi-variants__button--on' : 'chibi-variants__button'}
          aria-pressed={look.extra}
          data-testid="chibi-variants-extra-button"
          onClick={() => onLook({ extra: !look.extra })}
        >
          {EXTRAS[look.who]}
        </button>
        <button type="button" className="chibi-variants__button" data-testid="chibi-variants-shuffle-button" onClick={() => onLook(randomVariant())}>
          <IconArrowsShuffle className="chibi-variants__icon" stroke={1.75} aria-hidden="true" />
          Surprise me
        </button>
      </div>
      <PhotoChips
        label="Hair"
        options={HAIRSTYLES[look.who].map((label, hair) => ({ id: String(hair), label, mark: bust({ hair }) }))}
        activeId={String(look.hair)}
        onPick={(id) => onLook({ hair: Number(id) })}
        testId="chibi-variants-hair"
      />
      <PhotoChips
        label="Face"
        options={FACES.map(({ id, label }) => ({ id, label, mark: bust({ face: CHIBI_FACE[id] }) }))}
        activeId={FACES.find(({ id }) => CHIBI_FACE[id] === look.face)?.id ?? 'smile'}
        onPick={(id) => onLook({ face: CHIBI_FACE[id] })}
        testId="chibi-variants-face"
      />
      <div className="chibi-variants__group" role="group" aria-label="Colours">
        <span className="chibi-variants__label" aria-hidden="true">
          Colours
        </span>
        <div className="chibi-variants__sets">
          {sets.map((colors) => (
            <button
              key={colors}
              type="button"
              className={colors === look.colors ? 'chibi-variants__set chibi-variants__set--selected' : 'chibi-variants__set'}
              aria-label={`Colours ${colors + 1}`}
              aria-pressed={colors === look.colors}
              data-testid={`chibi-variants-colors-${colors}-button`}
              onClick={() => onLook({ colors })}
            >
              <ChibiPortrait className="chibi-variants__sample" portrait={{ ...look, colors, move: 'Idle', crop: 'bust' }} />
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
