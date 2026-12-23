interface Props {
  /** How many steps there are to take back, and to do again. */
  past: number
  future: number
  onStep: (type: 'undo' | 'redo') => void
}

const STEPS = [
  { type: 'undo', name: 'Undo', keys: 'Ctrl+Z', arrow: 'M7 4 3 8l4 4M3.5 8H12a4.5 4.5 0 0 1 0 9H8' },
  { type: 'redo', name: 'Redo', keys: 'Ctrl+Y', arrow: 'm13 4 4 4-4 4M16.5 8H8a4.5 4.5 0 0 0 0 9h4' },
] as const

/** Undo and redo, the same on every screen that changes something. */
export function Steps({ past, future, onStep }: Props) {
  const left = { undo: past, redo: future }
  return STEPS.map(({ type, name, keys, arrow }) => (
    <button
      key={type}
      type="button"
      className="button bar__step"
      title={`${name} (${keys})`}
      aria-label={name}
      disabled={left[type] === 0}
      onClick={({ currentTarget }) => {
        onStep(type)
        // With no more steps this button turns off, and the focus would go with it.
        requestAnimationFrame(() => {
          if (!currentTarget.disabled) return
          document.querySelector<HTMLElement>('.bar__step:not(:disabled)')?.focus({ preventScroll: true })
        })
      }}
    >
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <path d={arrow} />
      </svg>
      <span>{name}</span>
    </button>
  ))
}
