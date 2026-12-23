import { useEffect, useRef, type ReactNode } from 'react'
import './Menu.css'

/** What does not fit in the bar of a small laptop. Choosing something, Escape or leaving closes it. */
export function Menu({ name, children }: { name: string; children: ReactNode }) {
  const details = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    const menu = details.current!
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !menu.open) return
      // Only the menu: what is open under it stays.
      event.stopPropagation()
      menu.open = false
      menu.querySelector('summary')!.focus()
    }
    const onClick = ({ target }: MouseEvent) => {
      if ((target as Element).closest('.menu__list button')) menu.open = false
    }
    const onLeave = ({ relatedTarget }: FocusEvent) => {
      if (!menu.contains(relatedTarget as Node | null)) menu.open = false
    }
    menu.addEventListener('keydown', onKeyDown)
    menu.addEventListener('click', onClick)
    menu.addEventListener('focusout', onLeave)
    return () => {
      menu.removeEventListener('keydown', onKeyDown)
      menu.removeEventListener('click', onClick)
      menu.removeEventListener('focusout', onLeave)
    }
  }, [])
  return (
    <details ref={details} className="menu">
      <summary className="button">{name}</summary>
      <div className="menu__list">{children}</div>
    </details>
  )
}
