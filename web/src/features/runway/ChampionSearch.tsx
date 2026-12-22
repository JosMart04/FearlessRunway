import { useId, useState, type KeyboardEvent, type Ref } from 'react'
import './ChampionSearch.css'

interface Champion {
  id: string
  name: string
}

interface Props {
  champions: Champion[]
  /** Why a champion cannot be used in this game, or null. */
  unavailable: (championId: string) => string | null
  onChoose: (championId: string) => void
  placeholder: string
  ref: Ref<HTMLInputElement>
  label?: string
  /** At the top of a panel: the results open downwards, and Escape first clears what was typed. */
  inPanel?: boolean
  /** What is searched, and what of its name counts when writing it. */
  kind?: 'champion' | 'player'
  plain?: (text: string) => string
}

const LIMIT = 7
const letters = (text: string) => text.toLowerCase().replaceAll(/[^a-z]/g, '')

function matches(champions: Champion[], query: string, plain: (text: string) => string): Champion[] {
  const text = plain(query)
  if (!text) return []
  const found = champions.filter(({ name }) => plain(name).includes(text))
  const starts = (champion: Champion) => (plain(champion.name).startsWith(text) ? 0 : 1)
  return found.toSorted((a, b) => starts(a) - starts(b)).slice(0, LIMIT)
}

export function ChampionSearch(props: Props) {
  const { champions, unavailable, onChoose, placeholder, ref } = props
  const { label = 'Search champion', inPanel = false, kind = 'champion', plain = letters } = props
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const list = useId()
  const results = matches(champions, query, plain)
  const current = Math.min(active, results.length - 1)

  const choose = (champion: Champion) => {
    setQuery('')
    onChoose(champion.id)
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      if (inPanel && query !== '') event.stopPropagation()
      setQuery('')
    } else if (event.key === 'Enter' && results[current]) {
      event.preventDefault()
      choose(results[current])
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      setActive((current + step + results.length) % Math.max(results.length, 1))
    }
  }

  return (
    <div className={`search ${inPanel ? 'search--panel' : ''}`}>
      <input
        ref={ref}
        type="text"
        role="combobox"
        aria-label={label}
        aria-expanded={query !== ''}
        aria-controls={list}
        aria-activedescendant={results[current] ? `${list}-${current}` : undefined}
        aria-autocomplete="list"
        autoComplete="off"
        spellCheck={false}
        placeholder={placeholder}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value)
          setActive(0)
        }}
        onKeyDown={onKeyDown}
        onBlur={() => setQuery('')}
      />
      {!inPanel && (
        <kbd className="search__key" aria-hidden="true">
          /
        </kbd>
      )}
      <div id={list} role="listbox" aria-label={kind === 'player' ? 'Players' : 'Champions'} className="search__results" hidden={!query}>
        {results.map((champion, index) => (
          <div
            key={champion.id}
            id={`${list}-${index}`}
            role="option"
            tabIndex={-1}
            aria-selected={index === current}
            className="search__result"
            // Before the blur of the input, which closes the list.
            onPointerDown={(event) => {
              event.preventDefault()
              choose(champion)
            }}
          >
            {champion.name}
            <span>{unavailable(champion.id)}</span>
          </div>
        ))}
        {query && results.length === 0 && (
          <p className="search__empty">No {kind} matches "{query}".</p>
        )}
      </div>
    </div>
  )
}
