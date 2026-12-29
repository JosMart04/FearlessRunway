// Last step before publishing, after `vercel build --prod`: `npm run deploy:check`.
// Removes what the build wrote about this computer, lists every file that would be uploaded and
// stops if anything is unexpected. It names the file and the kind of problem, never the value.
// The pictures of the champions stop it too, unless the developer lets them through each time, with
// `npm run deploy:check -- --champion-art`: building with them is not enough to publish them.
// It also counts the numbers of the example and of the welcome again in SQL, from the match database: see
// counted-twice.mjs. One that differs, or that cannot be counted, stops it like any other problem.
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, userInfo } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { slugOf } from './copy-art.mjs'
import { countedTwice, passed } from './counted-twice.mjs'
import { previewProblems } from './link-preview.mjs'

const EXPECTED = [
  /^(config|builds)\.json$/,
  /^static\/(index\.html|favicon\.svg|share\.png)$/,
  /^static\/riot\.txt$/, // the public code that proves to Riot who owns the address
  /^static\/data\/(planner|evidence|players|players-evidence|rest-evidence|scout|vision|replay|replay-evidence|ghost)\.json$/,
  /^static\/assets\/[\w.-]+\.(js|css|woff2?)$/,
]
const DATA = [
  'planner.json',
  'evidence.json',
  'players.json',
  'players-evidence.json',
  'rest-evidence.json',
  'scout.json',
  'vision.json',
  'replay.json',
  'replay-evidence.json',
  'ghost.json',
]
const REQUIRED = ['config.json', 'static/index.html', 'static/share.png', ...DATA.map((name) => `static/data/${name}`)]

const ART = /^static\/champions\//

/** The only timing that is published: an average, never the moment of a game. */
const MINUTES = { from: 3, to: 30, games: 20 }

const FORBIDDEN = [
  ['source map reference', /sourceMappingURL=/],
  ['local path', /["'`\s][a-z]:[\\/]+[\w .~-]+[\\/]|\/(home|users)\/\w+\//i],
  ['private notes', /master\.md/i],
  ['key or token', /-----BEGIN [A-Z ]*PRIVATE KEY|\bAKIA[0-9A-Z]{16}\b|\bgh[a-z]_\w{30,}|\bsk-[\w-]{20,}|RGAPI-|\beyJ[\w-]+\.eyJ/],
  ['analytics', /_vercel\/(insights|speed-insights)|vercel-scripts|google-analytics|googletagmanager/],
  ['cookies', /document\.cookie|cookieStore/],
]

/**
 * `vercel build` also writes traces and full paths of this computer, and `vercel deploy` would
 * upload them. The deployment needs neither.
 */
export function cleanOutput(output) {
  rmSync(join(output, 'diagnostics'), { recursive: true, force: true })
  const path = join(output, 'builds.json')
  if (!existsSync(path)) return
  const builds = JSON.parse(readFileSync(path, 'utf8'))
  builds.argv = ['node', 'vercel', ...(builds.argv ?? []).slice(2)]
  for (const build of builds.builds ?? []) delete build.requirePath
  writeFileSync(path, `${JSON.stringify(builds, null, 2)}\n`)
}

/**
 * Files and problems of a build.
 * `teams` are the names that must be published, and `secrets` the [kind, text] that must not.
 * `art` has the names of every champion when their pictures may be published, and is null when they may not.
 */
export function inspect(output, { published, teams, secrets, art = null }) {
  const files = readdirSync(output, { recursive: true, withFileTypes: true })
    .filter((entry) => !entry.isDirectory())
    .map((entry) => join(entry.parentPath, entry.name))
    .map((path) => ({ name: path.slice(output.length + 1).replaceAll('\\', '/'), content: readFileSync(path) }))
    .sort((a, b) => a.name.localeCompare(b.name))
  const problems = []

  for (const name of REQUIRED) {
    if (!files.some((file) => file.name === name)) problems.push(`${name}: missing`)
  }
  problems.push(...artProblems(files.filter(({ name }) => ART.test(name)), art))
  for (const { name, content } of files) {
    // Its own rules are stricter, and a picture is not text to look for words in.
    if (ART.test(name)) continue
    if (!EXPECTED.some((pattern) => pattern.test(name))) problems.push(`${name}: unexpected file`)
    const text = content.toString('utf8')
    for (const [kind, pattern] of FORBIDDEN) if (pattern.test(text)) problems.push(`${name}: ${kind}`)
    for (const [kind, secret] of secrets) {
      if (text.toLowerCase().includes(secret.toLowerCase())) problems.push(`${name}: ${kind}`)
    }
  }

  const [page, picture] = ['static/index.html', 'static/share.png'].map((name) => files.find((file) => file.name === name)?.content)
  if (page && picture) {
    problems.push(...previewProblems(page.toString('utf8'), picture).map((text) => `link preview: ${text}`))
  }

  const data = (name) => {
    const file = files.find((one) => one.name === `static/data/${name}`)
    return file && JSON.parse(file.content.toString('utf8'))
  }
  const planner = data('planner.json')
  if (planner) {
    problems.push(...fieldProblems(planner, published.planner, 'planner').map((text) => `planner.json: ${text}`))
    const names = planner.teams?.map((team) => team.name).join()
    if (names !== teams.join()) problems.push('planner.json: not the teams of lineups-2027.json')
    const champions = (planner.champions ?? []).map(({ name }) => name.toLowerCase().replace(/[^a-z]/g, ''))
    if (new Set(champions).size !== champions.length) problems.push('planner.json: a champion is there twice')
  }
  // What each file of games may have in a row. The last one has only the players of the lineups.
  const rows = {
    'evidence.json': published.evidenceRow,
    'players-evidence.json': published.evidenceRow,
    'rest-evidence.json': published.restEvidenceRow,
    'replay-evidence.json': published.evidenceRow,
  }
  for (const [name, row] of Object.entries(rows)) {
    const evidence = data(name)
    if (!evidence) continue
    // The one of the replays is a list, with one entry for each series.
    const games = [evidence].flat().flatMap((players) =>
      Object.values(players).flatMap((champions) => Object.values(champions).flat()),
    )
    if (games.length === 0) problems.push(`${name}: empty`)
    if (!row) problems.push(`${name}: its fields are not in published-fields.json`)
    else if (!games.every((game) => isEvidenceRow(game, row))) problems.push(`${name}: a row is not [${row.join(', ')}]`)
  }
  const rest = data('rest-evidence.json')
  if (rest && planner) {
    const starters = new Set((planner.teams ?? []).flatMap((team) => (team.starters ?? []).map(({ playerId }) => playerId)))
    const champions = new Set((planner.champions ?? []).map(({ id }) => id))
    if (!Object.keys(rest).every((player) => starters.has(player))) {
      problems.push('rest-evidence.json: a player who is not in the lineups')
    }
    if (!Object.values(rest).every((played) => Object.keys(played).every((id) => champions.has(id)))) {
      problems.push('rest-evidence.json: a champion that is not in the planner')
    }
  }
  const players = data('players.json')
  if (players) {
    const found = [...fieldProblems(players, published.players, 'players'), ...playerProblems(players)]
    problems.push(...found.map((text) => `players.json: ${text}`))
  }
  const scout = data('scout.json')
  if (scout) {
    const found = [
      ...fieldProblems(scout, published.scout, 'scout'),
      ...scoutProblems(scout, published.scoutGameRow),
      ...selectionProblems(scout, published.scoutSelectionRow),
    ]
    problems.push(...found.map((text) => `scout.json: ${text}`))
    const names = scout.teams?.map((team) => team.name).join()
    if (names !== teams.join()) problems.push('scout.json: not the teams of lineups-2027.json')
  }
  const vision = data('vision.json')
  if (vision) {
    const found = [...fieldProblems(vision, published.vision, 'vision'), ...visionProblems(vision)]
    problems.push(...found.map((text) => `vision.json: ${text}`))
    const names = vision.teams?.map((team) => team.name).join()
    if (names !== teams.join()) problems.push('vision.json: not the teams of lineups-2027.json')
  }
  const replay = data('replay.json')
  if (replay) {
    // Without the planner there is nothing to look them up in, and that is a problem of its own.
    const known = planner && new Set((planner.champions ?? []).map(({ id }) => id))
    const found = [...fieldProblems(replay, published.replay, 'replay'), ...replayProblems(replay, known)]
    problems.push(...found.map((text) => `replay.json: ${text}`))
  }
  const ghost = data('ghost.json')
  if (ghost) {
    const known = planner && new Set((planner.champions ?? []).map(({ id }) => id))
    // The players of `once` are keys, so their lists are checked apart from the fields.
    const { once = {}, ...fields } = ghost
    const found = [...fieldProblems(fields, published.ghost, 'ghost'), ...ghostProblems(ghost, once, known)]
    problems.push(...found.map((text) => `ghost.json: ${text}`))
  }
  return { files, problems: [...new Set(problems)] }
}

/** One WebP picture for each champion and nothing else, and only with the permission of the developer. */
function artProblems(files, names) {
  if (names === null) return files.length === 0 ? [] : [`static/champions: ${files.length} pictures without --champion-art`]
  const expected = new Set(names.map((name) => `static/champions/${slugOf(name)}.webp`))
  const isWebp = (content) => content.toString('latin1', 0, 4) === 'RIFF' && content.toString('latin1', 8, 12) === 'WEBP'
  const missing = [...expected].filter((name) => !files.some((file) => file.name === name))
  return [
    ...files.filter(({ name }) => !expected.has(name)).map(({ name }) => `${name}: unexpected file`),
    ...files.filter(({ content }) => !isWebp(content)).map(({ name }) => `${name}: not a WebP picture`),
    ...(missing.length > 0 ? [`static/champions: ${missing.length} champions without a picture`] : []),
  ]
}

/** Counts of picks by role, and how often the list was right. No player and no game with them. */
function ghostProblems({ days = [], roles = {}, measured }, once, champions) {
  const problems = []
  const isKnown = (id) => typeof id === 'string' && (!champions || champions.has(id))
  if (days.length !== 2 || !days.every(isDay)) problems.push('a day is not a day')
  for (const { picks, champions: counts = [] } of Object.values(roles)) {
    const fits = counts.every(
      (row) => row.length === 2 && isKnown(row[0]) && Number.isInteger(row[1]) && row[1] > 0,
    )
    if (!fits) problems.push('a count is not [champion, picks]')
    else if (counts.reduce((sum, [, count]) => sum + count, 0) !== picks) problems.push('a role does not add up to its picks')
  }
  if (!Object.values(once).every((list) => Array.isArray(list) && list.every(isKnown))) {
    problems.push('a list of champions with something else')
  }
  if (!measured) return [...problems, 'the list has not been measured']
  for (const { hits, picks, low, high } of [measured.five, measured.three, measured.opening]) {
    const rate = (100 * hits) / picks
    if (!(hits <= picks && low <= rate && rate <= high && high <= 100)) problems.push('a result does not add up')
  }
  return problems
}

const KINDS = [6, 6, 4, 4].flatMap((turns, phase) => Array(turns).fill(phase % 2 ? 'pick' : 'ban'))

/** A public draft record: 20 turns with a champion, ten of them with who played it. Nothing else. */
function replayProblems({ series = [] }, champions) {
  if (series.length === 0) return ['no series to show']
  const problems = []
  for (const { day, teams = [], games = [], nightBefore } of series) {
    if (!isDay(day)) problems.push('a day is not a day')
    // What it says is of the night before: nothing of that day, or later, may be in its counts.
    if (!nightBefore?.days.every((known) => isDay(known) && known < day)) {
      problems.push('the night before knows the day of the series')
    }
    const starters = teams.flatMap((team) => team.starters ?? [])
    const isKnown = ({ windowGames, lights }) =>
      windowGames >= 15 && lights.every(({ lastPlayed }) => isDay(lastPlayed) && lastPlayed <= day)
    if (teams.length !== 2 || starters.length !== 10 || !starters.every(isKnown)) {
      problems.push('a series without ten players with enough games before it')
    }
    const played = new Set()
    for (const { firstPick, winner, turns = [] } of games) {
      const isSide = (side) => side === 'us' || side === 'them'
      const fits = turns.every(
        ([champion, role], turn) =>
          turns[turn].length === 2 &&
          (!champions || champions.has(champion)) &&
          (KINDS[turn] === 'pick' ? role !== null && ROLES.includes(role) : role === null),
      )
      if (!isSide(firstPick) || !isSide(winner) || turns.length !== KINDS.length || !fits) {
        problems.push('a draft is not 20 turns of [champion, role]')
      }
      const used = turns.map(([champion]) => champion)
      if (new Set(used).size !== used.length || used.some((champion) => played.has(champion))) {
        problems.push('a champion is there twice')
      }
      turns.forEach(([champion], turn) => KINDS[turn] === 'pick' && played.add(champion))
    }
  }
  return problems
}

/** Coarse squares and wide stretches only: a finer grid would come close to a list of positions. */
const SQUARES = 100
const GRIDS = 6 // two sides, three stretches of the game
const BANDS = [[0, 10], [10, 20], [20, null]]

function visionProblems({ bands, roles = [], teams = [] }) {
  const problems = []
  if (JSON.stringify(bands) !== JSON.stringify(BANDS)) problems.push('other stretches of the game')
  const views = teams.flatMap(({ team, players = [] }) => [team, team?.league, ...players])
  for (const { squares = [], wards, games = [], more = [], fewer = [] } of [...roles, ...views].filter(Boolean)) {
    const whole = [...squares.flat(), wards, ...games].every((count) => Number.isInteger(count) && count >= 0)
    if (squares.length !== GRIDS || !squares.every((grid) => grid.length === SQUARES) || !whole) {
      problems.push(`a map is not ${GRIDS} grids of ${SQUARES} counts`)
    } else if (squares.flat().reduce((sum, count) => sum + count, 0) !== wards) {
      problems.push('a map does not add up to its wards')
    }
    const marked = [...more, ...fewer].flat()
    if (!marked.every((square) => Number.isInteger(square) && square > 0 && square < SQUARES)) {
      problems.push('a mark is not a square of the map')
    }
  }
  return problems
}

const isDay = (day) => /^\d{4}-\d\d-\d\d$/.test(day)

/** Counts and days of each player, and nothing that would tell one game from another. */
function playerProblems({ players = [], duos = [], teams = [], leagues = [] }) {
  const problems = []
  const isCount = (count) => Number.isInteger(count) && count >= 0
  const isResult = ({ games, wins = [] }) =>
    wins.length === 2 && [...wins, games].every(isCount) && wins[0] <= wins[1] && wins[1] <= games
  const champions = players.flatMap((player) => player.champions ?? [])
  if (![...champions, ...duos].every(isResult)) problems.push('a result does not add up')
  if (![...players, ...champions, ...duos].every(({ lastPlayed }) => isDay(lastPlayed))) {
    problems.push('a last day is not a day')
  }
  const known = (list, indexes) => indexes.every((index) => isCount(index) && index < list.length)
  if (
    !players.every(({ team }) => known(teams, [team])) ||
    !champions.every((one) => known(leagues, one.leagues)) ||
    !duos.every((duo) => known(teams, duo.teams) && duo.players.length === 2 && known(players, duo.players))
  ) {
    problems.push('a team, league or player that is not in the file')
  }
  return problems
}

/** Every rate is a list of games: they have to exist, count once and carry nothing else. */
function scoutProblems(scout, row) {
  const problems = []
  for (const team of scout.teams ?? []) {
    const games = team.games ?? []
    if (!games.every((game) => isGameRow(game, row, scout.opponents ?? []))) {
      problems.push(`a game is not [${row.join(', ')}]`)
    }
    const objectives = team.objectives ?? []
    for (const { seen = [], rest = [] } of [...(team.tendencies ?? []), ...(team.bans ?? []), ...objectives]) {
      const listed = [...seen, ...rest]
      const known = listed.every((index) => Number.isInteger(index) && index in games)
      if (!known || new Set(listed).size !== listed.length) problems.push('a rate does not match its games')
    }
    for (const { seen = [], averageMinute = null, leagueAverageMinute = null } of objectives) {
      if (averageMinute !== null && seen.length < MINUTES.games) problems.push('an average minute of too few games')
      for (const minute of [averageMinute, leagueAverageMinute]) {
        const fits = minute === null || (minute >= MINUTES.from && minute <= MINUTES.to)
        if (!fits) problems.push('an average minute out of range')
      }
    }
  }
  return problems
}

/** One row per game of the league: who was on each side, who picked first and who won. */
function selectionProblems({ selection = [], opponents = [] }, fields) {
  const isTeam = (index) => Number.isInteger(index) && index in opponents
  const fits = ([day, blue, red, number, blueWon, blueFirst, series], { length }) =>
    length === fields.length &&
    isDay(day) &&
    isTeam(blue) &&
    isTeam(red) &&
    blue !== red &&
    [1, 2, 3, 4, 5].includes(number) &&
    typeof blueWon === 'boolean' &&
    typeof blueFirst === 'boolean' &&
    Number.isInteger(series) &&
    series >= 0
  if (selection.length === 0) return ['no games to compare the sides with']
  if (!selection.every((row) => fits(row, row))) return [`a game is not [${fields.join(', ')}]`]
  const games = new Set(selection.map((row) => `${row[6]} ${row[3]}`))
  return games.size === selection.length ? [] : ['a game of the league is there twice']
}

const ROLES = ['top', 'jungle', 'mid', 'bot', 'support', null]

function isGameRow(game, fields, opponents) {
  const [day, opponent, number, won, series, comfort, picks, firstPick, lastPick] = game
  return (
    game.length === fields.length &&
    /^\d{4}-\d\d-\d\d$/.test(day) &&
    Number.isInteger(opponent) &&
    opponent in opponents &&
    [1, 2, 3, 4, 5].includes(number) &&
    typeof won === 'boolean' &&
    Number.isInteger(series) &&
    series >= 0 &&
    series < 100 &&
    [0, 1, 2, 3, 4, 5].includes(picks) &&
    [0, 1, 2, 3, 4, 5].includes(comfort) &&
    comfort <= picks &&
    ROLES.includes(firstPick) &&
    ROLES.includes(lastPick)
  )
}

/** Walks the whole file: every object needs a list of allowed fields, and has no others. */
function fieldProblems(value, allowed, group) {
  if (Array.isArray(value)) return value.flatMap((item) => fieldProblems(item, allowed, group))
  if (typeof value === 'string') return hasTime(value) ? [`time of day in ${group}`] : []
  // Counts are whole and medians end in .5 at most. Coordinates and seconds are neither.
  if (typeof value === 'number') return Number.isInteger(value * 2) ? [] : [`decimals in ${group}`]
  if (value === null || typeof value !== 'object') return []
  const fields = allowed[group] ?? allowed[group.replace(/[^.]+$/, '*')] ?? []
  return Object.entries(value).flatMap(([key, child]) =>
    fields.includes(key)
      ? fieldProblems(child, allowed, `${group}.${key}`)
      : [`field not allowed in ${group}`],
  )
}

const hasTime = (text) => /\d:\d\d/.test(text)

const isEvidenceRow = (row, fields) =>
  Array.isArray(row) &&
  row.length === fields.length &&
  /^\d{4}-\d\d-\d\d$/.test(row[0]) &&
  typeof row[1] === 'string' &&
  !hasTime(row[1]) &&
  [1, 2, 3, 4, 5].includes(row[2])

/** What only this computer knows, read when the check runs. */
function localSecrets(folders) {
  const home = homedir()
  const secrets = [
    ['user name', userInfo().username],
    ...[home, home.replaceAll('\\', '/'), home.replaceAll('\\', '\\\\')].map((path) => ['home folder', path]),
  ]
  for (const folder of folders.filter((path) => existsSync(path))) {
    for (const name of readdirSync(folder).filter((file) => file.startsWith('.env'))) {
      for (const line of readFileSync(join(folder, name), 'utf8').split('\n')) {
        const value = line.match(/^\s*(?:export\s+)?\w+\s*=\s*["']?(.*?)["']?\s*$/)?.[1]
        // Shorter values are switches such as "1" or "production", which the build does contain.
        if (value && value.length >= 12) secrets.push([`value from ${name}`, value])
      }
    }
  }
  return secrets
}

/** The fields of a JSON file, for a person to read. */
function fieldsOf(value, path = '') {
  if (Array.isArray(value)) return value.flatMap((item) => fieldsOf(item, `${path}[]`))
  if (value === null || typeof value !== 'object') return [path]
  return Object.entries(value).flatMap(([key, child]) => fieldsOf(child, path ? `${path}.${key}` : key))
}

/** Everything that has to be right before publishing: the files, and the numbers in them. */
export async function check(output, options, count) {
  const { files, problems } = inspect(output, options)
  // The files that are about to be uploaded, and not the ones that they were copied from.
  const again = await countedTwice(join(output, 'static', 'data'), count)
  return { files, problems: [...problems, ...again.problems], countedRows: again.rows }
}

async function main() {
  const web = fileURLToPath(new URL('..', import.meta.url))
  const output = join(web, '.vercel', 'output')
  if (!existsSync(output)) {
    console.error('Nothing to check. Run first: vercel build --prod')
    process.exit(1)
  }
  const config = (name) => JSON.parse(readFileSync(join(web, '..', 'config', name), 'utf8'))
  const published = config('published-fields.json')

  cleanOutput(output)
  const { files, problems, countedRows } = await check(output, {
    published,
    teams: config('lineups-2027.json').teams.map((team) => team.name),
    secrets: localSecrets([web, join(web, '..'), join(web, '.vercel')]),
    art: process.argv.includes('--champion-art') ? config('champions.json').names : null,
  })

  for (const { name, content } of files) console.log(`${String(content.length).padStart(8)}  ${name}`)
  console.log(`${files.length} files, ${files.reduce((sum, file) => sum + file.content.length, 0)} bytes\n`)
  for (const { name, content } of files.filter((file) => file.name.endsWith('.json'))) {
    const fields = name.endsWith('evidence.json') // every one of them has the same rows
      ? [`<player>.<champion>[]: [${published.evidenceRow.join(', ')}]`]
      : [...new Set(fieldsOf(JSON.parse(content.toString('utf8'))))]
    console.log(`${name}\n  ${fields.join('\n  ')}\n`)
  }

  if (problems.length > 0) {
    console.error(`Do not publish. Problems found:\n  ${problems.join('\n  ')}`)
    process.exit(1)
  }
  console.log(passed(countedRows))
  console.log('No problems found.')
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main()
