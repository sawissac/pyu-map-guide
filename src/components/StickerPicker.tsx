import { IconStackFront, IconTrash, IconTrashX } from '@tabler/icons-react'
import { useEffect, useState, type FormEvent } from 'react'
import { STICKER_ART } from '../lib/stickerArt'
import {
  addSticker,
  changeSticker,
  chooseSticker,
  LONGEST_WORDS,
  raiseSticker,
  removeAllStickers,
  removeSticker,
  STICKER_SIZE,
  useStickers,
  wordsArt,
} from '../lib/stickers'
import { PhotoSlider } from './PhotoSlider'
import './StickerPicker.css'

/** Puts stickers on the frame, drawn ones or words, and sets the size and turn of the chosen one. */
export function StickerPicker() {
  const { stickers, chosenId } = useStickers()
  const chosen = stickers.find(({ id }) => id === chosenId)
  const [words, setWords] = useState('')

  useEffect(() => () => chooseSticker(null), [])

  useEffect(() => {
    const hear = (event: KeyboardEvent) => {
      if (event.key !== 'Delete' && event.key !== 'Backspace') return
      // There it takes a letter away.
      if (event.target instanceof HTMLInputElement && event.target.type === 'text') return
      if (chosenId !== null) removeSticker(chosenId)
    }
    window.addEventListener('keydown', hear)
    return () => window.removeEventListener('keydown', hear)
  }, [chosenId])

  const write = async (event: FormEvent) => {
    event.preventDefault()
    const text = words.trim()
    if (!text) return
    setWords('')
    const made = await wordsArt(text)
    // Long words need more room to be read.
    if (made) addSticker({ ...made, size: Math.min(0.8, 0.12 * made.shape) })
  }

  return (
    <div className="sticker-picker" role="group" aria-label="Stickers">
      <p className={chosen ? 'sticker-picker__note sticker-picker__note--known' : 'sticker-picker__note'} data-testid="sticker-picker-hint-message">
        {chosen ? 'Drag it. The corner sizes and turns it.' : 'Pick stickers to put on the picture.'}
      </p>
      <div className="sticker-picker__arts" data-testid="sticker-picker-art-list">
        {STICKER_ART.map(({ id, label, art }) => (
          <button
            key={id}
            type="button"
            className="sticker-picker__art"
            aria-label={label}
            title={label}
            data-testid={`sticker-picker-art-${id}-button`}
            onClick={() => addSticker({ label, art })}
          >
            <img className="sticker-picker__picture" src={art} alt="" draggable={false} />
          </button>
        ))}
      </div>
      <form className="sticker-picker__words" onSubmit={(event) => void write(event)}>
        <input
          type="text"
          className="sticker-picker__input"
          aria-label="Words for a sticker"
          placeholder="Or write your own"
          maxLength={LONGEST_WORDS}
          value={words}
          data-testid="sticker-picker-words-input"
          onChange={(event) => setWords(event.target.value)}
          // Or the camera would move with the letters.
          onKeyDown={(event) => event.stopPropagation()}
        />
        <button type="submit" className="sticker-picker__button" disabled={!words.trim()} data-testid="sticker-picker-words-button">
          Add
        </button>
      </form>
      {chosen && (
        <>
          <div className="sticker-picker__actions">
            <button type="button" className="sticker-picker__button" data-testid="sticker-picker-front-button" onClick={() => raiseSticker(chosen.id)}>
              <IconStackFront className="sticker-picker__icon" stroke={1.75} aria-hidden="true" />
              To front
            </button>
            <button type="button" className="sticker-picker__button" data-testid="sticker-picker-remove-button" onClick={() => removeSticker(chosen.id)}>
              <IconTrash className="sticker-picker__icon" stroke={1.75} aria-hidden="true" />
              Remove
            </button>
            <button type="button" className="sticker-picker__button" data-testid="sticker-picker-remove-all-button" onClick={removeAllStickers}>
              <IconTrashX className="sticker-picker__icon" stroke={1.75} aria-hidden="true" />
              Remove all
            </button>
          </div>
          <PhotoSlider
            label="Size"
            // By doublings, as the zoom is.
            value={Math.log2(chosen.size)}
            min={Math.log2(STICKER_SIZE.least)}
            max={Math.log2(STICKER_SIZE.most)}
            text={`${Math.round(chosen.size * 100)}%`}
            data-testid="sticker-picker-size-input"
            onValue={(value) => changeSticker(chosen.id, { size: 2 ** value })}
          />
          <PhotoSlider
            label="Turn"
            value={chosen.turn}
            min={-180}
            max={179}
            from={0}
            step={1}
            text={`${Math.round(chosen.turn)}°`}
            data-testid="sticker-picker-turn-input"
            onValue={(turn) => changeSticker(chosen.id, { turn })}
          />
        </>
      )}
    </div>
  )
}
