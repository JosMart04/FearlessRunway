import type { Edit } from '../../engine/crew.ts'
import type { Light } from '../../engine/types.ts'

interface Props {
  light: Light
  removed?: boolean
  name: string
  onEdit: (championId: string, edit: Edit) => void
}

/** What the coach can do with one champion of a pool. The same in Runway and in Lineups. */
export function PoolActions({ light, removed, name, onEdit }: Props) {
  const { championId, marked, added } = light
  if (removed) {
    return (
      <span className="pool__actions">
        <button
          type="button"
          className="pool__action"
          aria-label={`Restore ${name}`}
          onClick={() => onEdit(championId, 'add')}
        >
          Restore
        </button>
      </span>
    )
  }
  return (
    <span className="pool__actions">
      <button
        type="button"
        className="pool__action"
        aria-pressed={marked === true}
        aria-label={`Highlight ${name}`}
        title="A small diamond next to it, to find it at a glance. It changes no number."
        onClick={() => onEdit(championId, marked ? 'unmark' : 'mark')}
      >
        <svg viewBox="0 0 12 12" aria-hidden="true">
          <path d="M6 .8 11.2 6 6 11.2.8 6Z" />
        </svg>
        {marked ? 'Highlighted' : 'Highlight'}
      </button>
      <button
        type="button"
        className="pool__action"
        aria-label={`Remove ${name}`}
        title={added ? 'Take it off your list' : 'Take it out of the count. Its games stay.'}
        onClick={() => onEdit(championId, 'remove')}
      >
        ×
      </button>
    </span>
  )
}
