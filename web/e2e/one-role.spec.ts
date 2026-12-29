/**
 * Mid, game by game. The invented teams for what it does, at 1440 and 390 px, and Cloud9 against LYON, where the match
 * data is, for what has to fit in the windows of real laptops.
 */
import { existsSync } from 'node:fs'
import { expect, test as base, type Page } from '@playwright/test'
import { examplePlanner } from '../src/data/example.ts'
import { startPlan } from '../src/features/runway/plan.ts'
import { write } from '../src/features/session/saved.ts'
import { FILES, serve } from './example.ts'

const REAL = new URL('../public/data/planner.json', import.meta.url)
/** What is left of a screen under the bars of a browser. */
const WINDOWS = [{ width: 1536, height: 730 }, { width: 1440, height: 780 }, { width: 1366, height: 640 }]

const test = base.extend<{ app: Page }>({
  app: async ({ page }, provide) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (entry) => entry.type() === 'error' && errors.push(entry.text()))
    await provide(page)
    expect(errors).toEqual([])
  },
})
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true })
const title = (page: Page) => page.locator('.headline h1')
const column = (page: Page, name: string) => page.locator('.column').filter({ hasText: name })
const numbers = (page: Page) => page.locator('.role__number b')
const said = (page: Page) => page.locator('.role').getByRole('status')

async function see(page: Page) {
  await page.goto('/')
  await expect(page.locator('.lane').first()).toBeVisible()
  await button(page, 'See Mid game by game').click()
  await expect(title(page)).toBeFocused()
  await settled(page)
}
/** Every column is in its place: the older games have come, and which series there would be. */
const settled = (page: Page) => expect(page.locator('.role--waiting')).toHaveCount(0)
const load = (page: Page) => page.locator('.headline__load button')
/** Firefox waits forever for the size that a phone already has. */
async function resize(page: Page, size: { width: number; height: number }) {
  const now = page.viewportSize()
  if (now?.width !== size.width || now.height !== size.height) await page.setViewportSize(size)
}
/** Pressed, and with every light settled: the words change the last. */
async function fill(page: Page) {
  await load(page).click()
  await expect(title(page)).toHaveText(/^Mid is /)
}
const topOf = (page: Page, selector: string) =>
  page.locator(selector).evaluateAll((all) =>
    all.map((one) => {
      const { left, top, width } = one.getBoundingClientRect()
      return [one.textContent!.slice(0, 12).replace(/\d.*/, ''), left, top, width].map((value) => (typeof value === 'number' ? Math.round(value) : value))
    }),
  )

test.describe('with the invented teams', () => {
  test.beforeEach(({ page }) => serve(page, FILES))

  test('it opens from the headline, and Escape goes back step by step to what opened it', async ({ app }) => {
    await see(app)
    await expect(title(app)).toHaveText('Nothing is planned for Mid yet.')
    await expect(app.locator('.stage, .draft')).toHaveCount(0)
    await column(app, 'Ryze').click()
    await expect(button(app, 'Still has it: Ryze')).toBeVisible()
    // A game or the search are not here: their keys do nothing.
    for (const key of ['3', '/']) await app.keyboard.press(key)
    await expect(app.locator('.role')).toBeVisible()
    await app.keyboard.press('Escape')
    await expect(button(app, 'Still has it: Ryze')).toHaveCount(0)
    await app.keyboard.press('Escape')
    await expect(app.locator('.role')).toHaveCount(0)
    await expect(button(app, 'See Mid game by game')).toBeFocused()
    await expect(app.locator('.games__game').first()).toHaveAttribute('aria-current', 'step')
  })

  test('the series loads here, behind stays the game of the headline, and Undo empties it', async ({ app }) => {
    await see(app)
    await expect(load(app)).toHaveText('Load example')
    await fill(app)
    await expect(title(app)).toHaveText('Mid is almost out of runway in Game 4.')
    await expect(app.locator('.notice--example')).toBeVisible()
    await expect(load(app)).toHaveCount(0)
    await button(app, 'All ten lanes').click()
    await expect(title(app)).toHaveText('Mid is almost out of runway in Game 4.')
    await expect(app.locator('.games__game').nth(3)).toHaveAttribute('aria-current', 'step')
    await expect(app.locator('.panel--open')).toHaveCount(0)
    await button(app, 'See Mid game by game').click()
    await button(app, 'Undo').click()
    await expect(title(app)).toHaveText('Nothing is planned for Mid yet.')
  })

  test('an answer turns the lamp on in every game where it is open, and Undo or the same answer takes it back', async ({ app }) => {
    await see(app)
    await fill(app)
    const before = await numbers(app).allTextContents()
    await column(app, 'Ryze').click()
    // With the keyboard, which stays on the answer. In Safari a click leaves it nowhere.
    await button(app, 'Still has it: Ryze').press('Enter')
    await expect(said(app)).toHaveText('You said Ternby still has Ryze. Undo takes it back.')
    await expect(button(app, 'Still has it: Ryze')).toBeFocused()
    await expect(button(app, 'Still has it: Ryze')).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(() => numbers(app).allTextContents()).not.toEqual(before)
    await button(app, 'To practice: Ryze').click()
    await expect(app.locator('.answer-box')).toContainText('Counted as if it were ready. Only practice makes it so.')
    await button(app, 'To practice: Ryze').click()
    await expect.poll(() => numbers(app).allTextContents()).toEqual(before)
    await button(app, 'Still has it: Ryze').click()
    await button(app, 'Undo').click()
    await expect.poll(() => numbers(app).allTextContents()).toEqual(before)
  })

  test('with twenty of the staff no more can be turned on, and it says why; with nineteen, one more', async ({ app }) => {
    const [harbor] = examplePlanner.teams
    const own = new Set(harbor!.starters[2]!.lights.map(({ championId }) => championId))
    const some = examplePlanner.champions.filter(({ id, name }) => !own.has(id) && name !== 'Ryze')
    const saved = (count: number) => {
      const notes = { 'example-ternby:mid': some.slice(0, count).map(({ id }) => ({ championId: id, change: 'added' as const, marked: false })) }
      return write({ plan: { ...startPlan().present, crew: { seats: {}, notes } }, game: 0 }, examplePlanner)
    }
    for (const [count, isFull] of [[19, false], [20, true]] as const) {
      await app.goto('/')
      await app.evaluate((text) => localStorage.setItem('fearlessrunway', text), saved(count))
      await app.reload()
      await button(app, 'See Mid game by game').click()
      await column(app, 'Ryze').click()
      if (isFull) {
        await expect(app.locator('.answer-box')).toContainText('20 champions is the most you can add to one player.')
        await expect(button(app, 'Still has it: Ryze')).toBeDisabled()
      } else {
        await button(app, 'Still has it: Ryze').click()
        await expect(button(app, 'Still has it: Ryze')).toHaveAttribute('aria-pressed', 'true')
        // The twentieth is in, and it can still be changed or taken back.
        await expect(button(app, 'To practice: Ryze')).toBeEnabled()
      }
    }
  })

  test('with less motion nothing waits: the words and the numbers are there at once', async ({ app }) => {
    await app.emulateMedia({ reducedMotion: 'reduce' })
    await see(app)
    await load(app).click()
    await expect(title(app)).toHaveText('Mid is almost out of runway in Game 4.', { timeout: 700 })
  })

  test('the page never goes sideways', async ({ app, isMobile }) => {
    await see(app)
    await fill(app)
    for (const width of isMobile ? [390, 360] : [1240, 1366, 1440, 1536, 1024]) {
      await app.setViewportSize({ width, height: 800 })
      expect(await app.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${width}`).toBe(0)
    }
  })
})

test('while a file is on its way no column is seen in a place that it could leave, and a late one is not waited for', async ({ app }) => {
  let arrive = () => {}
  const here = new Promise<void>((done) => (arrive = done))
  await serve(app, FILES)
  await app.route('**/data/rest-evidence.json', async (route) => {
    await here
    await route.fulfill({ json: FILES['rest-evidence.json'] })
  })
  await app.goto('/#runway/mid')
  await expect(app.locator('.role--waiting')).toHaveCount(1)
  await expect(app.locator('.answer-box')).toContainText('Reading the games of Ternby…')
  // The games and the numbers are there all the time.
  await expect(app.locator('.role__number b').first()).toBeVisible()
  expect(await app.locator('.column').first().evaluate((one) => [getComputedStyle(one).visibility, getComputedStyle(one).animationDelay])).toEqual(['hidden', '1.5s'])
  await expect(app.locator('.column').first()).toBeVisible()
  arrive()
  await settled(app)
  await expect(column(app, 'Ryze')).toBeVisible()
})

test.describe('with Cloud9 against LYON', () => {
  test.skip(() => !existsSync(REAL), 'without the match data')

  test('nothing moves when the series loads, and the games go out one after another before the words change', async ({ app, isMobile }) => {
    if (!isMobile) await app.setViewportSize({ width: 1536, height: 730 })
    await see(app)
    await expect(load(app)).toHaveText("Load LYON's real series")
    const places = async () => [
      await topOf(app, '.column__name'),
      await topOf(app, '.role__number'),
      await topOf(app, '.role__title h2'),
      await topOf(app, '.role__under'),
    ]
    const before = await places()
    await load(app).click()
    // Read from the page itself: how long every light has to wait and to last, in milliseconds.
    const ends = await app.evaluate(
      () => new Promise<number[]>((done) => requestAnimationFrame(() => requestAnimationFrame(() =>
        done([...document.querySelectorAll('.role')].flatMap((role) => role.getAnimations({ subtree: true }).map((one) => Number(one.effect!.getComputedTiming().endTime))))))),
    )
    expect(ends.length).toBeGreaterThan(20)
    expect(Math.max(...ends)).toBeLessThanOrEqual(1500)
    // The last game starts almost a second after the first.
    expect(Math.max(...ends)).toBeGreaterThan(1200)
    await expect(title(app)).toHaveText('Mid is almost out of runway in Game 4.')
    await expect(app.locator('.notice--example')).toContainText("LYON's real picks and bans of May 24, 2026: 42 of 50 still fit. Cloud9 bans nothing here. Its picks follow one rule, from the pools of now.")
    expect(await numbers(app).allTextContents()).toEqual(['6', '6', '4', '2', '1'])
    expect(await places()).toEqual(before)
  })

  test('no number touches its word, Low or Critical, in any role and at any size', async ({ app, isMobile }) => {
    const sizes = isMobile
      ? [{ width: 390, height: 844 }]
      : [...WINDOWS, { width: 1536, height: 864 }, { width: 1440, height: 900 }, { width: 1920, height: 1080 }, { width: 1024, height: 768 }]
    await resize(app, sizes[0]!)
    await see(app)
    await fill(app)
    let alerts = 0
    for (const role of ['Top', 'Jungle', 'Mid', 'Bot', 'Support']) {
      const tab = app.getByRole('group', { name: 'Role' }).getByRole('button', { name: role, exact: true })
      await tab.click()
      await expect(tab).toHaveAttribute('aria-pressed', 'true')
      await settled(app)
      for (const size of sizes) {
        await resize(app, size)
        // The number moves up for its word: measured once it is there.
        await app.evaluate(() => Promise.all(document.getAnimations().map((one) => one.finished.catch(() => {}))))
        const found = await app.locator('.role__number:has(small)').evaluateAll((all) =>
          all.map((one) => [one, one.querySelector('b')!, one.querySelector('small')!].map((part) => part.getBoundingClientRect().toJSON() as DOMRect)),
        )
        alerts += found.length
        for (const [box, number, word] of found) {
          const says = `${role} at ${size.width}x${size.height}`
          expect(word!.top - number!.bottom, says).toBeGreaterThanOrEqual(0.25)
          expect(number!.top, says).toBeGreaterThan(box!.top)
          expect(word!.bottom, says).toBeLessThan(box!.bottom)
        }
      }
    }
    // Three of Mid, one of Bot and one of Support: none was left out.
    expect(alerts).toBe(5 * sizes.length)
  })

  test('with Azir pressed the headline, the five numbers and both answers are in view', async ({ app, isMobile }) => {
    test.skip(isMobile)
    await app.setViewportSize(WINDOWS[0]!)
    await see(app)
    await fill(app)
    await column(app, 'Azir').click()
    for (const size of WINDOWS) {
      await app.setViewportSize(size)
      const says = `${size.width}x${size.height}`
      await expect(title(app), says).toBeInViewport({ ratio: 1 })
      for (const name of ['Still has it: Azir', 'To practice: Azir']) await expect(button(app, name), says).toBeInViewport({ ratio: 1 })
      const boxes = await app.locator('.role__number').evaluateAll((all) => all.map((one) => one.getBoundingClientRect().toJSON() as DOMRect))
      expect(boxes, says).toHaveLength(5)
      expect(boxes.at(-1)!.bottom, says).toBeLessThanOrEqual(size.height)
      // Two alerts in a row never touch.
      for (const [index, box] of boxes.slice(1).entries()) expect(box.top - boxes[index]!.bottom, says).toBeGreaterThanOrEqual(5.5)
    }
    await button(app, 'Still has it: Azir').click()
    await expect(app.locator('.answer-box')).toContainText('Azir counts in all 5 games. Game 4 goes from 2 to 3, Game 5 from 1 to 2.')
    await expect.poll(() => numbers(app).allTextContents()).toEqual(['7', '7', '5', '3', '2'])
    await expect(app.locator('.headline p')).toHaveText('Loki has 2 champions to choose from: 1 comfort pick and 1 that you added.')
  })
})
