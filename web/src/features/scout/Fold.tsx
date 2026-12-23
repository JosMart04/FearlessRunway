import { useId, useState, type ReactNode } from 'react'

interface Props {
  title: string
  detail: string
  /** What the row does when it is closed. */
  action: string
  children: () => ReactNode
  id?: string
  startsOpen?: boolean
}

/** A part of the report in one line, with its main message. What is inside only exists once it opens. */
export function Fold({ title, detail, action, children, id, startsOpen = false }: Props) {
  const name = useId()
  const [open, setOpen] = useState(startsOpen)
  const [opened, setOpened] = useState(startsOpen)
  return (
    <details
      id={id}
      className="fold"
      open={open}
      onToggle={(event) => {
        setOpen(event.currentTarget.open)
        if (event.currentTarget.open) setOpened(true)
      }}
    >
      <summary>
        <h2 id={name} className="fold__title">{title}</h2>
        <span className="fold__detail">{detail}</span>
        <span className="fold__action" aria-hidden="true">
          {open ? 'Close' : action}
        </span>
      </summary>
      {opened && (
        <section className="fold__body" aria-labelledby={name}>
          {children()}
        </section>
      )}
    </details>
  )
}
