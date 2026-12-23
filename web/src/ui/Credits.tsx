import { useContext } from 'react'
import { HelpContext } from './help.ts'
import './Credits.css'

export function Credits() {
  const help = useContext(HelpContext)
  return (
    <footer className="credits">
      <p>
        Match data provided by GRID.
        {help && (
          <>
            <br />
            {help.data}{' '}
            <button type="button" className="link" onClick={help.open}>
              what it covers
            </button>
          </>
        )}
      </p>
      <p>
        FearlessRunway isn't endorsed by Riot Games and doesn't reflect the views or opinions of
        Riot Games or anyone officially involved in producing or managing Riot Games properties.
        Riot Games, and all associated properties are trademarks or registered trademarks of Riot
        Games, Inc.
      </p>
    </footer>
  )
}
