import { IconDownload, IconShare, IconX } from '@tabler/icons-react'
import { useEffect, useRef, useState } from 'react'
import { character } from '../lib/character'
import { canSharePicture, downloadPicture, makeCard, sharePicture } from '../lib/screenshot'
import { sinkAway } from '../lib/motion'
import './ScreenshotPreview.css'

type ScreenshotPreviewProps = {
  picture: Blob
  onClose: () => void
}

/** The picture just taken, on a card with a memo, to share or download. The character holds still while it is open. */
export function ScreenshotPreview({ picture, onClose }: ScreenshotPreviewProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const closing = useRef(false)
  const image = useRef<HTMLImageElement>(null)
  const [memo, setMemo] = useState('')
  /** The card as it will be shared. Made as the memo is typed, so it is ready the moment it is asked for. */
  const [file, setFile] = useState<File | null>(null)

  useEffect(() => {
    dialog.current?.showModal()
    character.paused = true
    return () => {
      character.paused = false
    }
  }, [])

  useEffect(() => {
    let stale = false
    void makeCard(picture, memo).then((card) => {
      if (!stale) setFile(card)
    })
    return () => {
      stale = true
    }
  }, [picture, memo])

  useEffect(() => {
    if (!file) return
    const url = URL.createObjectURL(file)
    if (image.current) image.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [file])

  const close = async () => {
    if (closing.current) return
    closing.current = true
    await sinkAway(dialog.current)
    dialog.current?.close()
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    onClose()
  }

  return (
    <dialog
      ref={dialog}
      className="screenshot-preview"
      aria-label="Screenshot"
      data-testid="screenshot-preview-dialog"
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        // Closes this, and does not also leave.
        event.preventDefault()
        event.stopPropagation()
        void close()
      }}
    >
      <img ref={image} className="screenshot-preview__image" alt="The view of the map just taken, with your memo under it" data-testid="screenshot-preview-image" />
      <input
        type="text"
        className="screenshot-preview__memo"
        aria-label="Memo under the picture"
        placeholder="Write a memo"
        maxLength={80}
        value={memo}
        data-testid="screenshot-preview-memo-input"
        onChange={(event) => setMemo(event.target.value)}
      />
      <div className="screenshot-preview__actions">
        {file && canSharePicture(file) && (
          <button
            type="button"
            className="screenshot-preview__button screenshot-preview__button--primary"
            data-testid="screenshot-preview-share-button"
            onClick={() => void sharePicture(file)}
          >
            <IconShare aria-hidden />
            Share
          </button>
        )}
        <button type="button" className="screenshot-preview__button" data-testid="screenshot-preview-download-button" disabled={!file} onClick={() => file && downloadPicture(file)}>
          <IconDownload aria-hidden />
          Download
        </button>
        <button type="button" className="screenshot-preview__button" data-testid="screenshot-preview-close-button" onClick={() => void close()}>
          <IconX aria-hidden />
          Close
        </button>
      </div>
    </dialog>
  )
}
