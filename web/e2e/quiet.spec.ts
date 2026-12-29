/**
 * Less noise in Runway, and the way in from the welcome: what is there with nothing planned, which button is the main
 * one, and our team in the series of the picture. At 1440 and 390 px.
 */
import { existsSync } from 'node:fs'
import { expect, test as base, type Page } from '@playwright/test'
import { exampleReplays } from '../src/data/example-replay.ts'
import { FAILED_COPY } from '../src/features/runway/real-copy.ts'
import { exampleButton, FILES, loadExample, serve } from './example.ts'

const REAL = new URL('../public/data/planner.json', import.meta.url)
const SEEN = 'fearlessrunway-seen'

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
const lane = (page: Page, id: string) => page.locator(`[data-lane="${id}"]`)
const strip = (page: Page, id: string) => lane(page, id).locator('.lane__games')
const see = (page: Page) => page.locator('#see-role')
const visit = async (page: Page) => {
  await page.goto('/')
  await expect(page.locator('.lane').first()).toBeAttached()
}

test.describe('with nothing planned', () => {
  test.beforeEach(async ({ page }) => {
    await serve(page, FILES)
    await visit(page)
  })

  test('the row of the games is not seen until it says something, and nothing moves when it is', async ({ app, isMobile }) => {
    await expect(strip(app, 'us-mid')).toHaveCSS('opacity', '0')
    // It is still there for a screen reader.
    await expect(strip(app, 'us-mid').getByRole('listitem')).toHaveCount(5)
    const heights = () => app.locator('.lane').evaluateAll((all) => all.map((one) => Math.round(one.getBoundingClientRect().height)))
    const before = await heights()
    const orianna = lane(app, 'us-mid').getByRole('button', { name: /^Orianna,/ })
    if (!isMobile) {
      // Looking at what a champion would change shows it, only where something changes.
      await button(app, 'Skip bans').click()
      await orianna.hover()
      await expect(strip(app, 'us-mid')).toHaveCSS('opacity', '1')
      await app.locator('.bar__brand').hover()
      await expect(strip(app, 'us-mid')).toHaveCSS('opacity', '0')
      await button(app, 'Skip bans').click()
    }
    await orianna.click()
    await button(app, /^Play it with/).click()
    await expect(strip(app, 'us-mid')).toHaveCSS('opacity', '1')
    await expect(strip(app, 'them-bot')).toHaveCSS('opacity', '1')
    if (!isMobile) expect(await heights()).toEqual(before)
    await button(app, 'Undo').click()
    await expect(strip(app, 'us-mid')).toHaveCSS('opacity', '0')
  })

  test('loading the example is the main thing to do, and after it the five games of who has an alert are', async ({ app }) => {
    await expect(exampleButton(app)).toHaveClass(/button--main/)
    await expect(see(app)).not.toHaveClass(/button--main/)
    await expect(see(app)).toHaveAccessibleName(/^See (Top|Jungle|Mid|Bot|Support) game by game$/)
    await loadExample(app)
    await expect(app.locator('.headline h1')).toHaveText('Mid is almost out of runway in Game 4.')
    await expect(exampleButton(app)).not.toHaveClass(/button--main/)
    await expect(see(app)).toHaveClass(/button--main/)
    await expect(see(app)).toHaveAccessibleName('See Mid game by game')
    await see(app).click()
    await expect(app.locator('main.role')).toBeVisible()
    await expect(app.locator('.headline h1')).toHaveText('Mid is almost out of runway in Game 4.')
  })

  test('a guess is not in the color of an alert', async ({ app }) => {
    const guess = app.locator('.first-pick__assumed')
    await expect(guess).toContainText('A guess')
    const [color, low] = await guess.evaluate((one) => {
      const probe = Object.assign(document.createElement('i'), { style: 'color: var(--low)' })
      one.append(probe)
      const colors = [getComputedStyle(one).color, getComputedStyle(probe).color]
      probe.remove()
      return colors
    })
    expect(color).not.toBe(low)
  })
})

test.describe('the first visit, with the real teams', () => {
  test.skip(!existsSync(REAL), 'the match data is not here')
  test.use({ storageState: { cookies: [], origins: [] } })
  const welcome = (page: Page) => page.getByRole('dialog', { name: 'See how many games your champion pool has left.' })
  const stored = (page: Page) => page.evaluate(() => Object.keys(localStorage).toSorted())

  test('puts Cloud9 in the series of the picture, in Game 4, with one press', async ({ app, isMobile }) => {
    let arrive = () => {}
    const here = new Promise<void>((done) => (arrive = done))
    await app.route('**/data/replay.json', async (route) => {
      await here
      await route.continue()
    })
    await visit(app)
    // The three ways in are there before the series is, and nothing moves when it comes.
    const names = ['Put Cloud9 in this series', 'Watch it turn by turn', 'Start with an empty plan']
    await expect(welcome(app).locator('.welcome__actions button')).toHaveText(names)
    const places = () => welcome(app).locator('.welcome__actions button').evaluateAll((all) => all.map((one) => Math.round(one.getBoundingClientRect().top)))
    const before = await places()
    await app.evaluate(() => document.fonts.ready)
    arrive()
    await expect(welcome(app).getByRole('listitem')).toHaveCount(5)
    await expect(welcome(app).locator('.welcome__about')).toContainText('Team Liquid against LYON, May 24, 2026')
    expect(await places()).toEqual(before)
    await button(app, names[0]!).click()
    await expect(welcome(app)).toHaveCount(0)
    await expect(app.locator('.headline h1')).toHaveText('Mid is almost out of runway in Game 4.')
    await expect(app.locator('.notice--example')).toContainText("LYON's real picks and bans of May 24, 2026: 42 of 50 still fit.")
    await expect(app.locator('.games__game').nth(3)).toHaveAttribute('aria-current', 'step')
    if (!isMobile) await expect(app.getByRole('complementary').getByRole('heading', { level: 2 })).toHaveText('Mid Loki')
    await expect.poll(() => stored(app)).toContain(SEEN)
    await button(app, 'Undo').click()
    await expect(app.locator('.turn--filled')).toHaveCount(0)
    await expect(app.locator('.headline h1')).toHaveText('Mid is the shortest known runway.')
  })

  test('without the file of the series it loads the example of the rule, and says so', async ({ app }) => {
    await app.route('**/data/replay.json', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html>' }))
    await visit(app)
    await button(app, 'Put Cloud9 in this series').click()
    await expect(app.locator('.notice--example')).toContainText(FAILED_COPY.title)
    await expect(app.locator('.turn--filled').first()).toBeAttached()
  })

  test('the other two ways in do what they say, and a matchup without that series has the ones of always', async ({ app }) => {
    await visit(app)
    await button(app, 'Start with an empty plan').click()
    await expect(welcome(app)).toHaveCount(0)
    await expect(app.locator('.turn--filled')).toHaveCount(0)
    expect(await stored(app)).toEqual([SEEN])
    const again = async () => {
      await button(app, 'Help').first().click()
      await button(app, 'Show the welcome again').click()
      await expect(welcome(app)).toBeVisible()
    }
    // With work in the plan it is not an empty one.
    await loadExample(app)
    await again()
    await expect(button(app, 'Plan Cloud9 against LYON')).toBeVisible()
    await button(app, 'Watch it turn by turn').click()
    await expect(app).toHaveURL(/#replay$/)
    await app.goto('/#runway')
    await app.locator('.bar__matchup select').nth(1).selectOption({ label: 'Sentinels' })
    await again()
    await expect(welcome(app).locator('.welcome__actions button')).toHaveText(['Watch this series', 'Plan Cloud9 against Sentinels'])
  })
})

test('with the invented teams the welcome never says that our team can be put in the series', async ({ page }) => {
  await page.context().clearCookies()
  await serve(page, { 'replay.json': exampleReplays })
  await page.addInitScript(() => localStorage.clear())
  await visit(page)
  await expect(page.locator('.welcome__actions button')).toHaveText(['Watch this series', 'Plan Harbor against Summit'])
})
