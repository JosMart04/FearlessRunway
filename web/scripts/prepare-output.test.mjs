// Each test breaks a good build in one way. All names, folders and values here are invented.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import published from '../../config/published-fields.json'
import { exampleScout } from '../src/data/example-scout.ts'
import { exampleVision } from '../src/data/example-vision.ts'
import { exampleOthers, examplePlayers, exampleRest } from '../src/data/example-players.ts'
import { exampleGhost } from '../src/data/example-ghost.ts'
import { exampleReplayGames, exampleReplays } from '../src/data/example-replay.ts'
import { exampleEvidence, examplePlanner } from '../src/data/example.ts'
import { cleanOutput, inspect } from './prepare-output.mjs'

const [PAGE, PICTURE] = ['../index.html', '../public/share.png'].map((path) => readFileSync(new URL(path, import.meta.url)))
const PLANNER = 'static/data/planner.json'
const EVIDENCE = 'static/data/evidence.json'
const PLAYERS = 'static/data/players.json'
const OTHERS = 'static/data/players-evidence.json'
const REST = 'static/data/rest-evidence.json'
const SCOUT = 'static/data/scout.json'
const VISION = 'static/data/vision.json'
const REPLAY = 'static/data/replay.json'
const REPLAY_GAMES = 'static/data/replay-evidence.json'
const GHOST = 'static/data/ghost.json'
const teams = examplePlanner.teams.map((team) => team.name)
const secrets = [['user name', 'somebody'], ['value from .env', 'an-invented-value']]

let output
const write = (name, content) => {
  mkdirSync(dirname(join(output, name)), { recursive: true })
  const isWhole = typeof content === 'string' || Buffer.isBuffer(content)
  writeFileSync(join(output, name), isWhole ? content : JSON.stringify(content))
}
const problems = (options) => inspect(output, { published, teams, secrets, ...options }).problems

beforeEach(() => {
  output = mkdtempSync(join(tmpdir(), 'output-'))
  write('config.json', { version: 3 })
  write('builds.json', { target: 'production' })
  write('static/index.html', PAGE)
  write('static/share.png', PICTURE)
  write('static/assets/index-abc.js', 'console.log(1)')
  write(PLANNER, examplePlanner)
  write(EVIDENCE, exampleEvidence)
  write(PLAYERS, examplePlayers)
  write(OTHERS, exampleOthers)
  write(REST, exampleRest)
  write(SCOUT, exampleScout)
  write(VISION, exampleVision)
  write(REPLAY, exampleReplays)
  write(REPLAY_GAMES, exampleReplayGames)
  write(GHOST, exampleGhost)
})
afterEach(() => rmSync(output, { recursive: true }))

it('accepts a good build', () => expect(problems()).toEqual([]))

it('accepts the verification file of Riot, and no other text file', () => {
  write('static/riot.txt', 'an-invented-code')
  expect(problems()).toEqual([])
  write('static/notes.txt', 'an-invented-code')
  write('static/data/riot.txt', 'an-invented-code')
  expect(problems()).toEqual(['static/data/riot.txt: unexpected file', 'static/notes.txt: unexpected file'])
})

it('stops with the pictures of the champions, unless the developer lets them through', () => {
  const art = ['Ahri', "K'Sante"]
  const picture = 'RIFF0000WEBPVP8 '
  expect(problems({ art })).toEqual(['static/champions: 2 champions without a picture'])
  write('static/champions/ahri.webp', picture)
  write('static/champions/ksante.webp', picture)
  expect(problems()).toEqual(['static/champions: 2 pictures without --champion-art'])
  expect(problems({ art })).toEqual([])
  write('static/champions/ahri.webp', '<!doctype html>')
  write('static/champions/nobody.webp', picture)
  expect(problems({ art })).toEqual([
    'static/champions/nobody.webp: unexpected file',
    'static/champions/ahri.webp: not a WebP picture',
  ])
})

it('stops when a link to the app would not show its picture', () => {
  const page = PAGE.toString('utf8')
  write('static/index.html', page.replace('https://fearlessrunway.vercel.app/share.png', '/share.png'))
  expect(problems()).toEqual(['link preview: og:image is not a whole address'])
  write('static/index.html', page.replace('content="630"', 'content="600"'))
  expect(problems()).toEqual(['link preview: its picture is 1200 x 630, and it says something else'])
  write('static/index.html', page.replace(/<meta name="twitter:card".*>/, ''))
  expect(problems()).toEqual(['link preview: no twitter:card'])
  write('static/index.html', PAGE)
  write('static/share.png', '<!doctype html>')
  expect(problems()).toEqual(['link preview: its picture is not a PNG'])
  rmSync(join(output, 'static/share.png'))
  expect(problems()).toEqual(['static/share.png: missing'])
})

it('stops with an API key in the verification file', () => {
  write('static/riot.txt', `RGAPI${'-'}an-invented-key`)
  expect(problems()).toEqual(['static/riot.txt: key or token'])
})

it('drops the traces and the folders of this computer, and keeps the command', () => {
  write('diagnostics/cli_traces.json', [{ tags: { path: 'D:\\tools\\vercel' } }])
  write('builds.json', {
    target: 'production',
    argv: ['D:\\tools\\node.exe', 'D:\\tools\\vc.js', 'build', '--prod'],
    builds: [{ use: '@vercel/static-build', requirePath: 'D:\\tools\\static-build' }],
  })
  expect(problems()).toEqual([
    'builds.json: local path',
    'diagnostics/cli_traces.json: unexpected file',
    'diagnostics/cli_traces.json: local path',
  ])
  cleanOutput(output)
  expect(problems()).toEqual([])
  expect(JSON.parse(readFileSync(join(output, 'builds.json'), 'utf8'))).toEqual({
    target: 'production',
    argv: ['node', 'vercel', 'build', '--prod'],
    builds: [{ use: '@vercel/static-build' }],
  })
})

it('stops with a field in the other games that published-fields.json does not have, or with somebody else in them', () => {
  const [player] = Object.keys(exampleRest)
  const [champion] = Object.keys(exampleRest[player])
  const [game, ...others] = exampleRest[player][champion]
  const withGame = (row) => write(REST, { ...exampleRest, [player]: { [champion]: [row, ...others] } })
  expect(published.restEvidenceRow).toEqual(['day', 'event', 'game'])
  const refused = ['rest-evidence.json: a row is not [day, event, game]']
  for (const more of ['LYON', 1234.5, true, { champion }]) {
    withGame([...game, more])
    expect(problems()).toEqual(refused)
  }
  withGame({ day: game[0], event: game[1], game: game[2], patch: '16.1' })
  expect(problems()).toEqual(refused)
  withGame([`${game[0]}T18:00`, game[1], game[2]])
  expect(problems()).toEqual(refused)
  // The list is what decides: a field that is taken out of it cannot be published any more.
  write(REST, exampleRest)
  const fewer = { ...published, restEvidenceRow: ['day', 'event'] }
  expect(problems({ published: fewer })).toEqual(['rest-evidence.json: a row is not [day, event]'])
  const { restEvidenceRow: _, ...none } = published
  expect(problems({ published: none })).toEqual(['rest-evidence.json: its fields are not in published-fields.json'])
  write(REST, { ...exampleRest, 'example-brindle': { [champion]: [game] } })
  expect(problems()).toEqual(['rest-evidence.json: a player who is not in the lineups'])
  write(REST, { [player]: { ...exampleRest[player], patch: [game] } })
  expect(problems()).toEqual(['rest-evidence.json: a champion that is not in the planner'])
  rmSync(join(output, REST))
  expect(problems()).toEqual(['static/data/rest-evidence.json: missing'])
})

it('stops with a player who carries anything else, or a result that does not add up', () => {
  const [first, ...others] = examplePlayers.players
  const [champion, ...pool] = first.champions
  const withPlayer = (player) => write(PLAYERS, { ...examplePlayers, players: [player, ...others] })
  withPlayer({ ...first, birthday: '2000-01-01' })
  expect(problems()).toEqual(['players.json: field not allowed in players.players'])
  withPlayer({ ...first, champions: [{ ...champion, wins: [9, 3] }, ...pool] })
  expect(problems()).toEqual(['players.json: a result does not add up'])
  withPlayer({ ...first, lastPlayed: 'yesterday' })
  expect(problems()).toEqual(['players.json: a last day is not a day'])
  withPlayer({ ...first, team: 99 })
  expect(problems()).toEqual(['players.json: a team, league or player that is not in the file'])
  write(OTHERS, { someone: { champion: [['2030-01-01', 'Example Cup', 1, 'a fourth value']] } })
  expect(problems()).toContain('players-evidence.json: a row is not [day, event, game]')
})

it('stops with a game of the league that carries anything else, or is there twice', () => {
  const [first, ...rest] = exampleScout.selection
  const withGame = (game) => write(SCOUT, { ...exampleScout, selection: [game, ...rest] })
  const row = 'scout.json: a game is not [day, blue, red, game, blueWon, blueFirst, series]'
  withGame([...first, 1234.5])
  expect(problems()).toContain(row)
  withGame([`${first[0]} 18:30`, ...first.slice(1)])
  expect(problems()).toContain(row)
  withGame([first[0], 99, ...first.slice(2)])
  expect(problems()).toEqual([row])
  write(SCOUT, { ...exampleScout, selection: [first, first, ...rest] })
  expect(problems()).toEqual(['scout.json: a game of the league is there twice'])
})

it('stops when a champion of the data is also there without games', () => {
  const twice = { id: 'no-games:azir', name: 'Azir' }
  write(PLANNER, { ...examplePlanner, champions: [...examplePlanner.champions, twice] })
  expect(problems()).toEqual(['planner.json: a champion is there twice'])
})

it('stops without the match data', () => {
  rmSync(join(output, PLANNER))
  expect(problems()).toEqual([`${PLANNER}: missing`])
})

it('stops with the invented example', () => {
  expect(problems({ teams: ['Real team', 'Other team'] })).toEqual([
    'planner.json: not the teams of lineups-2027.json',
    'scout.json: not the teams of lineups-2027.json',
    'vision.json: not the teams of lineups-2027.json',
  ])
})

it.each([
  ['a source map', 'static/assets/index-abc.js.map', '{}', 'unexpected file'],
  ['its reference', 'static/assets/a.js', '//# sourceMappingURL=a.js.map', 'source map reference'],
  ['a Windows path', 'static/assets/a.js', String.raw`"C:\\Users\\nobody\\app"`, 'local path'],
  ['a path with slashes', 'static/assets/a.js', '"D:/work/app"', 'local path'],
  ['a Unix path', 'static/assets/a.js', '"/home/nobody/app"', 'local path'],
  ['the private notes', 'static/assets/a.js', 'see MASTER.md', 'private notes'],
  ['a key', 'static/assets/a.js', `gh${'p_'}${'a'.repeat(36)}`, 'key or token'],
  ['analytics', 'static/assets/a.js', '/_vercel/insights/script.js', 'analytics'],
  ['cookies', 'static/assets/a.js', 'document.cookie = "a=1"', 'cookies'],
  ['the user name', 'static/assets/a.js', 'By Somebody', 'user name'],
  ['a value from .env', 'static/assets/a.js', 'x="an-invented-value"', 'value from .env'],
])('stops with %s', (_, name, content, kind) => {
  write(name, content)
  expect(problems()).toEqual([`${name}: ${kind}`])
})

it('does not repeat the value it found', () => {
  write('static/assets/a.js', 'somebody an-invented-value')
  expect(problems().join()).not.toMatch(/somebody|an-invented-value/)
})

it.each([
  ['a new field', { ...examplePlanner, events: [] }, 'field not allowed in planner'],
  ['a nested field', { ...examplePlanner, curve: [{ x: 1 }] }, 'field not allowed in planner.curve'],
  ['a time', { ...examplePlanner, referenceDate: '2030-01-20T18:30:00' }, 'time of day in planner.referenceDate'],
  ['a coordinate', { ...examplePlanner, windowDays: 1234.56 }, 'decimals in planner.windowDays'],
])('stops with %s in the planner', (_, planner, problem) => {
  write(PLANNER, planner)
  expect(problems()).toEqual([`planner.json: ${problem}`])
})

it.each([
  ['a fourth value', ['2030-01-01', 'Cup', 1, 1234]],
  ['a time', ['2030-01-01T10:00', 'Cup', 1]],
  ['a number that is not a game', ['2030-01-01', 'Cup', 1234]],
])('stops with %s in the evidence', (_, row) => {
  write(EVIDENCE, { player: { champion: [row] } })
  expect(problems()).toEqual(['evidence.json: a row is not [day, event, game]'])
})

/** The report with one change in its last team, which has a full season. */
const scoutWith = (change) => {
  const scout = structuredClone(exampleScout)
  change(scout.teams.at(-1), scout)
  return scout
}
const row = published.scoutGameRow.join(', ')

it.each([
  ['a new field', (team) => (team.positions = []), 'field not allowed in scout.teams'],
  ['a nested field', (team) => (team.objectives[0].second = 412), 'field not allowed in scout.teams.objectives'],
  ['a time of day', (team) => (team.name = 'Summit 18:30'), 'time of day in scout.teams.name'],
  ['a coordinate', (team) => (team.stages[0].champions = 6789.12), 'decimals in scout.teams.stages.champions'],
  ['a game with one more value', (team) => team.games[0].push(412), `a game is not [${row}]`],
  ['a game with an exact time', (team) => (team.games[0][0] = '2029-02-03T18'), `a game is not [${row}]`],
  ['an opponent that does not exist', (team) => (team.games[0][1] = 99), `a game is not [${row}]`],
  ['more comfort picks than picks', (team) => (team.games[0][5] = 6), `a game is not [${row}]`],
  ['a game counted twice', (team) => team.tendencies[0].seen.push(team.tendencies[0].seen[0]), 'a rate does not match its games'],
  ['a game that is not there', (team) => team.objectives[0].rest.push(4000), 'a rate does not match its games'],
  ['a minute of few games', (team) => (team.objectives[1].averageMinute = 9), 'an average minute of too few games'],
  ['a minute that is a second', (team) => (team.objectives[0].averageMinute = 412), 'an average minute out of range'],
])('stops with %s in the report', (_, change, problem) => {
  write(SCOUT, scoutWith(change))
  expect(problems()).toContain(`scout.json: ${problem}`)
})

it.each([
  ['a list of positions', (vision) => (vision.teams[1].team.positions = [[1234, 5678]]), 'field not allowed in vision.teams.team'],
  ['a finer map', (vision) => (vision.teams[1].team.squares[0] = Array(400).fill(0)), 'a map is not 6 grids of 100 counts'],
  ['more stretches', (vision) => vision.teams[1].team.squares.push(Array(100).fill(0)), 'a map is not 6 grids of 100 counts'],
  ['shorter stretches', (vision) => (vision.bands = [[0, 1], [1, 2], [2, null]]), 'other stretches of the game'],
  ['a negative count', (vision) => (vision.roles[0].squares[0][5] = -1), 'a map is not 6 grids of 100 counts'],
  ['a map that does not add up', (vision) => (vision.teams[1].players[0].wards += 1), 'a map does not add up to its wards'],
  ['a league that does not add up', (vision) => (vision.teams[1].team.league.wards += 1), 'a map does not add up to its wards'],
  ['a mark out of the map', (vision) => vision.teams[1].team.more[0].push(4414), 'a mark is not a square of the map'],
])('stops with %s in the map', (_, change, problem) => {
  const vision = structuredClone(exampleVision)
  change(vision)
  write(VISION, vision)
  expect(problems()).toContain(`vision.json: ${problem}`)
})

it.each([
  ['a new field', (series) => (series.series_id = '1'), 'field not allowed in replay.series'],
  ['the second of a pick', (series) => (series.games[0].second = 412), 'field not allowed in replay.series.games'],
  ['a time of day', (series) => (series.event = 'Cup 18:30'), 'time of day in replay.series.event'],
  ['a third value in a turn', (series) => series.games[0].turns[6].push(41), 'a draft is not 20 turns of [champion, role]'],
  ['a turn less', (series) => series.games[1].turns.pop(), 'a draft is not 20 turns of [champion, role]'],
  ['a ban with a role', (series) => (series.games[0].turns[0][1] = 'mid'), 'a draft is not 20 turns of [champion, role]'],
  ['a champion nobody knows', (series) => (series.games[0].turns[0][0] = 'nobody'), 'a draft is not 20 turns of [champion, role]'],
  ['a champion played twice', (series) => (series.games[1].turns[6] = [...series.games[0].turns[6]]), 'a champion is there twice'],
  ['a player with few games', (series) => (series.teams[0].starters[0].windowGames = 14), 'a series without ten players with enough games before it'],
  ['a night before that knows that day', (series) => (series.nightBefore.days[1] = series.day), 'the night before knows the day of the series'],
  ['no night before', (series) => delete series.nightBefore, 'the night before knows the day of the series'],
  ['a light of a later day', (series) => (series.teams[0].starters[0].lights[0].lastPlayed = '2031-01-01'), 'a series without ten players with enough games before it'],
])('stops with %s in the replays', (_, change, problem) => {
  const replays = structuredClone(exampleReplays)
  change(replays.series[0])
  write(REPLAY, replays)
  expect(problems()).toContain(`replay.json: ${problem}`)
})

it('stops with a fourth value in the games of a replay', () => {
  write(REPLAY_GAMES, [{ player: { champion: [['2030-01-01', 'Cup', 1, 1234]] } }])
  expect(problems()).toEqual(['replay-evidence.json: a row is not [day, event, game]'])
})

it.each([
  ['a new field', (ghost) => (ghost.players = []), 'field not allowed in ghost'],
  ['a decimal', (ghost) => (ghost.measured.five.low = 38.13), 'decimals in ghost.measured.five.low'],
  ['a third value in a count', (ghost) => ghost.roles.mid.champions[0].push(41), 'a count is not [champion, picks]'],
  ['a champion nobody knows', (ghost) => (ghost.roles.mid.champions[0][0] = 'nobody'), 'a count is not [champion, picks]'],
  ['a role that does not add up', (ghost) => (ghost.roles.mid.picks += 1), 'a role does not add up to its picks'],
  ['games in the list of a player', (ghost) => (ghost.once['example-basaltine'] = [['2030-01-01', 'Cup', 1]]), 'a list of champions with something else'],
  ['more hits than picks', (ghost) => (ghost.measured.five.hits = 900), 'a result does not add up'],
  ['a list that nobody has measured', (ghost) => (ghost.measured = null), 'the list has not been measured'],
])('stops with %s in Ghost Draft', (_, change, problem) => {
  const ghost = structuredClone(exampleGhost)
  change(ghost)
  write(GHOST, ghost)
  expect(problems()).toContain(`ghost.json: ${problem}`)
})
