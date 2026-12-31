import {
  IconAdjustmentsHorizontal,
  IconCrop,
  IconFocus2,
  IconMoodKid,
  IconPalette,
  IconRestore,
  IconSticker,
  IconStopwatch,
  IconX,
  type TablerIcon,
} from '@tabler/icons-react'
import { useEffect, useEffectEvent, useRef, useState, type CSSProperties, type Dispatch, type SetStateAction } from 'react'
import { character } from '../lib/character'
import { chibiStage, getCast, pickChibi, useChibiStep } from '../lib/chibis'
import {
  LONG_SIDE,
  LOOKS,
  PHOTO_DEFAULTS,
  RATIOS,
  stopOf,
  type BlurMode,
  type PhotoNodes,
  type PhotoSettings,
  type PhotoSize,
  type Timer,
} from '../lib/photo'
import { stampStickers } from '../lib/stickers'
import { ChibiPicker } from './ChibiPicker'
import { PhotoChips } from './PhotoChips'
import { PhotoReview } from './PhotoReview'
import { PhotoSlider } from './PhotoSlider'
import { StickerBoard } from './StickerBoard'
import { StickerPicker } from './StickerPicker'
import { ToolButton } from './ToolButton'
import './PhotoMode.css'

type Tab = 'frame' | 'focus' | 'look' | 'adjust' | 'chibi' | 'sticker'

const TABS: { id: Tab; label: string; icon: TablerIcon }[] = [
  { id: 'frame', label: 'Frame', icon: IconCrop },
  { id: 'focus', label: 'Focus', icon: IconFocus2 },
  { id: 'look', label: 'Look', icon: IconPalette },
  { id: 'adjust', label: 'Adjust', icon: IconAdjustmentsHorizontal },
  { id: 'chibi', label: 'Chibi', icon: IconMoodKid },
  { id: 'sticker', label: 'Sticker', icon: IconSticker },
]

const BLURS: { id: BlurMode; label: string; what: string }[] = [
  { id: 'off', label: 'None', what: 'Everything is sharp.' },
  { id: 'lens', label: 'Lens', what: 'Blurs what is nearer or further than the focus.' },
  { id: 'miniature', label: 'Miniature', what: 'Keeps a band sharp, so the campus looks like a toy.' },
  { id: 'spot', label: 'Spot', what: 'Keeps a patch of ground sharp and blurs all around it.' },
]

const SIZES: PhotoSize[] = ['small', 'medium', 'large']
const NEXT_TIMER: Record<Timer, Timer> = { 0: 3, 3: 10, 10: 0 }

const signed = (value: number, digits: number) => {
  const text = Math.abs(value).toFixed(digits)
  return Number(text) === 0 ? text : `${value > 0 ? '+' : '−'}${text}`
}
const percent = (value: number) => `${Math.round(value * 100)}`
const stops = (blur: number) => `f/${stopOf(blur).toFixed(1)}`

/** What to do next with chibis, over the scene. */
const CHIBI_HINTS = {
  none: 'Drag a pose here, or pick one and tap',
  picked: 'Tap where it should stand',
  chosen: 'Drag a chibi, or tap to move it',
}

/** Lends the scene the mark round the chosen chibi. */
const holdMark = (node: HTMLDivElement | null) => {
  chibiStage.mark = node
}

type PhotoModeProps = {
  settings: PhotoSettings
  onSettings: Dispatch<SetStateAction<PhotoSettings>>
  /** Whether the focus stays on a spot that was tapped. */
  locked: boolean
  onUnlock: () => void
  nodes: PhotoNodes
  onTake: (size: PhotoSize) => Promise<HTMLCanvasElement | null>
  onProblem: (text: string) => void
  dark: boolean
  onDark: (dark: boolean) => void
  onClose: () => void
}

/**
 * The map seen through a camera: a frame to aim with, and what can be set about the lens and the print. The scene
 * shows it all as it will be in the picture. The character holds still meanwhile.
 */
export function PhotoMode({ settings, onSettings, locked, onUnlock, nodes, onTake, onProblem, dark, onDark, onClose }: PhotoModeProps) {
  const [tab, setTab] = useState<Tab>('frame')
  const chibiStep = useChibiStep()
  /** Seconds left on the timer, while it runs. */
  const [left, setLeft] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [picture, setPicture] = useState<HTMLCanvasElement | null>(null)
  /** Pictures taken so far. Each one flashes. */
  const [taken, setTaken] = useState(0)
  const shutter = useRef<HTMLButtonElement>(null)

  const set = <K extends keyof PhotoSettings>(key: K, value: PhotoSettings[K]) => onSettings((last) => ({ ...last, [key]: value }))

  useEffect(() => {
    shutter.current?.focus({ preventScroll: true })
  }, [])

  // The picture's own dialog lets go of the character as it closes, so this takes hold again.
  useEffect(() => {
    character.paused = true
    return () => {
      character.paused = false
    }
  }, [picture])

  const take = async () => {
    setLeft(null)
    setBusy(true)
    const result = await onTake(settings.size)
    // A picture without them is better than none.
    if (result) await stampStickers(result).catch(() => onProblem('Could not put the stickers on the picture.'))
    setBusy(false)
    if (!result) return onProblem('Could not take the picture. Try a smaller size, under Frame.')
    setTaken((n) => n + 1)
    setPicture(result)
  }
  const ring = useEffectEvent(() => void take())

  useEffect(() => {
    if (left === null) return
    const wait = setTimeout(() => (left > 1 ? setLeft(left - 1) : ring()), 1000)
    return () => clearTimeout(wait)
  }, [left])

  const press = () => {
    if (busy || picture) return
    if (left !== null) setLeft(null)
    else if (settings.timer) setLeft(settings.timer)
    else void take()
  }

  const hearKey = useEffectEvent((event: KeyboardEvent) => {
    if (picture || event.ctrlKey || event.metaKey || event.altKey) return
    if (event.key === 'Escape') {
      // Not heard by exploring, which it would end too.
      event.stopPropagation()
      if (left !== null) setLeft(null)
      else if (getCast().picked) pickChibi(null)
      else onClose()
    }
    if (event.code === 'Space') {
      event.stopPropagation()
      // Space presses a button that has the focus.
      if (event.target instanceof Element && event.target.closest('button, input')) return
      event.preventDefault()
      if (!event.repeat) press()
    }
  })
  useEffect(() => {
    const hear = (event: KeyboardEvent) => hearKey(event)
    window.addEventListener('keydown', hear, true)
    return () => window.removeEventListener('keydown', hear, true)
  }, [])

  const { ratio } = RATIOS.find(({ id }) => id === settings.ratio) ?? RATIOS[0]
  const blur = BLURS.find(({ id }) => id === settings.blurMode) ?? BLURS[0]
  const readout = [
    RATIOS.find(({ id }) => id === settings.ratio)?.label,
    `${settings.zoom.toFixed(1)}×`,
    settings.blurMode === 'lens' ? stops(settings.blur) : settings.blurMode !== 'off' && blur.label,
    settings.look !== 'natural' && LOOKS.find(({ id }) => id === settings.look)?.label,
    Math.abs(settings.exposure) >= 0.05 && `${signed(settings.exposure, 1)} EV`,
  ].filter(Boolean)

  return (
    <section className="photo-mode" aria-label="Photo mode" data-testid="photo-mode-content">
      <div className="photo-mode__room">
        <div
          ref={nodes.frame}
          className={ratio ? 'photo-mode__frame photo-mode__frame--shaped' : 'photo-mode__frame'}
          style={{ '--ratio': ratio ?? 1 } as CSSProperties}
          data-testid="photo-mode-frame-content"
        >
          <StickerBoard open={tab === 'sticker'} />
          {settings.grid && <div className="photo-mode__grid" />}
          {tab === 'chibi' ? (
            <p key={`chibi-${chibiStep}`} className={chibiStep === 'picked' ? 'photo-mode__hint photo-mode__hint--waiting' : 'photo-mode__hint'}>
              {CHIBI_HINTS[chibiStep]}
            </p>
          ) : (
            <p key={locked ? 'locked' : 'free'} className={locked ? 'photo-mode__hint photo-mode__hint--known' : 'photo-mode__hint'}>
              Drag to aim, zoom in on anything, tap to focus
            </p>
          )}
          {left !== null && (
            <span key={left} className="photo-mode__countdown" role="timer" aria-live="assertive" data-testid="photo-mode-countdown-message">
              {left}
            </span>
          )}
          {taken > 0 && <div key={taken} className="photo-mode__flash" />}
          <p className="photo-mode__readout" aria-hidden="true">
            {readout.join('  ')}
          </p>
        </div>
      </div>
      <div ref={nodes.focus} className="photo-mode__focus" aria-hidden="true">
        {tab !== 'chibi' && tab !== 'sticker' && <span key={locked ? 'locked' : 'free'} className={locked ? 'photo-mode__mark photo-mode__mark--locked' : 'photo-mode__mark'} />}
      </div>
      {tab === 'chibi' && <div ref={holdMark} className="photo-mode__chosen" aria-hidden="true" />}

      <div className="photo-mode__leave">
        <ToolButton label="Leave photo mode" icon={IconX} tipSide="right" data-testid="photo-mode-close-button" onClick={onClose} />
      </div>

      <div className="photo-mode__desk">
        <div id="photo-mode-tray" key={tab} className="photo-mode__tray" role="tabpanel" aria-labelledby={`photo-mode-tab-${tab}`}>
          {tab === 'frame' && (
            <>
              <PhotoChips
                label="Shape"
                options={RATIOS.map(({ id, label, ratio: shape }) => ({
                  id,
                  label,
                  mark: shape ? <span className="photo-mode__shape" style={{ '--ratio': shape } as CSSProperties} aria-hidden="true" /> : undefined,
                }))}
                activeId={settings.ratio}
                onPick={(id) => set('ratio', id)}
                testId="photo-mode-ratio"
              />
              <PhotoSlider
                label="Zoom"
                // By doublings, so that each step looks as large as the last.
                value={Math.log2(settings.zoom)}
                min={-1}
                max={3}
                from={0}
                text={`${settings.zoom.toFixed(1)}×`}
                data-testid="photo-mode-zoom-input"
                onValue={(value) => set('zoom', 2 ** value)}
              />
              <PhotoSlider
                label="Tilt"
                value={settings.roll}
                min={-45}
                max={45}
                from={0}
                step={1}
                text={`${signed(settings.roll, 0)}°`}
                data-testid="photo-mode-tilt-input"
                onValue={(value) => set('roll', value)}
              />
              <PhotoChips
                label="Size, longer side in pixels"
                options={SIZES.map((id) => ({ id, label: String(LONG_SIDE[id]) }))}
                activeId={settings.size}
                onPick={(id) => set('size', id)}
                testId="photo-mode-size"
              />
              <PhotoChips
                label="Grid"
                options={[
                  { id: 'on', label: 'Thirds' },
                  { id: 'off', label: 'None' },
                ]}
                activeId={settings.grid ? 'on' : 'off'}
                onPick={(id) => set('grid', id === 'on')}
                testId="photo-mode-grid"
              />
            </>
          )}
          {tab === 'focus' && (
            <>
              <PhotoChips label="Blur" options={BLURS} activeId={settings.blurMode} onPick={(id) => set('blurMode', id)} testId="photo-mode-blur" />
              <p className="photo-mode__note">{blur.what}</p>
              {settings.blurMode !== 'off' && (
                <PhotoSlider
                  label={settings.blurMode === 'lens' ? 'Aperture' : 'Strength'}
                  value={settings.blur}
                  min={0}
                  max={1}
                  text={settings.blurMode === 'lens' ? stops(settings.blur) : percent(settings.blur)}
                  data-testid="photo-mode-blur-input"
                  onValue={(value) => set('blur', value)}
                />
              )}
              {settings.blurMode === 'spot' && (
                <PhotoSlider
                  label="Sharp area"
                  value={settings.spot}
                  min={1}
                  max={60}
                  step={1}
                  text={String(settings.spot)}
                  data-testid="photo-mode-spot-input"
                  onValue={(value) => set('spot', value)}
                />
              )}
              {settings.blurMode !== 'off' && (
                <div className="photo-mode__row">
                  <p className="photo-mode__note">{locked ? 'Focused on the spot you tapped.' : 'Focuses on the middle. Tap the scene to focus elsewhere.'}</p>
                  {locked && (
                    <button type="button" className="photo-mode__button" data-testid="photo-mode-autofocus-button" onClick={onUnlock}>
                      Use the middle
                    </button>
                  )}
                </div>
              )}
            </>
          )}
          {tab === 'look' && (
            <>
              <PhotoChips
                label="Filter"
                options={LOOKS.map(({ id, label, swatch: [low, high] }) => ({
                  id,
                  label,
                  mark: <span className="photo-mode__swatch" style={{ '--low': low, '--high': high } as CSSProperties} aria-hidden="true" />,
                }))}
                activeId={settings.look}
                onPick={(id) => set('look', id)}
                testId="photo-mode-look"
              />
              <PhotoChips
                label="Light"
                options={[
                  { id: 'day', label: 'Day' },
                  { id: 'night', label: 'Night' },
                ]}
                activeId={dark ? 'night' : 'day'}
                onPick={(id) => onDark(id === 'night')}
                testId="photo-mode-light"
              />
            </>
          )}
          {tab === 'adjust' && (
            <>
              <PhotoSlider label="Exposure" value={settings.exposure} min={-2} max={2} from={0} text={`${signed(settings.exposure, 1)} EV`} data-testid="photo-mode-exposure-input" onValue={(value) => set('exposure', value)} />
              <PhotoSlider label="Contrast" value={settings.contrast} min={-1} max={1} from={0} text={signed(settings.contrast * 100, 0)} data-testid="photo-mode-contrast-input" onValue={(value) => set('contrast', value)} />
              <PhotoSlider label="Saturation" value={settings.saturation} min={-1} max={1} from={0} text={signed(settings.saturation * 100, 0)} data-testid="photo-mode-saturation-input" onValue={(value) => set('saturation', value)} />
              <PhotoSlider label="Warmth" value={settings.warmth} min={-1} max={1} from={0} text={signed(settings.warmth * 100, 0)} data-testid="photo-mode-warmth-input" onValue={(value) => set('warmth', value)} />
              <PhotoSlider label="Glow" value={settings.glow} min={0} max={1} text={percent(settings.glow)} data-testid="photo-mode-glow-input" onValue={(value) => set('glow', value)} />
              <PhotoSlider label="Dark corners" value={settings.vignette} min={0} max={1} text={percent(settings.vignette)} data-testid="photo-mode-vignette-input" onValue={(value) => set('vignette', value)} />
              <PhotoSlider label="Grain" value={settings.grain} min={0} max={1} text={percent(settings.grain)} data-testid="photo-mode-grain-input" onValue={(value) => set('grain', value)} />
            </>
          )}
          {tab === 'chibi' && <ChibiPicker />}
          {tab === 'sticker' && <StickerPicker />}
        </div>

        <div className="photo-mode__tabs" role="tablist" aria-label="Photo settings">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              id={`photo-mode-tab-${id}`}
              type="button"
              role="tab"
              className={id === tab ? 'photo-mode__tab photo-mode__tab--current' : 'photo-mode__tab'}
              aria-selected={id === tab}
              aria-controls="photo-mode-tray"
              data-testid={`photo-mode-${id}-tab-trigger`}
              onClick={() => setTab(id)}
            >
              <Icon className="photo-mode__icon" stroke={1.75} aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>

        <div className="photo-mode__release">
          <button
            type="button"
            className="photo-mode__side"
            aria-label={settings.timer ? `Timer: ${settings.timer} seconds` : 'Timer: off'}
            data-testid="photo-mode-timer-button"
            onClick={() => set('timer', NEXT_TIMER[settings.timer])}
          >
            <IconStopwatch className="photo-mode__icon" stroke={1.75} aria-hidden="true" />
            {settings.timer ? `${settings.timer} s` : 'Off'}
          </button>
          <button
            ref={shutter}
            type="button"
            className={left === null ? 'photo-mode__shutter' : 'photo-mode__shutter photo-mode__shutter--counting'}
            aria-label={left === null ? 'Take the picture' : 'Stop the timer'}
            aria-busy={busy}
            data-testid="photo-mode-shutter-button"
            onClick={press}
          />
          <button
            type="button"
            className="photo-mode__side"
            data-testid="photo-mode-reset-button"
            onClick={() => {
              onSettings(PHOTO_DEFAULTS)
              onUnlock()
            }}
          >
            <IconRestore className="photo-mode__icon" stroke={1.75} aria-hidden="true" />
            Reset
          </button>
        </div>
      </div>

      {picture && (
        <PhotoReview
          picture={picture}
          onClose={() => {
            setPicture(null)
            shutter.current?.focus({ preventScroll: true })
          }}
        />
      )}
    </section>
  )
}
