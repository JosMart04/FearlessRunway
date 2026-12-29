/**
 * The ways in and out of the view of one role, and everything that it does with the keyboard: its address, Back, the
 * five roles, the panel of a player and the games of a champion. On the invented teams, at 1440 and 390 px.
 */
import { existsSync } from 'node:fs'
import { expect, test as base, type Locator, type Page } from '@playwright/test'
import { examplePlanner } from '../src/data/example.ts'
import { startPlan } from '../src/features/runway/plan.ts'
import { toLink } from '../src/features/session/link.ts'
import { write } from '../src/features/session/saved.ts'
import { FILES, loadExample, openPlayer, serve } from './example.ts'

const REAL = new URL('../public/data/planner.json', import.meta.url)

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
const role = (page: Page, name: string) => page.getByRole('group', { name: 'Role', exact: true }).getByRole('button', { name, exact: true })
const column = (page: Page, name: string) => page.locator('.column').filter({ hasText: name })
const isOpen = (page: Page) => expect(page.locator('main.role')).toBeVisible()
const isClosed = async (page: Page) => {
  await expect(page.locator('main.role')).toHaveCount(0)
  await expect(page.locator('.lane').first()).toBeVisible()
}
async function visit(page: Page, address = '/') {
  await page.goto(address)
  await expect(page.locator('.lane, main.role').first()).toBeVisible()
}

test.describe('with the invented teams', () => {
  test.beforeEach(({ page }) => serve(page, FILES))

  test('it has an address: Back leaves it, a reload stays in it, and from one role to another there is no step back', async ({ app }) => {
    await visit(app)
    await button(app, 'See Mid game by game').click()
    await isOpen(app)
    await expect(app).toHaveURL(/#runway\/mid$/)
    await role(app, 'Jungle').click()
    await expect(title(app)).toHaveText('Nothing is planned for Jungle yet.')
    await role(app, 'Bot').click()
    await expect(app).toHaveURL(/#runway\/bot$/)
    await expect(role(app, 'Bot')).toHaveAttribute('aria-pressed', 'true')
    await app.reload()
    await isOpen(app)
    await expect(title(app)).toHaveText('Nothing is planned for Bot yet.')
    await app.goBack()
    await isClosed(app)
    await app.goForward()
    await isOpen(app)
    await button(app, 'All ten lanes').click()
    await isClosed(app)
  })

  test('to ask twice to close it, with a double click or with Escape too, does not leave the app', async ({ app }) => {
    await visit(app)
    for (const twice of [
      () => button(app, 'All ten lanes').dblclick(),
      // In the same moment: no browser has gone back yet.
      () => button(app, 'All ten lanes').evaluate((one: HTMLElement) => [one.click(), one.click()]),
      async () => {
        await button(app, 'All ten lanes').click()
        await app.keyboard.press('Escape')
      },
    ]) {
      await button(app, 'See Mid game by game').click()
      await expect(title(app)).toBeFocused()
      await twice()
      await isClosed(app)
      await expect(app).toHaveURL(/^http:\/\/localhost:\d+\/(#runway)?$/)
    }
    // And it opens again, and closes, as the first time.
    await button(app, 'See Mid game by game').click()
    await expect(title(app)).toBeFocused()
    await app.keyboard.press('Escape')
    await isClosed(app)
  })

  test('a double click with the pause of a hand does what one click does, and two clicks apart do both', async ({ app, isMobile }) => {
    // On a phone, and with more room, the two buttons are not in the same place.
    test.skip(isMobile)
    await visit(app)
    await loadExample(app)
    const see = button(app, 'See Mid game by game')
    const all = button(app, 'All ten lanes')
    /** The mouse goes there, and stays for both clicks. */
    let [x, y] = [0, 0]
    const goTo = async (one: Locator) => {
      const box = (await one.boundingBox())!
      ;[x, y] = [box.x + box.width / 2, box.y + box.height / 2]
      await app.mouse.move(x, y)
    }
    /** The second click of a double one comes with a 2, as a hand makes it. */
    const press = async (count: 1 | 2) => {
      await app.mouse.down({ clickCount: count })
      await app.mouse.up({ clickCount: count })
    }
    /** Without moving the mouse, the other button is now under it. */
    const isUnder = (one: Locator) =>
      expect.poll(() => one.evaluate((it, [left, top]) => it.contains(document.elementFromPoint(left!, top!)), [x, y])).toBe(true)
    for (const size of [{ width: 1280, height: 720 }, { width: 1440, height: 900 }, { width: 1536, height: 864 }]) {
      await app.setViewportSize(size)
      await app.evaluate(() => window.scrollTo(0, 0))
      for (const count of [2, 1] as const) {
        await goTo(see)
        await press(1)
        await isOpen(app)
        await expect(title(app)).toBeFocused()
        await isUnder(all)
        await app.waitForTimeout(180)
        await press(count)
        await app.waitForTimeout(300)
        if (count === 1) {
          await isClosed(app)
          await see.click()
        }
        await isOpen(app)
        if (count === 2) await expect(title(app)).toBeFocused()

        await goTo(all)
        await press(1)
        await isClosed(app)
        await isUnder(see)
        await app.waitForTimeout(180)
        await press(count)
        await app.waitForTimeout(300)
        if (count === 1) {
          await isOpen(app)
          await all.click()
        }
        await isClosed(app)
      }
    }
  })

  test('a link opens it, and there it closes too, on the ten runways', async ({ app }) => {
    await visit(app, '/#runway/support')
    await isOpen(app)
    // The older games are asked for once the app is listening, also to the keyboard.
    await expect(app.locator('.role--waiting')).toHaveCount(0)
    await app.keyboard.press('Escape')
    await isClosed(app)
    await expect(app).toHaveURL(/#runway$/)
    // What is not a role is not a place.
    await visit(app, '/#runway/adc')
    await isClosed(app)
  })

  test('the plan of a link that is pasted over it opens on the ten runways', async ({ app }) => {
    await visit(app)
    await button(app, 'See Mid game by game').click()
    await isOpen(app)
    const own = examplePlanner.teams[0]!.starters[2]!.lights[0]!.championId
    const notes = { 'example-ternby:mid': [{ championId: own, change: 'removed' as const, marked: false }] }
    const text = write({ plan: { ...startPlan().present, crew: { seats: {}, notes } }, game: 0 }, examplePlanner)
    const link = await toLink(text, examplePlanner, 'http://localhost/')
    await app.evaluate((hash) => (location.hash = hash), 'address' in link ? new URL(link.address).hash : '')
    await isClosed(app)
    await expect(app.locator('[data-lane="us-mid"] .mark--removed')).toHaveCount(1)
  })

  test('it closes on what opened it: the same game, the same panel and the same link', async ({ app }) => {
    await visit(app)
    await loadExample(app)
    await openPlayer(app, 'us-mid')
    await app.locator('.games__game').nth(2).click()
    await expect(app.locator('.played-before')).toContainText('1 played before, unlit now.')
    await button(app, 'See all 5 games').click()
    await isOpen(app)
    await expect(title(app)).toBeFocused()
    await app.keyboard.press('Escape')
    await isClosed(app)
    await expect(button(app, 'See all 5 games')).toBeFocused()
    await expect(app.locator('.games__game').nth(2)).toHaveAttribute('aria-current', 'step')
    await expect(app.locator('[data-lane="us-mid"] .lane__threshold')).toHaveAttribute('aria-pressed', 'true')
  })

  test('the champions are one stop of the keyboard, and the arrows go through all of them', async ({ app, isMobile }) => {
    await visit(app, '/#runway/mid')
    await loadIt(app)
    const all = await app.locator('.column').evaluateAll((columns) => columns.map((one) => (one as HTMLElement).dataset.champion))
    const at = () => app.evaluate(() => (document.activeElement as HTMLElement).dataset.champion)
    expect(await app.locator('.column[tabindex="0"]').count()).toBe(1)
    await app.locator('.column[tabindex="0"]').focus()
    expect(await at()).toBe(all[0])
    const [back, on] = isMobile ? ['ArrowUp', 'ArrowDown'] : ['ArrowLeft', 'ArrowRight']
    const seen = [await at()]
    for (let step = 1; step < all.length; step++) {
      await app.keyboard.press(on!)
      seen.push(await at())
    }
    expect(seen).toEqual(all)
    // At the end it stays, and does not go around.
    await app.keyboard.press(on!)
    expect(await at()).toBe(all.at(-1))
    await app.keyboard.press('Home')
    expect(await at()).toBe(all[0])
    await app.keyboard.press('End')
    await app.keyboard.press(back!)
    expect(await at()).toBe(all.at(-2))
    await expect(app.locator('.column[tabindex="0"]')).toHaveAttribute('data-champion', all.at(-2)!)
  })

  test('with only the keyboard: press a champion, answer, look at its games and go back step by step', async ({ app }) => {
    await visit(app, '/#runway/mid')
    await loadIt(app)
    await column(app, 'Ryze').focus()
    await app.keyboard.press('Enter')
    await app.keyboard.press('Tab')
    await expect(button(app, 'Still has it: Ryze')).toBeFocused()
    await app.keyboard.press('Space')
    await expect(button(app, 'Still has it: Ryze')).toHaveAttribute('aria-pressed', 'true')
    await app.keyboard.press('Tab')
    await expect(button(app, 'To practice: Ryze')).toBeFocused()
    await app.keyboard.press('Tab')
    await expect(button(app, 'See its games: Ryze')).toBeFocused()
    await app.keyboard.press('Enter')
    const games = app.getByRole('dialog', { name: 'Ryze' })
    await expect(games).toContainText('Ternby: 3 games in this data, 1 since Jan 20, 2029.')
    await expect(games.getByRole('region', { name: 'Ternby, Mid' }).getByRole('listitem')).toHaveCount(3)
    await expect(games).toContainText('Vespery: no games on it in this data.')
    await app.keyboard.press('Escape')
    await expect(games).toHaveCount(0)
    await expect(button(app, 'See its games: Ryze')).toBeFocused()
    await app.keyboard.press('Control+z')
    await expect(button(app, 'Still has it: Ryze')).toHaveAttribute('aria-pressed', 'false')
    await app.keyboard.press('Escape')
    await expect(column(app, 'Ryze')).toBeFocused()
    await isOpen(app)
    await app.keyboard.press('Escape')
    await isClosed(app)
  })

  test('of a comfort pick it says whose it is and what happens to it, with its games', async ({ app }) => {
    await visit(app, '/#runway/mid')
    await loadIt(app)
    await column(app, 'Orianna').click()
    const said = app.locator('.role').getByRole('status')
    await expect(said).toContainText(/^Orianna: Ternby \d+ games, Vespery \d+ games\. Open in Game 1\./)
    await button(app, 'See its games: Orianna').click()
    await expect(app.getByRole('dialog', { name: 'Orianna' }).getByRole('listitem').first()).toBeVisible()
  })

  test('of a player that nobody knows it says so, never a zero, and the staff can write the list', async ({ app }) => {
    await visit(app, '/#runway/top')
    await expect(title(app)).toHaveText('What Quillon plays as Top is not known.')
    await expect(app.locator('.role__number .visually-hidden')).toHaveText([1, 2, 3, 4, 5].map((game) => `Game ${game}: not known`))
    await expect(app.locator('.role__under')).not.toContainText('share')
    await button(app, 'Add champions').click()
    await isClosed(app)
    await expect(app.locator('.panel--pool')).toBeVisible()
    await expect(app.locator('.panel--pool input')).toBeFocused()
  })

  test('three games are three rows, and the panel says three', async ({ app }) => {
    await visit(app)
    await button(app, 'Bo3').click()
    await app.locator('[data-lane="us-mid"] .lane__threshold').click()
    await button(app, 'See all 3 games').click()
    await expect(app.locator('.role__number')).toHaveCount(3)
    await expect(app.locator('.role__game')).toHaveCount(3)
  })

  test('without the older games the drawing works, and it says what it cannot say', async ({ app }) => {
    await serve(app, { ...FILES, 'rest-evidence.json': undefined })
    await visit(app, '/#runway/mid')
    await expect(app.locator('.answer-box')).toContainText('The games of Ternby could not be loaded, so nobody can say what is unlit.')
    await expect(app.locator('.column--unlit')).toHaveCount(0)
    expect(await app.locator('.column').count()).toBeGreaterThan(5)
    await serve(app, FILES)
    await button(app, 'Try again').click()
    await expect(column(app, 'Ryze')).toBeVisible()
  })

  test('in the panel, what else to practice waits folded, without who the staff is asked about', async ({ app }) => {
    const planner = structuredClone(examplePlanner)
    for (const [name, count] of [['Ryze', 40], ['Akali', 30], ['Neeko', 20]] as const) {
      planner.champions.find((one) => one.name === name)!.picks![2] = count
    }
    await serve(app, { ...FILES, 'planner.json': planner })
    await visit(app)
    await openPlayer(app, 'us-mid')
    const fold = app.locator('.practice-fold')
    await expect(fold.locator(':scope > summary')).toHaveText('What to practice: 3 more that pros pick')
    await expect(button(app, 'Practice it: Akali')).toBeHidden()
    await fold.locator(':scope > summary').click()
    await expect(button(app, 'Practice it: Akali')).toBeVisible()
    // Nobody has two sets of buttons.
    await expect(button(app, 'Practice it: Ryze')).toHaveCount(0)
    await expect(fold).toContainText('By the same rule, Ryze is on this list too. Ternby played it before: see all 5 games.')
    // It stays as it was left when something changes, and the strip counts it.
    await button(app, 'Practice it: Akali').click()
    await expect(button(app, 'Take it off: Akali')).toBeVisible()
    await expect(app.locator('.count-strip strong')).toHaveText([/7$/, /7$/, /7$/, /7$/, /7$/])
  })
})

/** Fills the series from the view, and waits for its words, which come the last. */
async function loadIt(page: Page) {
  await page.locator('.headline__load button').click()
  await expect(title(page)).toHaveText(/ Game \d\.$/)
}

test.describe('with the real teams', () => {
  test.skip(!existsSync(REAL), 'the match data is not here')

  test('with the most columns every one can be pressed, and the page never goes sideways', async ({ app, isMobile }) => {
    test.setTimeout(60_000)
    await visit(app)
    for (const [us, them] of [['LYON', 'Shopify Rebellion'], ['Cloud9', 'Team Liquid']] as const) {
      const teams = app.locator('.bar__matchup select')
      await teams.nth(0).selectOption({ label: us })
      await teams.nth(1).selectOption({ label: them })
      for (const name of ['top', 'jungle', 'mid', 'bot', 'support']) {
        await app.evaluate((to) => location.replace(`#runway/${to}`), name)
        await isOpen(app)
        await expect(app.getByText(/^Reading the games of/)).toHaveCount(0)
        for (const width of isMobile ? [390, 360] : [1240, 1366, 1440, 1536]) {
          await app.setViewportSize({ width, height: 800 })
          const where = `${us} against ${them}, ${name}, ${width}`
          expect(await app.evaluate(() => document.documentElement.scrollWidth - innerWidth), where).toBe(0)
          const sizes = await app.locator('.column').evaluateAll((all) => all.map((one) => Math.min(one.clientWidth, one.clientHeight)))
          for (const size of sizes) expect(size, where).toBeGreaterThanOrEqual(isMobile ? 44 : 24)
          // The bar with the five roles is one line on a laptop.
          if (!isMobile) expect((await app.locator('.bar').boundingBox())!.height, where).toBeLessThan(60)
        }
      }
      await app.evaluate(() => location.replace('#runway'))
      await isClosed(app)
    }
  })

  test('Impact has no games as Support, and Frog is for the staff to say', async ({ app }) => {
    await visit(app, '/#runway/support')
    await loadIt(app)
    await expect(title(app)).toHaveText('Support is running short in Game 5.')
    await expect(app.locator('.role')).toContainText('This data has no games of Impact as Support.')
    await expect(app.locator('.role__shared')).toHaveText("What Impact plays as Support is not known. Of CoreJJ's 11 comfort picks, CoreJJ picks 5 and LYON's Support 4. Nobody picks the other 2.")
    await role(app, 'Top').click()
    await expect(app.locator('.headline')).toContainText('What Frog plays as Top is not known.No games of Frog in this data. It does not cover the LCK 2026')
    await role(app, 'Jungle').click()
    await expect(app.locator('.role__shared')).toContainText("10 of Blaber's 15 comfort picks are Inspired's too.")
    await expect(app.locator('.role__number b')).toHaveText(['12', '11', '10', '8', '6'])
  })
})
