import { useEffect, useRef, type ReactNode } from 'react'
import './Confirm.css'

interface Props {
  title: string
  children: ReactNode
  /** What the main button does, in words: never only "OK". */
  action: string
  cancel: string
  /** The keyboard starts on the no, so that Enter alone takes nothing away. */
  startsOnCancel?: boolean
  onConfirm: () => void
  onClose: () => void
}

/** Asks before something that takes work away or moves somebody else. Escape is a no. */
export function Confirm({ title, children, action, cancel, startsOnCancel = false, onConfirm, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const no = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const element = dialog.current!
    if (!element.open) element.showModal()
    if (startsOnCancel) no.current!.focus()
  }, [startsOnCancel])
  return (
    <dialog ref={dialog} className="confirm" aria-labelledby="confirm-title" onClose={onClose}>
      <h2 id="confirm-title">{title}</h2>
      {children}
      <div className="confirm__actions">
        <button
          type="button"
          className="button button--main"
          onClick={() => {
            onConfirm()
            dialog.current!.close()
          }}
        >
          {action}
        </button>
        <button ref={no} type="button" className="button" onClick={() => dialog.current!.close()}>
          {cancel}
        </button>
      </div>
    </dialog>
  )
}
