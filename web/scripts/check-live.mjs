// Opens the published app like a visitor without a session: `npm run check:live -- <url>`.
// Useful after publishing, and every day while the demo has to stay online.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const LOADS = 5
const SIZES = { desktop: { width: 1440, height: 900 }, phone: { width: 390, height: 844 } }
const NOT_PUBLIC = ['builds.json', 'config.json', 'MASTER.md', '.vercel/output/builds.json', 'data/nothing.json']
const NOTICES = ['Match data provided by GRID.', "FearlessRunway isn't endorsed by Riot Games"]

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

const browser = await chromium.launch()
for (const [name, viewport] of Object.entries(SIZES)) {
  const times = []
  let bytes = 0
  for (let load = 1; load <= LOADS; load++) {
    // A new context has no session, cookies or cache, like a private window.
    const context = await browser.newContext({ viewport, isMobile: name === 'phone', hasTouch: name === 'phone' })
    const page = await context.newPage()
    const requests = []
    page.on('request', (request) => requests.push(request))
    page.on('pageerror', (error) => check(false, `${name}: ${error.message}`))
    page.on('console', (entry) => check(entry.type() !== 'error', `${name}: console error, ${entry.text()}`))
    await page.addInitScript(() => {
      const look = () => {
        if (document.querySelector('[data-lane] button')) window.firstLights = performance.now()
        else requestAnimationFrame(look)
      }
      look()
    })

    const response = await page.goto(site.href)
    check(response.status() === 200, `${name}: status ${response.status()}`)
    check(new URL(page.url()).origin === site.origin, `${name}: sent to another address`)
    await page.locator('[data-lane] button').first().waitFor({ timeout: 15_000 })
    await page.waitForLoadState('networkidle')
    times.push(await (await page.waitForFunction(() => window.firstLights)).jsonValue())

    if (load === 1) {
      const sizes = await Promise.all(requests.map((request) => request.sizes()))
      bytes = sizes.reduce((sum, size) => sum + size.responseBodySize, 0)
      await page.reload()
      await page.locator('[data-lane] button').first().waitFor({ timeout: 15_000 })

      const text = await page.locator('body').innerText()
      const options = await page.locator('option').allTextContents()
      for (const team of lineups.teams) check(options.includes(team.name), `${name}: no ${team.name}`)
      await page.screenshot({ path: join(shots, `${name}.png`), fullPage: true })
      check(!text.includes('Invented data'), `${name}: shows the invented example`)
      for (const notice of NOTICES) check(text.includes(notice), `${name}: no notice "${notice}"`)
      // The report has its own code and data: a visitor has to be able to open it too.
      await page.getByRole('link', { name: 'Scout' }).click()
      await page.locator('.answer').first().waitFor({ timeout: 15_000 })
      await page.screenshot({ path: join(shots, `${name}-scout.png`), fullPage: true })
      await page.getByText('Open the map').click()
      await page.locator('.rift').waitFor({ timeout: 15_000 })

      check((await context.cookies()).length === 0, `${name}: sets cookies`)
      const stored = await page.evaluate(() => localStorage.length + sessionStorage.length)
      check(stored === 0, `${name}: stores data in the browser`)
    }
    for (const request of requests) {
      const { origin } = new URL(request.url())
      check(origin === site.origin, `${name}: asks ${origin}`)
    }
    await context.close()
  }
  const median = times.toSorted((a, b) => a - b)[Math.floor(LOADS / 2)]
  check(median < 2000, `${name}: first lights after ${Math.round(median)} ms`)
  check(bytes < 1_000_000, `${name}: ${bytes} bytes to start`)
  console.log(
    `${name}: first lights in ${Math.round(median)} ms (median of ${times.map(Math.round).join(', ')}), ${Math.round(bytes / 1000)} KB to start`,
  )
}
await browser.close()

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

console.log(`Screenshots in ${shots}`)
if (problems.length > 0) {
  console.error(`Problems found:\n  ${[...new Set(problems)].join('\n  ')}`)
  process.exit(1)
}
console.log('No problems found.')
