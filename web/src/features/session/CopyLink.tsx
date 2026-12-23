import { useEffect, useRef, useState } from 'react'
import type { Planner } from '../../data/planner.ts'
import { number } from '../../ui/format.ts'
import { addressOf } from '../../ui/screens.ts'
import type { Session } from '../runway/useSession.ts'
import { LONG_LINK, toLink } from './link.ts'
import { isOriginal, write } from './saved.ts'
import './CopyLink.css'

type Made = Awaited<ReturnType<typeof toLink>>
type Said = { text: string } & ({ kind: 'copied' | 'by-hand'; address: string } | { kind: 'too-long' | 'not-made' })

/**
 * Asked for in the click itself, before the link is ready: that is when browsers let a page copy. False when
 * the browser cannot, or does not want to.
 */
function intoClipboard(link: Promise<Made>): Promise<boolean> {
  if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) return Promise.resolve(false)
  const text = link.then((made) => {
    if ('problem' in made) throw new Error(made.problem)
    return new Blob([made.address], { type: 'text/plain' })
  })
  // Said below, and not as an error of the page.
  text.catch(() => {})
  try {
    return navigator.clipboard.write([new ClipboardItem({ 'text/plain': text })]).then(
      () => true,
      () => false,
    )
  } catch {
    return Promise.resolve(false)
  }
}

interface Props {
  session: Session
  planner: Planner
  /** The button that saves a file is next to this one. */
  hasFile?: boolean
}

/** A link with the whole plan inside, to send to the staff. It belongs in a row of buttons. */
export function CopyLink({ session, planner, hasFile = false }: Props) {
  const plan = session.history.present
  const text = write({ plan, game: session.game }, planner)
  const [last, setLast] = useState<Said | null>(null)
  const byHand = useRef<HTMLTextAreaElement>(null)
  // The link has the plan of that moment: after a change it is not true that it is copied.
  const said = last?.text === text ? last : null
  useEffect(() => {
    if (said?.kind === 'by-hand') byHand.current!.select()
  }, [said])

  const copy = async () => {
    const link = toLink(text, planner, window.location.origin + window.location.pathname)
    const copied = intoClipboard(link)
    const made = await link.catch((error: unknown) => {
      console.error(error)
      return { problem: 'unsupported' as const }
    })
    if ('problem' in made) return setLast({ text, kind: made.problem === 'size' ? 'too-long' : 'not-made' })
    setLast({ text, kind: (await copied) ? 'copied' : 'by-hand', address: made.address })
  }

  const nothing = isOriginal(plan, planner)
  const file = hasFile ? (
    'Save a file and send it instead.'
  ) : (
    <>
      Save a file in <a href={addressOf('crew')}>Lineups</a> and send it instead.
    </>
  )
  return (
    <>
      <button type="button" className="button" disabled={nothing} onClick={() => void copy()}>
        Copy link
      </button>
      <p className="copylink__about">
        {nothing
          ? 'There is nothing of yours to send in a link yet.'
          : 'The link carries the whole plan, staff notes included. Anyone who has it can read it.'}
      </p>
      <p className="copylink__said" role="status">
        {said?.kind === 'copied' && 'Copied. It has the plan as it is now.'}
        {said?.kind === 'by-hand' && 'The browser did not let the app copy. The link is selected below: copy it from there.'}
        {said?.kind === 'too-long' && <>This plan is too long for a link. {file}</>}
        {said?.kind === 'not-made' && <>This browser cannot make the link. {file}</>}
        {said && 'address' in said && said.address.length > LONG_LINK && (
          <>
            {' '}
            It has {number(said.address.length)} characters, and some chats cut links this long. If it does not open:{' '}
            {file}
          </>
        )}
      </p>
      {said?.kind === 'by-hand' && (
        <textarea
          ref={byHand}
          className="copylink__by-hand"
          aria-label="The link with the plan"
          readOnly
          rows={4}
          value={said.address}
        />
      )}
    </>
  )
}
