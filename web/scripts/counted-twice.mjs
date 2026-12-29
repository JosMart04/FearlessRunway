// The numbers of the example and of the welcome, counted twice: here by the app, from the files that are about to be
// published, and in SQL by a session that was given only the rule of docs/counted-twice.md and the source tables.
// It is a step of `npm run deploy:check`. By itself: `npm run count:check`, or with a folder of data after `--`.
// Whatever cannot be counted or compared is a problem, and stops the publication. It never passes in silence.
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ownGamesFrom } from '../src/data/load.ts'
import { editNotes, noteKey, rosterOf, UNCHANGED, withNotes } from '../src/engine/crew.ts'
import { exampleSeries } from '../src/engine/example.ts'
import { gamesOpen } from '../src/engine/one-role.ts'
import { seriesToLoad } from '../src/engine/real-opponent.ts'
import { runway, starterOf } from '../src/engine/runway.ts'
import { countOf } from '../src/engine/scout.ts'
import { unlitOf } from '../src/engine/unlit.ts'
import { lineupsOf } from '../src/features/runway/plan.ts'
import { firstDayOf } from '../src/features/runway/practice-copy.ts'
import { banOf } from '../src/features/scout/ban-warning.ts'
import { figuresOf } from '../src/features/welcome/figures.ts'

const web = fileURLToPath(new URL('..', import.meta.url))
const root = join(web, '..')
/** Written by `python -m ingest.twice`, which runs ingest/counted_twice.sql. */
const ROWS = join(root, 'derived', 'twice', 'sql.json')

/** Everything that the rule asks for. Without one of them on either side, not everything was counted. */
export const FIGURES = [
  'left', 'last_year', 'last_year_open', 'left_with', 'left_with_two',
  'night_left', 'night_said', 'comfort', 'comfort_series', 'ban_lyon', 'ban_league',
]
/** The names and IDs that the rule itself gives. */
const [US, THEM] = ['Cloud9', 'LYON']
const DAY = '2026-05-24'
const PAIRED = { player: '21565', champion: 'eaea6b00-a13f-3241-a356-04d7882fb128' }
const BANNED = '7889d995-c5bd-3d3a-a142-cbec510a328e'

/** The rows of the rule, as the app shows them: from its files, through its own engine. */
export async function appRows(folder) {
  const read = (name) => JSON.parse(readFileSync(join(folder, name), 'utf8'))
  const [planner, replays, scout] = ['planner.json', 'replay.json', 'scout.json'].map(read)
  const nameOf = (id) => planner.champions.find((champion) => champion.id === id)?.name ?? id
  const index = (name) => planner.teams.findIndex((team) => team.name === name)
  const teams = { us: index(US), them: index(THEM) }
  const lineupsWith = (crew) => lineupsOf(rosterOf(planner.teams, crew, null), { teams })
  const lineups = lineupsWith(UNCHANGED)

  // What "Load series" does, and what is then on the runways.
  const real = seriesToLoad(replays.series, teams, lineups)
  if (real?.day !== DAY) throw new Error(`the example of ${US} against ${THEM} is not the series of ${DAY}`)
  const series = exampleSeries(lineups, 'bo5', real)
  const games = series.games.map((_, game) => game)

  const rows = []
  const add = (figure, value, { starter = null, champion = null, game = 0, outOf = null, day = null } = {}) =>
    rows.push({
      figure,
      player_id: starter?.playerId ?? null,
      champion_id: champion,
      game,
      value,
      out_of: outOf,
      day,
      player: starter?.player ?? null,
      champion: champion && nameOf(champion),
    })

  const gamesOf = ownGamesFrom(planner, ['evidence.json', 'players-evidence.json', 'rest-evidence.json'].map((name) => async () => read(name)))
  for (const starter of lineups.us.starters.filter(({ playerId }) => playerId !== null)) {
    const { role, playerId } = starter
    for (const game of games) {
      const { picked, options } = runway(series, game, 'us', starter)
      if (picked !== null) add('left', options, { starter, champion: picked, game: game + 1 })
    }
    /** The number of the runway in each game, once the staff has said that the player still has some champions. */
    const optionsWith = (champions) => {
      const notes = champions.reduce((all, champion) => editNotes(all, false, champion, 'add'), [])
      const answered = starterOf(lineupsWith(withNotes(UNCHANGED, noteKey(playerId, role), notes)), 'us', role)
      return games.map((game) => runway(series, game, 'us', answered).options)
    }
    const unlit = unlitOf({ starter, games: (await gamesOf(playerId)).games, firstDay: firstDayOf(planner), nameOf })
    for (const { championId: champion, before, since } of unlit) {
      add('last_year', before.length, { starter, champion, outOf: since.length, day: before[0][0] })
      const open = gamesOpen(series, { side: 'us', role }, champion)
      games.forEach((game) => add('last_year_open', Number(open.includes(game)), { starter, champion, game: game + 1 }))
      optionsWith([champion]).forEach((value, game) => add('left_with', value, { starter, champion, game: game + 1 }))
      if (playerId !== PAIRED.player || champion === PAIRED.champion) continue
      optionsWith([PAIRED.champion, champion]).forEach((value, game) => add('left_with_two', value, { starter, champion, game: game + 1 }))
    }
  }

  // The welcome shows the first series of the file.
  const night = figuresOf(replays.series[0])
  if (night.day !== DAY) throw new Error(`the series of the welcome is not the one of ${DAY}`)
  night.games.forEach(({ left, said }, game) => {
    add('night_left', left, { game: game + 1 })
    if (said !== null) add('night_said', said, { game: game + 1 })
  })

  const { comfort, picks, series: played } = replays.fiveGames
  comfort.forEach((value, game) => add('comfort', value, { game: game + 1, outOf: picks }))
  add('comfort_series', played)

  const ban = banOf(scout, teams.them, BANNED)
  if (!ban) throw new Error(`the report of ${THEM} does not have its ban`)
  const [banned, could] = countOf(ban)
  add('ban_lyon', banned, { champion: BANNED, outOf: could })
  add('ban_league', ban.league[0], { champion: BANNED, outOf: ban.league[1] })
  return rows
}

const keyOf = ({ figure, player_id, champion_id, game }) => JSON.stringify([figure, player_id, champion_id, game].map((part) => part ?? null))
const valueOf = ({ value, out_of, day }) => JSON.stringify([value, out_of, day].map((part) => part ?? null))
/** "6", "16 of 47" or "9 of 1, 2025-09-05": what a row says. */
const said = ({ value, out_of, day }) => `${value}${out_of === null ? '' : ` of ${out_of}`}${day === null ? '' : `, ${day}`}`
const nameOf = ({ figure, player, champion, player_id, champion_id, game }) =>
  [figure, player ?? player_id, champion ?? champion_id, game > 0 && `Game ${game}`].filter(Boolean).join(', ')

/** Row by row and in both directions: what each side says, and what only one of them has. */
export function compare(app, sql) {
  const problems = []
  const sides = [['app', app], ['SQL', sql]].map(([side, rows]) => {
    for (const figure of FIGURES.filter((one) => !rows.some((row) => row.figure === one))) problems.push(`${figure}: the ${side} has no rows`)
    const byKey = new Map()
    for (const row of rows) {
      if (byKey.has(keyOf(row))) problems.push(`${nameOf(row)}: the ${side} has it twice`)
      byKey.set(keyOf(row), row)
    }
    return byKey
  })
  const [ours, theirs] = sides
  for (const [key, row] of ours) {
    const other = theirs.get(key)
    if (!other) problems.push(`${nameOf(row)}: the app says ${said(row)} and the SQL has no such row`)
    else if (valueOf(row) !== valueOf(other)) problems.push(`${nameOf(row)}: the app says ${said(row)} and the SQL says ${said(other)}`)
  }
  for (const [key, row] of theirs) {
    if (!ours.has(key)) problems.push(`${nameOf(row)}: the SQL says ${said(row)} and the app has no such row`)
  }
  return problems
}

/** Runs the SQL of the second session on the match database. What it left another day is gone first. */
function sqlRows() {
  rmSync(ROWS, { force: true })
  const { error, status, stderr } = spawnSync('uv', ['run', 'python', '-m', 'ingest.twice'], { cwd: root, encoding: 'utf8' })
  if (error) throw error
  if (status !== 0) throw new Error(stderr.trim().split('\n').at(-1) || `it ended with code ${status}`)
  return JSON.parse(readFileSync(ROWS, 'utf8'))
}

/** How many rows agree, and every problem. `count` gives the rows of the SQL. */
export async function countedTwice(folder, count = sqlRows) {
  try {
    const app = await appRows(folder)
    const problems = compare(app, count())
    return { rows: app.length, problems: problems.map((problem) => `Counted twice: ${problem}`) }
  } catch (error) {
    return { rows: 0, problems: [`Counted twice: could not run (${error.message}). The match database is needed on this computer`] }
  }
}

export const passed = (rows) => `Counted twice: ${rows} rows, the same in the app and in SQL.`

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const folder = resolve(process.argv[2] ?? join(web, '.vercel', 'output', 'static', 'data'))
  if (!existsSync(folder)) {
    console.error('Nothing to count. Run first: vercel build --prod')
    process.exit(1)
  }
  const { rows, problems } = await countedTwice(folder)
  if (problems.length > 0) {
    console.error(`Do not publish. Problems found:\n  ${problems.join('\n  ')}`)
    process.exit(1)
  }
  console.log(passed(rows))
}
