import { useState, type ReactNode } from 'react'

interface Props {
  title: string
  detail: string
  /** What the row does when it is closed. */
  action: string
  children: () => ReactNode
}

/** A part that says its main message closed. What is inside only exists once it opens. */
export function Fold({ title, detail, action, children }: Props) {
  const [opened, setOpened] = useState(false)
  return (
    <details className="part fold" onToggle={(event) => event.currentTarget.open && setOpened(true)}>
      <summary>
        <h2 className="fold__title">{title}</h2>
        <span className="fold__detail">{detail}</span>
        <span className="fold__action" aria-hidden="true">
          {action}
        </span>
      </summary>
      {opened && <div className="fold__body">{children()}</div>}
    </details>
  )
}
