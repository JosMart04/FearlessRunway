import { useRef, useState } from 'react'
import { playersById, type Players } from '../../data/players.ts'
import type { Planner } from '../../data/planner.ts'
import { REFUSED } from '../pool/copy.ts'
import type { Session } from '../runway/useSession.ts'
import { CopyLink } from './CopyLink.tsx'
import { check, type Incoming } from './incoming.ts'
import { OpenWork } from './OpenWork.tsx'
import { saveFile } from './save-file.ts'
import { isOriginal, MAX_LENGTH, write } from './saved.ts'

type State =
  | { kind: 'idle' }
  | { kind: 'refused'; reason: string }
  | { kind: 'ready'; incoming: Incoming; players: Players }

/** Takes the work of the coach to another browser, in a file or in a link. What comes in is checked before it touches anything. */
export function WorkFile({ session, planner }: { session: Session; planner: Planner }) {
  const [state, setState] = useState<State>({ kind: 'idle' })
  const input = useRef<HTMLInputElement>(null)
  const { history, players } = session
  const mine = history.present
  const { data } = players

  const open = async (file: File) => {
    const refuse = (reason: string) => setState({ kind: 'refused', reason })
    if (!data) return refuse('The players have not loaded, so its lineups cannot be checked. Try again in a moment.')
    // Before reading it: a huge file never gets into memory.
    if (file.size > MAX_LENGTH) return refuse(REFUSED.size)
    const text = await file.text().catch(() => null)
    if (text === null) return refuse('The browser could not read it.')
    const incoming = check(text, { planner, players: playersById(data) })
    if ('problem' in incoming) return refuse(REFUSED[incoming.problem])
    setState({ kind: 'ready', incoming, players: data })
  }

  return (
    <div>
      <h3>Take it with you</h3>
      <p>
        Your notes, lineups and series, in a file or in a link, to open in another browser. No match data goes in
        them.
      </p>
      <div className="kept__buttons">
        <button type="button" className="button" onClick={() => input.current!.click()}>
          Open a file
        </button>
        <button
          type="button"
          className="button"
          disabled={isOriginal(mine, planner)}
          onClick={() => saveFile(write({ plan: mine, game: session.game }, planner))}
        >
          Save a file
        </button>
        <CopyLink {...{ session, planner }} hasFile />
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
        <OpenWork
          {...{ session, planner }}
          incoming={state.incoming}
          players={state.players}
          from="file"
          onClose={() => setState({ kind: 'idle' })}
        />
      )}
    </div>
  )
}
