// Opens the published app like a visitor without a session: `npm run check:live -- <url>`.
// Useful after publishing, and every day while the demo has to stay online.
// The first visit after a deployment has been slow before, so every visit leaves its times, file by
// file, in node_modules/.tmp/live: run it first thing after publishing.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const LOADS = 5
const SIZES = { desktop: { width: 1440, height: 900 }, phone: { width: 390, height: 844 } }
const NOT_PUBLIC = ['builds.json', 'config.json', 'MASTER.md', '.vercel/output/builds.json', 'data/nothing.json']
const NOTICES = ['Match data provided by GRID.', "FearlessRunway isn't endorsed by Riot Games"]
/** The only thing the app may keep in a browser, and only after the coach changes something. */
const KEY = 'fearlessrunway'
/** Long enough to time a slow visit instead of cutting it short. */
const PATIENCE = 60_000

const web = fileURLToPath(new URL('..', import.meta.url))
const built = join(web, '.vercel', 'output', 'static')
const shots = join(web, 'node_modules', '.tmp', 'live')
const lineups = JSON.parse(readFileSync(join(web, '..', 'config', 'lineups-2027.json'), 'utf8'))

if (!process.argv[2]) {
  console.error('Usage: npm run check:live -- https://the-address')
  process.exit(1)
}
const site = new URL('/', process.argv[2])
const problems = []
const check = (passed, problem) => passed || problems.push(problem)
const ms = (value) => `${Math.round(value)} ms`

/** Everything the page leaves in the browser, whatever the way. */
const kept = (page) =>
  page.evaluate(async () => ({
    local: Object.keys(localStorage),
    session: Object.keys(sessionStorage),
    databases: (await indexedDB.databases()).map(({ name }) => name),
    caches: 'caches' in window ? await caches.keys() : [],
    workers: 'serviceWorker' in navigator ? (await navigator.serviceWorker.getRegistrations()).length : 0,
  }))

async function checkKept(context, page, name, expected) {
  const { local, session, databases, caches, workers } = await kept(page)
  const when = expected.length > 0 ? 'after a change' : 'without a change'
  check(local.join() === expected.join(), `${name}: keeps [${local}] in the browser ${when}`)
  check(session.length + databases.length + caches.length + workers === 0, `${name}: keeps data in another place ${when}`)
  check((await context.cookies()).length === 0, `${name}: sets cookies ${when}`)
}

/** Where the time of a visit went: the page itself, and each file it asked for. */
async function timesOf(page, responses) {
  const { navigation, files, lights } = await page.evaluate(() => {
    const read = (entry) => ({
      url: entry.name,
      start: entry.startTime,
      dns: entry.domainLookupEnd - entry.domainLookupStart,
      connect: entry.connectEnd - entry.connectStart,
      firstByte: entry.responseStart - entry.startTime,
      waiting: entry.responseStart - entry.requestStart,
      download: entry.responseEnd - entry.responseStart,
      end: entry.responseEnd,
      bytes: entry.transferSize,
    })
    return {
      navigation: read(performance.getEntriesByType('navigation')[0]),
      files: performance.getEntriesByType('resource').map(read),
      lights: window.firstLights,
    }
  })
  const withCache = (entry) => {
    const headers = responses.get(entry.url) ?? {}
    return {
      ...Object.fromEntries(Object.entries(entry).map(([key, value]) => [key, typeof value === 'number' ? Math.round(value) : value])),
      url: new URL(entry.url).pathname,
      cache: headers['x-vercel-cache'] ?? null,
      age: headers.age ?? null,
      // The region that answered. The rest of the ID would only tell one request from another.
      region: headers['x-vercel-id']?.split('::')[0] ?? null,
    }
  }
  return { firstLights: Math.round(lights), page: withCache(navigation), files: files.map(withCache) }
}

const visitLine = ({ firstLights, page, files }) => {
  const slowest = files.toSorted((a, b) => b.end - b.start - (a.end - a.start))[0]
  const cache = (file) => (file.cache ? `, ${file.cache}` : '')
  return [
    `lights ${ms(firstLights)}`,
    `connection ${ms(page.dns + page.connect)}`,
    `first byte ${ms(page.firstByte)}${cache(page)}`,
    slowest && `slowest file ${slowest.url} ${ms(slowest.end - slowest.start)} (waiting ${ms(slowest.waiting)}${cache(slowest)})`,
  ]
    .filter(Boolean)
    .join(', ')
}

mkdirSync(shots, { recursive: true })
const started = new Date()
const visits = []
const browser = await chromium.launch()
for (const [name, viewport] of Object.entries(SIZES)) {
  const times = []
  let bytes = 0
  for (let load = 1; load <= LOADS; load++) {
    // A new context has no session, cookies or cache, like a private window.
    const context = await browser.newContext({ viewport, isMobile: name === 'phone', hasTouch: name === 'phone' })
    const page = await context.newPage()
    page.setDefaultTimeout(PATIENCE)
    const requests = []
    const responses = new Map()
    page.on('request', (request) => requests.push(request))
    page.on('response', (response) => responses.set(response.url(), response.headers()))
    page.on('pageerror', (error) => check(false, `${name}: ${error.message}`))
    page.on('console', (entry) => check(entry.type() !== 'error', `${name}: console error, ${entry.text()}`))
    await page.addInitScript(() => {
      const look = () => {
        if (document.querySelector('[data-lane] button')) window.firstLights = performance.now()
        else requestAnimationFrame(look)
      }
      look()
    })

    const response = await page.goto(site.href, { timeout: PATIENCE })
    check(response.status() === 200, `${name}: status ${response.status()}`)
    check(new URL(page.url()).origin === site.origin, `${name}: sent to another address`)
    await page.locator('[data-lane] button').first().waitFor()
    await page.waitForLoadState('networkidle')
    await page.waitForFunction(() => window.firstLights)
    const visit = await timesOf(page, responses)
    visits.push({ size: name, visit: load, ...visit })
    times.push(visit.firstLights)
    console.log(`${name}, visit ${load}${visits.length === 1 ? ' (the first one of all)' : ''}: ${visitLine(visit)}`)

    if (load === 1) {
      const sizes = await Promise.all(requests.map((request) => request.sizes()))
      bytes = sizes.reduce((sum, size) => sum + size.responseBodySize, 0)
      await page.reload()
      await page.locator('[data-lane] button').first().waitFor()

      const text = await page.locator('body').innerText()
      const options = await page.locator('option').allTextContents()
      for (const team of lineups.teams) check(options.includes(team.name), `${name}: no ${team.name}`)
      await page.screenshot({ path: join(shots, `${name}.png`), fullPage: true })
      check(!text.includes('Invented data'), `${name}: shows the invented example`)
      for (const notice of NOTICES) check(text.includes(notice), `${name}: no notice "${notice}"`)
      // The report and Crew have their own code and data: a visitor has to be able to open them too.
      const nav = page.getByRole('navigation', { name: 'Screens' })
      await nav.getByRole('link', { name: 'Scout' }).click()
      await page.locator('.answer').first().waitFor()
      await page.screenshot({ path: join(shots, `${name}-scout.png`), fullPage: true })
      await page.getByText('Open the map').click()
      await page.locator('.rift').waitFor()
      await nav.getByRole('link', { name: 'Crew' }).click()
      await page.getByText('They have played together').first().waitFor()
      await page.screenshot({ path: join(shots, `${name}-crew.png`), fullPage: true })
      await checkKept(context, page, name, [])

      // One change in this browser of the check, and only here: it is kept, comes back and goes away.
      const box = page.getByLabel('Champion to add')
      await box.fill('Gnar')
      await box.press('Enter')
      await page.locator('.dossier .mark--added').waitFor()
      await checkKept(context, page, name, [KEY])
      await page.reload()
      await page.locator('.dossier .mark--added').waitFor()
      await page.locator('.kept').getByRole('button', { name: 'Back to the original data' }).click()
      await page.getByRole('button', { name: 'Remove everything of mine' }).click()
      await page.getByText('This is the original data.').waitFor()
      await checkKept(context, page, name, [])
    }
    for (const request of requests) {
      const { origin } = new URL(request.url())
      check(origin === site.origin || origin === 'null', `${name}: asks ${origin}`)
      // Reading our own files is all it does: whatever the coach writes has no way out.
      check(request.method() === 'GET' && !request.postData(), `${name}: sends data with ${request.method()}`)
    }
    await context.close()
  }
  const median = times.toSorted((a, b) => a - b)[Math.floor(LOADS / 2)]
  check(median < 2000, `${name}: first lights after ${ms(median)}`)
  check(bytes < 1_000_000, `${name}: ${bytes} bytes to start`)
  console.log(`${name}: first lights in ${ms(median)} (median of ${times.join(', ')}), ${Math.round(bytes / 1000)} KB to start`)
}
await browser.close()

const log = join(shots, `visits-${started.toISOString().slice(0, 19).replaceAll(':', '-')}.json`)
writeFileSync(log, `${JSON.stringify({ site: site.origin, started: started.toISOString(), visits }, null, 1)}\n`)

await Promise.all(
  NOT_PUBLIC.map(async (path) => {
    const { status } = await fetch(new URL(path, site))
    check(status === 404, `/${path}: status ${status} instead of 404`)
  }),
)

if (existsSync(built)) {
  const files = readdirSync(built, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile())
  await Promise.all(
    files.map(async (entry) => {
      const path = join(entry.parentPath, entry.name)
      const address = path.slice(built.length + 1).replaceAll('\\', '/')
      const response = await fetch(new URL(address, site))
      const same = response.ok && Buffer.from(await response.arrayBuffer()).equals(readFileSync(path))
      check(same, `/${address}: not the file of the last local build`)
    }),
  )
  console.log(`${files.length} files compared with the last local build`)
}

console.log(`Screenshots in ${shots}\nTimes of every file of every visit in ${log}`)
if (problems.length > 0) {
  console.error(`Problems found:\n  ${[...new Set(problems)].join('\n  ')}`)
  process.exit(1)
}
console.log('No problems found.')
