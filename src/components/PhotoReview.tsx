import { IconCheck, IconCopy, IconDownload, IconShare, IconX } from '@tabler/icons-react'
import { useEffect, useRef, useState } from 'react'
import { sinkAway } from '../lib/motion'
import { canCopyPicture, canSharePicture, copyPicture, downloadPicture, mountPicture, sharePicture, type Mount } from '../lib/picture'
import { PhotoChips } from './PhotoChips'
import { ToolButton } from './ToolButton'
import './PhotoReview.css'

const MOUNTS: { id: Mount; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'border', label: 'White' },
  { id: 'card', label: 'Card with caption' },
]

type PhotoReviewProps = {
  picture: HTMLCanvasElement
  onClose: () => void
}

/** The picture just taken, to put a border round and to share, copy or download. */
export function PhotoReview({ picture, onClose }: PhotoReviewProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const closing = useRef(false)
  const image = useRef<HTMLImageElement>(null)
  const [mount, setMount] = useState<Mount>('none')
  const [caption, setCaption] = useState('')
  /** The picture as it will be shared. Made at every change, so it is ready the moment it is asked for. */
  const [file, setFile] = useState<File | null>(null)
  /** Whether there is something to see yet. */
  const [shown, setShown] = useState(false)
  const [copied, setCopied] = useState<'yes' | 'no' | null>(null)

  useEffect(() => {
    dialog.current?.showModal()
    // Or it would start on the button that closes it.
    dialog.current?.focus()
  }, [])

  useEffect(() => {
    let stale = false
    void mountPicture(picture, mount, caption).then((made) => {
      if (stale) return
      setFile(made)
      setCopied(null)
    })
    return () => {
      stale = true
    }
  }, [picture, mount, caption])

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
    onClose()
  }

  return (
    <dialog
      ref={dialog}
      className="photo-review"
      tabIndex={-1}
      aria-labelledby="photo-review-title"
      data-testid="photo-review-dialog"
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        // Goes back to the camera, and not out of it.
        event.preventDefault()
        event.stopPropagation()
        void close()
      }}
    >
      <header className="photo-review__header">
        <h2 id="photo-review-title" className="photo-review__title">
          Your picture
        </h2>
        <span className="photo-review__size">
          {picture.width} × {picture.height}
        </span>
        <ToolButton label="Back to the camera" icon={IconX} data-testid="photo-review-close-button" onClick={() => void close()} />
      </header>
      <div className="photo-review__table">
        <img
          ref={image}
          className={shown ? 'photo-review__image photo-review__image--developed' : 'photo-review__image'}
          alt="The view of the campus just taken"
          data-testid="photo-review-image"
          onLoad={() => setShown(true)}
        />
      </div>
      <PhotoChips label="Border" options={MOUNTS} activeId={mount} onPick={setMount} testId="photo-review-border" />
      {mount === 'card' && (
        <input
          type="text"
          className="photo-review__caption"
          aria-label="Caption under the picture"
          placeholder="Write a caption"
          maxLength={80}
          value={caption}
          data-testid="photo-review-caption-input"
          onChange={(event) => setCaption(event.target.value)}
        />
      )}
      <div className="photo-review__actions">
        <button
          type="button"
          className="photo-review__button photo-review__button--primary"
          data-testid="photo-review-download-button"
          disabled={!file}
          onClick={() => file && downloadPicture(file)}
        >
          <IconDownload className="photo-review__icon" stroke={1.75} aria-hidden="true" />
          Download
        </button>
        {file && canSharePicture(file) && (
          <button type="button" className="photo-review__button" data-testid="photo-review-share-button" onClick={() => void sharePicture(file)}>
            <IconShare className="photo-review__icon" stroke={1.75} aria-hidden="true" />
            Share
          </button>
        )}
        {canCopyPicture() && (
          <button
            type="button"
            className="photo-review__button"
            data-testid="photo-review-copy-button"
            disabled={!file}
            onClick={() => file && void copyPicture(file).then((done) => setCopied(done ? 'yes' : 'no'))}
          >
            {copied === 'yes' ? (
              <IconCheck className="photo-review__icon" stroke={1.75} aria-hidden="true" />
            ) : (
              <IconCopy className="photo-review__icon" stroke={1.75} aria-hidden="true" />
            )}
            {copied === 'yes' ? 'Copied' : 'Copy'}
          </button>
        )}
      </div>
      {copied === 'no' && (
        <p className="photo-review__problem" role="alert" data-testid="photo-review-error-message">
          This browser does not let the page copy pictures. Download it instead.
        </p>
      )}
    </dialog>
  )
}
