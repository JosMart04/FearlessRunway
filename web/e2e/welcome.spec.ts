/** The first visit, always on the invented teams. Every other test starts with the welcome already closed. */
import { expect, test as base, type Page } from '@playwright/test'
import { exampleReplays } from '../src/data/example-replay.ts'
import { examplePlanner } from '../src/data/example.ts'

const HTML = { contentType: 'text/html', body: '<!doctype html>' }
const SEEN = 'fearlessrunway-example-seen'
const test = base.extend<{ app: Page }>({
  app: async ({ page }, provide) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (entry) => entry.type() === 'error' && errors.push(entry.text()))
    await page.route('**/data/*.json', (route) => route.fulfill(HTML))
    await provide(page)
    expect(errors).toEqual([])
  },
})
test.use({ storageState: { cookies: [], origins: [] } })

const TITLE = 'See how many games your champion pool has left.'
const welcome = (page: Page) => page.getByRole('dialog', { name: TITLE })
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const stored = (page: Page) => page.evaluate(() => Object.keys(localStorage))
/** The app is there, with or without something over it. */
const isThere = (page: Page) => expect(page.getByRole('navigation', { name: 'Screens', includeHidden: true })).toBeAttached()
const visit = async (page: Page, address = '/') => {
  await page.goto(address)
  await isThere(page)
}
const comeBack = async (page: Page) => {
  await page.reload()
  await isThere(page)
}

test('the first visit says what the app does, and comes back until somebody chooses', async ({ app }) => {
  await visit(app)
  await expect(welcome(app)).toBeVisible()
  await expect(app.getByRole('heading', { name: TITLE })).toBeFocused()
  await expect(welcome(app)).toContainText('a champion played once is gone for both teams')
  await expect(welcome(app)).toContainText('the coaching staff plans the whole series')
  // A key does nothing under it.
  await app.keyboard.press('3')
  // Whoever looks away and reloads has not seen it.
  expect(await stored(app)).toEqual([])
  await comeBack(app)
  await expect(welcome(app)).toBeVisible()
  await app.keyboard.press('Escape')
  await expect(app.locator('.games__game').first()).toHaveAttribute('aria-current', 'step')
})

test('the series of the picture opens on its night before, in Game 1 and still', async ({ app }) => {
  await visit(app)
  const rows = welcome(app).getByRole('listitem')
  await expect(rows).toHaveCount(exampleReplays.series[0]!.games.length)
  const start = await rows.first().locator('b').innerText()
  await button(app, 'Watch this series').click()

  await expect(welcome(app)).toHaveCount(0)
  await expect(app).toHaveURL(/#replay$/)
  await expect(button(app, 'The night before')).toHaveAttribute('aria-pressed', 'true')
  // The same number in both places, from the same file.
  await expect(app.getByRole('heading', { level: 1 })).toContainText(`${start} comfort picks`)
  await expect(app.locator('.games__game').first()).toHaveAttribute('aria-current', 'step')
  await app.waitForTimeout(1500) // longer than a turn takes to play
  await expect(app.locator('.turn--filled')).toHaveCount(0)

  expect(await stored(app)).toEqual([SEEN])
  await app.goBack()
  await expect(app.locator('[data-lane]').first()).toBeVisible()
  await expect(welcome(app)).toHaveCount(0)
  await comeBack(app)
  await expect(welcome(app)).toHaveCount(0)
})

test('planning goes to Runway, with the keyboard on it, and it does not come back', async ({ app }) => {
  await visit(app)
  await button(app, 'Plan Harbor against Summit').click()
  await expect(welcome(app)).toHaveCount(0)
  await expect(app.getByRole('navigation', { name: 'Screens' }).getByRole('link', { name: 'Runway' })).toBeFocused()
  expect(await stored(app)).toEqual([SEEN])
  await comeBack(app)
  await expect(welcome(app)).toHaveCount(0)
})

for (const [how, close] of [
  ['Escape', (page: Page) => page.keyboard.press('Escape')],
  ['its button', (page: Page) => button(page, 'Close the welcome').click()],
] as const) {
  test(`${how} closes it, and it does not come back`, async ({ app }) => {
    await visit(app)
    await expect(welcome(app)).toBeVisible()
    await close(app)
    await expect(welcome(app)).toHaveCount(0)
    // The browser hides the dialog at once, and tells the app that it closed a moment later.
    await expect.poll(() => stored(app)).toEqual([SEEN])
    await comeBack(app)
    await expect(welcome(app)).toHaveCount(0)
  })
}

test('an address of a screen goes straight to it, and keeps nothing', async ({ app }) => {
  for (const screen of ['scout', 'lineups', 'replay', 'first-selection', 'runway']) {
    await visit(app, `/#${screen}`)
    await expect(welcome(app), screen).toHaveCount(0)
  }
  await app.goto('/#scout')
  await app.getByRole('navigation', { name: 'Screens' }).getByRole('link', { name: 'Runway' }).click()
  await expect(welcome(app)).toHaveCount(0)
  expect(await stored(app)).toEqual([])
})

test('a coach who has something saved goes straight to the plan', async ({ app }) => {
  await visit(app)
  await app.keyboard.press('Escape')
  await app.locator('[data-lane="us-mid"]').getByRole('button', { name: /^Orianna/ }).click()
  await app.locator('.card .button--main').click()
  // As in a browser with work of before there was a welcome.
  await app.evaluate((key) => localStorage.removeItem(key), SEEN)
  await comeBack(app)
  await expect(app.getByText('Your work from last time is back.')).toBeVisible()
  await expect(welcome(app)).toHaveCount(0)
})

test('a browser that does not let the app save has it in every visit', async ({ app }) => {
  await app.addInitScript(() =>
    Object.defineProperty(window, 'localStorage', {
      get: () => {
        throw new DOMException('Not here', 'SecurityError')
      },
    }),
  )
  for (let times = 0; times < 2; times++) {
    await visit(app)
    await expect(welcome(app)).toBeVisible()
    await button(app, 'Plan Harbor against Summit').click()
    await expect(welcome(app)).toHaveCount(0)
  }
})

test('Help shows it again from any screen, and gives the keyboard back', async ({ app }) => {
  await visit(app, '/#scout')
  const help = app.getByRole('button', { name: 'Help', exact: true })
  await help.click()
  await button(app, 'Show the welcome again').click()
  await expect(app.getByRole('dialog')).toHaveCount(1)
  await expect(app.getByRole('heading', { name: TITLE })).toBeFocused()
  await app.keyboard.press('Escape')
  await expect(welcome(app)).toHaveCount(0)
  await expect(help).toBeFocused()

  await app.getByRole('combobox').first().selectOption({ label: 'Summit' })
  await help.click()
  await button(app, 'Show the welcome again').click()
  // The teams are those of the plan, and not the ones of the first visit.
  await button(app, 'Plan Summit against Harbor').click()
  await expect(app).toHaveURL(/#runway$/)
  await expect(app.locator('[data-lane]').first()).toBeVisible()
})

test('the lights of Runway wait for nothing of it, and it works before its numbers come', async ({ page }) => {
  let arrive = () => {}
  const waits = new Promise<void>((done) => (arrive = done))
  await page.route('**/data/*.json', (route) => route.fulfill(HTML))
  await page.route('**/data/planner.json', (route) => route.fulfill({ json: examplePlanner }))
  await page.route('**/data/replay.json', async (route) => {
    await waits
    await route.fulfill({ json: exampleReplays })
  })
  await page.addInitScript(() => {
    new MutationObserver((_, observer) => {
      if (!document.querySelector('[data-lane] button')) return
      performance.mark('lights')
      observer.disconnect()
    }).observe(document, { childList: true, subtree: true })
  })
  const asked = page.waitForRequest('**/data/replay.json')
  await page.goto('/')
  await asked
  await expect(page.locator('[data-lane] button').first()).toBeAttached()
  const actions = welcome(page).locator('.welcome__actions')
  await expect(button(page, 'Watch this series')).toBeEnabled()
  const before = await actions.boundingBox()
  arrive()
  await expect(welcome(page).getByRole('listitem').first()).toBeVisible()
  const [lights, file] = await page.evaluate(() => [
    performance.getEntriesByName('lights')[0]!.startTime,
    performance.getEntriesByType('resource').find(({ name }) => name.endsWith('/replay.json'))!.startTime,
  ])
  expect(file).toBeGreaterThan(lights!)
  // Their room was there: what could already be pressed is in the same place.
  expect(await actions.boundingBox()).toEqual(before)
})

test('without its numbers it says the rest, and does not speak of a series that is not there', async ({ page }) => {
  await page.route('**/data/*.json', (route) => route.fulfill(HTML))
  await page.route('**/data/planner.json', (route) => route.fulfill({ json: examplePlanner }))
  await page.route('**/data/replay.json', (route) => route.fulfill({ status: 503, body: '' }))
  await page.goto('/')
  await expect(button(page, 'Watch a series')).toBeVisible()
  await expect(welcome(page).getByRole('listitem')).toHaveCount(0)
  await expect(welcome(page)).not.toContainText('Orange line')
})

test('the lights go out once, in a second and a half at most, and only for who does not ask for less motion', async ({ app }) => {
  await visit(app)
  await expect(app.locator('.field')).toBeVisible()
  const ends = await app
    .locator('.field__lost')
    .evaluateAll((all) => all.flatMap((one) => one.getAnimations()).map((one) => Number(one.effect!.getComputedTiming().endTime)))
  expect(ends).toHaveLength(exampleReplays.series[0]!.games.length - 1)
  expect(Math.max(...ends)).toBeLessThanOrEqual(1500)
  expect(new Set(ends).size).toBe(ends.length)
  // Nobody waits for them.
  await expect(button(app, 'Watch this series')).toBeEnabled()
  await expect(app.locator('.field__lost').last()).toBeHidden()
  expect(await app.evaluate(() => document.getAnimations().filter(({ playState }) => playState === 'running').length)).toBe(0)

  await app.emulateMedia({ reducedMotion: 'reduce' })
  await comeBack(app)
  await expect(app.locator('.field')).toBeVisible()
  for (const one of await app.locator('.field__lost').all()) await expect(one).toHaveCSS('display', 'none')
})

test('what the line of each game says is also there for who cannot see it', async ({ app }) => {
  await visit(app)
  const rows = welcome(app).getByRole('listitem')
  await expect(rows.first()).toHaveText(/^Game 1\d+ left$/)
  const count = await rows.count()
  for (let game = 1; game < count; game++) {
    await expect(rows.nth(game)).toHaveText(new RegExp(`^Game ${game + 1}\\d+ leftwe said \\d+$`))
    // Written only in the last one, where it was furthest.
    const written = await rows.nth(game).locator('small').evaluate((one) => one.getBoundingClientRect().width > 2)
    expect(written).toBe(game === count - 1)
  }
  await expect(welcome(app)).toContainText('Orange line: what this app would have said the night before.')
})

test('it fits, without anything to the side', async ({ app, isMobile }) => {
  const sizes = isMobile ? [{ width: 390, height: 844 }] : [[1920, 1080], [1600, 900], [1440, 900], [1280, 720]].map(([width, height]) => ({ width: width!, height: height! }))
  for (const size of sizes) {
    // A phone already has it, and Firefox would wait for it forever.
    if (!isMobile) await app.setViewportSize(size)
    await visit(app)
    await expect(app.locator('.field')).toBeVisible()
    const [down, side] = await welcome(app).evaluate((one) => [one.scrollHeight - one.clientHeight, one.scrollWidth - one.clientWidth])
    expect(down, `${size.width}, down`).toBeLessThanOrEqual(0)
    expect(side, `${size.width}, to the side`).toBeLessThanOrEqual(0)
    for (const name of ['Watch this series', 'Plan Harbor against Summit']) await expect(button(app, name)).toBeInViewport({ ratio: 1 })
  }
})
