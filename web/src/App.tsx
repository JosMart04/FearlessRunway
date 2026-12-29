import { domAnimation, LazyMotion, MotionConfig } from 'motion/react'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { DamagedDataError, loadDataset, type Dataset } from './data/load.ts'
import { exampleSeries } from './engine/example.ts'
import { roleToSee } from './engine/headline.ts'
import { seriesToLoad } from './engine/real-opponent.ts'
import type { Role } from './engine/types.ts'
import { CrewPage } from './features/crew/CrewPage.tsx'
import { RunwayScreen } from './features/runway/RunwayScreen.tsx'
import { isBlankSeries } from './features/runway/one-role-copy.ts'
import { lineupsOf } from './features/runway/plan.ts'
import { useSession } from './features/runway/useSession.ts'
import { FlightPlanPage } from './features/flightplan/FlightPlanPage.tsx'
import { FIRST_PLACE } from './features/replay/place.ts'
import { ReplayPage } from './features/replay/ReplayPage.tsx'
import { ScoutPage } from './features/scout/ScoutPage.tsx'
import { OpenWork } from './features/session/OpenWork.tsx'
import { markSeen, openSaved, type Opened } from './features/session/store.ts'
import { useSharedPlan } from './features/session/useSharedPlan.ts'
import { useReport } from './features/scout/useReport.ts'
import { useReplays } from './features/session/useReplays.ts'
import { isPictured } from './features/welcome/pictured.ts'
import { Welcome } from './features/welcome/Welcome.tsx'
import { arrive, arriveIfLost } from './ui/arrival.ts'
import { coverageLine } from './ui/coverage.ts'
import { Help } from './ui/Help.tsx'
import { HelpContext } from './ui/help.ts'
import { roleIn } from './ui/screens.ts'
import { openScreen, showRole, titleOf, useScreen, type Screen } from './ui/useScreen.ts'
import './App.css'

type State =
  | { kind: 'loading' }
  /** Damaged: it is here, and it cannot be read. Otherwise it never arrived. */
  | { kind: 'failed'; isDamaged: boolean }
  | { kind: 'ready'; dataset: Dataset; opened: Opened }

export function App() {
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let current = true
    loadDataset()
      .then(async (dataset) => ({ kind: 'ready' as const, dataset, opened: await openSaved(dataset) }))
      .then(
        (ready) => current && setState(ready),
        (error: unknown) => {
          console.error(error)
          if (current) setState({ kind: 'failed', isDamaged: error instanceof DamagedDataError })
        },
      )
    return () => {
      current = false
    }
  }, [attempt])

  if (state.kind === 'ready') {
    return (
      <LazyMotion features={domAnimation} strict>
        <MotionConfig reducedMotion="user">
          <Screens dataset={state.dataset} opened={state.opened} />
        </MotionConfig>
      </LazyMotion>
    )
  }
  if (state.kind === 'loading') {
    return (
      <p className="message" role="status">
        Turning the lights on…
      </p>
    )
  }
  return (
    <div className="message" role="alert">
      {state.isDamaged ? (
        <>
          <h1>The match data could not be read.</h1>
          <p>
            The file is damaged or incomplete. Try again. In a copy of your own, build it again with{' '}
            <code>uv run python -m ingest.export</code> and restart the app.
          </p>
        </>
      ) : (
        <>
          <h1>The match data did not arrive.</h1>
          <p>Check the connection and try again. Your work is saved in this browser.</p>
        </>
      )}
      <button
        type="button"
        className="button"
        onClick={() => {
          setState({ kind: 'loading' })
          setAttempt(attempt + 1)
        }}
      >
        Try again
      </button>
    </div>
  )
}

/** The series belongs to no screen, so going from one to another never touches it. */
function Screens({ dataset, opened }: { dataset: Dataset; opened: Opened }) {
  const session = useSession(dataset, opened)
  const report = useReport(dataset)
  const replays = useReplays(dataset)
  const [place, setPlace] = useState(FIRST_PLACE)
  const screen = useScreen()
  const [helping, setHelping] = useState<'start' | 'test' | null>(null)
  /** By itself, only for who arrives by the front door: an address of a screen goes straight to it. */
  const [welcoming, setWelcoming] = useState(() => opened.isNew && window.location.hash === '')
  /** The role whose five games the welcome opened for the example, until Runway loads it. */
  const [exampleIn, setExampleIn] = useState<Role | null>(null)
  const leaveWelcome = () => {
    markSeen(dataset)
    setWelcoming(false)
  }
  const { shared, close } = useSharedPlan(
    dataset,
    session,
    // What somebody pastes a link for goes first. Nobody closed the welcome, so it is not marked as seen.
    useCallback(() => {
      setWelcoming(false)
      setHelping(null)
    }, []),
  )
  const { planner } = dataset
  const { us, them } = session.history.present.teams
  const help = useMemo(
    () => ({
      open: () => setHelping('start'),
      openTest: () => setHelping('test'),
      data: coverageLine(planner.coverage),
    }),
    [planner],
  )

  const toRunway = () => {
    leaveWelcome()
    // Also from the five games of one role, which are inside Runway: the plan starts on the ten runways.
    if (screen !== 'runway' || roleIn(window.location.hash)) openScreen('runway')
    requestAnimationFrame(arriveIfLost)
  }
  const lineups = lineupsOf(session.teams, session.history.present)
  const real = replays.kind === 'ready' ? seriesToLoad(replays.series, { us, them }, lineups) : null
  /** Our team can be put in the series of the picture. Once its file is here, also with the lineups of the coach. */
  const hasPicture =
    !dataset.invented &&
    isPictured(planner.teams[us]!.name, planner.teams[them]!.name) &&
    (replays.kind !== 'ready' || real !== null)
  /** Straight to the five games of the role that the series is about. Runway loads it there, once they have been seen. */
  const toExample = () => {
    const { role } = roleToSee(exampleSeries(lineups, session.history.present.series.format, real), lineups)
    const open = roleIn(window.location.hash)
    leaveWelcome()
    if (open !== role) showRole(role, open !== null)
    setExampleIn(role)
    requestAnimationFrame(arriveIfLost)
  }

  const shown = useRef(screen)
  useEffect(() => {
    document.title = screen === 'runway' ? 'FearlessRunway' : `${titleOf(screen)} | FearlessRunway`
    if (shown.current === screen) return
    shown.current = screen
    window.scrollTo(0, 0)
    arrive()
  }, [screen])

  const screens: Record<Screen, () => ReactNode> = {
    scout: () => <ScoutPage {...{ dataset, session, report, replays }} />,
    crew: () => <CrewPage dataset={dataset} session={session} />,
    'flight-plan': () => <FlightPlanPage {...{ dataset, session, replays }} />,
    replay: () => <ReplayPage {...{ dataset, place, setPlace }} plan={session.history.present.teams} />,
    runway: () => <RunwayScreen {...{ dataset, session, replays, exampleIn }} onExample={() => setExampleIn(null)} />,
  }
  return (
    <HelpContext value={help}>
      {shared.kind === 'reading' && shared.isFirst ? (
        <p className="message" role="status">
          Opening the shared plan…
        </p>
      ) : (
        screens[screen]()
      )}
      {shared.kind === 'asking' && (
        <OpenWork
          {...{ session, planner }}
          incoming={shared.incoming}
          players={shared.players}
          saved={shared.saved}
          from="link"
          onClose={close}
        />
      )}
      {helping && (
        <Help
          planner={planner}
          onTest={helping === 'test'}
          onClose={() => setHelping(null)}
          onWelcome={() => setWelcoming(true)}
        />
      )}
      {welcoming && (
        <Welcome
          dataset={dataset}
          matchup={[planner.teams[us]!.name, planner.teams[them]!.name]}
          onClose={leaveWelcome}
          onSeries={() => {
            leaveWelcome()
            setPlace({ ...FIRST_PLACE, night: true })
            openScreen('replay')
          }}
          isBlank={isBlankSeries(session.history.present.series)}
          onPlan={toRunway}
          onExample={hasPicture ? toExample : undefined}
        />
      )}
    </HelpContext>
  )
}
