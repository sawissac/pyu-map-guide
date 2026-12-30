import {
  IconMusic,
  IconPlayerPauseFilled,
  IconPlayerPlayFilled,
  IconPlayerSkipBackFilled,
  IconPlayerSkipForwardFilled,
  IconVolume,
  IconVolumeOff,
  IconX,
} from '@tabler/icons-react'
import { useCallback, useRef, type CSSProperties } from 'react'
import { TRACKS } from '../data/music'
import { useDismiss } from '../lib/dismiss'
import { useMorph } from '../lib/motion'
import { canSetVolume, nextTrack, pauseMusic, playMusic, previousTrack, seekMusic, setVolume, useMusic } from '../lib/music'
import './MusicPlayer.css'

const HAS_VOLUME = canSetVolume()

/** Such as 2:07. */
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`

/** How much of a slider is behind its thumb, for the CSS. */
const filled = (part: number) => ({ '--filled': part }) as CSSProperties

type MusicPlayerProps = {
  open: boolean
  /** Must stay the same function. */
  onOpen: (open: boolean) => void
}

/** A button beside the title, with the player under it. The music goes on while the player is closed. */
export function MusicPlayer({ open, onOpen }: MusicPlayerProps) {
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const { track, playing, loading, failed, time, volume } = useMusic()
  const { title, artist, seconds } = TRACKS[track]
  const sounding = playing && !loading
  const name = playing ? title : 'Music'
  // The last bit of a second counts to the end.
  const at = Math.min(time, seconds)

  const close = useCallback(() => onOpen(false), [onOpen])
  useDismiss(open, close, { root, button, box })
  useMorph(button, name)

  return (
    <div ref={root} className="music-player">
      <button
        ref={button}
        type="button"
        className={open ? 'music-player__button music-player__button--open' : 'music-player__button'}
        aria-label={playing ? `Music, playing ${title}` : 'Music'}
        aria-expanded={open}
        aria-controls="music-player-box"
        data-testid="music-player-open-button"
        onClick={() => onOpen(!open)}
      >
        <span className="music-player__swap" aria-hidden="true">
          <IconMusic className={open || playing ? 'music-player__sign music-player__sign--away' : 'music-player__sign'} stroke={1.75} />
          <span
            className={['music-player__bars', sounding && 'music-player__bars--moving', (open || !playing) && 'music-player__bars--away'].filter(Boolean).join(' ')}
          >
            <span className="music-player__bar" />
            <span className="music-player__bar" />
            <span className="music-player__bar" />
          </span>
          <IconX className={open ? 'music-player__sign' : 'music-player__sign music-player__sign--away'} stroke={1.75} />
        </span>
        <span className="music-player__name" aria-hidden="true">
          {name}
        </span>
      </button>

      <div
        ref={box}
        id="music-player-box"
        className={open ? 'music-player__box music-player__box--open' : 'music-player__box'}
        role="group"
        aria-label="Music player"
        inert={!open}
        data-testid="music-player-content"
      >
        <div key={track} className="music-player__track" aria-live="polite">
          <p className="music-player__title" data-testid="music-player-title-content">
            {title}
          </p>
          <p className="music-player__artist">{artist}</p>
        </div>

        <input
          type="range"
          className="music-player__slider"
          style={filled(at / seconds)}
          min={0}
          max={seconds}
          step={1}
          value={Math.floor(at)}
          aria-label="Position"
          aria-valuetext={`${clock(at)} of ${clock(seconds)}`}
          data-testid="music-player-position-input"
          onChange={(event) => seekMusic(event.target.valueAsNumber)}
        />
        <div className="music-player__times" aria-hidden="true">
          <span>{clock(at)}</span>
          <span>{clock(seconds)}</span>
        </div>

        <div className="music-player__controls">
          <button type="button" className="music-player__step" aria-label="Previous track" data-testid="music-player-previous-button" onClick={previousTrack}>
            <IconPlayerSkipBackFilled className="music-player__sign" aria-hidden="true" />
          </button>
          <button
            type="button"
            className={playing && loading ? 'music-player__play music-player__play--loading' : 'music-player__play'}
            aria-label={playing ? 'Pause' : 'Play'}
            aria-busy={loading}
            data-testid="music-player-play-button"
            onClick={() => (playing ? pauseMusic() : void playMusic())}
          >
            <span className="music-player__swap" aria-hidden="true">
              <IconPlayerPlayFilled className={playing ? 'music-player__sign music-player__sign--away' : 'music-player__sign'} />
              <IconPlayerPauseFilled className={playing ? 'music-player__sign' : 'music-player__sign music-player__sign--away'} />
            </span>
          </button>
          <button type="button" className="music-player__step" aria-label="Next track" data-testid="music-player-next-button" onClick={nextTrack}>
            <IconPlayerSkipForwardFilled className="music-player__sign" aria-hidden="true" />
          </button>
        </div>

        {HAS_VOLUME && (
          <div className="music-player__volume">
            {volume > 0 ? (
              <IconVolume className="music-player__speaker" stroke={1.75} aria-hidden="true" />
            ) : (
              <IconVolumeOff className="music-player__speaker" stroke={1.75} aria-hidden="true" />
            )}
            <input
              type="range"
              className="music-player__slider music-player__slider--volume"
              style={filled(volume)}
              min={0}
              max={100}
              step={5}
              value={Math.round(volume * 100)}
              aria-label="Volume"
              aria-valuetext={`${Math.round(volume * 100)}%`}
              data-testid="music-player-volume-input"
              onChange={(event) => setVolume(event.target.valueAsNumber / 100)}
            />
          </div>
        )}

        <p className="music-player__problem" role="alert" data-testid="music-player-error-message">
          {failed && 'This track did not load. Check your connection, then press play again.'}
        </p>
      </div>
    </div>
  )
}
