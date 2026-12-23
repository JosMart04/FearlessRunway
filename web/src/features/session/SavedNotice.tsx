import type { Planner } from '../../data/planner.ts'
import { problemsCopy } from '../pool/copy.ts'
import { wasErased } from '../runway/plan.ts'
import type { Session } from '../runway/useSession.ts'
import { BackToOriginal } from './BackToOriginal.tsx'
import { isOriginal } from './saved.ts'

/** What the browser kept, could not keep or could not read. Silent when there is nothing to say. */
export function SavedNotice({ session, planner }: { session: Session; planner: Planner }) {
  const { saving, history, dispatch, players, justOpened, notOpened } = session
  const before = history.past.at(-1)
  const problem = problemsCopy(saving.problems)
  const close = (
    <button type="button" className="link" onClick={saving.dismiss}>
      Close
    </button>
  )
  return (
    <>
      {wasErased(history) && (
        <p className="notice" role="status">
          <strong>This is the original data.</strong> Nothing of yours is left in this browser.{' '}
          <button type="button" className="link" onClick={() => dispatch({ type: 'undo' })}>
            Undo
          </button>
        </p>
      )}
      {notOpened && (
        <p className="notice notice--warning" role="status">
          <strong>The shared plan was not opened.</strong> {notOpened.reason}{' '}
          {notOpened.retry ? (
            <button type="button" className="link" onClick={notOpened.retry}>
              Try again
            </button>
          ) : (
            <button type="button" className="link" onClick={() => session.setNotOpened(null)}>
              Close
            </button>
          )}
        </p>
      )}
      {justOpened === 'link' && (
        <p className="notice" role="status">
          <strong>The shared plan is open.</strong> It is a copy: what you change here stays here.
          {before && !isOriginal(before, planner) && (
            <>
              {' '}
              <button type="button" className="link" onClick={() => dispatch({ type: 'undo' })}>
                Undo
              </button>{' '}
              brings back what you had.
            </>
          )}
        </p>
      )}
      {justOpened === 'file' && (
        <p className="notice" role="status">
          <strong>Your file is open.</strong>{' '}
          <button type="button" className="link" onClick={() => dispatch({ type: 'undo' })}>
            Undo
          </button>{' '}
          brings back what you had.
        </p>
      )}
      {problem && (
        <p className="notice notice--warning" role="status">
          <strong>{problem.title}</strong> {problem.detail} {close}
        </p>
      )}
      {saving.restored && !problem && !justOpened && !wasErased(history) && (
        <p className="notice" role="status">
          <strong>Your work from last time is back.</strong>{' '}
          <BackToOriginal {...{ session, planner }} /> or {close}
        </p>
      )}
      {players.failed && Object.keys(history.present.crew.seats).length > 0 && (
        <p className="notice notice--warning" role="status">
          <strong>Your lineup changes could not be loaded.</strong> These are the projected lineups.{' '}
          <button type="button" className="link" onClick={players.load}>
            Try again
          </button>
        </p>
      )}
      {saving.state === 'blocked' && (
        <p className="notice notice--warning" role="status">
          <strong>This browser does not let the app save.</strong> What you change lasts until you close
          the page.
        </p>
      )}
      {saving.state === 'other-tab' && (
        <p className="notice notice--warning" role="status">
          <strong>Another tab changed your data.</strong> This one stopped saving, not to erase it.{' '}
          <button type="button" className="link" onClick={() => window.location.reload()}>
            Use the other one
          </button>
        </p>
      )}
    </>
  )
}
