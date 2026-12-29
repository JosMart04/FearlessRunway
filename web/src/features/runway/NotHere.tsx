import { useContext } from 'react'
import type { Coverage } from '../../data/planner.ts'
import { missingShort } from '../../ui/coverage.ts'
import { HelpContext } from '../../ui/help.ts'

/**
 * What the data does not have, next to the number that it can make shorter. The whole list takes two lines more over
 * the runways than there is room for: it is in the panel of each player, and one press away in Help.
 */
export function NotHere({ coverage }: { coverage: Coverage }) {
  const help = useContext(HelpContext)
  const absent = missingShort(coverage)
  if (!absent) return null
  return (
    <span className="headline__missing">
      Not in this data: {absent.first}
      {absent.more > 0 && (
        <>
          {' and '}
          <button type="button" className="link" onClick={help?.open}>
            {absent.more} more
          </button>
        </>
      )}
      .
    </span>
  )
}
