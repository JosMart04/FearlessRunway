import { useEffect, useRef, type ReactNode } from 'react'
import './Confirm.css'

interface Props {
  title: string
  children: ReactNode
  /** What the main button does, in words: never only "OK". */
  action: string
  cancel: string
  onConfirm: () => void
  onClose: () => void
}

/** Asks before something that takes work away or moves somebody else. Escape is a no. */
export function Confirm({ title, children, action, cancel, onConfirm, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current!
    if (!element.open) element.showModal()
  }, [])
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
        <button type="button" className="button" onClick={() => dialog.current!.close()}>
          {cancel}
        </button>
      </div>
    </dialog>
  )
}
