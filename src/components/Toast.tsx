import './Toast.css'

/** Short message that something was done. `id` changes for every message, so the same words can come twice. */
export type ToastMessage = { id: number; text: string }

type ToastProps = { message: ToastMessage | null; onDone: () => void }

/** Rises, waits, and leaves by itself. */
export function Toast({ message, onDone }: ToastProps) {
  return (
    <div role="status" data-testid="toast-message">
      {message && (
        <p
          key={message.id}
          className="toast"
          onAnimationEnd={(event) => {
            if (event.animationName === 'toast-close') onDone()
          }}
        >
          {message.text}
        </p>
      )}
    </div>
  )
}
