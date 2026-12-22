import { useMemo, useRef, useState } from 'react'
import { playersById } from '../../data/players.ts'
import type { Planner } from '../../data/planner.ts'
import { personOf, seatsNow } from '../../engine/crew.ts'
import type { Role } from '../../engine/types.ts'
import { ROLE_NAMES } from '../../ui/format.ts'
import { Confirm } from '../../ui/Confirm.tsx'
import { REFUSED, workCopy } from '../pool/copy.ts'
import type { Session } from '../runway/useSession.ts'
import { matchupOf } from './BackToOriginal.tsx'
import { isOriginal, MAX_LENGTH, read, write, type Double, type Work } from './saved.ts'

type State =
  | { kind: 'idle' }
  | { kind: 'refused'; reason: string }
  | { kind: 'ready'; work: Work; doubles: Double[] }

/** Takes the work of the coach to another browser. What comes in is checked before it touches anything. */
export function WorkFile({ session, planner }: { session: Session; planner: Planner }) {
  const [state, setState] = useState<State>({ kind: 'idle' })
  const input = useRef<HTMLInputElement>(null)
  const { history, players } = session
  const mine = history.present
  const { data } = players
  const nameOf = useMemo(() => {
    const names = new Map(data?.players.map(({ id, name }) => [id, name]))
    for (const { name: team, starters } of planner.teams) {
      for (const starter of starters) names.set(personOf(team, starter), starter.player ?? 'the open spot')
    }
    return (person: string) => names.get(person)!
  }, [data, planner])

  const save = () => {
    const file = new Blob([write({ plan: mine, game: session.game }, planner)], { type: 'application/json' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(file)
    link.download = `fearlessrunway-${new Date().toLocaleDateString('en-CA')}.json`
    link.click()
    // Some browsers have not started reading it yet.
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }

  const open = async (file: File) => {
    const refuse = (reason: string) => setState({ kind: 'refused', reason })
    if (!data) return refuse('The players have not loaded, so its lineups cannot be checked. Try again in a moment.')
    // Before reading it: a huge file never gets into memory.
    if (file.size > MAX_LENGTH) return refuse(REFUSED.size)
    const text = await file.text().catch(() => null)
    if (text === null) return refuse('The browser could not read it.')
    const known = { planner, players: playersById(data) }
    const first = read(text, known)
    const [problem] = first.problems.filter((one) => one !== 'two-spots')
    if (problem) return refuse(REFUSED[problem as keyof typeof REFUSED])
    const { doubles } = first
    setState({ kind: 'ready', work: doubles.length > 0 ? read(text, known, { swap: true }) : first, doubles })
  }

  const spot = (seat: string) => {
    const cut = seat.lastIndexOf(':')
    return `${seat.slice(0, cut)} ${ROLE_NAMES[seat.slice(cut + 1) as Role]}`
  }
  const describe = ({ plan }: Work) =>
    workCopy(plan.crew, plan.series, matchupOf(plan, planner), plan) ?? 'nothing but the original data'
  const now = isOriginal(mine, planner)
    ? null
    : workCopy(mine.crew, mine.series, matchupOf(mine, planner), mine)

  return (
    <div>
      <h3>Take it with you</h3>
      <p>A file with your notes, lineups and series, to open in another browser. No match data goes in it.</p>
      <div className="kept__buttons">
        <button type="button" className="button" disabled={isOriginal(mine, planner)} onClick={save}>
          Save a file
        </button>
        <button type="button" className="button" onClick={() => input.current!.click()}>
          Open a file
        </button>
      </div>
      <input
        ref={input}
        type="file"
        accept=".json,application/json"
        aria-label="File to open"
        hidden
        onChange={(event) => {
          const [file] = event.target.files ?? []
          // The same file can be chosen again after a change.
          if (file) void open(file).finally(() => (input.current!.value = ''))
        }}
      />
      <p className="kept__said" role="status">
        {state.kind === 'refused' && (
          <>
            <strong>Nothing changed: the file was not opened.</strong> {state.reason}
          </>
        )}
      </p>
      {state.kind === 'ready' && (
        <Confirm
          title={state.doubles.length > 0 ? 'Somebody is in two spots in this file.' : 'Open this file?'}
          action={state.doubles.length > 0 ? 'Swap them and open it' : now ? 'Replace mine with it' : 'Open it'}
          cancel="Cancel"
          onClose={() => setState({ kind: 'idle' })}
          onConfirm={() => {
            session.open(state.work)
            window.scrollTo(0, 0)
          }}
        >
          {state.doubles.map(({ person, spots }) => {
            const settled = seatsNow(planner.teams, state.work.plan.crew.seats)
            return (
              <p key={person}>
                <strong>{nameOf(person)}</strong> is in {spots.map(spot).join(' and ')}. Nobody can be in two
                spots. If you go on:{' '}
                {spots.map((seat) => `${nameOf(settled.get(seat)!)} plays ${spot(seat)}`).join(', and ')}.
              </p>
            )
          })}
          <p>It has {describe(state.work)}.</p>
          {now && (
            <p>
              <strong>It replaces what you have now: {now}.</strong> Undo brings it back.
            </p>
          )}
        </Confirm>
      )}
    </div>
  )
}
